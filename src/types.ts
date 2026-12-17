// ─────────────────────────────────────────────────────────────────────────────
// Tipi di dominio dell'app. Ogni entità sincronizzabile estende `Base`:
//  - updatedAt  → last-write-wins nel merge locale ⇄ cloud
//  - deletedAt  → "soft delete" (tombstone) così le cancellazioni si propagano ai dispositivi
// Le date sono stringhe locali "YYYY-MM-DD", gli orari "HH:mm" (niente fusi orari da gestire).
// ─────────────────────────────────────────────────────────────────────────────

export type ID = string

export interface Base {
  id: ID
  updatedAt: number
  deletedAt?: number
}

/** Chiavi delle sezioni "tematiche" che filtrano automaticamente contenuti per tag. */
export type SectionKey = 'universita' | 'hobby' | 'volontariato' | 'personale'

// ── Liste & Note ─────────────────────────────────────────────────────────────
export type Status = 'tbd' | 'doing' | 'done'
export type Priority = 'alta' | 'media' | 'bassa' | 'bee'
export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'

/** Voce di una lista: può avere sotto-attività annidate (albero a profondità libera). */
export interface ListItem {
  id: ID
  text: string
  status: Status
  priority?: Priority
  due?: string
  recurrence?: Recurrence
  /** Quante volte è stata completata (utile per le voci ricorrenti). */
  completions?: number
  children: ListItem[]
}

export interface Note extends Base {
  kind: 'note' | 'list'
  title: string
  /** Markdown (solo per kind = 'note') */
  body: string
  /** Voci (solo per kind = 'list') */
  items: ListItem[]
  /** Stato manuale delle note; per le liste viene derivato dalle voci. */
  status: Status
  priority?: Priority
  due?: string
  tagIds: ID[]
  folderId?: ID
  /** Toggle "Mostra in Homepage" */
  pinnedHome: boolean
  createdAt: number
}

export interface Tag extends Base {
  name: string
  color: string
  /** I tag "importanti" fanno salire in cima le note che li usano. */
  important?: boolean
  /** Tag di sistema collegato a una sezione (non eliminabile). */
  section?: SectionKey
}

export interface Folder extends Base {
  name: string
  color?: string
}

// ── Finanze ──────────────────────────────────────────────────────────────────
export interface Account extends Base {
  name: string
  kind: 'bank' | 'broker' | 'card' | 'cash'
  color: string
  openingBalance: number
}

export interface Category extends Base {
  name: string
  color: string
  /** 'transfer' = movimenti interni/risparmio: esclusi da budget ed entrate/uscite. */
  kind: 'expense' | 'income' | 'transfer'
}

export interface Transaction extends Base {
  /** YYYY-MM-DD, senza ora */
  date: string
  /** Positivo = entrata, negativo = uscita */
  amount: number
  name: string
  categoryId?: ID
  note?: string
  accountId?: ID
}

export interface FixedCost extends Base {
  name: string
  amount: number
  /** Giorno del mese di addebito (1-28) */
  day: number
  frequency: 'monthly' | 'yearly'
  /** 1-12, solo per frequency = 'yearly' */
  month?: number
  accountId?: ID
  categoryId?: ID
  active: boolean
}

export interface SavingsGoal extends Base {
  name: string
  kind: 'emergency' | 'goal'
  target: number
  saved: number
  color: string
  deadline?: string
}

// ── Calendario ───────────────────────────────────────────────────────────────
export interface CalEvent extends Base {
  title: string
  date: string
  endDate?: string
  startTime?: string
  endTime?: string
  allDay: boolean
  location?: string
  notes?: string
  color?: string
  recurrence?: Recurrence
  /** Se true compare nei countdown della Homepage. */
  countdown?: boolean
  /** Valorizzato solo per gli eventi importati (ICS / Google): non vengono sincronizzati su Supabase. */
  source?: 'ics' | 'google'
}

// ── Università ───────────────────────────────────────────────────────────────
export interface StudySession extends Base {
  date: string
  minutes: number
  subject?: string
  source: 'timer' | 'manual'
  /** Task collegato al Pomodoro */
  taskLabel?: string
  note?: string
}

export interface Exam extends Base {
  name: string
  cfu: number
  grade?: number
  date?: string
  passed: boolean
}

export interface Bookmark extends Base {
  title: string
  url: string
  section: SectionKey
}

export interface Milestone extends Base {
  section: SectionKey
  title: string
  date?: string
  done: boolean
}

// ── Viaggi ───────────────────────────────────────────────────────────────────
export type Continent = 'EU' | 'AS' | 'AM' | 'OC' | 'AF'

export interface Trip extends Base {
  /** Città / località (testo libero) */
  place: string
  /** ISO 3166-1 alpha-2 */
  country: string
  status: 'visited' | 'wishlist'
  startDate?: string
  endDate?: string
  notes?: string
}

// ── Abitudini ────────────────────────────────────────────────────────────────
export interface Habit extends Base {
  name: string
  color: string
  frequency: 'daily' | 'weekly'
  /** Volte a settimana (solo weekly) */
  target: number
  archived?: boolean
}

export interface HabitLog extends Base {
  habitId: ID
  date: string
}

// ── Impostazioni ─────────────────────────────────────────────────────────────
export type WidgetId = 'clock' | 'goals' | 'pinned' | 'events' | 'countdown' | 'budget' | 'habits'

export interface WidgetLayout {
  id: WidgetId
  hidden: boolean
  /** Larghezza in colonne (1-4) */
  span: number
}

export interface PomodoroConfig {
  focus: number
  short: number
  long: number
  cyclesBeforeLong: number
  autoStart: boolean
}

export interface Settings extends Base {
  accent: string
  monthlyBudget: number
  degree: { name: string; totalCfu: number; targetDate?: string }
  studyGoalHours: number
  pomodoro: PomodoroConfig
  layout: WidgetLayout[]
  weatherCity: string
  ics: { url: string; proxy: string; lastFetch?: number }
  google: { clientId: string; calendarId: string }
}

// ── Stato globale ────────────────────────────────────────────────────────────
export interface CollectionMap {
  notes: Note
  tags: Tag
  folders: Folder
  accounts: Account
  categories: Category
  transactions: Transaction
  fixedCosts: FixedCost
  savings: SavingsGoal
  events: CalEvent
  sessions: StudySession
  exams: Exam
  bookmarks: Bookmark
  milestones: Milestone
  trips: Trip
  habits: Habit
  habitLogs: HabitLog
}

export type CollectionName = keyof CollectionMap

export type DataState = { [K in CollectionName]: CollectionMap[K][] } & {
  settings: Settings
}
