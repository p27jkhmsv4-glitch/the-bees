// Form modali delle Finanze: movimento, costo fisso, salvadanaio, versamento.
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { FixedCost, SavingsGoal, Transaction } from '@/types'
import { actions, useCol } from '@/store/store'
import { Button, COLOR_PRESETS, ColorPicker, Field, Modal, Segmented, Toggle } from '@/components/ui'
import { confirmDialog } from '@/components/ui/feedback'
import { parseAmount } from '@/lib/importers'
import { todayStr } from '@/lib/dates'

// ── Movimento ────────────────────────────────────────────────────────────────
export type TxDraft = Omit<Transaction, 'updatedAt' | 'deletedAt'>

export function TransactionForm({ initial, onClose }: { initial: TxDraft; onClose: () => void }) {
  const accounts = useCol('accounts')
  const categories = useCol('categories')
  const exists = useCol('transactions').some((t) => t.id === initial.id)
  const [name, setName] = useState(initial.name)
  const [kind, setKind] = useState<'out' | 'in'>(initial.amount > 0 ? 'in' : 'out')
  const [amount, setAmount] = useState(initial.amount ? String(Math.abs(initial.amount)).replace('.', ',') : '')
  const [date, setDate] = useState(initial.date)
  const [categoryId, setCategoryId] = useState(initial.categoryId || '')
  const [accountId, setAccountId] = useState(initial.accountId || '')
  const [note, setNote] = useState(initial.note || '')
  const parsed = parseAmount(amount)
  const valid = name.trim() && parsed !== null && parsed !== 0 && date

  const save = () => {
    const abs = Math.abs(parsed!)
    actions().upsert('transactions', {
      id: initial.id, name: name.trim(), date, amount: kind === 'out' ? -abs : abs,
      categoryId: categoryId || undefined, accountId: accountId || undefined, note: note.trim() || undefined,
    })
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={exists ? 'Modifica movimento' : 'Nuovo movimento'}
      footer={
        <>
          {exists && (
            <Button
              variant="danger"
              className="mr-auto"
              onClick={async () => {
                if (await confirmDialog({ message: 'Eliminare questo movimento?', confirmLabel: 'Elimina', danger: true })) {
                  actions().remove('transactions', initial.id)
                  onClose()
                }
              }}
            >
              <Trash2 size={15} /> Elimina
            </Button>
          )}
          <Button onClick={onClose}>Annulla</Button>
          <Button variant="primary" disabled={!valid} onClick={save}>Salva</Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) save() }}>
        <Segmented
          className="w-full [&>button]:flex-1"
          value={kind}
          onChange={setKind}
          options={[{ value: 'out', label: 'Uscita' }, { value: 'in', label: 'Entrata' }]}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Importo (€)">
            <input autoFocus inputMode="decimal" className="input text-lg font-bold" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Data"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        <Field label="Nome / Luogo"><input className="input" placeholder="es. Esselunga" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoria">
            <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Senza categoria</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Carta / Conto">
            <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">—</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Note"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Facoltativo" /></Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}

// ── Costo fisso ──────────────────────────────────────────────────────────────
export type FixedDraft = Omit<FixedCost, 'updatedAt' | 'deletedAt'>

export function FixedCostForm({ initial, onClose }: { initial: FixedDraft; onClose: () => void }) {
  const accounts = useCol('accounts')
  const categories = useCol('categories')
  const exists = useCol('fixedCosts').some((f) => f.id === initial.id)
  const [f, setF] = useState<FixedDraft>(initial)
  const [amount, setAmount] = useState(initial.amount ? String(initial.amount).replace('.', ',') : '')
  const set = (p: Partial<FixedDraft>) => setF((x) => ({ ...x, ...p }))
  const parsed = parseAmount(amount)
  const valid = f.name.trim() && parsed !== null && parsed > 0
  return (
    <Modal
      open
      onClose={onClose}
      title={exists ? 'Modifica costo fisso' : 'Nuovo costo fisso'}
      footer={
        <>
          {exists && (
            <Button variant="danger" className="mr-auto" onClick={async () => {
              if (await confirmDialog({ message: `Eliminare "${f.name}"?`, confirmLabel: 'Elimina', danger: true })) {
                actions().remove('fixedCosts', f.id)
                onClose()
              }
            }}><Trash2 size={15} /> Elimina</Button>
          )}
          <Button onClick={onClose}>Annulla</Button>
          <Button variant="primary" disabled={!valid} onClick={() => { actions().upsert('fixedCosts', { ...f, name: f.name.trim(), amount: parsed! }); onClose() }}>Salva</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Nome"><input autoFocus className="input" placeholder="Affitto, Netflix, palestra…" value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Importo (€)"><input inputMode="decimal" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Frequenza">
            <select className="input" value={f.frequency} onChange={(e) => set({ frequency: e.target.value as FixedCost['frequency'] })}>
              <option value="monthly">Mensile</option>
              <option value="yearly">Annuale</option>
            </select>
          </Field>
          <Field label="Giorno di addebito"><input type="number" min={1} max={28} className="input" value={f.day} onChange={(e) => set({ day: Math.min(28, Math.max(1, Number(e.target.value) || 1)) })} /></Field>
          {f.frequency === 'yearly' && (
            <Field label="Mese">
              <select className="input" value={f.month || 1} onChange={(e) => set({ month: Number(e.target.value) })}>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{new Intl.DateTimeFormat('it-IT', { month: 'long' }).format(new Date(2000, i, 1))}</option>)}
              </select>
            </Field>
          )}
          <Field label="Conto">
            <select className="input" value={f.accountId || ''} onChange={(e) => set({ accountId: e.target.value || undefined })}>
              <option value="">—</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label="Categoria">
            <select className="input" value={f.categoryId || ''} onChange={(e) => set({ categoryId: e.target.value || undefined })}>
              <option value="">—</option>
              {categories.filter((c) => c.kind !== 'income').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-surface2 px-3 py-2.5">
          <span className="text-sm font-semibold">Attivo</span>
          <Toggle checked={f.active} onChange={(v) => set({ active: v })} label="Attivo" />
        </div>
      </div>
    </Modal>
  )
}

// ── Salvadanaio ──────────────────────────────────────────────────────────────
export type SavingsDraft = Omit<SavingsGoal, 'updatedAt' | 'deletedAt'>

export function SavingsForm({ initial, onClose }: { initial: SavingsDraft; onClose: () => void }) {
  const exists = useCol('savings').some((s) => s.id === initial.id)
  const [s, setS] = useState<SavingsDraft>(initial)
  const [target, setTarget] = useState(initial.target ? String(initial.target) : '')
  const [saved, setSaved] = useState(String(initial.saved || 0))
  const set = (p: Partial<SavingsDraft>) => setS((x) => ({ ...x, ...p }))
  const t = parseAmount(target)
  const sv = parseAmount(saved) ?? 0
  const valid = s.name.trim() && t !== null && t > 0
  return (
    <Modal
      open
      onClose={onClose}
      title={exists ? 'Modifica salvadanaio' : 'Nuovo salvadanaio'}
      footer={
        <>
          {exists && (
            <Button variant="danger" className="mr-auto" onClick={async () => {
              if (await confirmDialog({ message: `Eliminare "${s.name}"?`, confirmLabel: 'Elimina', danger: true })) {
                actions().remove('savings', s.id)
                onClose()
              }
            }}><Trash2 size={15} /> Elimina</Button>
          )}
          <Button onClick={onClose}>Annulla</Button>
          <Button variant="primary" disabled={!valid} onClick={() => { actions().upsert('savings', { ...s, name: s.name.trim(), target: t!, saved: sv }); onClose() }}>Salva</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Nome"><input autoFocus className="input" placeholder="Viaggio, laptop, fondo di emergenza…" value={s.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Segmented value={s.kind} onChange={(k) => set({ kind: k })} options={[{ value: 'goal', label: 'Obiettivo' }, { value: 'emergency', label: 'Fondo di emergenza' }]} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Obiettivo (€)"><input inputMode="decimal" className="input" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
          <Field label="Già messi da parte (€)"><input inputMode="decimal" className="input" value={saved} onChange={(e) => setSaved(e.target.value)} /></Field>
        </div>
        <Field label="Scadenza (facoltativa)"><input type="date" className="input" value={s.deadline || ''} onChange={(e) => set({ deadline: e.target.value || undefined })} /></Field>
        <Field label="Colore"><ColorPicker value={s.color || COLOR_PRESETS[3]} onChange={(c) => set({ color: c })} /></Field>
      </div>
    </Modal>
  )
}

/** Versamento / prelievo rapido su un salvadanaio. */
export function DepositModal({ goal, onClose }: { goal: SavingsGoal; onClose: () => void }) {
  const [v, setV] = useState('')
  const [mode, setMode] = useState<'in' | 'out'>('in')
  const n = parseAmount(v)
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={goal.name}
      footer={
        <>
          <Button onClick={onClose}>Annulla</Button>
          <Button
            variant="primary"
            disabled={!n || n <= 0}
            onClick={() => {
              const delta = mode === 'in' ? n! : -n!
              actions().patch('savings', goal.id, { saved: Math.max(0, goal.saved + delta) })
              onClose()
            }}
          >
            Conferma
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented className="w-full [&>button]:flex-1" value={mode} onChange={setMode} options={[{ value: 'in', label: 'Versa' }, { value: 'out', label: 'Preleva' }]} />
        <Field label="Importo (€)"><input autoFocus inputMode="decimal" className="input text-lg font-bold" placeholder="0,00" value={v} onChange={(e) => setV(e.target.value)} /></Field>
        <p className="text-xs text-muted">Attuale: {goal.saved.toLocaleString('it-IT')} € su {goal.target.toLocaleString('it-IT')} €.</p>
      </div>
    </Modal>
  )
}

export const newTx = (): TxDraft => ({ id: crypto.randomUUID(), date: todayStr(), amount: 0, name: '' })
export const newFixed = (): FixedDraft => ({ id: crypto.randomUUID(), name: '', amount: 0, day: 1, frequency: 'monthly', active: true })
export const newSavings = (): SavingsDraft => ({ id: crypto.randomUUID(), name: '', kind: 'goal', target: 0, saved: 0, color: COLOR_PRESETS[3] })
