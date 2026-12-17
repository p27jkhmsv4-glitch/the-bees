// Gestione degli eventi esterni (feed .ics, file .ics importato, Google Calendar API).
// Gli eventi vengono tenuti in cache locale (store.external) e non sincronizzati su Supabase.
import { actions, useStore } from '@/store/store'
import { addDaysStr, todayStr } from '@/lib/dates'
import { fetchIcs, icsToEvents } from '@/lib/ics'
import { fetchGoogleEvents, googleSignedIn } from '@/lib/google'

const LAST_KEY = 'thebees:ics:last'
const windowRange = () => ({ from: addDaysStr(todayStr(), -120), to: addDaysStr(todayStr(), 400) })

const replaceByPrefix = (prefix: string, events: ReturnType<typeof icsToEvents>) => {
  const keep = useStore.getState().external.filter((e) => !e.id.startsWith(prefix))
  actions().setExternal([...keep, ...events])
}

/** Aggiorna feed ICS (se configurato) e Google (se già autenticato). Con force=false rispetta una pausa di 1 ora. */
export async function refreshExternalCalendars(force: boolean): Promise<{ ics?: number; google?: number; error?: string }> {
  const { settings } = useStore.getState()
  const result: { ics?: number; google?: number; error?: string } = {}
  const last = Number(localStorage.getItem(LAST_KEY) || 0)
  if (!force && Date.now() - last < 3_600_000) return result
  const { from, to } = windowRange()
  try {
    if (settings.ics.url) {
      const text = await fetchIcs(settings.ics.url, settings.ics.proxy || undefined)
      const events = icsToEvents(text, 'ics', from, to)
      replaceByPrefix('ics:', events)
      result.ics = events.length
    }
    if (googleSignedIn() && settings.google.clientId) {
      const events = await fetchGoogleEvents(settings.google.calendarId, from, to)
      replaceByPrefix('google:', events)
      result.google = events.length
    }
    if (settings.ics.url || googleSignedIn()) localStorage.setItem(LAST_KEY, String(Date.now()))
  } catch (e) {
    result.error = e instanceof Error ? e.message : String(e)
    if (settings.ics.url && /fetch|network|CORS/i.test(result.error)) {
      result.error += ' — il server del calendario potrebbe bloccare le richieste dal browser (CORS): usa un proxy CORS nelle impostazioni o importa il file .ics.'
    }
  }
  return result
}

/** Importa un file .ics locale (resta in cache finché non lo rimuovi). */
export function importIcsFile(text: string) {
  const { from, to } = windowRange()
  const events = icsToEvents(text, 'ics', from, to).map((e) => ({ ...e, id: e.id.replace(/^ics:/, 'file:') }))
  replaceByPrefix('file:', events)
  return events.length
}

export function clearExternal(prefix?: string) {
  const keep = prefix ? useStore.getState().external.filter((e) => !e.id.startsWith(prefix)) : []
  actions().setExternal(keep)
}

export async function refreshGoogle() {
  const { settings } = useStore.getState()
  const { from, to } = windowRange()
  const events = await fetchGoogleEvents(settings.google.calendarId, from, to)
  replaceByPrefix('google:', events)
  return events.length
}
