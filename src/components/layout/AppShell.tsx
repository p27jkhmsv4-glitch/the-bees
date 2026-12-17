// Guscio dell'app: sidebar collassabile (desktop/iPad), bottom bar + drawer "Altro" (smartphone), topbar con sync e tema.
import { useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, Check, ChevronsLeft, ChevronsRight, Cloud, CloudOff, Ellipsis, HardDrive, Moon, RefreshCw, Sun, Timer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { navigate, useRoute } from '@/lib/router'
import { useTheme } from '@/store/theme'
import { useSync, syncNow } from '@/lib/sync'
import { mmss, usePomodoro } from '@/features/study/pomodoro'
import { IconButton, Modal } from '@/components/ui'
import { NAV, type NavItem } from './nav'

const COLLAPSE_KEY = 'thebees:sidebar'

function Logo({ size = 34 }: { size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-xl bg-accent text-onaccent" style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" width={size * 0.62} height={size * 0.62} fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round">
        <path d="M32 8l20 11.5v23L32 54 12 42.5v-23z" />
        <circle cx="32" cy="31" r="6" fill="currentColor" stroke="none" />
      </svg>
    </span>
  )
}

function isActive(item: NavItem, route: string) {
  return item.path === '/' ? route === '/' : route.startsWith(item.path)
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const route = useRoute()
  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface transition-[width] duration-200 md:flex',
        collapsed ? 'w-[4.75rem]' : 'w-[15.5rem]',
      )}
    >
      <div className={cn('flex h-16 items-center gap-2.5 px-4', collapsed && 'justify-center px-0')}>
        <Logo />
        {!collapsed && <span className="text-lg font-extrabold tracking-tight">The Bees</span>}
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Sezioni">
        {NAV.map((item) => {
          const active = isActive(item, route)
          const Icon = item.icon
          return (
            <a
              key={item.path}
              href={`#${item.path}`}
              title={collapsed ? item.label : undefined}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                collapsed && 'justify-center px-0',
                active ? 'bg-accent text-onaccent shadow-sm' : 'text-muted hover:bg-surface2 hover:text-fg',
                item.path === '/impostazioni' && 'mt-3',
              )}
            >
              <Icon size={19} className="shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </a>
          )
        })}
      </nav>
      <div className={cn('border-t border-line p-3', collapsed && 'flex justify-center')}>
        <button
          type="button"
          onClick={onToggle}
          className={cn('flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-muted transition hover:bg-surface2 hover:text-fg', collapsed && 'w-auto px-2.5')}
          aria-label={collapsed ? 'Espandi barra laterale' : 'Comprimi barra laterale'}
        >
          {collapsed ? <ChevronsRight size={17} /> : <ChevronsLeft size={17} />}
          {!collapsed && 'Comprimi'}
        </button>
      </div>
    </aside>
  )
}

function SyncBadge() {
  const { configured, user, status, error } = useSync()
  let icon = <HardDrive size={14} />
  let label = 'Solo locale'
  let cls = 'text-muted'
  if (configured && !user) {
    icon = <CloudOff size={14} />
    label = 'Accedi per sincronizzare'
  } else if (configured && user) {
    if (status === 'syncing') {
      icon = <RefreshCw size={14} className="animate-spin" />
      label = 'Sincronizzo…'
      cls = 'text-accent'
    } else if (status === 'error') {
      icon = <AlertTriangle size={14} />
      label = 'Errore sync'
      cls = 'text-danger'
    } else {
      icon = <Check size={14} />
      label = 'Sincronizzato'
      cls = 'text-ok'
    }
  }
  return (
    <button
      type="button"
      onClick={() => (configured && user ? void syncNow() : navigate('/impostazioni'))}
      title={error || label}
      className={cn('hidden h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold transition hover:bg-surface2 sm:inline-flex', cls)}
    >
      {configured && user ? <Cloud size={14} className="hidden" /> : null}
      {icon}
      {label}
    </button>
  )
}

function PomodoroPill() {
  const route = useRoute()
  const p = usePomodoro()
  if (!p.active || route === '/studio') return null
  return (
    <a
      href="#/studio"
      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-bold tabular-nums text-onaccent"
      title="Timer Pomodoro"
    >
      <Timer size={14} className={p.state.running ? 'animate-pulse' : ''} />
      {mmss(p.remainingMs)}
    </a>
  )
}

function Topbar() {
  const route = useRoute()
  const { dark, toggle } = useTheme()
  const current = NAV.find((n) => isActive(n, route)) || NAV[0]
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-bg/80 px-4 backdrop-blur-md sm:h-16 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 md:hidden">
        <Logo size={28} />
        <span className="truncate text-base font-extrabold tracking-tight">{current.label}</span>
      </div>
      <div className="hidden flex-1 md:block" />
      <PomodoroPill />
      <SyncBadge />
      <IconButton
        label={dark ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
        onClick={toggle}
        className="!size-9 border border-line bg-surface"
      >
        {dark ? <Sun size={17} /> : <Moon size={17} />}
      </IconButton>
    </header>
  )
}

function BottomBar() {
  const route = useRoute()
  const [more, setMore] = useState(false)
  useEffect(() => setMore(false), [route])
  const primary = NAV.filter((n) => n.primary)
  const rest = NAV.filter((n) => !n.primary)
  const restActive = rest.some((n) => isActive(n, route))
  return (
    <>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden" aria-label="Navigazione principale">
        <ul className="mx-auto flex max-w-lg items-stretch justify-around px-1 pt-1.5">
          {primary.map((item) => {
            const active = isActive(item, route)
            const Icon = item.icon
            return (
              <li key={item.path} className="flex-1">
                <a href={`#${item.path}`} className={cn('flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10.5px] font-semibold', active ? 'text-accent' : 'text-muted')}>
                  <span className={cn('grid h-7 w-12 place-items-center rounded-full transition', active && 'bg-accent/15')}>
                    <Icon size={19} />
                  </span>
                  {item.label.split(' ')[0]}
                </a>
              </li>
            )
          })}
          <li className="flex-1">
            <button type="button" onClick={() => setMore(true)} className={cn('flex w-full cursor-pointer flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10.5px] font-semibold', restActive ? 'text-accent' : 'text-muted')}>
              <span className={cn('grid h-7 w-12 place-items-center rounded-full transition', restActive && 'bg-accent/15')}>
                <Ellipsis size={19} />
              </span>
              Altro
            </button>
          </li>
        </ul>
      </nav>
      <Modal open={more} onClose={() => setMore(false)} title="Sezioni">
        <div className="grid grid-cols-2 gap-2.5">
          {rest.map((item) => {
            const Icon = item.icon
            const active = isActive(item, route)
            return (
              <a
                key={item.path}
                href={`#${item.path}`}
                className={cn('flex items-center gap-3 rounded-2xl border p-3.5 text-sm font-semibold', active ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-surface2')}
              >
                <Icon size={19} />
                {item.label}
              </a>
            )
          })}
        </div>
      </Modal>
    </>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => {
    const saved = localStorage.getItem(COLLAPSE_KEY)
    return saved !== null ? saved === '1' : window.innerWidth < 1280
  })
  const toggle = () =>
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1')
      return !c
    })
  return (
    <div className="min-h-dvh">
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className={cn('flex min-h-dvh flex-col transition-[padding] duration-200', collapsed ? 'md:pl-[4.75rem]' : 'md:pl-[15.5rem]')}>
        <Topbar />
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 pt-4 pb-28 sm:px-6 sm:pt-6 md:pb-10">{children}</main>
      </div>
      <BottomBar />
    </div>
  )
}
