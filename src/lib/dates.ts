// Helper per le date. Tutto in ora locale, formato "YYYY-MM-DD".

export const pad = (n: number) => String(n).padStart(2, '0')

export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const parseYmd = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export const todayStr = () => ymd(new Date())

export const addDays = (d: Date, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export const addDaysStr = (s: string, n: number) => ymd(addDays(parseYmd(s), n))

/** Aggiunge mesi mantenendo il giorno (con clamp a fine mese: 31 gen + 1 mese = 28/29 feb). */
export const addMonths = (d: Date, n: number) => {
  const day = d.getDate()
  const x = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()
  x.setDate(Math.min(day, last))
  return x
}

export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
export const endOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0)

/** Settimana italiana: parte da lunedì. */
export const startOfWeek = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = (x.getDay() + 6) % 7
  x.setDate(x.getDate() - dow)
  return x
}
export const endOfWeek = (d: Date) => addDays(startOfWeek(d), 6)

export const monthKey = (s: string) => s.slice(0, 7)
export const monthKeyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`

/** Differenza in giorni (b - a), robusta ai cambi di ora legale. */
export const diffDays = (a: string, b: string) =>
  Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / 86_400_000)

export const daysInMonth = (d: Date) => endOfMonth(d).getDate()

export const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
export const MONTHS_SHORT = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']

const LOCALE = 'it-IT'

export const fmtDate = (s: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat(LOCALE, opts).format(parseYmd(s))

export const fmtDateLong = (d: Date) =>
  new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d)

export const fmtMonthYear = (d: Date) =>
  new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' }).format(d)

export const fmtMonthShort = (d: Date) => new Intl.DateTimeFormat(LOCALE, { month: 'short' }).format(d)

/** "tra 3 giorni" / "oggi" / "ieri" / "3 giorni fa" */
export function relativeDays(dateStr: string, from = todayStr()) {
  const n = diffDays(from, dateStr)
  if (n === 0) return 'oggi'
  if (n === 1) return 'domani'
  if (n === -1) return 'ieri'
  return n > 0 ? `tra ${n} giorni` : `${-n} giorni fa`
}

/** Converte un numero seriale di Excel in "YYYY-MM-DD" (epoca 1899-12-30, calcolo in UTC). */
export function excelSerialToYmd(n: number) {
  const ms = Math.round((n - 25569) * 86_400_000)
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}
