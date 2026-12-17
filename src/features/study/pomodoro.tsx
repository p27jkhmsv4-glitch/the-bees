// Timer Pomodoro globale (vive in App, quindi continua a girare mentre navighi in altre sezioni).
// Si basa su timestamp (endsAt) e non su un contatore: resta preciso anche con la scheda in background
// e sopravvive al refresh (stato in localStorage). A fine "focus" salva da solo la sessione di studio.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { actions, useSettings } from '@/store/store'
import { todayStr } from '@/lib/dates'
import type { PomodoroConfig } from '@/types'
import { toast } from '@/components/ui/feedback'

export type Phase = 'focus' | 'short' | 'long'

interface Persist {
  phase: Phase
  running: boolean
  endsAt: number | null
  remainingMs: number
  /** Cicli di focus completati nel giro corrente */
  cycle: number
  taskLabel: string
  subject: string
  /** Durata totale della fase corrente (per calcolare i minuti effettivi e l'anello). */
  totalMs: number
}

const KEY = 'thebees:pomodoro'
const phaseMs = (p: Phase, cfg: PomodoroConfig) => (p === 'focus' ? cfg.focus : p === 'short' ? cfg.short : cfg.long) * 60_000

function initial(cfg: PomodoroConfig): Persist {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as Persist
  } catch {
    /* ignore */
  }
  return { phase: 'focus', running: false, endsAt: null, remainingMs: phaseMs('focus', cfg), cycle: 0, taskLabel: '', subject: '', totalMs: phaseMs('focus', cfg) }
}

function beep() {
  try {
    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    ;[0, 0.22, 0.44].forEach((t, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 660 + i * 110
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.2)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + t)
      o.stop(ctx.currentTime + t + 0.22)
    })
  } catch {
    /* audio non disponibile */
  }
}

export interface PomodoroApi {
  state: Persist
  remainingMs: number
  start: () => void
  pause: () => void
  reset: () => void
  /** Termina subito la fase; se è un focus con almeno 1 minuto trascorso salva la sessione parziale. */
  finish: () => void
  setPhase: (p: Phase) => void
  setTask: (taskLabel: string, subject?: string) => void
  active: boolean
}

const Ctx = createContext<PomodoroApi | null>(null)
export const usePomodoro = () => useContext(Ctx)!

export function PomodoroProvider({ children }: { children: ReactNode }) {
  const cfg = useSettings().pomodoro
  const [st, setSt] = useState<Persist>(() => initial(cfg))
  const [now, setNow] = useState(Date.now())
  const stRef = useRef(st)
  stRef.current = st

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(st)), [st])

  useEffect(() => {
    if (!st.running) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [st.running])

  const remainingMs = st.running && st.endsAt ? Math.max(0, st.endsAt - now) : st.remainingMs

  const saveSession = useCallback((minutes: number, s: Persist) => {
    if (minutes < 1) return
    actions().upsert('sessions', {
      date: todayStr(), minutes, source: 'timer', subject: s.subject || undefined, taskLabel: s.taskLabel || undefined,
    })
  }, [])

  /** Passa alla fase successiva dopo il completamento (o lo "skip"). */
  const advance = useCallback((completed: boolean, minutesDone: number) => {
    const s = stRef.current
    if (s.phase === 'focus') {
      saveSession(minutesDone, s)
      const cycle = completed ? s.cycle + 1 : s.cycle
      const phase: Phase = completed && cycle % cfg.cyclesBeforeLong === 0 ? 'long' : 'short'
      const ms = phaseMs(phase, cfg)
      setSt({ ...s, phase, cycle, running: cfg.autoStart, endsAt: cfg.autoStart ? Date.now() + ms : null, remainingMs: ms, totalMs: ms })
    } else {
      const ms = phaseMs('focus', cfg)
      setSt({ ...s, phase: 'focus', running: cfg.autoStart, endsAt: cfg.autoStart ? Date.now() + ms : null, remainingMs: ms, totalMs: ms })
    }
  }, [cfg, saveSession])

  // Completamento naturale del timer
  useEffect(() => {
    if (st.running && st.endsAt && now >= st.endsAt) {
      beep()
      if (st.phase === 'focus') toast(`Focus completato: +${Math.round(st.totalMs / 60000)} min di studio registrati`)
      else toast('Pausa finita: si riparte!', 'info')
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(st.phase === 'focus' ? 'Focus completato' : 'Pausa finita')
      }
      advance(true, Math.round(st.totalMs / 60000))
    }
  }, [now, st, advance])

  // Titolo scheda con il conto alla rovescia
  useEffect(() => {
    const base = 'The Bees'
    if (st.running) {
      const m = Math.floor(remainingMs / 60000)
      const s = Math.floor((remainingMs % 60000) / 1000)
      document.title = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} · ${st.phase === 'focus' ? 'Focus' : 'Pausa'} — ${base}`
    } else document.title = base
  }, [st.running, st.phase, remainingMs])

  const api = useMemo<PomodoroApi>(
    () => ({
      state: st,
      remainingMs,
      active: st.running || st.remainingMs < st.totalMs,
      start: () => {
        if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
        setSt((s) => ({ ...s, running: true, endsAt: Date.now() + s.remainingMs }))
        setNow(Date.now())
      },
      pause: () => setSt((s) => ({ ...s, running: false, remainingMs: Math.max(0, (s.endsAt || Date.now()) - Date.now()), endsAt: null })),
      reset: () => setSt((s) => ({ ...s, running: false, endsAt: null, remainingMs: phaseMs(s.phase, cfg), totalMs: phaseMs(s.phase, cfg) })),
      finish: () => {
        const s = stRef.current
        const left = s.running && s.endsAt ? Math.max(0, s.endsAt - Date.now()) : s.remainingMs
        const elapsedMin = Math.round((s.totalMs - left) / 60000)
        if (s.phase === 'focus' && elapsedMin >= 1) toast(`Sessione salvata: ${elapsedMin} min`)
        advance(false, elapsedMin)
      },
      setPhase: (p) => setSt((s) => ({ ...s, phase: p, running: false, endsAt: null, remainingMs: phaseMs(p, cfg), totalMs: phaseMs(p, cfg) })),
      setTask: (taskLabel, subject = '') => setSt((s) => ({ ...s, taskLabel, subject })),
    }),
    [st, remainingMs, cfg, advance],
  )

  // Se la durata viene cambiata nelle impostazioni mentre il timer è fermo e intatto, aggiorna il display.
  useEffect(() => {
    setSt((s) => (!s.running && s.remainingMs === s.totalMs ? { ...s, remainingMs: phaseMs(s.phase, cfg), totalMs: phaseMs(s.phase, cfg) } : s))
  }, [cfg.focus, cfg.short, cfg.long])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export const mmss = (ms: number) => {
  const total = Math.ceil(ms / 1000)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
