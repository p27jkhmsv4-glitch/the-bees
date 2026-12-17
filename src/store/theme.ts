// Tema chiaro/scuro (per-dispositivo, localStorage) + colore d'accento dinamico (sincronizzato nelle impostazioni).
// L'accento viene scritto come variabili CSS su <html>: tutto il sito (Tailwind, grafici, SVG) lo usa via var(--accent).
import { create } from 'zustand'
import { hexToRgb, mixHex, readableOn } from '@/lib/utils'

const KEY = 'thebees:theme'

function luminance(hex: string) {
  const { r, g, b } = hexToRgb(hex)
  const f = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

/** Nel tema scuro schiarisce gli accenti troppo cupi (es. il navy) finché risultano leggibili sullo sfondo. */
export function effectiveAccent(accent: string, dark: boolean) {
  if (!dark) return accent
  let t = 0
  let c = accent
  while (luminance(c) < 0.17 && t < 0.7) {
    t += 0.05
    c = mixHex(accent, '#ffffff', t)
  }
  return c
}

export function applyTheme(dark: boolean, accent: string) {
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  const eff = effectiveAccent(accent, dark)
  root.style.setProperty('--accent', eff)
  root.style.setProperty('--accent-base', accent)
  root.style.setProperty('--on-accent', readableOn(eff))
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b0d13' : accent)
}

interface ThemeState {
  dark: boolean
  accent: string
  toggle: () => void
  setDark: (d: boolean) => void
  setAccent: (hex: string) => void
}

const initialDark = (() => {
  try {
    const t = localStorage.getItem(KEY)
    if (t) return t === 'dark'
  } catch {
    /* ignore */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
})()

export const useTheme = create<ThemeState>()((set, get) => ({
  dark: initialDark,
  accent: '#1e3a8a',
  toggle: () => get().setDark(!get().dark),
  setDark: (dark) => {
    try {
      localStorage.setItem(KEY, dark ? 'dark' : 'light')
    } catch {
      /* ignore */
    }
    set({ dark })
    applyTheme(dark, get().accent)
  },
  setAccent: (accent) => {
    set({ accent })
    applyTheme(get().dark, accent)
  },
}))
