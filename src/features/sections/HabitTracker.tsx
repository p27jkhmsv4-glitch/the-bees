// Habit Tracker essenziale: spunta rapida, contatore streak (giorni o settimane) e grafico di costanza.
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Check, Flame, Pencil, Plus, Repeat2, Trash2 } from 'lucide-react'
import type { Habit } from '@/types'
import { actions, useCol } from '@/store/store'
import { Button, Card, COLOR_PRESETS, ColorPicker, EmptyState, Field, Modal, Segmented } from '@/components/ui'
import { confirmDialog } from '@/components/ui/feedback'
import { cn } from '@/lib/utils'
import { WEEKDAYS_SHORT, addDays, fmtDate, parseYmd, todayStr, ymd } from '@/lib/dates'
import { doneThisWeek, habitStreak, logDatesByHabit, weeklyConsistency } from '@/lib/habits'
import { toggleHabit } from '../notes/actions'

type Draft = Omit<Habit, 'updatedAt' | 'deletedAt'>

function HabitForm({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const exists = useCol('habits').some((h) => h.id === initial.id)
  const [h, setH] = useState<Draft>(initial)
  const set = (p: Partial<Draft>) => setH((x) => ({ ...x, ...p }))
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={exists ? 'Modifica abitudine' : 'Nuova abitudine'}
      footer={
        <>
          {exists && (
            <Button variant="danger" className="mr-auto" onClick={async () => {
              if (await confirmDialog({ message: `Eliminare "${h.name}" e il suo storico?`, confirmLabel: 'Elimina', danger: true })) {
                actions().remove('habits', h.id)
                onClose()
              }
            }}><Trash2 size={15} /> Elimina</Button>
          )}
          <Button onClick={onClose}>Annulla</Button>
          <Button variant="primary" disabled={!h.name.trim()} onClick={() => { actions().upsert('habits', { ...h, name: h.name.trim() }); onClose() }}>Salva</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Nome"><input autoFocus className="input" placeholder="es. Lettura 20 minuti" value={h.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Frequenza">
          <Segmented className="w-full [&>button]:flex-1" value={h.frequency} onChange={(f) => set({ frequency: f, target: f === 'daily' ? 7 : Math.min(h.target, 6) || 3 })} options={[{ value: 'daily', label: 'Ogni giorno' }, { value: 'weekly', label: 'Volte a settimana' }]} />
        </Field>
        {h.frequency === 'weekly' && (
          <Field label={`Obiettivo: ${h.target} volte a settimana`}>
            <input type="range" min={1} max={6} value={h.target} onChange={(e) => set({ target: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
          </Field>
        )}
        <Field label="Colore"><ColorPicker value={h.color} onChange={(c) => set({ color: c })} /></Field>
      </div>
    </Modal>
  )
}

export function HabitTracker({ className }: { className?: string }) {
  const habits = useCol('habits').filter((h) => !h.archived)
  const logs = useCol('habitLogs')
  const [form, setForm] = useState<Draft | null>(null)
  const today = todayStr()
  const by = useMemo(() => logDatesByHabit(logs), [logs])
  const week = useMemo(() => weeklyConsistency(habits, logs, 8, today), [habits, logs, today])
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => ymd(addDays(parseYmd(today), i - 6))), [today])
  const avg = week.length ? Math.round(week.reduce((a, b) => a + b.pct, 0) / week.length) : 0

  return (
    <Card
      title="Habit tracker"
      icon={Repeat2}
      className={className}
      action={<Button size="sm" variant="primary" onClick={() => setForm({ id: crypto.randomUUID(), name: '', color: COLOR_PRESETS[3], frequency: 'daily', target: 7 })}><Plus size={14} /> Abitudine</Button>}
    >
      {habits.length === 0 ? (
        <EmptyState icon={Repeat2}>Crea la tua prima abitudine giornaliera o settimanale.</EmptyState>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div>
            {/* Intestazione giorni */}
            <div className="mb-1 hidden items-center gap-2 pl-[168px] sm:flex">
              <div className="grid flex-1 grid-cols-7 gap-1 text-center text-[10px] font-bold tracking-wide text-muted uppercase">
                {days.map((d) => <span key={d}>{WEEKDAYS_SHORT[(parseYmd(d).getDay() + 6) % 7]}</span>)}
              </div>
              <span className="w-12" />
            </div>
            <ul className="space-y-2">
              {habits.map((h) => {
                const dates = by.get(h.id)
                const streak = habitStreak(h, dates, today)
                const doneToday = !!dates?.has(today)
                const wk = doneThisWeek(dates, today)
                return (
                  <li key={h.id} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-2xl border border-line bg-surface2/50 p-2.5 sm:flex-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleHabit(h.id, today)}
                      aria-label={doneToday ? `Annulla ${h.name} di oggi` : `Segna ${h.name} come fatta oggi`}
                      className={cn('grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl border-2 transition active:scale-90', doneToday ? 'border-transparent text-white' : 'border-line bg-surface hover:border-accent')}
                      style={doneToday ? { background: h.color } : undefined}
                    >
                      {doneToday && <Check size={18} strokeWidth={3} />}
                    </button>
                    <button type="button" onClick={() => setForm(h)} className="group flex w-32 min-w-0 shrink-0 cursor-pointer flex-col text-left sm:w-[118px]">
                      <span className="flex items-center gap-1 truncate text-sm font-bold">{h.name}<Pencil size={11} className="shrink-0 text-muted opacity-0 group-hover:opacity-100" /></span>
                      <span className="text-[11px] text-muted">{h.frequency === 'daily' ? 'Ogni giorno' : `${wk}/${h.target} questa sett.`}</span>
                    </button>
                    <div className="order-last grid w-full flex-1 grid-cols-7 gap-1 sm:order-none sm:w-auto">
                      {days.map((d) => {
                        const on = dates?.has(d)
                        return (
                          <button
                            key={d}
                            type="button"
                            title={fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}
                            aria-label={`${h.name} ${d}`}
                            onClick={() => toggleHabit(h.id, d)}
                            className={cn('h-6 cursor-pointer rounded-md transition hover:scale-105', !on && 'bg-fg/[0.07]', d === today && !on && 'ring-1 ring-accent/60')}
                            style={on ? { background: h.color } : undefined}
                          />
                        )
                      })}
                    </div>
                    <div className={cn('ml-auto inline-flex w-12 shrink-0 items-center justify-end gap-0.5 text-sm font-extrabold tabular-nums', streak ? 'text-warn' : 'text-muted/50')} title={`Serie: ${streak} ${h.frequency === 'daily' ? 'giorni' : 'settimane'}`}>
                      <Flame size={16} />{streak}
                    </div>
                  </li>
                )
              })}
            </ul>
            <p className="mt-2 text-xs text-muted">Clic sul quadratino di un giorno per modificarlo. La fiamma indica la serie consecutiva (giorni, o settimane per le abitudini settimanali).</p>
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <span className="eyebrow">Costanza · ultime 8 settimane</span>
              <span className="text-sm font-extrabold tabular-nums">{avg}%</span>
            </div>
            <div className="h-[190px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={week.map((w) => ({ name: fmtDate(w.start, { day: 'numeric', month: 'numeric' }), pct: w.pct }))} margin={{ top: 8, right: 0, left: -22, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.07} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} width={42} />
                  <Tooltip cursor={{ fill: 'currentColor', fillOpacity: 0.05 }} formatter={(v) => [`${v}%`, 'Completamento']} labelFormatter={(l) => `Settimana dal ${l}`} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }} />
                  <Bar dataKey="pct" radius={[6, 6, 0, 0]} maxBarSize={26}>
                    {week.map((w, i) => <Cell key={w.start} fill="var(--accent)" fillOpacity={i === week.length - 1 ? 1 : 0.55} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
      {form && <HabitForm key={form.id} initial={form} onClose={() => setForm(null)} />}
    </Card>
  )
}
