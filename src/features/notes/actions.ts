// Azioni su Liste & Note riusabili da più sezioni (Homepage, Calendario, sezioni tematiche).
import type { ListItem, Status } from '@/types'
import { actions, useStore } from '@/store/store'
import { mapItem, setItemStatus } from '@/lib/notes'

export function updateItem(noteId: string, itemId: string, fn: (i: ListItem) => ListItem) {
  const note = useStore.getState().notes.find((n) => n.id === noteId)
  if (!note) return
  actions().patch('notes', noteId, { items: mapItem(note.items, itemId, fn) })
}

/** Cambia lo stato di una voce applicando la logica di ricorrenza (le voci ricorrenti tornano a TBD con la prossima scadenza). */
export function setStatus(noteId: string, itemId: string, status: Status) {
  updateItem(noteId, itemId, (i) => setItemStatus(i, status))
}

export function toggleHabit(habitId: string, date: string) {
  const existing = useStore.getState().habitLogs.find((l) => l.habitId === habitId && l.date === date && !l.deletedAt)
  if (existing) actions().remove('habitLogs', existing.id)
  else actions().upsert('habitLogs', { habitId, date })
}
