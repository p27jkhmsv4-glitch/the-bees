// Toast e dialog di conferma globali, richiamabili da qualsiasi punto: toast('Salvato') / await confirmDialog({...})
import { create } from 'zustand'

export interface ToastItem {
  id: number
  message: string
  kind: 'ok' | 'error' | 'info'
}

export interface ConfirmOptions {
  title?: string
  message: string
  confirmLabel?: string
  danger?: boolean
}

interface FeedbackState {
  toasts: ToastItem[]
  confirm: (ConfirmOptions & { resolve: (v: boolean) => void }) | null
}

export const useFeedback = create<FeedbackState>()(() => ({ toasts: [], confirm: null }))

let nextId = 1

export function toast(message: string, kind: ToastItem['kind'] = 'ok') {
  const id = nextId++
  useFeedback.setState((s) => ({ toasts: [...s.toasts, { id, message, kind }] }))
  setTimeout(() => useFeedback.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'error' ? 6000 : 3200)
}

export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => useFeedback.setState({ confirm: { ...opts, resolve } }))
}
