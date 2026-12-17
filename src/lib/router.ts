// Router minimale basato sull'hash (#/finanze): funziona su GitHub Pages senza rewrite lato server.
import { useSyncExternalStore } from 'react'

const read = () => {
  const h = window.location.hash.replace(/^#/, '')
  return h.startsWith('/') ? h.split('?')[0] : '/'
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): string {
  return useSyncExternalStore(subscribe, read, () => '/')
}

export function navigate(to: string) {
  window.location.hash = to
}
