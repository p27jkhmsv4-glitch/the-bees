// Calcoli per le Finanze: saldi, budget, aggregazioni per mese/categoria/anno.
import type { Account, Category, FixedCost, Transaction } from '@/types'
import { addMonths, monthKey, monthKeyOf, parseYmd, pad } from './dates'
import { sum } from './utils'

export interface FinanceCtx {
  catById: Map<string, Category>
}

export const makeCtx = (categories: Category[]): FinanceCtx => ({
  catById: new Map(categories.map((c) => [c.id, c])),
})

/** 'transfer' = spostamenti interni (es. versamento sul salvadanaio): fuori da budget ed entrate/uscite. */
export const isTransfer = (t: Transaction, ctx: FinanceCtx) => (t.categoryId ? ctx.catById.get(t.categoryId)?.kind === 'transfer' : false)
export const isExpense = (t: Transaction, ctx: FinanceCtx) => t.amount < 0 && !isTransfer(t, ctx)
export const isIncome = (t: Transaction, ctx: FinanceCtx) => t.amount > 0 && !isTransfer(t, ctx)

export function accountBalance(acc: Account, txs: Transaction[]) {
  return acc.openingBalance + sum(txs.filter((t) => t.accountId === acc.id).map((t) => t.amount))
}

export function spentInMonth(txs: Transaction[], ctx: FinanceCtx, key: string) {
  return sum(txs.filter((t) => monthKey(t.date) === key && isExpense(t, ctx)).map((t) => -t.amount))
}

export function incomeInMonth(txs: Transaction[], ctx: FinanceCtx, key: string) {
  return sum(txs.filter((t) => monthKey(t.date) === key && isIncome(t, ctx)).map((t) => t.amount))
}

/** Ultimi `n` mesi (incluso `ref`) con entrate/uscite. */
export function lastMonths(txs: Transaction[], ctx: FinanceCtx, ref: Date, n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const d = addMonths(new Date(ref.getFullYear(), ref.getMonth(), 1), -(n - 1 - i))
    const key = monthKeyOf(d)
    return {
      key,
      date: d,
      income: incomeInMonth(txs, ctx, key),
      expense: spentInMonth(txs, ctx, key),
    }
  })
}

export function byCategory(txs: Transaction[], ctx: FinanceCtx, key: string) {
  const map = new Map<string, number>()
  for (const t of txs) {
    if (monthKey(t.date) !== key || !isExpense(t, ctx)) continue
    const id = t.categoryId || '_none'
    map.set(id, (map.get(id) || 0) + -t.amount)
  }
  return [...map.entries()]
    .map(([id, value]) => {
      const c = ctx.catById.get(id)
      return { id, name: c?.name || 'Senza categoria', color: c?.color || '#94a3b8', value }
    })
    .sort((a, b) => b.value - a.value)
}

/** Spesa cumulata giorno per giorno nel mese (per il grafico del mese corrente). */
export function cumulativeDaily(txs: Transaction[], ctx: FinanceCtx, key: string, daysTotal: number, uptoDay: number) {
  const perDay = new Array(daysTotal).fill(0) as number[]
  for (const t of txs) {
    if (monthKey(t.date) !== key || !isExpense(t, ctx)) continue
    perDay[parseYmd(t.date).getDate() - 1] += -t.amount
  }
  let acc = 0
  return perDay.map((v, i) => {
    acc += v
    return { day: i + 1, daily: v, total: i + 1 <= uptoDay ? acc : null }
  })
}

export function yearSummary(txs: Transaction[], ctx: FinanceCtx, year: number) {
  return Array.from({ length: 12 }, (_, m) => {
    const key = `${year}-${pad(m + 1)}`
    return { month: m, key, income: incomeInMonth(txs, ctx, key), expense: spentInMonth(txs, ctx, key) }
  })
}

/** Colore della barra budget: blu (ok) → arancione (vicino) → rosso (sforato). */
export function budgetTone(pct: number) {
  if (pct >= 1) return 'var(--danger)'
  if (pct >= 0.75) return 'var(--warn)'
  return 'var(--accent)'
}

/** Costo mensile equivalente dei costi fissi. */
export const monthlyEquivalent = (f: FixedCost) => (f.frequency === 'yearly' ? f.amount / 12 : f.amount)

/** Prossima data di addebito di un costo fisso (>= oggi). */
export function nextCharge(f: FixedCost, today = new Date()) {
  const y = today.getFullYear()
  const mk = (yy: number, mm: number) => new Date(yy, mm, Math.min(f.day, new Date(yy, mm + 1, 0).getDate()))
  const t0 = new Date(y, today.getMonth(), today.getDate())
  if (f.frequency === 'yearly') {
    const m = (f.month || 1) - 1
    let d = mk(y, m)
    if (d < t0) d = mk(y + 1, m)
    return d
  }
  let d = mk(y, today.getMonth())
  if (d < t0) d = mk(today.getFullYear(), today.getMonth() + 1)
  return d
}
