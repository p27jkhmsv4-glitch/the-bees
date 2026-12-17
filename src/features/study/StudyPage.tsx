// Università & Studio: Pomodoro collegabile a un task, registro ore manuale, grafico mensile (timer + manuale),
// avanzamento laurea (alimenta anche la Homepage), esami, link rapidi e note dell'università.
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  BookOpenCheck, ChevronLeft, ChevronRight, Clock, GraduationCap, History, Pause, Play, Plus, RotateCcw, Settings2, SkipForward, Square, Timer, Trash2,
} from 'lucide-react'
import type { Exam, StudySession } from '@/types'
import { actions, useCol, useSettings } from '@/store/store'
import { Button, Card, EmptyState, Field, IconButton, Modal, PageHeader, Progress, Ring, Segmented, Toggle } from '@/components/ui'
import { confirmDialog } from '@/components/ui/feedback'
import { cn, fmtMinutes, fmtNum, sum } from '@/lib/utils'
import { MONTHS_SHORT, addMonths, daysInMonth, fmtDate, fmtMonthYear, monthKey, monthKeyOf, todayStr } from '@/lib/dates'
import { flattenItems } from '@/lib/notes'
import { useDegree } from '../shared'
import { BookmarksPanel, NotesPanel } from '../sections/panels'
import { mmss, usePomodoro, type Phase } from './pomodoro'

const PHASE_LABEL: Record<Phase, string> = { focus: 'Focus', short: 'Pausa breve', long: 'Pausa lunga' }

// ── Pomodoro ─────────────────────────────────────────────────────────────────
function PomodoroConfigModal({ onClose }: { onClose: () => void }) {
  const cfg = useSettings().pomodoro
  const [c, setC] = useState(cfg)
  const num = (k: 'focus' | 'short' | 'long' | 'cyclesBeforeLong', min: number, max: number) => (
    <input type="number" min={min} max={max} className="input" value={c[k]} onChange={(e) => setC({ ...c, [k]: Math.min(max, Math.max(min, Number(e.target.value) || min)) })} />
  )
  return (
    <Modal open onClose={onClose} size="sm" title="Impostazioni Pomodoro" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" onClick={() => { actions().setSettings({ pomodoro: c }); onClose() }}>Salva</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Focus (min)">{num('focus', 1, 180)}</Field>
        <Field label="Pausa breve (min)">{num('short', 1, 60)}</Field>
        <Field label="Pausa lunga (min)">{num('long', 1, 90)}</Field>
        <Field label="Cicli prima della lunga">{num('cyclesBeforeLong', 2, 10)}</Field>
      </div>
      <div className="mt-4 flex items-center justify-between rounded-xl bg-surface2 px-3 py-2.5">
        <span className="text-sm font-semibold">Avvia automaticamente la fase successiva</span>
        <Toggle checked={c.autoStart} onChange={(v) => setC({ ...c, autoStart: v })} label="Avvio automatico" />
      </div>
    </Modal>
  )
}

function PomodoroCard({ className }: { className?: string }) {
  const p = usePomodoro()
  const cfg = useSettings().pomodoro
  const notes = useCol('notes')
  const [config, setConfig] = useState(false)
  const { state } = p
  const frac = state.totalMs ? 1 - p.remainingMs / state.totalMs : 0
  const isFocus = state.phase === 'focus'
  const color = isFocus ? 'var(--accent)' : 'var(--ok)'

  // Task collegabili: voci non completate delle liste
  const options = useMemo(
    () =>
      notes
        .filter((n) => n.kind === 'list')
        .map((n) => ({ note: n, items: flattenItems(n.items).filter((f) => f.item.text.trim() && f.item.status !== 'done').map((f) => f.item) }))
        .filter((g) => g.items.length),
    [notes],
  )
  const selected = options.flatMap((g) => g.items.map((i) => ({ id: i.id, text: i.text, list: g.note.title }))).find((o) => o.text === state.taskLabel)

  const doneInCycle = state.cycle % cfg.cyclesBeforeLong

  return (
    <Card
      title="Timer Pomodoro"
      icon={Timer}
      className={className}
      action={<IconButton label="Impostazioni timer" onClick={() => setConfig(true)}><Settings2 size={17} /></IconButton>}
    >
      <div className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
        <div className="mx-auto">
          <Ring value={frac} size={232} stroke={14} color={color}>
            <div>
              <div className="text-[54px] leading-none font-extrabold tracking-tight tabular-nums">{mmss(p.remainingMs)}</div>
              <div className="mt-1.5 text-sm font-bold" style={{ color }}>{PHASE_LABEL[state.phase]}</div>
              <div className="mt-2 flex justify-center gap-1.5" aria-label={`Ciclo ${doneInCycle} di ${cfg.cyclesBeforeLong}`}>
                {Array.from({ length: cfg.cyclesBeforeLong }, (_, i) => (
                  <span key={i} className={cn('size-2 rounded-full', i < doneInCycle ? 'bg-accent' : 'bg-fg/15')} />
                ))}
              </div>
            </div>
          </Ring>
        </div>

        <div className="space-y-4">
          <Segmented
            value={state.phase}
            onChange={(ph) => p.setPhase(ph)}
            className="w-full [&>button]:flex-1"
            options={[{ value: 'focus', label: 'Focus' }, { value: 'short', label: 'Pausa' }, { value: 'long', label: 'Lunga' }]}
          />
          <div className="flex items-center justify-center gap-2.5 md:justify-start">
            <IconButton label="Azzera" onClick={p.reset} className="!size-11 border border-line"><RotateCcw size={18} /></IconButton>
            <Button variant="primary" className="!h-12 min-w-36 !rounded-2xl !text-base" onClick={state.running ? p.pause : p.start}>
              {state.running ? <><Pause size={19} /> Pausa</> : <><Play size={19} /> {p.active ? 'Riprendi' : 'Avvia'}</>}
            </Button>
            <IconButton label={isFocus ? 'Termina e salva' : 'Salta pausa'} onClick={p.finish} className="!size-11 border border-line">
              {isFocus ? <Square size={17} /> : <SkipForward size={18} />}
            </IconButton>
          </div>
          {isFocus && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Collega a un task">
                <select
                  className="input"
                  value={selected?.id || ''}
                  onChange={(e) => {
                    const o = options.flatMap((g) => g.items.map((i) => ({ id: i.id, text: i.text, list: g.note.title }))).find((x) => x.id === e.target.value)
                    p.setTask(o?.text || '', o?.list || state.subject)
                  }}
                >
                  <option value="">Nessun task</option>
                  {options.map((g) => (
                    <optgroup key={g.note.id} label={g.note.title || 'Senza titolo'}>
                      {g.items.map((i) => <option key={i.id} value={i.id}>{i.text}</option>)}
                    </optgroup>
                  ))}
                </select>
              </Field>
              <Field label="Materia / argomento">
                <input className="input" placeholder="es. Statistica" value={state.subject} onChange={(e) => p.setTask(state.taskLabel, e.target.value)} />
              </Field>
            </div>
          )}
          <p className="text-xs text-muted">
            {isFocus ? `A fine focus la sessione da ${cfg.focus} minuti viene registrata da sola. “Termina e salva” registra il tempo già svolto.` : 'Stacca un attimo: il prossimo focus parte quando vuoi.'}
          </p>
        </div>
      </div>
      {config && <PomodoroConfigModal onClose={() => setConfig(false)} />}
    </Card>
  )
}

// ── Registro manuale + ultime sessioni ───────────────────────────────────────
function ManualLogCard({ className }: { className?: string }) {
  const sessions = useCol('sessions')
  const [date, setDate] = useState(todayStr())
  const [minutes, setMinutes] = useState('60')
  const [subject, setSubject] = useState('')
  const [note, setNote] = useState('')
  const mins = Number(minutes.replace(',', '.'))
  const recent = useMemo(() => [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt).slice(0, 7), [sessions])
  const add = () => {
    if (!(mins > 0)) return
    actions().upsert('sessions', { date, minutes: Math.round(mins), source: 'manual', subject: subject.trim() || undefined, note: note.trim() || undefined })
    setNote('')
  }
  return (
    <Card title="Registro ore" icon={Clock} className={className}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add() }}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data"><input type="date" className="input" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Durata (minuti)"><input inputMode="numeric" className="input" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[30, 45, 60, 90, 120, 180].map((m) => (
            <button key={m} type="button" className={cn('chip cursor-pointer transition', Number(minutes) === m ? 'border-accent bg-accent/12 text-accent' : 'border-line bg-surface2 text-muted hover:text-fg')} onClick={() => setMinutes(String(m))}>
              {m >= 60 ? `${m / 60}h` : `${m}m`}
            </button>
          ))}
        </div>
        <Field label="Materia"><input className="input" placeholder="Facoltativo" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
        <Button type="submit" variant="primary" className="w-full" disabled={!(mins > 0)}><Plus size={15} /> Aggiungi sessione</Button>
      </form>

      <div className="mt-5">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wider text-muted uppercase"><History size={13} /> Ultime sessioni</div>
        {recent.length === 0 ? <p className="text-sm text-muted">Nessuna sessione registrata.</p> : (
          <ul className="divide-y divide-line">
            {recent.map((s: StudySession) => (
              <li key={s.id} className="group flex items-center gap-2 py-1.5">
                <span className={cn('chip', s.source === 'timer' ? 'border-accent/30 bg-accent/10 text-accent' : 'border-line bg-surface2 text-muted')}>{s.source === 'timer' ? 'Timer' : 'Manuale'}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{s.taskLabel || s.subject || 'Studio'}</div>
                  <div className="text-[11px] text-muted">{fmtDate(s.date, { day: 'numeric', month: 'short' })}</div>
                </div>
                <span className="text-sm font-bold tabular-nums">{fmtMinutes(s.minutes)}</span>
                <button type="button" aria-label="Elimina sessione" className="icon-btn !size-7 opacity-0 group-hover:opacity-100 hover:!text-danger" onClick={() => actions().remove('sessions', s.id)}><Trash2 size={13} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}

// ── Grafico ore di studio ────────────────────────────────────────────────────
function StudyChartCard({ className }: { className?: string }) {
  const sessions = useCol('sessions')
  const goal = useSettings().studyGoalHours
  const [month, setMonth] = useState(() => new Date())
  const [mode, setMode] = useState<'days' | 'months'>('days')
  const key = monthKeyOf(month)

  const days = useMemo(() => {
    const n = daysInMonth(month)
    return Array.from({ length: n }, (_, i) => {
      const d = `${key}-${String(i + 1).padStart(2, '0')}`
      const day = sessions.filter((s) => s.date === d)
      return {
        name: String(i + 1),
        Timer: +(sum(day.filter((s) => s.source === 'timer').map((s) => s.minutes)) / 60).toFixed(2),
        Manuale: +(sum(day.filter((s) => s.source === 'manual').map((s) => s.minutes)) / 60).toFixed(2),
      }
    })
  }, [sessions, month, key])

  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const d = addMonths(new Date(month.getFullYear(), month.getMonth(), 1), -(11 - i))
        const k = monthKeyOf(d)
        const ms = sessions.filter((s) => monthKey(s.date) === k)
        return {
          name: MONTHS_SHORT[d.getMonth()],
          Timer: +(sum(ms.filter((s) => s.source === 'timer').map((s) => s.minutes)) / 60).toFixed(1),
          Manuale: +(sum(ms.filter((s) => s.source === 'manual').map((s) => s.minutes)) / 60).toFixed(1),
        }
      }),
    [sessions, month],
  )

  const data = mode === 'days' ? days : months
  const totalH = sum(days.map((d) => d.Timer + d.Manuale))
  const timerH = sum(days.map((d) => d.Timer))
  const manualH = sum(days.map((d) => d.Manuale))
  const isCurrent = key === monthKeyOf(new Date())
  const elapsed = isCurrent ? new Date().getDate() : daysInMonth(month)

  return (
    <Card
      title="Ore di studio"
      icon={BookOpenCheck}
      className={className}
      action={<Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'days', label: 'Giorni' }, { value: 'months', label: '12 mesi' }]} />}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <IconButton label="Mese precedente" onClick={() => setMonth((m) => addMonths(m, -1))}><ChevronLeft size={16} /></IconButton>
          <span className="min-w-36 text-center text-sm font-bold first-letter:uppercase">{fmtMonthYear(month)}</span>
          <IconButton label="Mese successivo" onClick={() => setMonth((m) => addMonths(m, 1))}><ChevronRight size={16} /></IconButton>
        </div>
        <div className="flex gap-5 text-sm">
          <div><div className="eyebrow">Totale</div><div className="text-xl font-extrabold tabular-nums">{fmtNum(totalH)} h</div></div>
          <div><div className="eyebrow">Timer</div><div className="text-xl font-extrabold tabular-nums">{fmtNum(timerH)} h</div></div>
          <div><div className="eyebrow">Manuale</div><div className="text-xl font-extrabold tabular-nums">{fmtNum(manualH)} h</div></div>
          <div className="hidden sm:block"><div className="eyebrow">Media/giorno</div><div className="text-xl font-extrabold tabular-nums">{fmtNum(totalH / elapsed)} h</div></div>
        </div>
      </div>
      <Progress value={goal ? totalH / goal : 0} height={8} className="mb-4" />
      <ResponsiveContainer width="100%" height={230}>
        <BarChart data={data} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.07} />
          <XAxis dataKey="name" tickLine={false} axisLine={false} interval={mode === 'days' ? 1 : 0} />
          <YAxis tickLine={false} axisLine={false} tickFormatter={(v) => `${v}h`} width={40} />
          <Tooltip cursor={{ fill: 'currentColor', fillOpacity: 0.05 }} formatter={(v) => `${fmtNum(Number(v), 2)} h`} labelFormatter={(l) => (mode === 'days' ? `${l} ${fmtMonthYear(month)}` : String(l))} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          {mode === 'months' && goal > 0 && <ReferenceLine y={goal} stroke="var(--ok)" strokeDasharray="5 5" label={{ value: `Obiettivo ${goal}h`, position: 'insideTopLeft', fill: 'var(--ok)', fontSize: 11 }} />}
          <Bar dataKey="Timer" stackId="a" fill="var(--accent)" radius={[0, 0, 0, 0]} maxBarSize={26} />
          <Bar dataKey="Manuale" stackId="a" fill="var(--accent)" fillOpacity={0.4} radius={[5, 5, 0, 0]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    </Card>
  )
}

// ── Laurea ───────────────────────────────────────────────────────────────────
type ExamDraft = Omit<Exam, 'updatedAt' | 'deletedAt'>

function ExamForm({ initial, onClose }: { initial: ExamDraft; onClose: () => void }) {
  const exists = useCol('exams').some((e) => e.id === initial.id)
  const [e, setE] = useState<ExamDraft>(initial)
  const set = (p: Partial<ExamDraft>) => setE((x) => ({ ...x, ...p }))
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={exists ? 'Modifica esame' : 'Nuovo esame'}
      footer={
        <>
          {exists && <Button variant="danger" className="mr-auto" onClick={async () => { if (await confirmDialog({ message: `Eliminare "${e.name}"?`, confirmLabel: 'Elimina', danger: true })) { actions().remove('exams', e.id); onClose() } }}><Trash2 size={15} /> Elimina</Button>}
          <Button onClick={onClose}>Annulla</Button>
          <Button variant="primary" disabled={!e.name.trim() || !(e.cfu > 0)} onClick={() => { actions().upsert('exams', { ...e, name: e.name.trim(), grade: e.passed ? e.grade : undefined }); onClose() }}>Salva</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Esame"><input autoFocus className="input" value={e.name} onChange={(ev) => set({ name: ev.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="CFU"><input type="number" min={1} max={30} className="input" value={e.cfu || ''} onChange={(ev) => set({ cfu: Number(ev.target.value) })} /></Field>
          <Field label={e.passed ? 'Data superamento' : 'Data appello'}><input type="date" className="input" value={e.date || ''} onChange={(ev) => set({ date: ev.target.value || undefined })} /></Field>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-surface2 px-3 py-2.5">
          <span className="text-sm font-semibold">Superato</span>
          <Toggle checked={e.passed} onChange={(v) => set({ passed: v })} label="Superato" />
        </div>
        {e.passed && <Field label="Voto (vuoto = idoneità)"><input type="number" min={18} max={31} className="input" value={e.grade ?? ''} onChange={(ev) => set({ grade: ev.target.value ? Number(ev.target.value) : undefined })} /></Field>}
      </div>
    </Modal>
  )
}

function DegreeSettingsModal({ onClose }: { onClose: () => void }) {
  const s = useSettings()
  const [name, setName] = useState(s.degree.name)
  const [cfu, setCfu] = useState(String(s.degree.totalCfu))
  const [target, setTarget] = useState(s.degree.targetDate || '')
  const [goal, setGoal] = useState(String(s.studyGoalHours))
  return (
    <Modal open onClose={onClose} size="sm" title="Obiettivo laurea" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" onClick={() => { actions().setSettings({ degree: { name: name.trim() || 'Laurea', totalCfu: Math.max(1, Number(cfu) || 180), targetDate: target || undefined }, studyGoalHours: Math.max(1, Number(goal) || 60) }); onClose() }}>Salva</Button></>}>
      <div className="space-y-4">
        <Field label="Nome del percorso"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="CFU totali"><input type="number" className="input" value={cfu} onChange={(e) => setCfu(e.target.value)} /></Field>
          <Field label="Data obiettivo"><input type="date" className="input" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
        </div>
        <Field label="Obiettivo ore di studio al mese"><input type="number" className="input" value={goal} onChange={(e) => setGoal(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}

function DegreeCard({ className }: { className?: string }) {
  const d = useDegree()
  const exams = useCol('exams')
  const { degree } = useSettings()
  const [form, setForm] = useState<ExamDraft | null>(null)
  const [cfg, setCfg] = useState(false)
  const sorted = useMemo(() => [...exams].sort((a, b) => Number(a.passed) - Number(b.passed) || (b.date || '').localeCompare(a.date || '')), [exams])
  const planned = sum(exams.filter((e) => !e.passed).map((e) => e.cfu))
  return (
    <Card
      title="Avanzamento laurea"
      icon={GraduationCap}
      className={className}
      action={<div className="flex gap-1"><IconButton label="Impostazioni obiettivo" onClick={() => setCfg(true)}><Settings2 size={16} /></IconButton><Button size="sm" variant="primary" onClick={() => setForm({ id: crypto.randomUUID(), name: '', cfu: 6, passed: false })}><Plus size={14} /> Esame</Button></div>}
    >
      <div className="flex flex-wrap items-center gap-5">
        <Ring value={d.pct} size={132} stroke={12}>
          <div>
            <div className="text-3xl font-extrabold tabular-nums">{Math.round(d.pct * 100)}%</div>
            <div className="text-[11px] font-semibold text-muted">completato</div>
          </div>
        </Ring>
        <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          <div><div className="eyebrow">CFU acquisiti</div><div className="text-2xl font-extrabold tabular-nums">{d.earned}<span className="text-sm font-semibold text-muted"> / {d.total}</span></div></div>
          <div><div className="eyebrow">Mancanti</div><div className="text-2xl font-extrabold tabular-nums">{d.remaining}</div></div>
          <div><div className="eyebrow">Media ponderata</div><div className="text-2xl font-extrabold tabular-nums">{d.avg ? fmtNum(d.avg, 2) : '—'}</div></div>
          <div><div className="eyebrow">In programma</div><div className="text-lg font-extrabold tabular-nums">{planned} CFU</div></div>
          {degree.targetDate && <div><div className="eyebrow">Obiettivo</div><div className="text-lg font-extrabold">{fmtDate(degree.targetDate, { month: 'short', year: 'numeric' })}</div></div>}
        </div>
      </div>
      <Progress value={d.pct} height={12} className="mt-4" />

      <div className="mt-5">
        <div className="eyebrow mb-2">Esami</div>
        {sorted.length === 0 ? <EmptyState icon={GraduationCap}>Aggiungi gli esami per calcolare CFU e media.</EmptyState> : (
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {sorted.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setForm(e)} className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface2/50 px-3 py-2 text-left transition hover:bg-surface2">
                  <span className={cn('size-2.5 shrink-0 rounded-full', e.passed ? 'bg-ok' : 'bg-warn')} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{e.name}</span>
                    <span className="block text-[11px] text-muted">{e.passed ? (e.date ? `Superato · ${fmtDate(e.date, { month: 'short', year: 'numeric' })}` : 'Superato') : e.date ? `Appello ${fmtDate(e.date)}` : 'Da sostenere'}</span>
                  </span>
                  <span className="text-xs font-bold text-muted tabular-nums">{e.cfu} CFU</span>
                  {e.passed && <span className="w-8 text-right text-sm font-extrabold tabular-nums">{e.grade ?? 'id.'}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {form && <ExamForm key={form.id} initial={form} onClose={() => setForm(null)} />}
      {cfg && <DegreeSettingsModal onClose={() => setCfg(false)} />}
    </Card>
  )
}

export default function StudyPage() {
  return (
    <>
      <PageHeader title="Università & Studio" subtitle="Timer, ore di studio, esami e risorse" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        <PomodoroCard className="xl:col-span-3" />
        <ManualLogCard className="xl:col-span-1 xl:row-span-2" />
        <StudyChartCard className="xl:col-span-3" />
        <DegreeCard className="xl:col-span-4" />
        <BookmarksPanel section="universita" className="xl:col-span-2" />
        <NotesPanel section="universita" className="xl:col-span-2" />
      </div>
    </>
  )
}
