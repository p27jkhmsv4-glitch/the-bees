import {
  CalendarDays, GraduationCap, HeartHandshake, LayoutDashboard, NotebookPen, Palette, Plane, Settings, UserRound, Wallet,
} from 'lucide-react'
import type { ComponentType } from 'react'

export interface NavItem {
  path: string
  label: string
  icon: ComponentType<{ className?: string; size?: number | string }>
  /** Compare nella bottom bar mobile (le altre finiscono nel menu "Altro"). */
  primary?: boolean
}

export const NAV: NavItem[] = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard, primary: true },
  { path: '/finanze', label: 'Finanze', icon: Wallet, primary: true },
  { path: '/liste', label: 'Liste & Note', icon: NotebookPen, primary: true },
  { path: '/calendario', label: 'Calendario', icon: CalendarDays, primary: true },
  { path: '/studio', label: 'Università & Studio', icon: GraduationCap },
  { path: '/viaggi', label: 'Viaggi', icon: Plane },
  { path: '/hobby', label: 'Hobby', icon: Palette },
  { path: '/volontariato', label: 'Volontariato', icon: HeartHandshake },
  { path: '/personale', label: 'Personale', icon: UserRound },
  { path: '/impostazioni', label: 'Impostazioni', icon: Settings },
]
