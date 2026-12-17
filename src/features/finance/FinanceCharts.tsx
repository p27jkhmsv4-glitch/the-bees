// Grafici interattivi delle Finanze (Recharts). I colori usano le variabili CSS del tema → seguono dark mode e accento.
import {
  Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { fmtEur, fmtEur0 } from '@/lib/utils'
import { MONTHS_SHORT } from '@/lib/dates'

interface TipProps {
  active?: boolean
  payload?: { name?: string; value?: number | string; color?: string; dataKey?: string; payload?: Record<string, unknown> }[]
  label?: string | number
  labelFormatter?: (l: string | number) => string
  hide?: string[]
}

/** Tooltip in stile card, riusato da tutti i grafici. */
function ChartTip({ active, payload, label, labelFormatter, hide = [] }: TipProps) {
  if (!active || !payload?.length) return null
  const rows = payload.filter((p) => p.value !== null && p.value !== undefined && !hide.includes(String(p.dataKey)))
  if (!rows.length) return null
  return (
    <div className="card !rounded-xl px-3 py-2 text-xs shadow-lg">
      {label !== undefined && <div className="mb-1 font-bold">{labelFormatter ? labelFormatter(label) : label}</div>}
      {rows.map((p) => (
        <div key={String(p.dataKey) + p.name} className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{p.name}</span>
          <span className="ml-auto pl-3 font-bold tabular-nums">{fmtEur(Number(p.value))}</span>
        </div>
      ))}
    </div>
  )
}

const axisMoney = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : String(v))
const grid = <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.07} />

// 1) Spesa del mese: barre giornaliere + curva cumulata + linea del budget
export function MonthSpendChart({ data, budget }: { data: { day: number; daily: number; total: number | null }[]; budget: number }) {
  const max = Math.max(budget, ...data.map((d) => d.total ?? 0)) * 1.08
  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        {grid}
        <XAxis dataKey="day" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} />
        <YAxis tickLine={false} axisLine={false} tickFormatter={axisMoney} domain={[0, max]} width={44} />
        <Tooltip content={<ChartTip labelFormatter={(l) => `Giorno ${l}`} />} cursor={{ fill: 'currentColor', fillOpacity: 0.05 }} />
        <ReferenceLine y={budget} stroke="var(--danger)" strokeDasharray="5 5" label={{ value: `Budget ${fmtEur0(budget)}`, position: 'insideTopLeft', fill: 'var(--danger)', fontSize: 11 }} />
        <Bar dataKey="daily" name="Spesa del giorno" fill="var(--accent)" fillOpacity={0.35} radius={[4, 4, 0, 0]} />
        <Area type="monotone" dataKey="total" name="Totale cumulato" stroke="var(--accent)" strokeWidth={2.5} fill="url(#spendFill)" connectNulls={false} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

// 2) Torta delle categorie (donut)
export function CategoryPie({ data }: { data: { id: string; name: string; color: string; value: number }[] }) {
  const total = data.reduce((a, b) => a + b.value, 0)
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,220px)_1fr]">
      <div className="relative mx-auto h-[210px] w-full max-w-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={<ChartTip />} />
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="94%" paddingAngle={2} stroke="var(--surface)" strokeWidth={2} isAnimationActive>
              {data.map((d) => <Cell key={d.id} fill={d.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="eyebrow">Totale</div>
            <div className="text-lg font-extrabold tabular-nums">{fmtEur0(total)}</div>
          </div>
        </div>
      </div>
      <ul className="max-h-[210px] space-y-1.5 overflow-y-auto pr-1">
        {data.map((d) => (
          <li key={d.id} className="flex items-center gap-2 text-sm">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
            <span className="min-w-0 flex-1 truncate font-medium">{d.name}</span>
            <span className="text-xs text-muted tabular-nums">{total ? Math.round((d.value / total) * 100) : 0}%</span>
            <span className="w-20 text-right font-bold tabular-nums">{fmtEur0(d.value)}</span>
          </li>
        ))}
        {data.length === 0 && <li className="text-sm text-muted">Nessuna spesa in questo mese.</li>}
      </ul>
    </div>
  )
}

// 3) Entrate vs uscite degli ultimi 6 mesi
export function SixMonthsChart({ data }: { data: { key: string; date: Date; income: number; expense: number }[] }) {
  const rows = data.map((d) => ({ name: MONTHS_SHORT[d.date.getMonth()], Entrate: d.income, Uscite: d.expense }))
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={4}>
        {grid}
        <XAxis dataKey="name" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} tickFormatter={axisMoney} width={44} />
        <Tooltip content={<ChartTip />} cursor={{ fill: 'currentColor', fillOpacity: 0.05 }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Entrate" fill="var(--ok)" radius={[6, 6, 0, 0]} maxBarSize={28} />
        <Bar dataKey="Uscite" fill="var(--accent)" radius={[6, 6, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  )
}

// 4) Confronto annuale: barre dell'anno scelto + linea delle uscite dell'anno precedente
export function YearChart({
  curr, prev, year,
}: { curr: { month: number; income: number; expense: number }[]; prev: { month: number; expense: number }[]; year: number }) {
  const rows = curr.map((c, i) => ({ name: MONTHS_SHORT[c.month], [`Entrate ${year}`]: c.income, [`Uscite ${year}`]: c.expense, [`Uscite ${year - 1}`]: prev[i].expense }))
  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        {grid}
        <XAxis dataKey="name" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} tickFormatter={axisMoney} width={44} />
        <Tooltip content={<ChartTip />} cursor={{ fill: 'currentColor', fillOpacity: 0.05 }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey={`Entrate ${year}`} fill="var(--ok)" fillOpacity={0.85} radius={[5, 5, 0, 0]} maxBarSize={18} />
        <Bar dataKey={`Uscite ${year}`} fill="var(--accent)" radius={[5, 5, 0, 0]} maxBarSize={18} />
        <Line type="monotone" dataKey={`Uscite ${year - 1}`} stroke="var(--warn)" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 2.5 }} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}
