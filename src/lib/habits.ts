// Calcolo di streak e costanza per l'Habit Tracker.
import type { Habit, HabitLog } from '@/types'
import { addDays, parseYmd, startOfWeek, todayStr, ymd } from './dates'

export function logDatesByHabit(logs: HabitLog[]) {
  const map = new Map<string, Set<string>>()
  for (const l of logs) {
    if (!map.has(l.habitId)) map.set(l.habitId, new Set())
    map.get(l.habitId)!.add(l.date)
  }
  return map
}

const weekKey = (d: Date) => ymd(startOfWeek(d))

function weeklyCounts(dates: Set<string>) {
  const counts = new Map<string, number>()
  for (const s of dates) counts.set(weekKey(parseYmd(s)), (counts.get(weekKey(parseYmd(s))) || 0) + 1)
  return counts
}

/** Serie consecutiva: giorni (daily) o settimane che rispettano il target (weekly). */
export function habitStreak(h: Habit, dates: Set<string> | undefined, today = todayStr()): number {
  if (!dates || dates.size === 0) return 0
  if (h.frequency === 'daily') {
    let d = parseYmd(today)
    if (!dates.has(ymd(d))) d = addDays(d, -1) // oggi è ancora in corso: non rompe lo streak
    let n = 0
    while (dates.has(ymd(d))) {
      n++
      d = addDays(d, -1)
    }
    return n
  }
  const counts = weeklyCounts(dates)
  let w = startOfWeek(parseYmd(today))
  if ((counts.get(ymd(w)) || 0) < h.target) w = addDays(w, -7) // settimana corrente ancora aperta
  let n = 0
  while ((counts.get(ymd(w)) || 0) >= h.target) {
    n++
    w = addDays(w, -7)
  }
  return n
}

/** Completamento per settimana (0..1) su tutte le abitudini attive, ultime `weeks` settimane. */
export function weeklyConsistency(habits: Habit[], logs: HabitLog[], weeks = 8, today = todayStr()) {
  const byHabit = logDatesByHabit(logs)
  const thisWeek = startOfWeek(parseYmd(today))
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(thisWeek, -7 * (weeks - 1 - i))
    const days = Array.from({ length: 7 }, (_, k) => ymd(addDays(start, k)))
    let done = 0
    let expected = 0
    for (const h of habits) {
      const set = byHabit.get(h.id) || new Set<string>()
      const count = days.filter((d) => set.has(d)).length
      const exp = h.frequency === 'daily' ? 7 : h.target
      done += Math.min(count, exp)
      expected += exp
    }
    return { start: ymd(start), pct: expected ? Math.round((done / expected) * 100) : 0 }
  })
}

/** Quante volte fatta nella settimana corrente. */
export function doneThisWeek(dates: Set<string> | undefined, today = todayStr()) {
  if (!dates) return 0
  const start = startOfWeek(parseYmd(today))
  return Array.from({ length: 7 }, (_, k) => ymd(addDays(start, k))).filter((d) => dates.has(d)).length
}
