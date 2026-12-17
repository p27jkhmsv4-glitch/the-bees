// Viaggi: mete Visitate / Wishlist, % di esplorazione per continente (paesi visitati ÷ paesi del continente) e countdown.
import { useMemo, useState } from 'react'
import { CalendarDays, Globe2, MapPin, Plane, Plus, Star, Trash2 } from 'lucide-react'
import type { Continent, Trip } from '@/types'
import { actions, useCol } from '@/store/store'
import { Button, Card, EmptyState, Field, Modal, PageHeader, Progress, Ring, Segmented } from '@/components/ui'
import { confirmDialog } from '@/components/ui/feedback'
import { COUNTRIES_PER_CONTINENT, COUNTRIES, COUNTRIES_SORTED, COUNTRY_BY_CODE, CONTINENTS, flag } from '@/lib/countries'
import { diffDays, fmtDate, todayStr } from '@/lib/dates'
import { cn } from '@/lib/utils'

type Draft = Omit<Trip, 'updatedAt' | 'deletedAt'>

const CONTINENT_COLOR: Record<Continent, string> = { EU: '#2563eb', AS: '#db2777', AM: '#059669', OC: '#0891b2', AF: '#d97706' }

function TripForm({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const exists = useCol('trips').some((t) => t.id === initial.id)
  const [t, setT] = useState<Draft>(initial)
  const set = (p: Partial<Draft>) => setT((x) => ({ ...x, ...p }))
  const valid = t.place.trim() && t.country
  return (
    <Modal
      open
      onClose={onClose}
      title={exists ? 'Modifica meta' : 'Nuova meta'}
      footer={
        <>
          {exists && <Button variant="danger" className="mr-auto" onClick={async () => { if (await confirmDialog({ message: `Eliminare "${t.place}"?`, confirmLabel: 'Elimina', danger: true })) { actions().remove('trips', t.id); onClose() } }}><Trash2 size={15} /> Elimina</Button>}
          <Button onClick={onClose}>Annulla</Button>
          <Button variant="primary" disabled={!valid} onClick={() => { actions().upsert('trips', { ...t, place: t.place.trim(), endDate: t.endDate && t.startDate && t.endDate >= t.startDate ? t.endDate : undefined }); onClose() }}>Salva</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented className="w-full [&>button]:flex-1" value={t.status} onChange={(s) => set({ status: s })} options={[{ value: 'visited', label: 'Visitata', icon: MapPin }, { value: 'wishlist', label: 'Wishlist / Da vedere', icon: Star }]} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Città / località"><input autoFocus className="input" placeholder="es. Lisbona" value={t.place} onChange={(e) => set({ place: e.target.value })} /></Field>
          <Field label="Paese">
            <select className="input" value={t.country} onChange={(e) => set({ country: e.target.value })}>
              <option value="">Scegli…</option>
              {CONTINENTS.map((c) => (
                <optgroup key={c.key} label={c.label}>
                  {COUNTRIES_SORTED.filter((x) => x.continent === c.key).map((x) => <option key={x.code} value={x.code}>{flag(x.code)} {x.name}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label={t.status === 'wishlist' ? 'Partenza prevista' : 'Dal'}><input type="date" className="input" value={t.startDate || ''} onChange={(e) => set({ startDate: e.target.value || undefined })} /></Field>
          <Field label="Al"><input type="date" className="input" min={t.startDate} value={t.endDate || ''} onChange={(e) => set({ endDate: e.target.value || undefined })} /></Field>
        </div>
        {t.status === 'wishlist' && <p className="text-xs text-muted">Se inserisci una data futura il viaggio compare nei countdown della Homepage e nel Calendario.</p>}
        <Field label="Note"><textarea className="input min-h-20" value={t.notes || ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Facoltativo" /></Field>
      </div>
    </Modal>
  )
}

function TripCard({ t, onClick }: { t: Trip; onClick: () => void }) {
  const c = COUNTRY_BY_CODE[t.country]
  const today = todayStr()
  const upcoming = t.startDate && t.startDate >= today
  return (
    <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-line bg-surface2/50 p-3 text-left transition hover:bg-surface2">
      <span className="text-3xl leading-none">{flag(t.country)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{t.place}</span>
        <span className="block truncate text-xs text-muted">
          {c?.name}
          {t.startDate && ` · ${fmtDate(t.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}${t.endDate ? ` → ${fmtDate(t.endDate, { day: 'numeric', month: 'short' })}` : ''}`}
        </span>
      </span>
      {upcoming && <span className="chip border-accent/30 bg-accent/10 text-accent">tra {diffDays(today, t.startDate!)} g</span>}
    </button>
  )
}

export default function TravelPage() {
  const trips = useCol('trips')
  const [form, setForm] = useState<Draft | null>(null)
  const [tab, setTab] = useState<'visited' | 'wishlist'>('visited')
  const today = todayStr()

  const stats = useMemo(() => {
    const visited = new Set(trips.filter((t) => t.status === 'visited').map((t) => t.country))
    const wish = new Set(trips.filter((t) => t.status === 'wishlist').map((t) => t.country))
    return CONTINENTS.map((c) => {
      const v = [...visited].filter((code) => COUNTRY_BY_CODE[code]?.continent === c.key)
      const w = [...wish].filter((code) => COUNTRY_BY_CODE[code]?.continent === c.key && !visited.has(code))
      const total = COUNTRIES_PER_CONTINENT[c.key]
      return { ...c, visited: v, wish: w, total, pct: total ? v.length / total : 0 }
    })
  }, [trips])

  const worldVisited = new Set(trips.filter((t) => t.status === 'visited').map((t) => t.country)).size
  const upcoming = useMemo(
    () => trips.filter((t) => t.startDate && (t.endDate || t.startDate) >= today).sort((a, b) => a.startDate!.localeCompare(b.startDate!)),
    [trips, today],
  )
  const visitedList = trips.filter((t) => t.status === 'visited').sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '') || a.place.localeCompare(b.place))
  const wishList = trips.filter((t) => t.status === 'wishlist').sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999') || a.place.localeCompare(b.place))
  const newTrip = (status: Trip['status']): Draft => ({ id: crypto.randomUUID(), place: '', country: '', status })

  return (
    <>
      <PageHeader
        title="Viaggi"
        subtitle={`${worldVisited} paesi visitati su ${COUNTRIES.length} · ${trips.filter((t) => t.status === 'wishlist').length} mete in wishlist`}
        actions={<Button size="sm" variant="primary" onClick={() => setForm(newTrip(tab))}><Plus size={15} /> Nuova meta</Button>}
      />

      {/* Countdown */}
      {upcoming.length > 0 && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {upcoming.slice(0, 4).map((t, i) => {
            const n = diffDays(today, t.startDate!)
            const ongoing = n <= 0
            return (
              <button key={t.id} type="button" onClick={() => setForm(t)} className={cn('card flex cursor-pointer items-center gap-4 p-4 text-left transition hover:-translate-y-0.5', i === 0 && '!border-transparent !bg-accent text-onaccent')}>
                <div className="w-16 shrink-0 text-center leading-none">
                  <div className="text-4xl font-extrabold tabular-nums">{ongoing ? '•' : n}</div>
                  <div className={cn('mt-1 text-[10px] font-bold uppercase', i === 0 ? 'opacity-80' : 'text-muted')}>{ongoing ? 'in corso' : n === 1 ? 'giorno' : 'giorni'}</div>
                </div>
                <div className="min-w-0">
                  <div className="truncate text-base font-extrabold">{flag(t.country)} {t.place}</div>
                  <div className={cn('flex items-center gap-1 text-xs', i === 0 ? 'opacity-80' : 'text-muted')}><CalendarDays size={12} />{fmtDate(t.startDate!, { day: 'numeric', month: 'long' })}</div>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {/* Esplorazione per continente */}
      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {stats.map((c) => (
          <Card key={c.key} className="!p-0">
            <div className="flex items-center gap-4 p-4">
              <Ring value={c.pct} size={84} stroke={8} color={CONTINENT_COLOR[c.key]}>
                <span className="text-lg font-extrabold tabular-nums">{Math.round(c.pct * 100)}%</span>
              </Ring>
              <div className="min-w-0">
                <div className="text-base font-extrabold">{c.label}</div>
                <div className="text-xs text-muted tabular-nums">{c.visited.length} / {c.total} paesi</div>
                {c.wish.length > 0 && <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-muted"><Star size={11} /> {c.wish.length} in wishlist</div>}
              </div>
            </div>
            <div className="min-h-9 border-t border-line px-4 py-2 text-lg leading-none">
              {c.visited.length ? (
                <span className="flex flex-wrap gap-1" title={c.visited.map((code) => COUNTRY_BY_CODE[code].name).join(', ')}>
                  {c.visited.slice(0, 10).map((code) => <span key={code}>{flag(code)}</span>)}
                  {c.visited.length > 10 && <span className="self-center text-xs font-semibold text-muted">+{c.visited.length - 10}</span>}
                </span>
              ) : <span className="text-xs text-muted">Ancora nessun paese</span>}
            </div>
          </Card>
        ))}
      </div>

      <Card
        title="Le mie mete"
        icon={Globe2}
        action={<Segmented size="sm" value={tab} onChange={setTab} options={[{ value: 'visited', label: `Visitate (${visitedList.length})` }, { value: 'wishlist', label: `Wishlist (${wishList.length})` }]} />}
      >
        {(tab === 'visited' ? visitedList : wishList).length === 0 ? (
          <EmptyState icon={Plane} action={<Button size="sm" onClick={() => setForm(newTrip(tab))}><Plus size={14} /> Aggiungi</Button>}>
            {tab === 'visited' ? 'Nessuna meta visitata.' : 'La wishlist è vuota.'}
          </EmptyState>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {(tab === 'visited' ? visitedList : wishList).map((t) => <TripCard key={t.id} t={t} onClick={() => setForm(t)} />)}
          </div>
        )}
        {tab === 'visited' && (
          <div className="mt-5">
            <div className="eyebrow mb-1.5">Mondo esplorato</div>
            <Progress value={worldVisited / COUNTRIES.length} height={8} />
          </div>
        )}
      </Card>

      {form && <TripForm key={form.id} initial={form} onClose={() => setForm(null)} />}
    </>
  )
}
