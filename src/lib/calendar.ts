// Aggregatore del calendario: unisce eventi locali, scadenze delle Liste & Note, viaggi ed eventi esterni (ICS/Google).
// Le scadenze assegnate alle voci/note compaiono automaticamente (anche le ricorrenze vengono espanse).
import type { CalEvent, Note, Priority, Trip } from '@/types'
import { COUNTRY_BY_CODE, flag } from './countries'
import { addDaysStr, diffDays } from './dates'
import { flattenItems } from './notes'
import { occurrencesBetween } from './recurrence'

export type EntryKind = 'event' | 'task' | 'trip' | 'external'

export interface CalEntry {
  key: string
  kind: EntryKind
  title: string
  date: string
  endDate?: string
  startTime?: string
  endTime?: string
  allDay: boolean
  color: string
  done?: boolean
  location?: string
  notes?: string
  /** Etichetta secondaria (es. nome della lista di origine) */
  sub?: string
  priority?: Priority
  eventId?: string
  noteId?: string
  itemId?: string
  tripId?: string
  source?: string
}

const PRIORITY_COLOR: Record<Priority | 'none', string> = {
  alta: '#dc2626', media: '#ea7c0c', bassa: '#16a34a', bee: '#d4a017', none: '#64748b',
}

interface Sources {
  events: CalEvent[]
  notes: Note[]
  trips: Trip[]
  external: CalEvent[]
}

export function buildEntries(src: Sources, from: string, to: string): CalEntry[] {
  const out: CalEntry[] = []

  const pushEvent = (e: CalEvent, kind: EntryKind) => {
    const span = e.endDate ? diffDays(e.date, e.endDate) : 0
    // Per gli eventi ricorrenti si prolunga la finestra all'indietro della durata dell'evento.
    for (const date of occurrencesBetween(e.date, e.recurrence, addDaysStr(from, -span), to)) {
      out.push({
        key: `${kind}:${e.id}:${date}`,
        kind,
        title: e.title,
        date,
        endDate: span > 0 ? addDaysStr(date, span) : undefined,
        startTime: e.startTime,
        endTime: e.endTime,
        allDay: e.allDay,
        color: e.color || (kind === 'external' ? '#64748b' : 'var(--accent)'),
        location: e.location,
        notes: e.notes,
        eventId: e.id,
        source: e.source,
      })
    }
  }

  src.events.forEach((e) => pushEvent(e, 'event'))
  src.external.forEach((e) => pushEvent(e, 'external'))

  // Scadenze da Liste & Note
  for (const n of src.notes) {
    if (n.due) {
      out.push({
        key: `task:${n.id}`, kind: 'task', title: n.title || 'Nota senza titolo', date: n.due, allDay: true,
        color: PRIORITY_COLOR[n.priority || 'none'], done: n.status === 'done', noteId: n.id, priority: n.priority,
        sub: n.kind === 'list' ? 'Lista' : 'Nota',
      })
    }
    for (const { item } of flattenItems(n.items)) {
      if (!item.due || !item.text.trim()) continue
      for (const date of occurrencesBetween(item.due, item.recurrence, from, to)) {
        out.push({
          key: `task:${n.id}:${item.id}:${date}`, kind: 'task', title: item.text, date, allDay: true,
          color: PRIORITY_COLOR[item.priority || 'none'],
          // Solo la prima occorrenza riflette lo stato reale; le successive sono "virtuali".
          done: date === item.due && item.status === 'done',
          noteId: n.id, itemId: item.id, sub: n.title, priority: item.priority,
        })
      }
    }
  }

  // Viaggi con data
  for (const t of src.trips) {
    if (!t.startDate) continue
    const c = COUNTRY_BY_CODE[t.country]
    out.push({
      key: `trip:${t.id}`, kind: 'trip', title: `${flag(t.country)} ${t.place}`, date: t.startDate,
      endDate: t.endDate && t.endDate !== t.startDate ? t.endDate : undefined, allDay: true, color: '#0891b2',
      tripId: t.id, sub: c?.name, notes: t.notes,
    })
  }

  return out.filter((e) => e.date <= to && (e.endDate || e.date) >= from)
}

export const entriesOn = (entries: CalEntry[], day: string) =>
  entries
    .filter((e) => e.date <= day && (e.endDate || e.date) >= day)
    .sort((a, b) => Number(!a.allDay) - Number(!b.allDay) || (a.startTime || '').localeCompare(b.startTime || '') || a.title.localeCompare(b.title))

export const entryTime = (e: CalEntry) => (e.allDay ? 'Tutto il giorno' : `${e.startTime || ''}${e.endTime ? ` – ${e.endTime}` : ''}`)
