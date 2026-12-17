// Calendario unificato in stile Bento: eventi locali + scadenze di Liste & Note + viaggi + eventi esterni (ICS / Google).
// Viste: Mese, Settimana, Giorno, Agenda.
import { useMemo, useState } from 'react'
import {
  CalendarDays, CalendarRange, ChevronLeft, ChevronRight, ListTodo, MapPin, Plane, Plus, Rows3, Sun, Trash2, ExternalLink, Clock,
} from 'lucide-react'
import type { CalEvent, Recurrence } from '@/types'
import { actions, useCol, useStore } from '@/store/store'
import { useUi } from '@/store/ui'
import { navigate } from '@/lib/router'
import { Button, COLOR_PRESETS, ColorPicker, Field, IconButton, Modal, PageHeader, Segmented, Toggle } from '@/components/ui'
import { confirmDialog } from '@/components/ui/feedback'
import {
  WEEKDAYS_SHORT, addDays, addDaysStr, addMonths, endOfMonth, endOfWeek, fmtDate, fmtMonthYear, parseYmd, startOfMonth, startOfWeek, todayStr, ymd,
} from '@/lib/dates'
import { type CalEntry, buildEntries, entriesOn, entryTime } from '@/lib/calendar'
import { RECURRENCE_LABEL } from '@/lib/recurrence'
import { cn } from '@/lib/utils'
import { StatusPill, PriorityBadge } from '../notes/parts'
import { setStatus } from '../notes/actions'
import { STATUS_ORDER, flattenItems } from '@/lib/notes'

type View = 'month' | 'week' | 'day' | 'agenda'
type Layer = 'event' | 'task' | 'trip' | 'external'

const LAYERS: { key: Layer; label: string; icon: typeof CalendarDays }[] = [
  { key: 'event', label: 'Eventi', icon: CalendarDays },
  { key: 'task', label: 'Scadenze', icon: ListTodo },
  { key: 'trip', label: 'Viaggi', icon: Plane },
  { key: 'external', label: 'Esterni', icon: ExternalLink },
]

const soft = (c: string) => `color-mix(in srgb, ${c} 16%, transparent)`

function EntryPill({ e, onClick, compact }: { e: CalEntry; onClick: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={(ev) => {
        ev.stopPropagation()
        onClick()
      }}
      title={`${e.title}${e.startTime ? ` · ${e.startTime}` : ''}`}
      className={cn(
        'block w-full cursor-pointer truncate rounded-md border-l-[3px] px-1.5 text-left text-[11px] leading-5 font-semibold transition hover:brightness-95',
        e.done && 'line-through opacity-50',
      )}
      style={{ borderLeftColor: e.color, background: soft(e.color) }}
    >
      {!compact && e.startTime && <span className="mr-1 font-bold tabular-nums opacity-70">{e.startTime}</span>}
      {e.title}
    </button>
  )
}

function EntryRow({ e, onClick }: { e: CalEntry; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface2/50 px-3 py-2 text-left transition hover:bg-surface2', e.done && 'opacity-55')}
    >
      <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: e.color }} />
      <div className="min-w-0 flex-1">
        <div className={cn('truncate text-sm font-semibold', e.done && 'line-through')}>{e.title}</div>
        <div className="truncate text-xs text-muted">
          {entryTime(e)}
          {e.kind === 'task' && e.sub ? ` · ${e.sub}` : ''}
          {e.location ? ` · ${e.location}` : ''}
        </div>
      </div>
      {e.kind === 'task' && <ListTodo size={15} className="shrink-0 text-muted" />}
      {e.kind === 'trip' && <Plane size={15} className="shrink-0 text-muted" />}
      {e.kind === 'external' && <ExternalLink size={14} className="shrink-0 text-muted" />}
    </button>
  )
}

// ── Form evento ──────────────────────────────────────────────────────────────
type EventDraft = Omit<CalEvent, 'updatedAt' | 'deletedAt'>

function EventForm({ initial, onClose }: { initial: EventDraft; onClose: () => void }) {
  const [e, setE] = useState<EventDraft>(initial)
  const exists = useCol('events').some((x) => x.id === initial.id)
  const set = (p: Partial<EventDraft>) => setE((x) => ({ ...x, ...p }))
  const valid = e.title.trim() && e.date
  return (
    <Modal
      open
      onClose={onClose}
      title={exists ? 'Modifica evento' : 'Nuovo evento'}
      footer={
        <>
          {exists && (
            <Button
              variant="danger"
              className="mr-auto"
              onClick={async () => {
                if (await confirmDialog({ message: `Eliminare "${e.title}"?`, confirmLabel: 'Elimina', danger: true })) {
                  actions().remove('events', e.id)
                  onClose()
                }
              }}
            >
              <Trash2 size={15} /> Elimina
            </Button>
          )}
          <Button onClick={onClose}>Annulla</Button>
          <Button
            variant="primary"
            disabled={!valid}
            onClick={() => {
              actions().upsert('events', { ...e, title: e.title.trim(), endDate: e.endDate && e.endDate > e.date ? e.endDate : undefined })
              onClose()
            }}
          >
            Salva
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <input
          autoFocus
          className="w-full bg-transparent text-xl font-extrabold tracking-tight outline-none placeholder:text-muted/50"
          placeholder="Titolo dell'evento"
          value={e.title}
          onChange={(ev) => set({ title: ev.target.value })}
        />
        <div className="flex items-center justify-between rounded-xl bg-surface2 px-3 py-2.5">
          <span className="text-sm font-semibold">Tutto il giorno</span>
          <Toggle checked={e.allDay} onChange={(v) => set({ allDay: v, startTime: v ? undefined : e.startTime || '09:00', endTime: v ? undefined : e.endTime || '10:00' })} label="Tutto il giorno" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data"><input type="date" className="input" value={e.date} onChange={(ev) => set({ date: ev.target.value })} /></Field>
          <Field label="Fine (se più giorni)"><input type="date" className="input" min={e.date} value={e.endDate || ''} onChange={(ev) => set({ endDate: ev.target.value || undefined })} /></Field>
          {!e.allDay && (
            <>
              <Field label="Inizio"><input type="time" className="input" value={e.startTime || ''} onChange={(ev) => set({ startTime: ev.target.value })} /></Field>
              <Field label="Fine"><input type="time" className="input" value={e.endTime || ''} onChange={(ev) => set({ endTime: ev.target.value })} /></Field>
            </>
          )}
        </div>
        <Field label="Luogo"><input className="input" value={e.location || ''} onChange={(ev) => set({ location: ev.target.value })} placeholder="Facoltativo" /></Field>
        <Field label="Note"><textarea className="input min-h-20" value={e.notes || ''} onChange={(ev) => set({ notes: ev.target.value })} placeholder="Facoltativo" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Ripeti">
            <select className="input" value={e.recurrence || 'none'} onChange={(ev) => set({ recurrence: ev.target.value as Recurrence })}>
              {(Object.keys(RECURRENCE_LABEL) as Recurrence[]).map((r) => <option key={r} value={r}>{RECURRENCE_LABEL[r]}</option>)}
            </select>
          </Field>
          <Field label="Colore"><ColorPicker value={e.color || COLOR_PRESETS[0]} onChange={(c) => set({ color: c })} /></Field>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-surface2 px-3 py-2.5">
          <div>
            <div className="text-sm font-semibold">Mostra nei countdown</div>
            <div className="text-xs text-muted">Compare nel widget della Homepage.</div>
          </div>
          <Toggle checked={!!e.countdown} onChange={(v) => set({ countdown: v })} label="Countdown" />
        </div>
      </div>
    </Modal>
  )
}

// ── Dettaglio di una voce ────────────────────────────────────────────────────
function EntryDetail({ e, onClose, onEdit }: { e: CalEntry; onClose: () => void; onEdit: (id: string) => void }) {
  const setOpenNote = useUi((s) => s.setOpenNote)
  const notes = useCol('notes')
  const item = e.noteId && e.itemId ? notes.find((n) => n.id === e.noteId) : undefined
  const live = item ? flattenItems(item.items).find((f) => f.item.id === e.itemId)?.item : undefined
  return (
    <Modal open onClose={onClose} title={e.kind === 'task' ? 'Scadenza' : e.kind === 'trip' ? 'Viaggio' : e.kind === 'external' ? 'Evento esterno' : 'Evento'}
      footer={
        <>
          {e.kind === 'event' && e.eventId && <Button onClick={() => onEdit(e.eventId!)}>Modifica</Button>}
          {e.kind === 'task' && e.noteId && (
            <Button variant="primary" onClick={() => { setOpenNote(e.noteId!); navigate('/liste'); onClose() }}>Apri in Liste & Note</Button>
          )}
          {e.kind === 'trip' && <Button variant="primary" onClick={() => { navigate('/viaggi'); onClose() }}>Vai ai Viaggi</Button>}
          <Button onClick={onClose}>Chiudi</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start gap-3">
          <span className="mt-1 h-10 w-1.5 shrink-0 rounded-full" style={{ background: e.color }} />
          <div className="min-w-0">
            <h4 className="text-lg font-extrabold break-words">{e.title}</h4>
            <p className="text-sm text-muted">
              {fmtDate(e.date, { weekday: 'long', day: 'numeric', month: 'long' })}
              {e.endDate && ` → ${fmtDate(e.endDate, { day: 'numeric', month: 'long' })}`}
            </p>
          </div>
        </div>
        {!e.allDay && <p className="flex items-center gap-2 text-sm"><Clock size={15} className="text-muted" />{entryTime(e)}</p>}
        {e.location && <p className="flex items-center gap-2 text-sm"><MapPin size={15} className="text-muted" />{e.location}</p>}
        {e.sub && e.kind === 'task' && <p className="text-sm text-muted">Da: <b className="text-fg">{e.sub}</b></p>}
        {e.priority && <PriorityBadge priority={e.priority} />}
        {live && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="label !mb-0">Stato</span>
            {STATUS_ORDER.map((s) => (
              <button key={s} type="button" className="cursor-pointer" onClick={() => setStatus(e.noteId!, live.id, s)}>
                <span className={cn(live.status !== s && 'opacity-40')}><StatusPill status={s} /></span>
              </button>
            ))}
          </div>
        )}
        {e.notes && <p className="rounded-xl bg-surface2 p-3 text-sm whitespace-pre-wrap">{e.notes}</p>}
        {e.source && <p className="text-xs text-muted">Importato da {e.source === 'google' ? 'Google Calendar' : 'calendario .ics'} (sola lettura).</p>}
      </div>
    </Modal>
  )
}

// ── Pagina ───────────────────────────────────────────────────────────────────
export default function CalendarPage() {
  const events = useCol('events')
  const notes = useCol('notes')
  const trips = useCol('trips')
  const external = useStore((s) => s.external)
  const today = todayStr()

  const [view, setView] = useState<View>('month')
  const [cursor, setCursor] = useState(() => new Date())
  const [selected, setSelected] = useState(today)
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ event: true, task: true, trip: true, external: true })
  const [detail, setDetail] = useState<CalEntry | null>(null)
  const [form, setForm] = useState<EventDraft | null>(null)

  const range = useMemo(() => {
    if (view === 'month') return { from: ymd(startOfWeek(startOfMonth(cursor))), to: ymd(endOfWeek(endOfMonth(cursor))) }
    if (view === 'week') return { from: ymd(startOfWeek(cursor)), to: ymd(endOfWeek(cursor)) }
    if (view === 'day') return { from: ymd(cursor), to: ymd(cursor) }
    return { from: addDaysStr(today, -45), to: addDaysStr(today, 90) }
  }, [view, cursor, today])

  const all = useMemo(
    () => buildEntries({ events, notes, trips, external }, range.from, range.to).filter((e) => layers[e.kind]),
    [events, notes, trips, external, range, layers],
  )

  const newEvent = (date: string): EventDraft => ({ id: crypto.randomUUID(), title: '', date, allDay: false, startTime: '09:00', endTime: '10:00', color: COLOR_PRESETS[1] })

  const shift = (dir: 1 | -1) => {
    if (view === 'month') setCursor((c) => addMonths(c, dir))
    else if (view === 'week') setCursor((c) => addDays(c, 7 * dir))
    else if (view === 'day') setCursor((c) => addDays(c, dir))
  }

  const label =
    view === 'month' ? fmtMonthYear(cursor)
    : view === 'week' ? `${fmtDate(range.from, { day: 'numeric', month: 'short' })} – ${fmtDate(range.to, { day: 'numeric', month: 'short', year: 'numeric' })}`
    : view === 'day' ? fmtDate(ymd(cursor), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : 'Prossimi impegni'

  const open = (e: CalEntry) => setDetail(e)
  const editEvent = (id: string) => {
    const ev = events.find((x) => x.id === id)
    if (ev) {
      setDetail(null)
      setForm(ev)
    }
  }

  // ── Viste ──
  const monthView = () => {
    const days: Date[] = []
    for (let d = parseYmd(range.from); ymd(d) <= range.to; d = addDays(d, 1)) days.push(d)
    return (
      <div className="card overflow-hidden">
        <div className="grid grid-cols-7 border-b border-line bg-surface2/60">
          {WEEKDAYS_SHORT.map((d) => <div key={d} className="px-2 py-2 text-center text-[11px] font-bold tracking-wide text-muted uppercase">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d, i) => {
            const s = ymd(d)
            const list = entriesOn(all, s)
            const inMonth = d.getMonth() === cursor.getMonth()
            const isToday = s === today
            return (
              <div
                key={s}
                role="button"
                tabIndex={0}
                onClick={() => { setSelected(s); }}
                onDoubleClick={() => setForm(newEvent(s))}
                onKeyDown={(ev) => ev.key === 'Enter' && setSelected(s)}
                aria-label={fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long' }) + (list.length ? `, ${list.length} impegni` : '')}
                className={cn(
                  'min-h-[74px] cursor-pointer border-b border-r border-line p-1 text-left transition sm:min-h-[112px] sm:p-1.5',
                  (i + 1) % 7 === 0 && 'border-r-0',
                  !inMonth && 'bg-surface2/40',
                  selected === s && 'bg-accent/8 ring-2 ring-inset ring-accent/50',
                )}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className={cn('grid size-6 place-items-center rounded-full text-xs font-bold tabular-nums', isToday ? 'bg-accent text-onaccent' : inMonth ? '' : 'text-muted/60')}>{d.getDate()}</span>
                </div>
                {/* Desktop: etichette · Mobile: puntini */}
                <div className="hidden space-y-0.5 sm:block">
                  {list.slice(0, 3).map((e) => <EntryPill key={e.key} e={e} onClick={() => open(e)} />)}
                  {list.length > 3 && <div className="px-1.5 text-[11px] font-semibold text-muted">+{list.length - 3} altri</div>}
                </div>
                <div className="flex flex-wrap gap-0.5 sm:hidden">
                  {list.slice(0, 5).map((e) => <span key={e.key} className="size-1.5 rounded-full" style={{ background: e.color }} />)}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  const dayPanel = (s: string) => {
    const list = entriesOn(all, s)
    return (
      <div className="card p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <div className="eyebrow">{s === today ? 'Oggi' : 'Giorno selezionato'}</div>
            <div className="text-base font-extrabold first-letter:uppercase">{fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          </div>
          <Button size="sm" onClick={() => setForm(newEvent(s))}><Plus size={14} /> Evento</Button>
        </div>
        {list.length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted">Niente in programma.</p> : (
          <div className="space-y-2">{list.map((e) => <EntryRow key={e.key} e={e} onClick={() => open(e)} />)}</div>
        )}
      </div>
    )
  }

  const weekView = () => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(parseYmd(range.from), i))
    return (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
        {days.map((d) => {
          const s = ymd(d)
          const list = entriesOn(all, s)
          return (
            <div key={s} className={cn('card flex min-h-40 flex-col p-3', s === today && 'ring-2 ring-accent/60')}>
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-xs font-bold tracking-wide text-muted uppercase">{WEEKDAYS_SHORT[(d.getDay() + 6) % 7]}</span>
                <span className={cn('grid size-7 place-items-center rounded-full text-sm font-extrabold tabular-nums', s === today && 'bg-accent text-onaccent')}>{d.getDate()}</span>
              </div>
              <div className="flex-1 space-y-1">
                {list.map((e) => <EntryPill key={e.key} e={e} onClick={() => open(e)} />)}
              </div>
              <button type="button" className="mt-2 cursor-pointer text-left text-[11px] font-semibold text-muted hover:text-accent" onClick={() => setForm(newEvent(s))}>+ Aggiungi</button>
            </div>
          )
        })}
      </div>
    )
  }

  const dayView = () => {
    const s = ymd(cursor)
    const list = entriesOn(all, s)
    const allDay = list.filter((e) => e.allDay)
    const timed = list.filter((e) => !e.allDay)
    const hours = Array.from({ length: 24 }, (_, h) => h).filter((h) => (h >= 7 && h <= 22) || timed.some((e) => parseInt(e.startTime || '0', 10) === h))
    return (
      <div className="card p-4 sm:p-5">
        {allDay.length > 0 && (
          <div className="mb-4 space-y-2">
            <div className="eyebrow">Tutto il giorno · scadenze</div>
            {allDay.map((e) => <EntryRow key={e.key} e={e} onClick={() => open(e)} />)}
          </div>
        )}
        <div className="divide-y divide-line">
          {hours.map((h) => {
            const here = timed.filter((e) => parseInt(e.startTime || '0', 10) === h)
            return (
              <div key={h} className="flex gap-3 py-2">
                <div className="w-12 shrink-0 pt-1 text-xs font-bold text-muted tabular-nums">{String(h).padStart(2, '0')}:00</div>
                <div className="min-h-8 flex-1 space-y-1.5">
                  {here.map((e) => <EntryRow key={e.key} e={e} onClick={() => open(e)} />)}
                </div>
              </div>
            )
          })}
        </div>
        {list.length === 0 && <p className="mt-2 text-center text-sm text-muted">Giornata libera.</p>}
      </div>
    )
  }

  const agendaView = () => {
    const overdue = all.filter((e) => e.kind === 'task' && !e.done && e.date < today)
    const upcoming = all.filter((e) => e.date >= today || (e.endDate && e.endDate >= today))
    const groups = new Map<string, CalEntry[]>()
    for (const e of upcoming.sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''))) {
      const k = e.date < today ? today : e.date
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k)!.push(e)
    }
    const days = [...groups.entries()].slice(0, 40)
    return (
      <div className="space-y-4">
        {overdue.length > 0 && (
          <div className="card border-danger/30 p-4">
            <div className="mb-2 text-sm font-bold text-danger">Scadute ({overdue.length})</div>
            <div className="space-y-2">{overdue.map((e) => <EntryRow key={e.key} e={e} onClick={() => open(e)} />)}</div>
          </div>
        )}
        {days.length === 0 && <p className="card p-8 text-center text-sm text-muted">Nessun impegno in arrivo.</p>}
        {days.map(([day, list]) => (
          <div key={day} className="grid gap-3 sm:grid-cols-[110px_1fr]">
            <div className="sm:pt-2">
              <div className={cn('text-sm font-extrabold first-letter:uppercase', day === today && 'text-accent')}>{day === today ? 'Oggi' : fmtDate(day, { weekday: 'long' })}</div>
              <div className="text-xs text-muted">{fmtDate(day, { day: 'numeric', month: 'long' })}</div>
            </div>
            <div className="card space-y-2 p-3">{list.map((e) => <EntryRow key={e.key} e={e} onClick={() => open(e)} />)}</div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Calendario"
        subtitle={external.length ? `${external.length} eventi importati` : 'Eventi, scadenze delle liste e viaggi in un unico posto'}
        actions={<Button size="sm" variant="primary" onClick={() => setForm(newEvent(view === 'day' ? ymd(cursor) : selected))}><Plus size={15} /> Nuovo evento</Button>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {view !== 'agenda' && (
          <div className="flex items-center gap-1">
            <IconButton label="Precedente" onClick={() => shift(-1)} className="border border-line bg-surface"><ChevronLeft size={17} /></IconButton>
            <IconButton label="Successivo" onClick={() => shift(1)} className="border border-line bg-surface"><ChevronRight size={17} /></IconButton>
            <Button size="sm" onClick={() => { setCursor(new Date()); setSelected(today) }}>Oggi</Button>
          </div>
        )}
        <h2 className="min-w-0 flex-1 text-lg font-extrabold tracking-tight first-letter:uppercase sm:text-xl">{label}</h2>
        <Segmented
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: 'month', label: 'Mese', icon: CalendarDays },
            { value: 'week', label: 'Settimana', icon: CalendarRange },
            { value: 'day', label: 'Giorno', icon: Sun },
            { value: 'agenda', label: 'Agenda', icon: Rows3 },
          ]}
        />
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {LAYERS.map((l) => (
          <button
            key={l.key}
            type="button"
            onClick={() => setLayers((x) => ({ ...x, [l.key]: !x[l.key] }))}
            className={cn('chip cursor-pointer transition', layers[l.key] ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line bg-surface text-muted line-through')}
          >
            <l.icon size={12} /> {l.label}
          </button>
        ))}
      </div>

      {view === 'month' && (
        <div className="grid items-start gap-4 xl:grid-cols-[1fr_340px]">
          {monthView()}
          {dayPanel(selected)}
        </div>
      )}
      {view === 'week' && weekView()}
      {view === 'day' && dayView()}
      {view === 'agenda' && agendaView()}

      {detail && <EntryDetail e={detail} onClose={() => setDetail(null)} onEdit={editEvent} />}
      {form && <EventForm key={form.id} initial={form} onClose={() => setForm(null)} />}
    </>
  )
}
