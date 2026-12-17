// Google Calendar via OAuth 2.0 (Google Identity Services, flusso "token" lato browser, scope sola lettura).
// Serve un OAuth Client ID di tipo "Web application" creato in Google Cloud Console, con
// "Authorized JavaScript origins" = l'URL dell'app (es. https://utente.github.io). Nessun segreto nel codice.
import type { CalEvent } from '@/types'
import { addDays, pad, parseYmd, ymd } from './dates'

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (cfg: {
            client_id: string
            scope: string
            callback: (r: { access_token?: string; expires_in?: number; error?: string }) => void
          }) => { requestAccessToken: (o?: { prompt?: string }) => void }
        }
      }
    }
  }
}

const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'
let token: { value: string; expiresAt: number } | null = null

function loadGis(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Impossibile caricare Google Identity Services'))
    document.head.appendChild(s)
  })
}

/** Va chiamata da un click dell'utente (apre il popup di consenso). */
export async function googleSignIn(clientId: string): Promise<string> {
  if (token && token.expiresAt > Date.now() + 60_000) return token.value
  await loadGis()
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error || 'Autorizzazione negata'))
        token = { value: r.access_token, expiresAt: Date.now() + (r.expires_in || 3600) * 1000 }
        resolve(r.access_token)
      },
    })
    client.requestAccessToken({ prompt: token ? '' : 'consent' })
  })
}

export const googleSignedIn = () => !!token && token.expiresAt > Date.now()
export const googleSignOut = () => {
  token = null
}

interface GItem {
  id: string
  summary?: string
  location?: string
  description?: string
  status?: string
  start?: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
}

export async function fetchGoogleEvents(calendarId: string, from: string, to: string): Promise<CalEvent[]> {
  if (!token) throw new Error('Non autenticato con Google')
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '2500',
    timeMin: new Date(`${from}T00:00:00`).toISOString(),
    timeMax: new Date(`${to}T23:59:59`).toISOString(),
  })
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId || 'primary')}/events?${params}`,
    { headers: { Authorization: `Bearer ${token.value}` } },
  )
  if (!res.ok) throw new Error(`Google Calendar API: HTTP ${res.status}`)
  const json = (await res.json()) as { items?: GItem[] }
  const now = Date.now()
  const out: CalEvent[] = []
  for (const it of json.items || []) {
    if (it.status === 'cancelled' || !it.start) continue
    const allDay = !!it.start.date
    const s = allDay ? parseYmd(it.start.date!) : new Date(it.start.dateTime!)
    const e = it.end ? (it.end.date ? parseYmd(it.end.date) : new Date(it.end.dateTime!)) : s
    // Per gli eventi "tutto il giorno" la data finale di Google è esclusiva.
    const lastDay = allDay ? addDays(e, -1) : e
    out.push({
      id: `google:${it.id}`,
      title: it.summary || '(senza titolo)',
      date: ymd(s),
      endDate: ymd(lastDay) !== ymd(s) ? ymd(lastDay) : undefined,
      allDay,
      startTime: allDay ? undefined : `${pad(s.getHours())}:${pad(s.getMinutes())}`,
      endTime: allDay ? undefined : `${pad(e.getHours())}:${pad(e.getMinutes())}`,
      location: it.location,
      notes: it.description,
      source: 'google',
      updatedAt: now,
    })
  }
  return out
}
