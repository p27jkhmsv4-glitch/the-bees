import { lazy, Suspense, useEffect } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { FeedbackHost } from '@/components/ui'
import { PomodoroProvider } from '@/features/study/pomodoro'
import { useRoute } from '@/lib/router'
import { initSync } from '@/lib/sync'
import { useSettings } from '@/store/store'
import { useTheme } from '@/store/theme'
import { refreshExternalCalendars } from '@/features/calendar/external'

// Ogni sezione è un chunk separato (caricamento on-demand → avvio veloce, specie su mobile).
const Dashboard = lazy(() => import('@/features/dashboard/DashboardPage'))
const Finance = lazy(() => import('@/features/finance/FinancePage'))
const Notes = lazy(() => import('@/features/notes/NotesPage'))
const CalendarPage = lazy(() => import('@/features/calendar/CalendarPage'))
const Study = lazy(() => import('@/features/study/StudyPage'))
const Travel = lazy(() => import('@/features/travel/TravelPage'))
const SectionPage = lazy(() => import('@/features/sections/SectionPage'))
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'))

function Router() {
  const route = useRoute()
  switch (route) {
    case '/finanze': return <Finance />
    case '/liste': return <Notes />
    case '/calendario': return <CalendarPage />
    case '/studio': return <Study />
    case '/viaggi': return <Travel />
    case '/hobby': return <SectionPage section="hobby" />
    case '/volontariato': return <SectionPage section="volontariato" />
    case '/personale': return <SectionPage section="personale" />
    case '/impostazioni': return <SettingsPage />
    default: return <Dashboard />
  }
}

export default function App() {
  const accent = useSettings().accent
  const setAccent = useTheme((s) => s.setAccent)

  // Il colore d'accento vive nelle impostazioni (sincronizzate): ogni modifica aggiorna le variabili CSS.
  useEffect(() => setAccent(accent), [accent, setAccent])

  useEffect(() => {
    initSync()
    void refreshExternalCalendars(false)
  }, [])

  return (
    <PomodoroProvider>
      <AppShell>
        <Suspense fallback={<div className="grid h-64 place-items-center text-sm text-muted">Caricamento…</div>}>
          <Router />
        </Suspense>
      </AppShell>
      <FeedbackHost />
    </PomodoroProvider>
  )
}
