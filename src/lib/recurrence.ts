import type { Recurrence } from '@/types'
import { addDays, addMonths, parseYmd, todayStr, ymd } from './dates'

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  none: 'Nessuna',
  daily: 'Ogni giorno',
  weekly: 'Ogni settimana',
  monthly: 'Ogni mese',
  yearly: 'Ogni anno',
}

/** i-esima occorrenza (i = 0 → data di partenza). Per i mesi ancora il giorno originale. */
export function nthOccurrence(start: string, rule: Recurrence | undefined, i: number): string {
  const d = parseYmd(start)
  switch (rule) {
    case 'daily':
      return ymd(addDays(d, i))
    case 'weekly':
      return ymd(addDays(d, 7 * i))
    case 'monthly':
      return ymd(addMonths(d, i))
    case 'yearly':
      return ymd(addMonths(d, 12 * i))
    default:
      return start
  }
}

/** Tutte le occorrenze comprese in [from, to] (estremi inclusi). */
export function occurrencesBetween(
  start: string,
  rule: Recurrence | undefined,
  from: string,
  to: string,
  limit = 2500,
): string[] {
  if (!rule || rule === 'none') return start >= from && start <= to ? [start] : []
  const out: string[] = []
  for (let i = 0; i < limit; i++) {
    const d = nthOccurrence(start, rule, i)
    if (d > to) break
    if (d >= from) out.push(d)
  }
  return out
}

/**
 * Prossima scadenza dopo aver completato una voce ricorrente:
 * avanza di un ciclo e, se la data è ancora nel passato, continua finché non arriva a oggi o dopo.
 */
export function nextDueAfterCompletion(due: string, rule: Recurrence): string {
  const today = todayStr()
  let i = 1
  let next = nthOccurrence(due, rule, i)
  while (next < today && i < 5000) next = nthOccurrence(due, rule, ++i)
  return next
}
