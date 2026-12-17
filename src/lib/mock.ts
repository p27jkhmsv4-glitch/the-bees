// Dati iniziali: `baseData()` = struttura minima (tag di sezione, categorie, conti, impostazioni);
// `demoData()` = base + dati realistici generati rispetto alla data di oggi, per testare subito
// grafici, liste, countdown e drag & drop. Tutto è deterministico (PRNG con seed fisso).
import type {
  Account, Bookmark, CalEvent, Category, DataState, Exam, Folder, Habit, HabitLog, ListItem, Milestone, Note,
  SavingsGoal, Settings, StudySession, Tag, Transaction, Trip, WidgetLayout, FixedCost,
} from '@/types'
import { addDays, addDaysStr, daysInMonth, pad, todayStr, ymd } from './dates'
import { seededRandom, uid } from './utils'

const T = () => Date.now()
const stamp = <X extends object>(x: X) => ({ ...x, updatedAt: T() })

export const DEFAULT_LAYOUT: WidgetLayout[] = [
  { id: 'clock', hidden: false, span: 2 },
  { id: 'goals', hidden: false, span: 2 },
  { id: 'pinned', hidden: false, span: 2 },
  { id: 'events', hidden: false, span: 1 },
  { id: 'countdown', hidden: false, span: 1 },
  { id: 'budget', hidden: false, span: 2 },
  { id: 'habits', hidden: false, span: 2 },
]

export const DEFAULT_ACCENT = '#1e3a8a'

export function defaultSettings(): Settings {
  return {
    id: 'main',
    updatedAt: T(),
    accent: DEFAULT_ACCENT,
    monthlyBudget: 650,
    degree: { name: 'Laurea triennale', totalCfu: 180 },
    studyGoalHours: 60,
    pomodoro: { focus: 25, short: 5, long: 15, cyclesBeforeLong: 4, autoStart: false },
    layout: DEFAULT_LAYOUT,
    weatherCity: '',
    ics: { url: '', proxy: '' },
    google: { clientId: '', calendarId: 'primary' },
  }
}

// ── Base ─────────────────────────────────────────────────────────────────────
const baseTags = (): Tag[] =>
  [
    { id: 'tag-universita', name: 'Università', color: '#4f46e5', section: 'universita' as const },
    { id: 'tag-hobby', name: 'Hobby', color: '#d97706', section: 'hobby' as const },
    { id: 'tag-volontariato', name: 'Volontariato', color: '#059669', section: 'volontariato' as const },
    { id: 'tag-personale', name: 'Personale', color: '#db2777', section: 'personale' as const },
    { id: 'tag-importante', name: 'Importante', color: '#dc2626', important: true },
  ].map(stamp) as Tag[]

const baseCategories = (): Category[] =>
  [
    { id: 'c-cibo', name: 'Cibo', color: '#f97316', kind: 'expense' },
    { id: 'c-trasporti', name: 'Trasporti', color: '#0ea5e9', kind: 'expense' },
    { id: 'c-svago', name: 'Svago', color: '#a855f7', kind: 'expense' },
    { id: 'c-shopping', name: 'Shopping', color: '#ec4899', kind: 'expense' },
    { id: 'c-salute', name: 'Salute', color: '#10b981', kind: 'expense' },
    { id: 'c-universita', name: 'Università', color: '#6366f1', kind: 'expense' },
    { id: 'c-abbonamenti', name: 'Abbonamenti', color: '#14b8a6', kind: 'expense' },
    { id: 'c-casa', name: 'Casa', color: '#eab308', kind: 'expense' },
    { id: 'c-viaggi', name: 'Viaggi', color: '#06b6d4', kind: 'expense' },
    { id: 'c-altro', name: 'Altro', color: '#94a3b8', kind: 'expense' },
    { id: 'c-stipendio', name: 'Stipendio', color: '#22c55e', kind: 'income' },
    { id: 'c-extra', name: 'Altre entrate', color: '#84cc16', kind: 'income' },
    { id: 'c-risparmio', name: 'Risparmio / Trasferimenti', color: '#64748b', kind: 'transfer' },
  ].map(stamp) as Category[]

const baseAccounts = (): Account[] =>
  [
    { id: 'a-tr', name: 'Trade Republic', kind: 'broker', color: '#6366f1', openingBalance: 0 },
    { id: 'a-intesa', name: 'Intesa Sanpaolo', kind: 'bank', color: '#16a34a', openingBalance: 0 },
    { id: 'a-revolut', name: 'Revolut', kind: 'card', color: '#0ea5e9', openingBalance: 0 },
  ].map(stamp) as Account[]

export function baseData(): DataState {
  return {
    notes: [], tags: baseTags(), folders: [], accounts: baseAccounts(), categories: baseCategories(),
    transactions: [], fixedCosts: [], savings: [], events: [], sessions: [], exams: [], bookmarks: [],
    milestones: [], trips: [], habits: [], habitLogs: [], settings: defaultSettings(),
  }
}

// ── Demo ─────────────────────────────────────────────────────────────────────
const item = (text: string, extra: Partial<ListItem> = {}, children: ListItem[] = []): ListItem => ({
  id: uid(), text, status: 'tbd', children, ...extra,
})

function demoNotes(today: string): Note[] {
  const d = (n: number) => addDaysStr(today, n)
  const mk = (n: Partial<Note> & Pick<Note, 'title' | 'kind'>): Note => ({
    id: uid(), body: '', items: [], status: 'tbd', tagIds: [], pinnedHome: false, createdAt: T(), updatedAt: T(), ...n,
  })
  return [
    mk({
      kind: 'list', title: 'Opzioni magistrale', tagIds: ['tag-universita'], folderId: 'f-studio', pinnedHome: true, priority: 'media',
      items: [
        item('Data Science & Analytics', { priority: 'media' }, [
          item('Verificare requisiti di accesso (CFU)', { status: 'done' }),
          item('Confrontare piano di studi', { status: 'doing' }),
          item('Parlare con un tutor'),
        ]),
        item('Economia e Management', {}, [item('Leggere il bando'), item('Open day online')]),
        item('Statistica per le decisioni', { priority: 'bassa' }),
        item('Magistrale all\'estero (Erasmus)', { priority: 'bee' }),
      ],
    }),
    mk({
      kind: 'list', title: 'Da fare questa settimana', tagIds: ['tag-importante'], folderId: 'f-studio', pinnedHome: true, priority: 'alta',
      items: [
        item('Consegnare il progetto di gruppo', { priority: 'alta', due: d(5), status: 'doing' }, [
          item('Rifinire le slide', { status: 'done' }),
          item('Revisione finale con il gruppo', { due: d(4) }),
        ]),
        item('Prenotare il dentista', { priority: 'media', due: d(1) }),
        item('Ripasso statistica — capitoli 5-7', { priority: 'alta', due: d(8), status: 'doing' }),
        item('Chiamare nonna', { priority: 'bassa' }),
        item('Idea: app per organizzare gli appunti', { priority: 'bee' }),
      ],
    }),
    mk({
      kind: 'list', title: 'Bollette & abbonamenti', tagIds: ['tag-casa'], folderId: 'f-casa',
      items: [
        item('Bolletta luce', { due: d(6), recurrence: 'monthly', priority: 'media' }),
        item('Bolletta gas', { due: d(11), recurrence: 'monthly', priority: 'media' }),
        item('Abbonamento palestra', { due: d(15), recurrence: 'monthly' }),
        item('Assicurazione scooter', { due: d(80), recurrence: 'yearly', priority: 'alta' }),
        item('Pulizia filtri', { due: d(3), recurrence: 'weekly', priority: 'bassa' }),
      ],
    }),
    mk({
      kind: 'note', title: 'Appunti — Analisi dei dati', tagIds: ['tag-universita'], folderId: 'f-studio',
      body: [
        '## Concetti chiave', '',
        'La **regressione lineare** modella la relazione tra una variabile risposta e uno o più predittori.', '',
        '- Ipotesi: linearità, omoschedasticità, indipendenza',
        '- Metrica principale: ==R² aggiustato==',
        '- Verificare sempre i residui', '',
        '> [!TIP]', '> Prima di fidarti del modello guarda il grafico dei residui.', '',
        '> [!WARNING]', '> Correlazione ≠ causalità.', '',
        '### Link utili', '',
        '- [Documentazione scikit-learn](https://scikit-learn.org)',
        '- https://www.khanacademy.org/math/statistics-probability', '',
        '```python', 'model = LinearRegression().fit(X, y)', '```',
      ].join('\n'),
    }),
    mk({
      kind: 'list', title: 'Spesa', tagIds: ['tag-casa'], folderId: 'f-casa',
      items: ['Latte', 'Uova', 'Pasta integrale', 'Pomodori', 'Yogurt greco'].map((t, i) => item(t, { status: i < 2 ? 'done' : 'tbd' })),
    }),
    mk({
      kind: 'list', title: 'Idee Bee 🐝', tagIds: ['tag-hobby'], folderId: 'f-tempo', priority: 'bee',
      items: [
        item('Provare un corso di ceramica', { priority: 'bee' }),
        item('Impara 10 accordi di chitarra', { priority: 'bee' }),
        item('Fotografare l\'alba dal lungomare', { priority: 'bee' }),
        item('Playlist per correre', { priority: 'bee', status: 'done' }),
      ],
    }),
    mk({
      kind: 'list', title: 'Volontariato — attività del mese', tagIds: ['tag-volontariato'], folderId: 'f-tempo', pinnedHome: false,
      items: [
        item('Turno distribuzione pasti', { due: d(2), recurrence: 'weekly', priority: 'media' }),
        item('Preparare locandina raccolta fondi', { due: d(9), priority: 'alta', status: 'doing' }),
        item('Riunione coordinamento', { due: d(16) }),
      ],
    }),
    mk({
      kind: 'note', title: 'Obiettivi personali', tagIds: ['tag-personale', 'tag-importante'], folderId: 'f-tempo', priority: 'alta',
      body: ['## Priorità del trimestre', '', '1. Chiudere gli esami in sospeso', '2. ==Scegliere la magistrale==', '3. Routine di sonno regolare', '',
        '> [!NOTE]', '> Rivedere gli obiettivi ogni domenica sera.'].join('\n'),
    }),
    mk({
      kind: 'list', title: 'Valigia Lisbona', tagIds: ['tag-viaggi'], folderId: 'f-tempo',
      items: ['Documenti', 'Caricatore + power bank', 'Scarpe comode', 'Costume', 'Adattatore'].map((t) => item(t)),
    }),
  ]
}

function demoTags(): Tag[] {
  return [
    { id: 'tag-casa', name: 'Casa', color: '#ca8a04' },
    { id: 'tag-viaggi', name: 'Viaggi', color: '#0891b2' },
  ].map(stamp) as Tag[]
}

function demoFolders(): Folder[] {
  return [
    { id: 'f-studio', name: 'Studio' },
    { id: 'f-casa', name: 'Casa & soldi' },
    { id: 'f-tempo', name: 'Tempo libero' },
  ].map(stamp) as Folder[]
}

/** 13 mesi di movimenti realistici su 3 conti. */
function demoTransactions(): Transaction[] {
  const rnd = seededRandom(42)
  const pick = <X,>(a: X[]) => a[Math.floor(rnd() * a.length)]
  const money = (min: number, max: number) => Math.round((min + rnd() * (max - min)) * 100) / 100
  const pools = [
    { cat: 'c-cibo', w: 42, min: 3, max: 36, names: ['Esselunga', 'Conad', 'Lidl', 'Pizzeria da Gigi', 'Bar Centrale', 'Kebab Istanbul', 'Sushi Zen', 'Panificio', 'Carrefour'] },
    { cat: 'c-trasporti', w: 12, min: 3, max: 28, names: ['Trenitalia', 'Uber', 'Benzina', 'Bike sharing'] },
    { cat: 'c-svago', w: 18, min: 6, max: 42, names: ['Cinema', 'Birra con amici', 'Steam', 'Concerto', 'Bowling'] },
    { cat: 'c-shopping', w: 10, min: 10, max: 70, names: ['Zara', 'Amazon', 'Decathlon', 'Feltrinelli', 'H&M'] },
    { cat: 'c-salute', w: 4, min: 8, max: 45, names: ['Farmacia', 'Parafarmacia'] },
    { cat: 'c-universita', w: 7, min: 4, max: 38, names: ['Cartoleria', 'Fotocopie', 'Libro di testo'] },
  ]
  const totalW = pools.reduce((a, p) => a + p.w, 0)
  const fixed: { day: number; name: string; amount: number; cat: string; acc: string }[] = [
    { day: 3, name: 'Palestra', amount: 29, cat: 'c-abbonamenti', acc: 'a-intesa' },
    { day: 5, name: 'Abbonamento mezzi', amount: 22, cat: 'c-trasporti', acc: 'a-intesa' },
    { day: 8, name: 'Netflix', amount: 12.99, cat: 'c-abbonamenti', acc: 'a-revolut' },
    { day: 12, name: 'Spotify', amount: 10.99, cat: 'c-abbonamenti', acc: 'a-revolut' },
    { day: 14, name: 'Piano telefonico', amount: 9.99, cat: 'c-abbonamenti', acc: 'a-intesa' },
    { day: 18, name: 'iCloud', amount: 2.99, cat: 'c-abbonamenti', acc: 'a-revolut' },
  ]
  const out: Transaction[] = []
  const now = new Date()
  const today = todayStr()
  let n = 0
  const add = (date: string, amount: number, name: string, categoryId: string, accountId: string, note?: string) => {
    if (date > today) return
    out.push({ id: `t-${date}-${n++}`, date, amount: Math.round(amount * 100) / 100, name, categoryId, accountId, note, updatedAt: T() })
  }
  for (let m = 12; m >= 0; m--) {
    const first = new Date(now.getFullYear(), now.getMonth() - m, 1)
    const ym = `${first.getFullYear()}-${pad(first.getMonth() + 1)}`
    const days = daysInMonth(first)
    for (const f of fixed) add(`${ym}-${pad(f.day)}`, -f.amount, f.name, f.cat, f.acc)
    add(`${ym}-${pad(Math.min(27, days))}`, money(820, 880), 'Lavoro part-time', 'c-stipendio', 'a-intesa')
    if (rnd() < 0.4) add(`${ym}-${pad(Math.floor(5 + rnd() * 20))}`, money(20, 120), pick(['Regalo', 'Rimborso', 'Vendita usato']), 'c-extra', 'a-revolut')
    // Piano di accumulo: trasferimento Intesa → Trade Republic
    add(`${ym}-${pad(Math.min(28, days))}`, -100, 'Piano di accumulo (PAC)', 'c-risparmio', 'a-intesa')
    add(`${ym}-${pad(Math.min(28, days))}`, 100, 'Piano di accumulo (PAC)', 'c-risparmio', 'a-tr')
    // Ricarica mensile della carta Revolut dal conto Intesa
    add(`${ym}-${pad(2)}`, -300, 'Ricarica Revolut', 'c-risparmio', 'a-intesa')
    add(`${ym}-${pad(2)}`, 300, 'Ricarica Revolut', 'c-risparmio', 'a-revolut')
    // Spese variabili giornaliere
    for (let day = 1; day <= days; day++) {
      if (rnd() > 0.58) continue
      let r = rnd() * totalW
      const pool = pools.find((p) => (r -= p.w) <= 0) || pools[0]
      add(`${ym}-${pad(day)}`, -money(pool.min, pool.max), pick(pool.names), pool.cat, rnd() < 0.75 ? 'a-revolut' : 'a-intesa')
    }
    if (m === 7) add(`${ym}-${pad(12)}`, -214.5, 'Weekend Barcellona', 'c-viaggi', 'a-revolut', 'Volo + hotel')
    if (m === 3) add(`${ym}-${pad(9)}`, -168, 'Tasse universitarie', 'c-universita', 'a-intesa', 'Seconda rata')
    if (m === 10) add(`${ym}-${pad(19)}`, -129.9, 'Cuffie wireless', 'c-shopping', 'a-revolut')
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

function demoFixedCosts(): FixedCost[] {
  return [
    { name: 'Palestra', amount: 29, day: 3, frequency: 'monthly', accountId: 'a-intesa', categoryId: 'c-abbonamenti' },
    { name: 'Abbonamento mezzi', amount: 22, day: 5, frequency: 'monthly', accountId: 'a-intesa', categoryId: 'c-trasporti' },
    { name: 'Netflix', amount: 12.99, day: 8, frequency: 'monthly', accountId: 'a-revolut', categoryId: 'c-abbonamenti' },
    { name: 'Spotify', amount: 10.99, day: 12, frequency: 'monthly', accountId: 'a-revolut', categoryId: 'c-abbonamenti' },
    { name: 'Piano telefonico', amount: 9.99, day: 14, frequency: 'monthly', accountId: 'a-intesa', categoryId: 'c-abbonamenti' },
    { name: 'iCloud', amount: 2.99, day: 18, frequency: 'monthly', accountId: 'a-revolut', categoryId: 'c-abbonamenti' },
    { name: 'Assicurazione scooter', amount: 186, day: 20, frequency: 'yearly', month: 3, accountId: 'a-intesa', categoryId: 'c-trasporti' },
  ].map((f) => stamp({ id: uid(), active: true, ...f })) as FixedCost[]
}

function demoSavings(): SavingsGoal[] {
  return [
    { name: 'Fondo di emergenza', kind: 'emergency', target: 3000, saved: 1850, color: '#16a34a' },
    { name: 'Viaggio in Giappone', kind: 'goal', target: 2500, saved: 780, color: '#e11d48', deadline: addDaysStr(todayStr(), 150) },
    { name: 'Nuovo laptop', kind: 'goal', target: 1200, saved: 540, color: '#7c3aed' },
  ].map((s) => stamp({ id: uid(), ...s })) as SavingsGoal[]
}

function demoEvents(today: string): CalEvent[] {
  const d = (n: number) => addDaysStr(today, n)
  const ev = (e: Partial<CalEvent> & Pick<CalEvent, 'title' | 'date'>): CalEvent =>
    stamp({ id: uid(), allDay: !e.startTime, ...e }) as CalEvent
  return [
    ev({ title: 'Esame — Analisi dei dati', date: d(9), startTime: '09:00', endTime: '11:00', location: 'Aula Magna', countdown: true, color: '#1e3a8a' }),
    ev({ title: 'Dentista', date: d(3), startTime: '16:30', endTime: '17:15', location: 'Studio Rossi', color: '#0ea5e9' }),
    ev({ title: 'Riunione volontariato', date: d(2), startTime: '18:30', endTime: '20:00', recurrence: 'weekly', color: '#059669', location: 'Sede associazione' }),
    ev({ title: 'Compleanno di Marco', date: d(12), countdown: true, color: '#db2777' }),
    ev({ title: 'Cena con amici', date: d(1), startTime: '20:30', endTime: '23:00', color: '#d97706' }),
    ev({ title: 'Open day magistrale', date: d(21), startTime: '10:00', endTime: '13:00', countdown: true, color: '#4f46e5' }),
    ev({ title: 'Lezione di recupero', date: d(-4), startTime: '14:00', endTime: '16:00', color: '#1e3a8a' }),
    ev({ title: 'Corsa 10 km', date: d(-1), startTime: '07:30', endTime: '08:30', color: '#16a34a' }),
  ]
}

const EXAMS: [string, number, number | undefined][] = [
  ['Matematica generale', 9, 28], ['Informatica di base', 6, 30], ['Economia politica', 9, 26], ['Statistica I', 9, 27],
  ['Diritto privato', 6, 24], ['Inglese B2', 3, undefined], ['Programmazione', 12, 29], ['Basi di dati', 9, 30],
  ['Statistica II', 9, 25], ['Ragioneria', 6, 27], ['Marketing', 6, 28], ['Informatica gestionale', 9, 30],
  ['Tirocinio', 6, undefined], ['Macroeconomia', 9, 26], ['Organizzazione aziendale', 6, 27],
]

function demoExams(today: string): Exam[] {
  const passed = EXAMS.map(([name, cfu, grade], i) =>
    stamp({ id: uid(), name, cfu, grade, passed: true, date: addDaysStr(today, -30 * (EXAMS.length - i)) }),
  )
  const planned = [
    stamp({ id: uid(), name: 'Analisi dei dati', cfu: 9, passed: false, date: addDaysStr(today, 9) }),
    stamp({ id: uid(), name: 'Diritto commerciale', cfu: 6, passed: false, date: addDaysStr(today, 34) }),
  ]
  return [...passed, ...planned] as Exam[]
}

function demoSessions(): StudySession[] {
  const rnd = seededRandom(7)
  const subjects = ['Analisi dei dati', 'Diritto commerciale', 'Inglese', 'Tesi']
  const out: StudySession[] = []
  for (let i = 0; i < 80; i++) {
    const date = ymd(addDays(new Date(), -i))
    const count = rnd() < 0.25 ? 0 : rnd() < 0.55 ? 1 : 2
    for (let k = 0; k < count; k++) {
      const timer = rnd() < 0.68
      out.push({
        id: `s-${i}-${k}`, date, source: timer ? 'timer' : 'manual', updatedAt: T(),
        minutes: timer ? 25 * (1 + Math.floor(rnd() * 4)) : 30 + 15 * Math.floor(rnd() * 7),
        subject: subjects[Math.floor(rnd() * subjects.length)],
      })
    }
  }
  return out
}

function demoBookmarks(): Bookmark[] {
  const b = (section: Bookmark['section'], title: string, url: string): Bookmark => stamp({ id: uid(), section, title, url }) as Bookmark
  return [
    b('universita', 'Google Scholar', 'https://scholar.google.com'),
    b('universita', 'Khan Academy — Statistica', 'https://www.khanacademy.org/math/statistics-probability'),
    b('universita', 'Coursera', 'https://www.coursera.org'),
    b('universita', 'Wikipedia', 'https://it.wikipedia.org'),
    b('hobby', 'Tutorial di fotografia', 'https://www.youtube.com'),
    b('hobby', 'Tablature chitarra', 'https://www.ultimate-guitar.com'),
    b('volontariato', 'Portale del volontariato', 'https://www.volontariato.gov.it'),
    b('personale', 'Lista letture', 'https://www.goodreads.com'),
  ]
}

function demoMilestones(today: string): Milestone[] {
  const m = (section: Milestone['section'], title: string, done: boolean, date?: string): Milestone =>
    stamp({ id: uid(), section, title, done, date }) as Milestone
  return [
    m('hobby', 'Primi 10 km di corsa', true, addDaysStr(today, -40)),
    m('hobby', 'Mezza maratona', false, addDaysStr(today, 120)),
    m('hobby', 'Prima canzone completa alla chitarra', false),
    m('volontariato', '50 ore di volontariato', true, addDaysStr(today, -90)),
    m('volontariato', '100 ore di volontariato', false, addDaysStr(today, 200)),
    m('personale', 'Leggere 12 libri in un anno', false, addDaysStr(today, 180)),
    m('personale', 'Patente nautica', true, addDaysStr(today, -200)),
  ]
}

function demoTrips(today: string): Trip[] {
  const t = (place: string, country: string, status: Trip['status'], startDate?: string, endDate?: string, notes?: string): Trip =>
    stamp({ id: uid(), place, country, status, startDate, endDate, notes }) as Trip
  return [
    t('Roma', 'IT', 'visited', addDaysStr(today, -700), addDaysStr(today, -697)),
    t('Sicilia', 'IT', 'visited', addDaysStr(today, -520), addDaysStr(today, -512)),
    t('Parigi', 'FR', 'visited', addDaysStr(today, -480), addDaysStr(today, -476)),
    t('Barcellona', 'ES', 'visited', addDaysStr(today, -230), addDaysStr(today, -227)),
    t('Madrid', 'ES', 'visited'),
    t('Berlino', 'DE', 'visited'),
    t('Londra', 'GB', 'visited'),
    t('Amsterdam', 'NL', 'visited'),
    t('Vienna', 'AT', 'visited'),
    t('Praga', 'CZ', 'visited'),
    t('Budapest', 'HU', 'visited'),
    t('Atene', 'GR', 'visited'),
    t('Dubrovnik', 'HR', 'visited'),
    t('Zurigo', 'CH', 'visited'),
    t('Porto', 'PT', 'visited'),
    t('Istanbul', 'TR', 'visited'),
    t('Marrakech', 'MA', 'visited'),
    t('New York', 'US', 'visited'),
    t('Lisbona', 'PT', 'wishlist', addDaysStr(today, 34), addDaysStr(today, 38), 'Volo prenotato, manca l\'hotel'),
    t('Tokyo', 'JP', 'wishlist', addDaysStr(today, 150), addDaysStr(today, 164), 'Fioritura dei ciliegi'),
    t('Reykjavik', 'IS', 'wishlist'),
    t('Sydney', 'AU', 'wishlist'),
    t('Bangkok', 'TH', 'wishlist'),
    t('Cusco', 'PE', 'wishlist'),
    t('Il Cairo', 'EG', 'wishlist'),
    t('Vancouver', 'CA', 'wishlist'),
    t('Seoul', 'KR', 'wishlist'),
    t('Tromsø', 'NO', 'wishlist'),
  ]
}

function demoHabits(): { habits: Habit[]; logs: HabitLog[] } {
  const rnd = seededRandom(99)
  const habits = [
    { id: 'h-lettura', name: 'Lettura 20 min', color: '#6366f1', frequency: 'daily' as const, target: 7 },
    { id: 'h-allenamento', name: 'Allenamento', color: '#16a34a', frequency: 'weekly' as const, target: 3 },
    { id: 'h-meditazione', name: 'Meditazione', color: '#d97706', frequency: 'daily' as const, target: 7 },
    { id: 'h-acqua', name: 'Acqua 2 L', color: '#0ea5e9', frequency: 'daily' as const, target: 7 },
  ].map(stamp) as Habit[]
  const logs: HabitLog[] = []
  for (let i = 0; i < 70; i++) {
    const date = ymd(addDays(new Date(), -i))
    const dow = addDays(new Date(), -i).getDay()
    // Lettura: serie recente di 6 giorni consecutivi per mostrare lo streak
    if (i < 6 || rnd() < 0.7) logs.push({ id: `hl-l-${i}`, habitId: 'h-lettura', date, updatedAt: T() })
    if ((dow === 1 || dow === 3 || dow === 6) && rnd() < 0.85) logs.push({ id: `hl-a-${i}`, habitId: 'h-allenamento', date, updatedAt: T() })
    if (i > 0 && rnd() < 0.5) logs.push({ id: `hl-m-${i}`, habitId: 'h-meditazione', date, updatedAt: T() })
    if (i < 3 || rnd() < 0.62) logs.push({ id: `hl-w-${i}`, habitId: 'h-acqua', date, updatedAt: T() })
  }
  return { habits, logs }
}

export function demoData(): DataState {
  const base = baseData()
  const today = todayStr()
  const { habits, logs } = demoHabits()
  return {
    ...base,
    // Saldi iniziali di esempio (il saldo mostrato = iniziale + movimenti)
    accounts: base.accounts.map((a) => ({ ...a, openingBalance: { 'a-tr': 2400, 'a-intesa': 900, 'a-revolut': 180 }[a.id] ?? 0 })),
    tags: [...base.tags, ...demoTags()],
    folders: demoFolders(),
    notes: demoNotes(today),
    transactions: demoTransactions(),
    fixedCosts: demoFixedCosts(),
    savings: demoSavings(),
    events: demoEvents(today),
    sessions: demoSessions(),
    exams: demoExams(today),
    bookmarks: demoBookmarks(),
    milestones: demoMilestones(today),
    trips: demoTrips(today),
    habits,
    habitLogs: logs,
  }
}
