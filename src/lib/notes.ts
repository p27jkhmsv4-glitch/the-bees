// Logica pura per Liste & Note: stati, priorità, ordinamento, ricorrenze.
import type { ListItem, Note, Priority, Status, Tag } from '@/types'
import { nextDueAfterCompletion } from './recurrence'
import { uid } from './utils'

export const STATUS_META: Record<Status, { label: string; cls: string }> = {
  tbd: { label: 'TBD', cls: 'bg-surface2 text-muted border-line' },
  doing: { label: 'In Corso', cls: 'bg-warn/15 text-warn border-warn/30' },
  done: { label: 'Done', cls: 'bg-ok/15 text-ok border-ok/30' },
}
export const STATUS_ORDER: Status[] = ['tbd', 'doing', 'done']
export const nextStatus = (s: Status): Status => STATUS_ORDER[(STATUS_ORDER.indexOf(s) + 1) % STATUS_ORDER.length]

export const PRIORITY_META: Record<Priority, { label: string; cls: string; rank: number }> = {
  alta: { label: 'Alta / Urgente', cls: 'bg-danger/15 text-danger border-danger/30', rank: 4 },
  media: { label: 'Media', cls: 'bg-warn/15 text-warn border-warn/30', rank: 3 },
  bassa: { label: 'Bassa', cls: 'bg-ok/15 text-ok border-ok/30', rank: 2 },
  bee: { label: 'Bee 🐝', cls: 'bg-bee/20 text-bee border-bee/40', rank: 1 },
}
export const PRIORITIES: Priority[] = ['alta', 'media', 'bassa', 'bee']

export const newItem = (text = '', extra: Partial<ListItem> = {}): ListItem => ({
  id: uid(),
  text,
  status: 'tbd',
  children: [],
  ...extra,
})

export type NoteDraft = Omit<Note, 'updatedAt' | 'deletedAt'>

export function newNote(kind: Note['kind'], extra: Partial<NoteDraft> = {}): NoteDraft {
  return {
    id: uid(),
    kind,
    title: '',
    body: '',
    items: kind === 'list' ? [newItem()] : [],
    status: 'tbd',
    tagIds: [],
    pinnedHome: false,
    createdAt: Date.now(),
    ...extra,
  }
}

// ── Albero delle voci ────────────────────────────────────────────────────────
export interface FlatItem {
  item: ListItem
  depth: number
  parent?: ListItem
}

export function flattenItems(items: ListItem[], depth = 0, parent?: ListItem): FlatItem[] {
  return items.flatMap((item) => [{ item, depth, parent }, ...flattenItems(item.children, depth + 1, item)])
}

/** Applica `fn` alla voce con id dato (immutabile). `fn` restituisce la nuova voce o null per rimuoverla. */
export function mapItem(items: ListItem[], id: string, fn: (i: ListItem) => ListItem | null): ListItem[] {
  return items.flatMap((i) => {
    if (i.id === id) {
      const r = fn(i)
      return r ? [r] : []
    }
    return [{ ...i, children: mapItem(i.children, id, fn) }]
  })
}

/** Inserisce `item` subito dopo la voce `afterId` (stesso livello). */
export function insertAfter(items: ListItem[], afterId: string, item: ListItem): ListItem[] {
  return items.flatMap((i) => {
    if (i.id === afterId) return [i, item]
    return [{ ...i, children: insertAfter(i.children, afterId, item) }]
  })
}

export function itemProgress(items: ListItem[]) {
  const flat = flattenItems(items).filter((f) => f.item.text.trim())
  const done = flat.filter((f) => f.item.status === 'done').length
  return { done, total: flat.length, pct: flat.length ? done / flat.length : 0 }
}

/** Stato di una nota/lista: per le liste è derivato dalle voci di primo livello. */
export function noteStatus(n: Note): Status {
  if (n.kind === 'note') return n.status
  const top = n.items.filter((i) => i.text.trim())
  if (!top.length) return n.status
  if (top.every((i) => i.status === 'done')) return 'done'
  if (top.some((i) => i.status !== 'tbd')) return 'doing'
  return 'tbd'
}

/** Imposta lo stato di una voce gestendo la ricorrenza: completare una voce ricorrente la riporta a TBD con la scadenza successiva. */
export function setItemStatus(item: ListItem, status: Status): ListItem {
  if (status === 'done' && item.recurrence && item.recurrence !== 'none' && item.due) {
    return {
      ...item,
      status: 'tbd',
      due: nextDueAfterCompletion(item.due, item.recurrence),
      completions: (item.completions || 0) + 1,
      children: item.children.map((c) => ({ ...c, status: 'tbd' as Status })),
    }
  }
  return { ...item, status }
}

// ── Ordinamento: priorità alta / tag importanti in cima ──────────────────────
export function noteScore(n: Note, tagsById: Map<string, Tag>) {
  let s = 0
  if (n.priority === 'alta') s += 100
  else if (n.priority === 'media') s += 20
  if (n.tagIds.some((t) => tagsById.get(t)?.important)) s += 60
  if (n.kind === 'list' && flattenItems(n.items).some((f) => f.item.priority === 'alta' && f.item.status !== 'done')) s += 40
  if (n.pinnedHome) s += 5
  if (noteStatus(n) === 'done') s -= 30
  return s
}

export function sortNotes(notes: Note[], tags: Tag[]) {
  const map = new Map(tags.map((t) => [t.id, t]))
  return [...notes].sort((a, b) => noteScore(b, map) - noteScore(a, map) || b.updatedAt - a.updatedAt)
}

/** Testo ricercabile di una nota (titolo + corpo + voci). */
export function noteHaystack(n: Note) {
  return [n.title, n.body, ...flattenItems(n.items).map((f) => f.item.text)].join(' ').toLowerCase()
}
