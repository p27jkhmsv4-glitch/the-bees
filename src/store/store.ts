// ─────────────────────────────────────────────────────────────────────────────
// Store globale (zustand) con persistenza trasparente su localStorage.
//
//  • Tutte le entità sono "collezioni" di oggetti con id/updatedAt/deletedAt.
//  • Le modifiche locali segnano l'id come "dirty": il motore di sync (lib/sync.ts) invia
//    a Supabase solo quelle righe. Se Supabase non è configurato l'app lavora solo in locale.
//  • Le cancellazioni sono "soft" (tombstone) per propagarsi agli altri dispositivi;
//    i tombstone vecchi vengono ripuliti all'avvio.
// ─────────────────────────────────────────────────────────────────────────────
import { create } from 'zustand'
import { useMemo } from 'react'
import type { Base, CalEvent, CollectionMap, CollectionName, DataState, Settings } from '@/types'
import { demoData } from '@/lib/mock'
import { uid } from '@/lib/utils'

const DATA_KEY = 'thebees:data:v1'
const DIRTY_KEY = 'thebees:dirty:v1'
const TOMBSTONE_TTL = 90 * 86_400_000

export const COLLECTIONS: CollectionName[] = [
  'notes', 'tags', 'folders', 'accounts', 'categories', 'transactions', 'fixedCosts', 'savings',
  'events', 'sessions', 'exams', 'bookmarks', 'milestones', 'trips', 'habits', 'habitLogs',
]
export type SyncKey = CollectionName | 'settings'
export const SYNC_KEYS: SyncKey[] = [...COLLECTIONS, 'settings']

type Draft<T extends Base> = Omit<T, 'id' | 'updatedAt' | 'deletedAt'> & { id?: string; deletedAt?: undefined }

interface StoreState extends DataState {
  /** Eventi importati da ICS / Google Calendar: cache locale, non sincronizzata. */
  external: CalEvent[]
  /** true finché l'utente non ha modificato nulla dopo il seed demo. */
  demo: boolean

  upsert: <K extends CollectionName>(col: K, item: Draft<CollectionMap[K]>) => string
  patch: <K extends CollectionName>(col: K, id: string, changes: Partial<CollectionMap[K]>) => void
  remove: (col: CollectionName, id: string) => void
  bulkUpsert: <K extends CollectionName>(col: K, items: Draft<CollectionMap[K]>[]) => void
  setSettings: (changes: Partial<Settings>) => void
  setExternal: (events: CalEvent[]) => void
  /** Sostituisce l'intero dataset (backup/restore, reset). */
  replaceAll: (data: DataState, opts?: { dirty?: boolean; demo?: boolean }) => void
  /** Applica righe arrivate dal cloud (last-write-wins su updatedAt). Non segna dirty. */
  mergeRemote: (key: SyncKey, items: Base[]) => number
  markAllDirty: () => void
}

// ── Tracciamento righe da inviare al cloud ───────────────────────────────────
type DirtyMap = Partial<Record<SyncKey, string[]>>
let dirty: DirtyMap = (() => {
  try {
    return JSON.parse(localStorage.getItem(DIRTY_KEY) || '{}')
  } catch {
    return {}
  }
})()
const dirtyListeners = new Set<() => void>()
export const onDirty = (fn: () => void) => {
  dirtyListeners.add(fn)
  return () => dirtyListeners.delete(fn)
}
const saveDirty = () => {
  try {
    localStorage.setItem(DIRTY_KEY, JSON.stringify(dirty))
  } catch {
    /* quota piena: ignora */
  }
}
function markDirty(key: SyncKey, ids: string[]) {
  const set = new Set(dirty[key] || [])
  ids.forEach((i) => set.add(i))
  dirty[key] = [...set]
  saveDirty()
  dirtyListeners.forEach((fn) => fn())
}
export const getDirty = (): DirtyMap => dirty
export function clearDirty(key: SyncKey, ids: string[]) {
  const drop = new Set(ids)
  dirty[key] = (dirty[key] || []).filter((i) => !drop.has(i))
  saveDirty()
}
export const hasDirty = () => SYNC_KEYS.some((k) => (dirty[k] || []).length > 0)

// ── Caricamento iniziale ─────────────────────────────────────────────────────
interface Persisted {
  v: 1
  data: DataState
  external: CalEvent[]
  demo: boolean
}

function load(): Persisted {
  try {
    const raw = localStorage.getItem(DATA_KEY)
    if (raw) {
      const p = JSON.parse(raw) as Persisted
      if (p?.v === 1 && p.data) {
        const cutoff = Date.now() - TOMBSTONE_TTL
        const d = p.data as DataState
        const pending = dirty
        for (const c of COLLECTIONS) {
          const keep = new Set(pending[c] || [])
          ;(d[c] as Base[]) = ((d[c] as Base[]) || []).filter((x) => !x.deletedAt || x.deletedAt > cutoff || keep.has(x.id))
        }
        return { v: 1, data: d, external: p.external || [], demo: !!p.demo }
      }
    }
  } catch (e) {
    console.warn('Dati locali non leggibili, riparto dai dati demo', e)
  }
  return { v: 1, data: demoData(), external: [], demo: true }
}

const initial = load()

export const useStore = create<StoreState>()((set, get) => ({
  ...initial.data,
  external: initial.external,
  demo: initial.demo,

  upsert: (col, item) => {
    const id = item.id || uid()
    const now = Date.now()
    set((s) => {
      const arr = s[col] as Base[]
      const idx = arr.findIndex((x) => x.id === id)
      const full = { ...(idx >= 0 ? arr[idx] : {}), ...item, id, updatedAt: now, deletedAt: undefined } as Base
      const next = idx >= 0 ? arr.map((x, i) => (i === idx ? full : x)) : [...arr, full]
      return { [col]: next, demo: false } as Partial<StoreState>
    })
    markDirty(col, [id])
    return id
  },

  patch: (col, id, changes) => {
    const now = Date.now()
    set((s) => ({
      [col]: (s[col] as Base[]).map((x) => (x.id === id ? { ...x, ...changes, updatedAt: now } : x)),
      demo: false,
    }) as Partial<StoreState>)
    markDirty(col, [id])
  },

  remove: (col, id) => {
    const now = Date.now()
    set((s) => ({
      [col]: (s[col] as Base[]).map((x) => (x.id === id ? { ...x, deletedAt: now, updatedAt: now } : x)),
      demo: false,
    }) as Partial<StoreState>)
    markDirty(col, [id])
  },

  bulkUpsert: (col, items) => {
    if (!items.length) return
    const now = Date.now()
    const ids: string[] = []
    set((s) => {
      const arr = [...(s[col] as Base[])]
      const index = new Map(arr.map((x, i) => [x.id, i]))
      for (const it of items) {
        const id = it.id || uid()
        ids.push(id)
        const full = { ...(index.has(id) ? arr[index.get(id)!] : {}), ...it, id, updatedAt: now, deletedAt: undefined } as Base
        if (index.has(id)) arr[index.get(id)!] = full
        else {
          index.set(id, arr.length)
          arr.push(full)
        }
      }
      return { [col]: arr, demo: false } as Partial<StoreState>
    })
    markDirty(col, ids)
  },

  setSettings: (changes) => {
    set((s) => ({ settings: { ...s.settings, ...changes, updatedAt: Date.now() }, demo: false }))
    markDirty('settings', ['main'])
  },

  setExternal: (events) => set({ external: events }),

  replaceAll: (data, opts = {}) => {
    set({ ...data, demo: !!opts.demo })
    if (opts.dirty) get().markAllDirty()
  },

  mergeRemote: (key, items) => {
    let changed = 0
    if (key === 'settings') {
      const remote = items[0] as unknown as Settings | undefined
      if (remote && remote.updatedAt > get().settings.updatedAt) {
        set({ settings: remote })
        changed = 1
      }
      return changed
    }
    set((s) => {
      const arr = [...(s[key] as Base[])]
      const index = new Map(arr.map((x, i) => [x.id, i]))
      for (const r of items) {
        const i = index.get(r.id)
        if (i === undefined) {
          index.set(r.id, arr.length)
          arr.push(r)
          changed++
        } else if (r.updatedAt > arr[i].updatedAt) {
          arr[i] = r
          changed++
        }
      }
      return changed ? ({ [key]: arr } as Partial<StoreState>) : {}
    })
    return changed
  },

  markAllDirty: () => {
    const s = get()
    for (const c of COLLECTIONS) markDirty(c, (s[c] as Base[]).map((x) => x.id))
    markDirty('settings', ['main'])
  },
}))

// ── Persistenza debounced ────────────────────────────────────────────────────
let timer: ReturnType<typeof setTimeout> | undefined
function persist() {
  const s = useStore.getState()
  const data = {} as Record<string, unknown>
  for (const c of COLLECTIONS) data[c] = s[c]
  data.settings = s.settings
  const payload: Persisted = { v: 1, data: data as unknown as DataState, external: s.external, demo: s.demo }
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(payload))
  } catch (e) {
    console.warn('Impossibile salvare su localStorage', e)
  }
}
useStore.subscribe(() => {
  clearTimeout(timer)
  timer = setTimeout(persist, 250)
})
window.addEventListener('beforeunload', persist)
persist()

// ── Hook di lettura ──────────────────────────────────────────────────────────
/** Elementi attivi (non cancellati) di una collezione. */
export function useCol<K extends CollectionName>(col: K): CollectionMap[K][] {
  const all = useStore((s) => s[col]) as CollectionMap[K][]
  return useMemo(() => all.filter((x) => !x.deletedAt), [all])
}

export const useSettings = () => useStore((s) => s.settings)

export const actions = () => useStore.getState()
