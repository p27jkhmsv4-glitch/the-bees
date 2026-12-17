// ─────────────────────────────────────────────────────────────────────────────
// Motore di sincronizzazione locale ⇄ Supabase.
//
//  Strategia: ogni entità è una riga {id, user_id, data(jsonb), updated_at, deleted_at}.
//   1. PULL  → scarica le righe cambiate dal cursore `updated_at` (server) e le fonde con
//              last-write-wins sul campo `updatedAt` interno all'oggetto.
//   2. PUSH  → invia solo le righe "dirty" (modificate in locale) con upsert.
//   3. Realtime + polling (focus/online/60s) fanno ripartire il ciclo.
//  Senza configurazione Supabase tutto questo è inattivo e l'app resta su localStorage.
// ─────────────────────────────────────────────────────────────────────────────
import { create } from 'zustand'
import type { RealtimeChannel, Session, Subscription } from '@supabase/supabase-js'
import type { Base, DataState } from '@/types'
import { clearDirty, COLLECTIONS, getDirty, onDirty, SYNC_KEYS, useStore, type SyncKey } from '@/store/store'
import { baseData } from './mock'
import { getClient, getConfig } from './supabase'

/** Nome tabella Supabase per ogni collezione (vedi supabase/schema.sql). */
export const TABLES: Record<SyncKey, string> = {
  notes: 'notes', tags: 'tags', folders: 'folders', accounts: 'accounts', categories: 'categories',
  transactions: 'transactions', fixedCosts: 'fixed_costs', savings: 'savings_goals', events: 'events',
  sessions: 'study_sessions', exams: 'exams', bookmarks: 'bookmarks', milestones: 'milestones',
  trips: 'trips', habits: 'habits', habitLogs: 'habit_logs', settings: 'app_settings',
}

const PAGE = 1000
const CHUNK = 300

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'error'
export type FirstSyncMode = 'merge' | 'cloud' | 'local'

interface SyncState {
  configured: boolean
  user: { id: string; email: string } | null
  status: SyncStatus
  lastSync?: number
  error?: string
  /** Primo accesso con dati sia in locale che nel cloud: serve scegliere come unirli. */
  needsFirstSync: boolean
  set: (p: Partial<SyncState>) => void
}

export const useSync = create<SyncState>()((set) => ({
  configured: false,
  user: null,
  status: 'off',
  needsFirstSync: false,
  set: (p) => set(p),
}))
const setSync = (p: Partial<SyncState>) => useSync.getState().set(p)

// ── Meta per utente (cursori) ────────────────────────────────────────────────
interface Meta {
  initialized: boolean
  cursors: Partial<Record<SyncKey, string>>
}
const metaKey = (uid: string) => `thebees:sync:${uid}`
const loadMeta = (uid: string): Meta => {
  try {
    return { initialized: false, cursors: {}, ...JSON.parse(localStorage.getItem(metaKey(uid)) || '{}') }
  } catch {
    return { initialized: false, cursors: {} }
  }
}
const saveMeta = (uid: string, m: Meta) => localStorage.setItem(metaKey(uid), JSON.stringify(m))

const errMsg = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e))

// ── Pull ─────────────────────────────────────────────────────────────────────
async function pull(userId: string, meta: Meta) {
  const client = getClient()!
  for (const key of SYNC_KEYS) {
    const cursor = meta.cursors[key]
    let from = 0
    let maxTs = cursor
    const rows: Base[] = []
    for (;;) {
      const base = client.from(TABLES[key]).select('id,data,updated_at')
      const filtered = cursor ? base.gte('updated_at', cursor) : base
      const { data, error } = await filtered.order('updated_at', { ascending: true }).order('id', { ascending: true }).range(from, from + PAGE - 1)
      if (error) throw error
      for (const r of data || []) {
        rows.push(r.data as Base)
        if (!maxTs || r.updated_at > maxTs) maxTs = r.updated_at
      }
      if (!data || data.length < PAGE) break
      from += PAGE
    }
    if (rows.length) useStore.getState().mergeRemote(key, rows)
    meta.cursors[key] = maxTs
  }
  saveMeta(userId, meta)
}

// ── Push ─────────────────────────────────────────────────────────────────────
async function push(userId: string) {
  const client = getClient()!
  for (const key of SYNC_KEYS) {
    const ids = [...(getDirty()[key] || [])]
    if (!ids.length) continue
    const st = useStore.getState()
    const source: Base[] = key === 'settings' ? [st.settings] : (st[key] as Base[])
    const byId = new Map(source.map((x) => [x.id, x]))
    const items = ids.map((id) => byId.get(id)).filter((x): x is Base => !!x)
    for (let i = 0; i < items.length; i += CHUNK) {
      const rows = items.slice(i, i + CHUNK).map((it) => ({
        id: it.id,
        user_id: userId,
        data: it,
        deleted_at: it.deletedAt ? new Date(it.deletedAt).toISOString() : null,
      }))
      const { error } = await client.from(TABLES[key]).upsert(rows, { onConflict: 'user_id,id' })
      if (error) throw error
    }
    // Se nel frattempo l'oggetto è cambiato resta dirty per il prossimo giro.
    const after = useStore.getState()
    const nowMap = new Map((key === 'settings' ? [after.settings] : (after[key] as Base[])).map((x) => [x.id, x]))
    const pushed = new Map(items.map((x) => [x.id, x.updatedAt]))
    clearDirty(key, ids.filter((id) => !nowMap.has(id) || nowMap.get(id)!.updatedAt === pushed.get(id)))
  }
}

// ── Ciclo di sync ────────────────────────────────────────────────────────────
let running = false
let again = false
let timer: ReturnType<typeof setTimeout> | undefined

export function scheduleSync(ms = 2000) {
  const { user, needsFirstSync } = useSync.getState()
  if (!user || needsFirstSync) return
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), ms)
}

export async function syncNow() {
  const { user, needsFirstSync } = useSync.getState()
  if (!getClient() || !user || needsFirstSync) return
  if (running) {
    again = true
    return
  }
  running = true
  setSync({ status: 'syncing', error: undefined })
  try {
    const meta = loadMeta(user.id)
    await pull(user.id, meta)
    await push(user.id)
    setSync({ status: 'idle', lastSync: Date.now() })
  } catch (e) {
    console.error('[sync]', e)
    setSync({ status: 'error', error: errMsg(e) })
  } finally {
    running = false
    if (again) {
      again = false
      scheduleSync(800)
    }
  }
}

// ── Primo collegamento ───────────────────────────────────────────────────────
export async function remoteHasData(): Promise<boolean> {
  const client = getClient()
  if (!client) return false
  for (const t of ['notes', 'transactions', 'trips', 'app_settings']) {
    const { count, error } = await client.from(t).select('id', { count: 'exact', head: true })
    if (error) throw error
    if ((count || 0) > 0) return true
  }
  return false
}

export async function firstSync(mode: FirstSyncMode) {
  const { user } = useSync.getState()
  const client = getClient()
  if (!user || !client) return
  setSync({ status: 'syncing', error: undefined })
  try {
    const store = useStore.getState()
    const meta: Meta = { initialized: true, cursors: {} }
    if (mode === 'cloud') {
      // Scarta i dati locali e prende quelli del cloud.
      const empty: DataState = baseData()
      for (const c of COLLECTIONS) (empty[c] as Base[]) = []
      store.replaceAll(empty, { dirty: false })
      for (const k of SYNC_KEYS) clearDirty(k, getDirty()[k] || [])
      saveMeta(user.id, meta)
      setSync({ needsFirstSync: false })
      await pull(user.id, meta)
    } else if (mode === 'local') {
      // Il cloud viene sovrascritto con i dati locali.
      for (const k of SYNC_KEYS) {
        const { error } = await client.from(TABLES[k]).delete().eq('user_id', user.id)
        if (error) throw error
      }
      store.markAllDirty()
      saveMeta(user.id, meta)
      setSync({ needsFirstSync: false })
      await push(user.id)
    } else {
      store.markAllDirty()
      saveMeta(user.id, meta)
      setSync({ needsFirstSync: false })
      await pull(user.id, meta)
      await push(user.id)
    }
    setSync({ status: 'idle', lastSync: Date.now() })
    startRealtime()
  } catch (e) {
    console.error('[firstSync]', e)
    setSync({ status: 'error', error: errMsg(e) })
  }
}

// ── Sessione / auth ──────────────────────────────────────────────────────────
let channel: RealtimeChannel | null = null
let authSub: Subscription | null = null
let started = false

function startRealtime() {
  const client = getClient()
  if (!client || channel) return
  channel = client
    .channel('thebees-sync')
    .on('postgres_changes', { event: '*', schema: 'public' }, () => scheduleSync(600))
    .subscribe()
}

function stopRealtime() {
  if (channel) {
    void getClient()?.removeChannel(channel)
    channel = null
  }
}

let handlingFor: string | null = null

async function handleSession(session: Session | null) {
  if (!session?.user) {
    stopRealtime()
    setSync({ user: null, status: 'off', needsFirstSync: false })
    return
  }
  const user = { id: session.user.id, email: session.user.email || '' }
  // Evita doppie esecuzioni: Supabase emette INITIAL_SESSION e noi leggiamo anche getSession().
  if (handlingFor === user.id) return
  handlingFor = user.id
  try {
    setSync({ user })
    const meta = loadMeta(user.id)
    if (meta.initialized) {
      startRealtime()
      await syncNow()
      return
    }
    // Primo collegamento di questo utente su questo dispositivo.
    setSync({ status: 'syncing' })
    const has = await remoteHasData()
    if (has) setSync({ needsFirstSync: true, status: 'idle' })
    else await firstSync('merge')
  } catch (e) {
    setSync({ status: 'error', error: errMsg(e) })
  } finally {
    handlingFor = null
  }
}

/** (Ri)collega il client in base alla configurazione corrente. */
export async function connect() {
  stopRealtime()
  authSub?.unsubscribe()
  authSub = null
  const client = getClient()
  setSync({ configured: !!getConfig(), user: null, status: 'off', needsFirstSync: false, error: undefined })
  if (!client) return
  const { data } = await client.auth.getSession()
  authSub = client.auth.onAuthStateChange((_evt, session) => {
    // Non chiamare altre API Supabase dentro il callback: rimanda al tick successivo.
    setTimeout(() => void handleSession(session), 0)
  }).data.subscription
  await handleSession(data.session)
}

export function initSync() {
  if (started) return
  started = true
  onDirty(() => scheduleSync(2500))
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && scheduleSync(300))
  window.addEventListener('online', () => scheduleSync(300))
  setInterval(() => document.visibilityState === 'visible' && scheduleSync(0), 60_000)
  void connect()
}

export async function signIn(email: string, password: string) {
  const client = getClient()
  if (!client) throw new Error('Supabase non configurato')
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw error
}

/** Ritorna true se l'utente è già loggato, false se serve confermare l'email. */
export async function signUp(email: string, password: string) {
  const client = getClient()
  if (!client) throw new Error('Supabase non configurato')
  const { data, error } = await client.auth.signUp({ email, password })
  if (error) throw error
  return !!data.session
}

export async function signOut() {
  await getClient()?.auth.signOut()
}
