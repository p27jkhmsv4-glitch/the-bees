// Hook di dominio condivisi tra più sezioni (Homepage, Studio, Finanze…).
import { useMemo } from 'react'
import { useCol, useSettings } from '@/store/store'
import { monthKeyOf, monthKey } from '@/lib/dates'
import { makeCtx, spentInMonth } from '@/lib/finance'
import { sum } from '@/lib/utils'
import { COUNTRIES } from '@/lib/countries'

/** Avanzamento verso la laurea: CFU degli esami superati / CFU totali + media ponderata. */
export function useDegree() {
  const exams = useCol('exams')
  const { degree } = useSettings()
  return useMemo(() => {
    const passed = exams.filter((e) => e.passed)
    const earned = sum(passed.map((e) => e.cfu))
    const graded = passed.filter((e) => typeof e.grade === 'number')
    const gradedCfu = sum(graded.map((e) => e.cfu))
    const avg = gradedCfu ? sum(graded.map((e) => (e.grade as number) * e.cfu)) / gradedCfu : null
    const total = Math.max(1, degree.totalCfu)
    return { earned, total, pct: Math.min(1, earned / total), avg, remaining: Math.max(0, total - earned), name: degree.name }
  }, [exams, degree])
}

/** Spesa del mese corrente rispetto al budget. */
export function useBudget(ref: Date = new Date()) {
  const txs = useCol('transactions')
  const cats = useCol('categories')
  const { monthlyBudget } = useSettings()
  const key = monthKeyOf(ref)
  return useMemo(() => {
    const spent = spentInMonth(txs, makeCtx(cats), key)
    return { spent, budget: monthlyBudget, pct: monthlyBudget ? spent / monthlyBudget : 0, left: monthlyBudget - spent, key }
  }, [txs, cats, monthlyBudget, key])
}

/** Minuti di studio nel mese (timer + manuali). */
export function useStudyMonth(ref: Date = new Date()) {
  const sessions = useCol('sessions')
  const key = monthKeyOf(ref)
  return useMemo(() => {
    const month = sessions.filter((s) => monthKey(s.date) === key)
    const timer = sum(month.filter((s) => s.source === 'timer').map((s) => s.minutes))
    const manual = sum(month.filter((s) => s.source === 'manual').map((s) => s.minutes))
    return { minutes: timer + manual, timer, manual }
  }, [sessions, key])
}

export function useWorldProgress() {
  const trips = useCol('trips')
  return useMemo(() => {
    const visited = new Set(trips.filter((t) => t.status === 'visited').map((t) => t.country))
    return { visited: visited.size, total: COUNTRIES.length, pct: visited.size / COUNTRIES.length }
  }, [trips])
}
