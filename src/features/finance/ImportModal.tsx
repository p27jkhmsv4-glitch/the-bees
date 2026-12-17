// Importazione massiva di movimenti: .json / .csv / .xlsx → anteprima → mappatura colonne → conferma.
import { useMemo, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react'
import { useCol } from '@/store/store'
import { Button, Field, Modal, Toggle } from '@/components/ui'
import { toast } from '@/components/ui/feedback'
import {
  FIELD_LABEL, type FieldKey, type Mapping, type RawTable, type SignMode, commitImport, guessMapping, parseRows, readTable,
} from '@/lib/importers'
import { cn, fmtEur } from '@/lib/utils'

const FIELDS: FieldKey[] = ['amount', 'name', 'date', 'category', 'note', 'account']
const REQUIRED: FieldKey[] = ['amount', 'date']

export function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const accounts = useCol('accounts')
  const [file, setFile] = useState<File | null>(null)
  const [table, setTable] = useState<RawTable | null>(null)
  const [map, setMap] = useState<Mapping>({})
  const [sign, setSign] = useState<SignMode>('signed')
  const [defaultAccount, setDefaultAccount] = useState('')
  const [skipDup, setSkipDup] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const reset = () => {
    setFile(null)
    setTable(null)
    setMap({})
    setError('')
    setSign('signed')
  }
  const close = () => {
    reset()
    onClose()
  }

  const load = async (f: File, sheet?: string) => {
    setBusy(true)
    setError('')
    try {
      const t = await readTable(f, sheet)
      if (!t.headers.length) throw new Error('Il file sembra vuoto')
      setFile(f)
      setTable(t)
      setMap(guessMapping(t.headers))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const rows = useMemo(() => (table ? parseRows(table, map, sign) : []), [table, map, sign])
  const valid = rows.filter((r) => !r.error).length
  const missing = REQUIRED.filter((k) => map[k] === undefined)

  const run = () => {
    const s = commitImport(rows, { defaultAccountId: defaultAccount || undefined, skipDuplicates: skipDup })
    toast(
      `Importati ${s.added} movimenti` +
        (s.skipped ? ` · ${s.skipped} duplicati saltati` : '') +
        (s.invalid ? ` · ${s.invalid} righe non valide` : '') +
        (s.categoriesCreated ? ` · ${s.categoriesCreated} nuove categorie` : '') +
        (s.accountsCreated ? ` · ${s.accountsCreated} nuovi conti` : ''),
    )
    close()
  }

  return (
    <Modal
      open={open}
      onClose={close}
      size="xl"
      title="Importa movimenti"
      footer={
        table ? (
          <>
            <Button className="mr-auto" onClick={reset}>Scegli un altro file</Button>
            <Button onClick={close}>Annulla</Button>
            <Button variant="primary" disabled={!!missing.length || valid === 0} onClick={run}>
              Importa {valid} movimenti
            </Button>
          </>
        ) : (
          <Button onClick={close}>Chiudi</Button>
        )
      }
    >
      {!table ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              const f = e.dataTransfer.files?.[0]
              if (f) void load(f)
            }}
            className={cn('flex w-full cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition', drag ? 'border-accent bg-accent/10' : 'border-line hover:border-accent/60 hover:bg-surface2')}
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-accent/12 text-accent"><Upload size={22} /></span>
            <span className="text-base font-bold">{busy ? 'Lettura in corso…' : 'Trascina qui il file o clicca per sceglierlo'}</span>
            <span className="text-sm text-muted">Formati supportati: <b>.xlsx</b>, <b>.csv</b>, <b>.json</b></span>
          </button>
          <input
            ref={input}
            type="file"
            hidden
            accept=".json,.csv,.tsv,.txt,.xlsx,.xls"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void load(f)
              e.target.value = ''
            }}
          />
          {error && <p className="flex items-center gap-2 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger"><AlertCircle size={16} />{error}</p>}
          <div className="rounded-2xl bg-surface2 p-4 text-sm text-muted">
            <p className="mb-1 font-semibold text-fg">Come funziona</p>
            Dopo la scelta del file vedrai un'anteprima e potrai associare le colonne a: <b>Importo</b>, <b>Nome/Luogo</b>, <b>Data</b> (senza ora), <b>Categoria</b>, <b>Note</b>, <b>Carta/Conto</b>. Categorie e conti non ancora presenti vengono creati automaticamente.
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface2 px-4 py-3">
            <FileSpreadsheet size={20} className="text-accent" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold">{file?.name}</div>
              <div className="text-xs text-muted">{table.rows.length} righe · {table.headers.length} colonne</div>
            </div>
            {table.sheets.length > 1 && (
              <select className="input !w-auto" value={table.sheet} onChange={(e) => file && void load(file, e.target.value)} aria-label="Foglio">
                {table.sheets.map((s) => <option key={s}>{s}</option>)}
              </select>
            )}
          </div>

          <div>
            <h4 className="mb-2 text-sm font-bold">Mappatura colonne</h4>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FIELDS.map((k) => (
                <Field key={k} label={`${FIELD_LABEL[k]}${REQUIRED.includes(k) ? ' *' : ''}`}>
                  <select
                    className={cn('input', REQUIRED.includes(k) && map[k] === undefined && '!border-danger')}
                    value={map[k] ?? ''}
                    onChange={(e) => setMap((m) => ({ ...m, [k]: e.target.value === '' ? undefined : Number(e.target.value) }))}
                  >
                    <option value="">— non importare —</option>
                    {table.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                  </select>
                </Field>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Segno degli importi">
              <select className="input" value={sign} onChange={(e) => setSign(e.target.value as SignMode)}>
                <option value="signed">Con segno (− uscite, + entrate)</option>
                <option value="invert">Inverti (+ uscite, − entrate)</option>
                <option value="allExpenses">Tutte uscite (ignora il segno)</option>
              </select>
            </Field>
            <Field label="Conto predefinito" hint="Usato se la riga non indica un conto">
              <select className="input" value={defaultAccount} onChange={(e) => setDefaultAccount(e.target.value)}>
                <option value="">Nessuno</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-surface2 px-3 py-2.5 sm:mt-5">
              <span className="text-sm font-semibold">Salta duplicati</span>
              <Toggle checked={skipDup} onChange={setSkipDup} label="Salta duplicati" />
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-sm font-bold">Anteprima</h4>
              <span className="text-xs text-muted">
                <span className="font-bold text-ok">{valid} valide</span>
                {rows.length - valid > 0 && <> · <span className="font-bold text-danger">{rows.length - valid} da scartare</span></>}
              </span>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-line">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-surface2 text-xs text-muted">
                  <tr>
                    <th className="px-3 py-2">Data</th><th className="px-3 py-2">Nome / Luogo</th><th className="px-3 py-2">Categoria</th><th className="px-3 py-2">Conto</th><th className="px-3 py-2 text-right">Importo</th><th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.slice(0, 8).map((r) => (
                    <tr key={r.index} className={r.error ? 'bg-danger/5' : ''}>
                      <td className="px-3 py-2 tabular-nums">{r.date || '—'}</td>
                      <td className="max-w-[220px] truncate px-3 py-2 font-medium">{r.name || '—'}</td>
                      <td className="px-3 py-2 text-muted">{r.category || '—'}</td>
                      <td className="px-3 py-2 text-muted">{r.account || '—'}</td>
                      <td className={cn('px-3 py-2 text-right font-bold tabular-nums', (r.amount ?? 0) < 0 ? '' : 'text-ok')}>{r.amount !== undefined ? fmtEur(r.amount) : '—'}</td>
                      <td className="px-2">{r.error ? <span title={r.error}><AlertCircle size={15} className="text-danger" /></span> : <CheckCircle2 size={15} className="text-ok" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 8 && <p className="mt-1.5 text-xs text-muted">… e altre {rows.length - 8} righe.</p>}
            {!!missing.length && <p className="mt-2 text-sm font-semibold text-danger">Associa almeno: {missing.map((k) => FIELD_LABEL[k]).join(', ')}.</p>}
          </div>
        </div>
      )}
    </Modal>
  )
}
