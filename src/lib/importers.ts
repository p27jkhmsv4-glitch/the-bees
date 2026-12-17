// Import massivo di movimenti da .json / .csv / .xlsx (SheetJS caricato on-demand) con mappatura colonne.
import type { Category, Transaction } from '@/types'
import { excelSerialToYmd, pad, ymd } from './dates'
import { readFileBuffer, readFileText } from './utils'
import { actions } from '@/store/store'

export interface RawTable {
  headers: string[]
  rows: unknown[][]
  sheets: string[]
  sheet?: string
}

export type FieldKey = 'amount' | 'name' | 'date' | 'category' | 'note' | 'account'
export type Mapping = Partial<Record<FieldKey, number>>
export type SignMode = 'signed' | 'invert' | 'allExpenses'

export const FIELD_LABEL: Record<FieldKey, string> = {
  amount: 'Importo',
  name: 'Nome / Luogo',
  date: 'Data (senza ora)',
  category: 'Categoria',
  note: 'Note',
  account: 'Carta / Conto',
}

// ── Lettura file ─────────────────────────────────────────────────────────────
function tableFromObjects(objs: Record<string, unknown>[]): RawTable {
  const headers: string[] = []
  for (const o of objs) for (const k of Object.keys(o)) if (!headers.includes(k)) headers.push(k)
  return { headers, rows: objs.map((o) => headers.map((h) => o[h] ?? '')), sheets: [] }
}

function tableFromMatrix(matrix: unknown[][]): RawTable {
  const first = matrix.findIndex((r) => r.some((c) => String(c ?? '').trim() !== ''))
  if (first < 0) return { headers: [], rows: [], sheets: [] }
  const used = new Set<string>()
  const headers = (matrix[first] as unknown[]).map((h, i) => {
    let name = String(h ?? '').trim() || `Colonna ${i + 1}`
    while (used.has(name)) name += '_'
    used.add(name)
    return name
  })
  const rows = matrix.slice(first + 1).filter((r) => r.some((c) => String(c ?? '').trim() !== ''))
  return { headers, rows, sheets: [] }
}

function detectDelimiter(text: string) {
  const head = text.split(/\r?\n/).slice(0, 5).join('\n')
  const counts = { ';': (head.match(/;/g) || []).length, ',': (head.match(/,/g) || []).length, '\t': (head.match(/\t/g) || []).length }
  return (Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] || ',') as string
}

export async function readTable(file: File, sheet?: string): Promise<RawTable> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.json')) {
    const json = JSON.parse(await readFileText(file)) as unknown
    let arr: unknown = json
    if (!Array.isArray(arr) && arr && typeof arr === 'object') {
      const o = arr as Record<string, unknown>
      arr = o.transactions ?? o.data ?? o.movimenti ?? Object.values(o).find(Array.isArray)
    }
    if (!Array.isArray(arr)) throw new Error('Nel JSON non ho trovato un elenco di movimenti')
    return tableFromObjects(arr.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object'))
  }
  const XLSX = await import('xlsx')
  let wb: import('xlsx').WorkBook
  if (name.endsWith('.csv') || name.endsWith('.txt') || name.endsWith('.tsv')) {
    const text = (await readFileText(file)).replace(/^﻿/, '')
    wb = XLSX.read(text, { type: 'string', raw: true, FS: detectDelimiter(text) } as import('xlsx').ParsingOptions)
  } else {
    wb = XLSX.read(await readFileBuffer(file), { type: 'array' })
  }
  const sheets = wb.SheetNames
  const chosen = sheet && sheets.includes(sheet) ? sheet : sheets[0]
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[chosen], { header: 1, raw: true, defval: '' })
  return { ...tableFromMatrix(matrix), sheets, sheet: chosen }
}

// ── Auto-riconoscimento colonne ──────────────────────────────────────────────
const GUESS: Record<FieldKey, RegExp> = {
  date: /^data\b|^date\b|giorno|valuta|booking|completed|started/i,
  amount: /import|amount|valore|totale|euro|€|dare|avere|uscit|entrat/i,
  account: /carta|conto|account|card|banca|bank|wallet/i,
  category: /categor|tipo\b|type\b|voce/i,
  note: /note|memo|commento|comment/i,
  name: /nome|descri|luogo|merchant|payee|esercente|beneficiario|causale|place|title|detail|desc/i,
}

export function guessMapping(headers: string[]): Mapping {
  const m: Mapping = {}
  const used = new Set<number>()
  for (const key of ['date', 'amount', 'account', 'category', 'note', 'name'] as FieldKey[]) {
    const i = headers.findIndex((h, idx) => !used.has(idx) && GUESS[key].test(h))
    if (i >= 0) {
      m[key] = i
      used.add(i)
    }
  }
  return m
}

// ── Parsing dei valori ───────────────────────────────────────────────────────
/** Gestisce "1.234,56 €", "-12,50", "(12.50)", "12,50-", "1,234.56". Ritorna null se non è un numero. */
export function parseAmount(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  let s = v.trim()
  if (!s) return null
  let neg = false
  if (/^\(.*\)$/.test(s)) {
    neg = true
    s = s.slice(1, -1)
  }
  if (/-\s*$/.test(s)) {
    neg = true
    s = s.replace(/-\s*$/, '')
  }
  s = s.replace(/[^\d.,+-]/g, '')
  if (s.startsWith('-')) {
    neg = !neg
    s = s.slice(1)
  }
  s = s.replace(/^\+/, '')
  if (!/\d/.test(s)) return null
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma >= 0 && lastDot >= 0) {
    // l'ultimo separatore è quello decimale
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma >= 0) {
    s = s.replace(/,/g, '.') // virgola = decimale (convenzione italiana)
    if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '')
  } else if (lastDot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '') // 1.234 → migliaia
  }
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  return neg ? -n : n
}

export function parseDateCell(v: unknown): string | null {
  if (v instanceof Date && !isNaN(+v)) return ymd(v)
  if (typeof v === 'number') return v > 20000 && v < 80000 ? excelSerialToYmd(v) : null
  if (typeof v !== 'string') return null
  const s = v.trim()
  if (!s) return null
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s)
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s)
  if (m) {
    let a = +m[1]
    let b = +m[2]
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]
    if (b > 12 && a <= 12) [a, b] = [b, a] // formato MM/DD/YYYY evidente
    if (a > 31 || b > 12) return null
    return `${y}-${pad(b)}-${pad(a)}`
  }
  if (/^\d{5}$/.test(s)) return excelSerialToYmd(+s)
  const d = new Date(s)
  return isNaN(+d) ? null : ymd(d)
}

// ── Costruzione dei movimenti ────────────────────────────────────────────────
export interface ParsedRow {
  index: number
  date?: string
  amount?: number
  name: string
  category?: string
  note?: string
  account?: string
  error?: string
}

export function parseRows(table: RawTable, map: Mapping, sign: SignMode): ParsedRow[] {
  const cell = (r: unknown[], k: FieldKey) => (map[k] === undefined ? undefined : r[map[k]!])
  const text = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim())
  return table.rows.map((r, index) => {
    const amountRaw = parseAmount(cell(r, 'amount'))
    const date = parseDateCell(cell(r, 'date'))
    const row: ParsedRow = {
      index,
      name: text(cell(r, 'name')),
      category: text(cell(r, 'category')) || undefined,
      note: text(cell(r, 'note')) || undefined,
      account: text(cell(r, 'account')) || undefined,
    }
    if (amountRaw === null) row.error = 'Importo non valido'
    else if (!date) row.error = 'Data non valida'
    else {
      row.date = date
      row.amount = sign === 'invert' ? -amountRaw : sign === 'allExpenses' ? -Math.abs(amountRaw) : amountRaw
      if (!row.name) row.name = row.category || 'Movimento'
    }
    return row
  })
}

const PALETTE = ['#f97316', '#0ea5e9', '#a855f7', '#ec4899', '#10b981', '#6366f1', '#14b8a6', '#eab308', '#06b6d4', '#ef4444']

export interface ImportSummary {
  added: number
  skipped: number
  invalid: number
  categoriesCreated: number
  accountsCreated: number
}

/** Scrive nello store i movimenti validi, creando al volo categorie e conti mancanti. */
export function commitImport(rows: ParsedRow[], opts: { defaultAccountId?: string; skipDuplicates: boolean }): ImportSummary {
  const st = actions()
  const live = <T extends { deletedAt?: number }>(xs: T[]) => xs.filter((x) => !x.deletedAt)
  const cats = new Map(live(st.categories).map((c) => [c.name.toLowerCase(), c.id]))
  const accs = new Map(live(st.accounts).map((a) => [a.name.toLowerCase(), a.id]))
  const existing = new Set(live(st.transactions).map((t) => `${t.date}|${t.amount.toFixed(2)}|${t.name.toLowerCase()}`))
  let categoriesCreated = 0
  let accountsCreated = 0
  let skipped = 0
  let invalid = 0
  const toAdd: Omit<Transaction, 'id' | 'updatedAt' | 'deletedAt'>[] = []

  const ensureCategory = (name: string, amount: number): string => {
    const key = name.toLowerCase()
    const found = cats.get(key)
    if (found) return found
    const kind: Category['kind'] = amount >= 0 ? 'income' : 'expense'
    const id = st.upsert('categories', { name, kind, color: PALETTE[(cats.size + categoriesCreated) % PALETTE.length] })
    cats.set(key, id)
    categoriesCreated++
    return id
  }
  const ensureAccount = (name: string): string => {
    const key = name.toLowerCase()
    const exact = accs.get(key)
    if (exact) return exact
    const partial = [...accs.entries()].find(([k]) => k.includes(key) || key.includes(k))
    if (partial) return partial[1]
    const id = st.upsert('accounts', { name, kind: 'bank', color: PALETTE[(accs.size + accountsCreated + 3) % PALETTE.length], openingBalance: 0 })
    accs.set(key, id)
    accountsCreated++
    return id
  }

  for (const r of rows) {
    if (r.error || r.date === undefined || r.amount === undefined) {
      invalid++
      continue
    }
    const key = `${r.date}|${r.amount.toFixed(2)}|${r.name.toLowerCase()}`
    if (opts.skipDuplicates && existing.has(key)) {
      skipped++
      continue
    }
    toAdd.push({
      date: r.date,
      amount: Math.round(r.amount * 100) / 100,
      name: r.name,
      note: r.note,
      categoryId: r.category ? ensureCategory(r.category, r.amount) : undefined,
      accountId: r.account ? ensureAccount(r.account) : opts.defaultAccountId,
    })
  }
  st.bulkUpsert('transactions', toAdd)
  return { added: toAdd.length, skipped, invalid, categoriesCreated, accountsCreated }
}

// ── Export CSV ───────────────────────────────────────────────────────────────
export function transactionsToCsv(txs: Transaction[], cats: Category[], accounts: { id: string; name: string }[]) {
  const catName = new Map(cats.map((c) => [c.id, c.name]))
  const accName = new Map(accounts.map((a) => [a.id, a.name]))
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`
  const head = ['Data', 'Importo', 'Nome', 'Categoria', 'Note', 'Conto']
  const lines = txs
    .filter((t) => !t.deletedAt)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) =>
      [t.date, String(t.amount).replace('.', ','), q(t.name), q(catName.get(t.categoryId || '') || ''), q(t.note || ''), q(accName.get(t.accountId || '') || '')].join(';'),
    )
  return '﻿' + [head.join(';'), ...lines].join('\r\n')
}
