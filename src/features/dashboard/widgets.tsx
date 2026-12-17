// Widget della Homepage. Ognuno legge i propri dati dallo store; il registro `WIDGETS` alla fine
// associa id → titolo, icona, larghezze consentite e componente.
import { useEffect, useMemo, useState, type ComponentType } from 'react'
import {
  Area, AreaChart, ResponsiveContainer, ReferenceLine, XAxis, YAxis,
} from 'recharts'
import {
  CalendarClock, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Clock, Flame, Hourglass, ListChecks,
  Sun, Target, Wallet, Plane, CheckCircle2, MapPin, Repeat2,
} from 'lucide-react'
import type { WidgetId } from '@/types'
import { useCol, useSettings } from '@/store/store'
import { Card, EmptyState, Progress } from '@/components/ui'
import { navigate } from '@/lib/router'
import { useUi } from '@/store/ui'
import {
  addDaysStr, daysInMonth, diffDays, fmtDate, fmtDateLong, monthKeyOf, relativeDays, todayStr,
} from '@/lib/dates'
import { buildEntries } from '@/lib/calendar'
import { occurrencesBetween } from '@/lib/recurrence'
import { COUNTRY_BY_CODE, flag } from '@/lib/countries'
import { budgetTone, cumulativeDaily, makeCtx } from '@/lib/finance'
import { flattenItems, itemProgress, sortNotes } from '@/lib/notes'
import { mdExcerpt } from '@/lib/markdown'
import { habitStreak, logDatesByHabit } from '@/lib/habits'
import { cn, fmtEur, fmtEur0, fmtNum } from '@/lib/utils'
import { useBudget, useDegree, useStudyMonth, useWorldProgress } from '../shared'
import { DueChip, PriorityBadge, StatusDot } from '../notes/parts'
import { setStatus, toggleHabit } from '../notes/actions'
import { useStore } from '@/store/store'

// ── Meteo (Open-Meteo, nessuna chiave API). Attivo solo se l'utente imposta una città. ──
interface Weather { temp: number; code: number; city: string }
const WEATHER_TTL = 30 * 60_000

function useWeather(city: string) {
  const [w, setW] = useState<Weather | null>(null)
  useEffect(() => {
    if (!city.trim()) return setW(null)
    const key = `thebees:weather:${city.trim().toLowerCase()}`
    try {
      const c = JSON.parse(localStorage.getItem(key) || 'null') as { at: number; w: Weather } | null
      if (c && Date.now() - c.at < WEATHER_TTL) return setW(c.w)
    } catch { /* ignore */ }
    let cancelled = false
    ;(async () => {
      try {
        const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=it`)).json()
        const place = g.results?.[0]
        if (!place) return
        const f = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code&timezone=auto`)).json()
        const out: Weather = { temp: f.current.temperature_2m, code: f.current.weather_code, city: place.name }
        localStorage.setItem(key, JSON.stringify({ at: Date.now(), w: out }))
        if (!cancelled) setW(out)
      } catch { /* offline: nessun meteo */ }
    })()
    return () => { cancelled = true }
  }, [city])
  return w
}

function weatherInfo(code: number): { label: string; Icon: ComponentType<{ size?: number; className?: string }> } {
  if (code === 0) return { label: 'Sereno', Icon: Sun }
  if (code <= 2) return { label: 'Poco nuvoloso', Icon: CloudSun }
  if (code === 3) return { label: 'Nuvoloso', Icon: Cloud }
  if (code === 45 || code === 48) return { label: 'Nebbia', Icon: CloudFog }
  if (code >= 51 && code <= 57) return { label: 'Pioviggine', Icon: CloudDrizzle }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Pioggia', Icon: CloudRain }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Neve', Icon: CloudSnow }
  if (code >= 95) return { label: 'Temporale', Icon: CloudLightning }
  return { label: 'Variabile', Icon: Cloud }
}

// ── 1. Data e ora ────────────────────────────────────────────────────────────
function ClockWidget() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  const city = useSettings().weatherCity
  const w = useWeather(city)
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  const info = w ? weatherInfo(w.code) : null
  return (
    <Card title="Adesso" icon={Clock} className="h-full">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <div className="text-[56px] leading-none font-extrabold tracking-tight tabular-nums sm:text-7xl">
            {hh}:{mm}
            <span className="ml-1 text-2xl font-bold text-muted sm:text-3xl">{ss}</span>
          </div>
          <div className="mt-2 text-sm font-medium text-muted first-letter:uppercase">{fmtDateLong(now)}</div>
        </div>
        {info && w ? (
          <div className="flex items-center gap-3 rounded-2xl bg-surface2 px-4 py-3">
            <info.Icon size={34} className="text-accent" />
            <div>
              <div className="text-2xl font-extrabold tabular-nums">{Math.round(w.temp)}°</div>
              <div className="text-xs text-muted">{info.label} · {w.city}</div>
            </div>
          </div>
        ) : (
          !city && (
            <button type="button" onClick={() => navigate('/impostazioni')} className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-muted hover:text-accent">
              <MapPin size={13} /> Aggiungi il meteo
            </button>
          )
        )}
      </div>
    </Card>
  )
}

// ── 2. Obiettivi ─────────────────────────────────────────────────────────────
function GoalRow({ label, value, detail, color }: { label: string; value: number; detail: string; color?: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-xs font-medium text-muted tabular-nums">{detail}</span>
      </div>
      <Progress value={value} color={color} height={9} />
    </div>
  )
}

function GoalsWidget() {
  const degree = useDegree()
  const study = useStudyMonth()
  const goalH = useSettings().studyGoalHours
  const savings = useCol('savings')
  const world = useWorldProgress()
  const emergency = savings.find((s) => s.kind === 'emergency')
  return (
    <Card title="Obiettivi" icon={Target} className="h-full" action={<a href="#/studio" className="text-xs font-semibold text-muted hover:text-accent">Dettagli</a>}>
      <div className="space-y-4">
        <div>
          <div className="mb-1 flex items-baseline justify-between">
            <span className="text-sm font-semibold">{degree.name}</span>
            <span className="text-2xl font-extrabold tabular-nums">{Math.round(degree.pct * 100)}%</span>
          </div>
          <Progress value={degree.pct} height={12} />
          <div className="mt-1.5 text-xs text-muted tabular-nums">
            {degree.earned} / {degree.total} CFU{degree.avg ? ` · media ${fmtNum(degree.avg)}` : ''}
          </div>
        </div>
        <GoalRow label="Studio del mese" value={study.minutes / 60 / Math.max(1, goalH)} detail={`${fmtNum(study.minutes / 60)} / ${goalH} h`} />
        {emergency && <GoalRow label="Fondo di emergenza" value={emergency.saved / emergency.target} detail={`${fmtEur0(emergency.saved)} / ${fmtEur0(emergency.target)}`} color={emergency.color} />}
        <GoalRow label="Mondo esplorato" value={world.pct} detail={`${world.visited} / ${world.total} paesi`} color="#0891b2" />
      </div>
    </Card>
  )
}

// ── 3. Liste pinnate ─────────────────────────────────────────────────────────
function PinnedWidget() {
  const notes = useCol('notes')
  const tags = useCol('tags')
  const setOpen = useUi((s) => s.setOpenNote)
  const pinned = useMemo(() => sortNotes(notes.filter((n) => n.pinnedHome), tags), [notes, tags])
  const open = (id: string) => {
    setOpen(id)
    navigate('/liste')
  }
  return (
    <Card title="Liste in evidenza" icon={ListChecks} className="h-full" action={<a href="#/liste" className="text-xs font-semibold text-muted hover:text-accent">Tutte</a>}>
      {pinned.length === 0 ? (
        <EmptyState icon={ListChecks}>Nessuna lista pinnata. Attiva "Mostra in Homepage" su una lista o nota.</EmptyState>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {pinned.map((n) => {
            const prog = itemProgress(n.items)
            const rows = flattenItems(n.items).filter((f) => f.item.text.trim())
            const open_ = rows.filter((f) => f.item.status !== 'done')
            const shown = [...open_, ...rows.filter((f) => f.item.status === 'done')].slice(0, 6)
            return (
              <div key={n.id} className="rounded-2xl border border-line bg-surface2/60 p-3.5">
                <div className="mb-2 flex items-center gap-2">
                  <button type="button" onClick={() => open(n.id)} className="min-w-0 flex-1 cursor-pointer truncate text-left text-sm font-bold hover:text-accent">
                    {n.title || 'Senza titolo'}
                  </button>
                  <PriorityBadge priority={n.priority} compact />
                  {n.kind === 'list' && <span className="text-xs font-semibold text-muted tabular-nums">{prog.done}/{prog.total}</span>}
                </div>
                {n.kind === 'list' ? (
                  <>
                    {n.kind === 'list' && prog.total > 0 && <Progress value={prog.pct} height={5} className="mb-2.5" />}
                    <ul className="space-y-1.5">
                      {shown.map(({ item, depth }) => (
                        <li key={item.id} className="flex items-center gap-2" style={{ paddingLeft: depth * 16 }}>
                          <StatusDot status={item.status} onChange={(s) => setStatus(n.id, item.id, s)} size={18} />
                          <span className={cn('min-w-0 flex-1 truncate text-[13px]', item.status === 'done' && 'text-muted line-through')}>{item.text}</span>
                          <PriorityBadge priority={item.priority} compact />
                          <DueChip due={item.due} done={item.status === 'done'} />
                        </li>
                      ))}
                      {rows.length > shown.length && <li className="pl-7 text-xs text-muted">+{rows.length - shown.length} altre voci</li>}
                    </ul>
                  </>
                ) : (
                  <p className="line-clamp-4 text-[13px] leading-relaxed text-muted">{mdExcerpt(n.body, 220)}</p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

// ── 4. Prossimi eventi ───────────────────────────────────────────────────────
function EventsWidget() {
  const events = useCol('events')
  const notes = useCol('notes')
  const trips = useCol('trips')
  const external = useStore((s) => s.external)
  const today = todayStr()
  const entries = useMemo(
    () =>
      buildEntries({ events, notes, trips, external }, today, addDaysStr(today, 30))
        .filter((e) => !e.done && e.kind !== 'trip')
        .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''))
        .slice(0, 6),
    [events, notes, trips, external, today],
  )
  return (
    <Card title="Prossimi impegni" icon={CalendarClock} className="h-full" action={<a href="#/calendario" className="text-xs font-semibold text-muted hover:text-accent">Calendario</a>}>
      {entries.length === 0 ? (
        <EmptyState icon={CalendarClock}>Nessun impegno nei prossimi 30 giorni.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {entries.map((e) => (
            <li key={e.key} className="flex items-center gap-3">
              <div className="grid w-11 shrink-0 place-items-center rounded-xl bg-surface2 py-1 text-center leading-tight">
                <span className="text-base font-extrabold tabular-nums">{fmtDate(e.date, { day: 'numeric' })}</span>
                <span className="text-[10px] font-bold uppercase text-muted">{fmtDate(e.date, { month: 'short' })}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: e.color }} />
                  <span className="truncate text-sm font-semibold">{e.title}</span>
                </div>
                <div className="truncate text-xs text-muted">
                  {relativeDays(e.date)}
                  {e.startTime ? ` · ${e.startTime}` : ''}
                  {e.kind === 'task' ? ' · scadenza' : ''}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ── 5. Countdown ─────────────────────────────────────────────────────────────
function CountdownWidget() {
  const trips = useCol('trips')
  const events = useCol('events')
  const today = todayStr()
  const items = useMemo(() => {
    const out: { key: string; label: string; date: string; end?: string; kind: 'trip' | 'event'; sub?: string }[] = []
    for (const t of trips) {
      if (t.startDate && (t.endDate || t.startDate) >= today) {
        out.push({ key: t.id, label: `${flag(t.country)} ${t.place}`, date: t.startDate, end: t.endDate, kind: 'trip', sub: COUNTRY_BY_CODE[t.country]?.name })
      }
    }
    for (const e of events) {
      if (!e.countdown) continue
      const next = occurrencesBetween(e.date, e.recurrence, today, addDaysStr(today, 366))[0]
      if (next) out.push({ key: e.id, label: e.title, date: next, kind: 'event', sub: e.startTime })
    }
    return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4)
  }, [trips, events, today])
  return (
    <Card title="Countdown" icon={Hourglass} className="h-full">
      {items.length === 0 ? (
        <EmptyState icon={Plane}>Aggiungi un viaggio con data o un evento con "countdown".</EmptyState>
      ) : (
        <ul className="space-y-2.5">
          {items.map((it, i) => {
            const n = diffDays(today, it.date)
            const ongoing = n <= 0 && it.end && it.end >= today
            return (
              <li key={it.key} className={cn('flex items-center gap-3 rounded-2xl p-2.5', i === 0 ? 'bg-accent text-onaccent' : 'bg-surface2')}>
                <div className="w-14 shrink-0 text-center leading-none">
                  <div className="text-3xl font-extrabold tabular-nums">{ongoing ? '•' : Math.max(0, n)}</div>
                  <div className={cn('mt-1 text-[10px] font-bold uppercase', i === 0 ? 'opacity-80' : 'text-muted')}>{ongoing ? 'in corso' : n === 1 ? 'giorno' : 'giorni'}</div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold">{it.label}</div>
                  <div className={cn('truncate text-xs', i === 0 ? 'opacity-80' : 'text-muted')}>
                    {fmtDate(it.date, { day: 'numeric', month: 'long' })}
                    {it.sub ? ` · ${it.sub}` : ''}
                  </div>
                </div>
                {it.kind === 'trip' ? <Plane size={16} className="shrink-0 opacity-70" /> : <CheckCircle2 size={16} className="shrink-0 opacity-70" />}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

// ── 6. Budget del mese ───────────────────────────────────────────────────────
function BudgetWidget() {
  const b = useBudget()
  const txs = useCol('transactions')
  const cats = useCol('categories')
  const now = new Date()
  const tone = budgetTone(b.pct)
  const data = useMemo(
    () => cumulativeDaily(txs, makeCtx(cats), monthKeyOf(now), daysInMonth(now), now.getDate()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [txs, cats, now.getDate()],
  )
  const daysLeft = daysInMonth(now) - now.getDate() + 1
  return (
    <Card title="Budget mensile" icon={Wallet} className="h-full" action={<a href="#/finanze" className="text-xs font-semibold text-muted hover:text-accent">Finanze</a>}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-3xl font-extrabold tracking-tight tabular-nums" style={{ color: b.pct >= 0.75 ? tone : undefined }}>{fmtEur(b.spent)}</div>
          <div className="text-xs text-muted">di {fmtEur0(b.budget)} · {Math.round(b.pct * 100)}%</div>
        </div>
        <div className="text-right text-xs text-muted">
          <div className={cn('text-sm font-bold', b.left < 0 ? 'text-danger' : 'text-fg')}>{b.left >= 0 ? fmtEur0(b.left) : `-${fmtEur0(-b.left)}`}</div>
          {b.left >= 0 ? `≈ ${fmtEur0(b.left / daysLeft)}/giorno` : 'oltre il budget'}
        </div>
      </div>
      <Progress value={Math.min(1, b.pct)} color={tone} height={10} className="mt-3" />
      <div className="mt-3 h-24">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="bw" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="day" hide />
            <YAxis hide domain={[0, Math.max(b.budget, b.spent) * 1.05]} />
            <ReferenceLine y={b.budget} stroke="var(--danger)" strokeDasharray="4 4" strokeOpacity={0.6} />
            <Area type="monotone" dataKey="total" stroke="var(--accent)" strokeWidth={2.5} fill="url(#bw)" connectNulls={false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

// ── 7. Abitudini di oggi ─────────────────────────────────────────────────────
function HabitsWidget() {
  const habits = useCol('habits').filter((h) => !h.archived)
  const logs = useCol('habitLogs')
  const today = todayStr()
  const by = useMemo(() => logDatesByHabit(logs), [logs])
  const doneToday = habits.filter((h) => by.get(h.id)?.has(today)).length
  return (
    <Card
      title="Abitudini di oggi"
      icon={Repeat2}
      className="h-full"
      action={habits.length ? <span className="chip border-line bg-surface2 text-muted tabular-nums">{doneToday}/{habits.length}</span> : undefined}
    >
      {habits.length === 0 ? (
        <EmptyState icon={Repeat2} action={<a href="#/personale" className="btn btn-sm">Crea abitudini</a>}>Nessuna abitudine attiva.</EmptyState>
      ) : (
        <>
          <Progress value={habits.length ? doneToday / habits.length : 0} height={6} className="mb-3" />
          <ul className="space-y-1.5">
            {habits.map((h) => {
              const done = by.get(h.id)?.has(today)
              const streak = habitStreak(h, by.get(h.id), today)
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => toggleHabit(h.id, today)}
                    className={cn('flex w-full cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-left transition active:scale-[0.99]', done ? 'border-transparent bg-ok/12' : 'border-line bg-surface2/60 hover:bg-surface2')}
                  >
                    <span className={cn('grid size-5 place-items-center rounded-full border-2', done ? 'border-ok bg-ok text-white' : 'border-muted/50')}>
                      {done && <CheckCircle2 size={13} strokeWidth={3} />}
                    </span>
                    <span className={cn('flex-1 truncate text-sm font-semibold', done && 'text-muted')}>{h.name}</span>
                    {streak > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-xs font-bold text-warn tabular-nums">
                        <Flame size={14} />{streak}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Card>
  )
}

// ── Registro ─────────────────────────────────────────────────────────────────
export interface WidgetDef {
  title: string
  icon: ComponentType<{ size?: number; className?: string }>
  /** Larghezze (in colonne) tra cui si può ciclare in modalità modifica. */
  spans: number[]
  Component: ComponentType
}

export const WIDGETS: Record<WidgetId, WidgetDef> = {
  clock: { title: 'Data e ora', icon: Clock, spans: [2, 3, 4], Component: ClockWidget },
  goals: { title: 'Obiettivi', icon: Target, spans: [1, 2, 3], Component: GoalsWidget },
  pinned: { title: 'Liste in evidenza', icon: ListChecks, spans: [2, 3, 4], Component: PinnedWidget },
  events: { title: 'Prossimi impegni', icon: CalendarClock, spans: [1, 2], Component: EventsWidget },
  countdown: { title: 'Countdown', icon: Hourglass, spans: [1, 2], Component: CountdownWidget },
  budget: { title: 'Budget mensile', icon: Wallet, spans: [1, 2], Component: BudgetWidget },
  habits: { title: 'Abitudini di oggi', icon: Repeat2, spans: [1, 2], Component: HabitsWidget },
}

export const WIDGET_IDS = Object.keys(WIDGETS) as WidgetId[]
