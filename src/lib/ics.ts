// Parser iCalendar (.ics) minimale ma robusto: VEVENT con DTSTART/DTEND, SUMMARY, LOCATION, DESCRIPTION,
// RRULE (DAILY/WEEKLY/MONTHLY/YEARLY, INTERVAL, COUNT, UNTIL, BYDAY per WEEKLY) ed EXDATE.
// Le ricorrenze vengono espanse dentro una finestra [from, to] al momento dell'import.
import type { CalEvent } from '@/types'
import { addDays, addMonths, pad, parseYmd, ymd } from './dates'

interface RawEvent {
  uid: string
  summary: string
  location?: string
  description?: string
  start: { date: string; time?: string }
  end?: { date: string; time?: string }
  allDay: boolean
  rrule?: Record<string, string>
  exdates: Set<string>
  status?: string
}

/** Rimuove i ritorni a capo "piegati" (righe che iniziano con spazio/tab). */
const unfold = (txt: string) => txt.replace(/\r?\n[ \t]/g, '')

const unescapeText = (s: string) =>
  s.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\')

function parseDt(value: string, params: string): { date: string; time?: string; allDay: boolean } {
  const v = value.trim()
  const date = `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`
  if (/VALUE=DATE(?!-)/i.test(params) || v.length === 8) return { date, allDay: true }
  const hh = v.slice(9, 11)
  const mm = v.slice(11, 13)
  if (v.endsWith('Z')) {
    // UTC → ora locale del browser
    const d = new Date(Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), +hh, +mm))
    return { date: ymd(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, allDay: false }
  }
  // Ora "floating" o con TZID: la mostriamo così com'è (nel fuso scelto dal calendario).
  return { date, time: `${hh}:${mm}`, allDay: false }
}

export function parseIcs(text: string): RawEvent[] {
  const lines = unfold(text).split(/\r?\n/)
  const events: RawEvent[] = []
  let cur: RawEvent | null = null
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      cur = { uid: '', summary: '', start: { date: '' }, allDay: false, exdates: new Set() }
      continue
    }
    if (line === 'END:VEVENT') {
      if (cur && cur.start.date) events.push(cur)
      cur = null
      continue
    }
    if (!cur) continue
    const idx = line.indexOf(':')
    if (idx < 0) continue
    const head = line.slice(0, idx)
    const value = line.slice(idx + 1)
    const [name, ...rest] = head.split(';')
    const params = rest.join(';')
    switch (name.toUpperCase()) {
      case 'UID': cur.uid = value; break
      case 'SUMMARY': cur.summary = unescapeText(value); break
      case 'LOCATION': cur.location = unescapeText(value); break
      case 'DESCRIPTION': cur.description = unescapeText(value); break
      case 'STATUS': cur.status = value; break
      case 'DTSTART': {
        const p = parseDt(value, params)
        cur.start = { date: p.date, time: p.time }
        cur.allDay = p.allDay
        break
      }
      case 'DTEND': {
        const p = parseDt(value, params)
        cur.end = { date: p.date, time: p.time }
        break
      }
      case 'RRULE':
        cur.rrule = Object.fromEntries(value.split(';').map((kv) => kv.split('=') as [string, string]))
        break
      case 'EXDATE':
        value.split(',').forEach((v) => cur!.exdates.add(parseDt(v, params).date))
        break
    }
  }
  return events
}

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

function expand(ev: RawEvent, from: string, to: string): string[] {
  const start = ev.start.date
  if (!ev.rrule) return start <= to && (ev.end?.date || start) >= from ? [start] : []
  const r = ev.rrule
  const interval = Math.max(1, parseInt(r.INTERVAL || '1', 10))
  const count = r.COUNT ? parseInt(r.COUNT, 10) : Infinity
  const until = r.UNTIL ? `${r.UNTIL.slice(0, 4)}-${r.UNTIL.slice(4, 6)}-${r.UNTIL.slice(6, 8)}` : '9999-12-31'
  const out: string[] = []
  let produced = 0
  const startD = parseYmd(start)
  const limit = until < to ? until : to
  const push = (d: Date) => {
    const s = ymd(d)
    if (s < start || s > limit || produced >= count) return false
    produced++
    if (s >= from && !ev.exdates.has(s)) out.push(s)
    return true
  }
  switch (r.FREQ) {
    case 'DAILY':
      for (let i = 0; i < 4000; i++) if (!push(addDays(startD, i * interval))) break
      break
    case 'WEEKLY': {
      const days = (r.BYDAY ? r.BYDAY.split(',').map((x) => x.replace(/[^A-Z]/g, '')) : [DAY_CODES[startD.getDay()]]).map((c) => DAY_CODES.indexOf(c))
      // lunedì della settimana di partenza
      const weekStart = addDays(startD, -((startD.getDay() + 6) % 7))
      outer: for (let w = 0; w < 1200; w++) {
        for (const dow of [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))) {
          const d = addDays(weekStart, w * 7 * interval + ((dow + 6) % 7))
          if (d < startD) continue
          if (!push(d)) break outer
        }
      }
      break
    }
    case 'MONTHLY':
      for (let i = 0; i < 600; i++) if (!push(addMonths(startD, i * interval))) break
      break
    case 'YEARLY':
      for (let i = 0; i < 100; i++) if (!push(addMonths(startD, 12 * i * interval))) break
      break
    default:
      push(startD)
  }
  return out
}

/** ICS → eventi dell'app, espansi nella finestra [from, to]. */
export function icsToEvents(text: string, source: 'ics' | 'google', from: string, to: string): CalEvent[] {
  const out: CalEvent[] = []
  const now = Date.now()
  for (const ev of parseIcs(text)) {
    if (ev.status === 'CANCELLED') continue
    const dates = expand(ev, from, to)
    // Durata in giorni per eventi multi-giorno (DTEND di un evento "tutto il giorno" è esclusivo).
    let spanDays = 0
    if (ev.end?.date) {
      spanDays = Math.round((parseYmd(ev.end.date).getTime() - parseYmd(ev.start.date).getTime()) / 86_400_000)
      if (ev.allDay) spanDays -= 1
      if (spanDays < 0) spanDays = 0
    }
    dates.forEach((date, i) => {
      out.push({
        id: `${source}:${ev.uid || ev.summary}:${date}:${i}`,
        title: ev.summary || '(senza titolo)',
        date,
        endDate: spanDays > 0 ? ymd(addDays(parseYmd(date), spanDays)) : undefined,
        startTime: ev.allDay ? undefined : ev.start.time,
        endTime: ev.allDay ? undefined : ev.end?.time,
        allDay: ev.allDay,
        location: ev.location,
        notes: ev.description,
        source,
        updatedAt: now,
      })
    })
  }
  return out
}

/** Scarica un feed .ics (opzionalmente tramite un proxy CORS: l'URL viene aggiunta in coda al proxy). */
export async function fetchIcs(url: string, proxy?: string): Promise<string> {
  const target = proxy ? `${proxy}${encodeURIComponent(url)}` : url
  const res = await fetch(target)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const txt = await res.text()
  if (!txt.includes('BEGIN:VCALENDAR')) throw new Error('Il contenuto non è un calendario .ics valido')
  return txt
}
