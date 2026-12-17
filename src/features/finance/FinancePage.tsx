// Finanze personali: conti separati, budget mensile con barra dinamica, costi fissi, salvadanai, grafici e movimenti.
import { lazy, Suspense, useMemo, useState } from 'react'
import {
  ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Download, PiggyBank, Plus, Receipt, Repeat, Search, Settings, Upload, Wallet, BadgeEuro, Banknote, CreditCard, Landmark, TrendingUp, Check,
} from 'lucide-react'
import type { Account } from '@/types'
import { actions, useCol, useSettings } from '@/store/store'
import { Button, Card, EmptyState, IconButton, PageHeader, Progress, Segmented } from '@/components/ui'
import { toast } from '@/components/ui/feedback'
import { cn, downloadFile, fmtEur, fmtEur0, sum } from '@/lib/utils'
import { addMonths, daysInMonth, fmtDate, fmtMonthYear, monthKey, monthKeyOf, todayStr, ymd } from '@/lib/dates'
import {
  accountBalance, budgetTone, byCategory, cumulativeDaily, isExpense, isTransfer, lastMonths, makeCtx, monthlyEquivalent, nextCharge, spentInMonth, incomeInMonth, yearSummary,
} from '@/lib/finance'
import { transactionsToCsv } from '@/lib/importers'
import { navigate } from '@/lib/router'
import { CategoryPie, MonthSpendChart, SixMonthsChart, YearChart } from './FinanceCharts'
import {
  DepositModal, FixedCostForm, SavingsForm, TransactionForm, newFixed, newSavings, newTx, type FixedDraft, type SavingsDraft, type TxDraft,
} from './FinanceForms'

const ImportModal = lazy(() => import('./ImportModal').then((m) => ({ default: m.ImportModal })))

const ACCOUNT_ICON = { bank: Landmark, broker: TrendingUp, card: CreditCard, cash: Banknote } as const

function AccountTile({ acc, balance, active, onClick }: { acc: Account; balance: number; active: boolean; onClick: () => void }) {
  const Icon = ACCOUNT_ICON[acc.kind] || Wallet
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn('flex cursor-pointer flex-col gap-3 rounded-2xl border p-3.5 text-left transition', active ? 'border-accent bg-accent/10' : 'border-line bg-surface2/60 hover:bg-surface2')}
    >
      <span className="grid size-8 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${acc.color} 18%, transparent)`, color: acc.color }}>
        <Icon size={17} />
      </span>
      <div>
        <div className="truncate text-xs font-semibold text-muted">{acc.name}</div>
        <div className="text-lg font-extrabold tracking-tight tabular-nums">{fmtEur(balance)}</div>
      </div>
    </button>
  )
}

export default function FinancePage() {
  const txs = useCol('transactions')
  const accounts = useCol('accounts')
  const categories = useCol('categories')
  const fixed = useCol('fixedCosts')
  const savings = useCol('savings')
  const { monthlyBudget } = useSettings()
  const ctx = useMemo(() => makeCtx(categories), [categories])

  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [accountId, setAccountId] = useState('')
  const [year, setYear] = useState(new Date().getFullYear())
  const [scope, setScope] = useState<'month' | 'all'>('month')
  const [q, setQ] = useState('')
  const [catFilter, setCatFilter] = useState('')
  const [limit, setLimit] = useState(30)
  const [txForm, setTxForm] = useState<TxDraft | null>(null)
  const [fixedForm, setFixedForm] = useState<FixedDraft | null>(null)
  const [savingsForm, setSavingsForm] = useState<SavingsDraft | null>(null)
  const [deposit, setDeposit] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)

  const key = monthKeyOf(month)
  const now = new Date()
  const isCurrent = key === monthKeyOf(now)
  const scoped = useMemo(() => (accountId ? txs.filter((t) => t.accountId === accountId) : txs), [txs, accountId])

  // ── Aggregati ──
  const balances = useMemo(() => new Map(accounts.map((a) => [a.id, accountBalance(a, txs)])), [accounts, txs])
  const total = sum([...balances.values()])
  const savedTotal = sum(savings.map((s) => s.saved))

  const spentAll = spentInMonth(txs, ctx, key) // il budget considera tutti i conti
  const pct = monthlyBudget ? spentAll / monthlyBudget : 0
  const tone = budgetTone(pct)
  const dim = daysInMonth(month)
  const uptoDay = isCurrent ? now.getDate() : dim
  const daysLeft = Math.max(1, dim - uptoDay + 1)

  const spent = spentInMonth(scoped, ctx, key)
  const income = incomeInMonth(scoped, ctx, key)
  const daily = useMemo(() => cumulativeDaily(scoped, ctx, key, dim, uptoDay), [scoped, ctx, key, dim, uptoDay])
  const cats = useMemo(() => byCategory(scoped, ctx, key), [scoped, ctx, key])
  const six = useMemo(() => lastMonths(scoped, ctx, month, 6), [scoped, ctx, month])
  const yCurr = useMemo(() => yearSummary(scoped, ctx, year), [scoped, ctx, year])
  const yPrev = useMemo(() => yearSummary(scoped, ctx, year - 1), [scoped, ctx, year])
  const yTot = { income: sum(yCurr.map((m) => m.income)), expense: sum(yCurr.map((m) => m.expense)) }
  const pTot = { income: sum(yPrev.map((m) => m.income)), expense: sum(yPrev.map((m) => m.expense)) }
  const delta = pTot.expense ? ((yTot.expense - pTot.expense) / pTot.expense) * 100 : null

  const fixedActive = fixed.filter((f) => f.active)
  const fixedMonthly = sum(fixedActive.map(monthlyEquivalent))

  // ── Elenco movimenti ──
  const catById = ctx.catById
  const accById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts])
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return scoped
      .filter((t) => (scope === 'all' || monthKey(t.date) === key) && (!catFilter || t.categoryId === catFilter))
      .filter((t) => !needle || `${t.name} ${t.note || ''} ${catById.get(t.categoryId || '')?.name || ''}`.toLowerCase().includes(needle))
      .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)
  }, [scoped, scope, key, catFilter, q, catById])

  const shiftMonth = (n: number) => setMonth((m) => addMonths(m, n))

  const payFixed = (f: (typeof fixed)[number]) => {
    actions().upsert('transactions', { name: f.name, amount: -f.amount, date: todayStr(), categoryId: f.categoryId, accountId: f.accountId, note: 'Costo fisso' })
    toast(`Registrato: ${f.name} ${fmtEur(f.amount)}`)
  }

  return (
    <>
      <PageHeader
        title="Finanze"
        subtitle={accountId ? `Vista: ${accById.get(accountId)?.name}` : 'Tutti i conti'}
        actions={
          <>
            <Button size="sm" onClick={() => downloadFile(`finanze-${todayStr()}.csv`, transactionsToCsv(txs, categories, accounts), 'text/csv;charset=utf-8')}><Download size={15} /> <span className="hidden sm:inline">CSV</span></Button>
            <Button size="sm" onClick={() => setImporting(true)}><Upload size={15} /> Importa</Button>
            <Button size="sm" variant="primary" onClick={() => setTxForm(newTx())}><Plus size={15} /> Movimento</Button>
          </>
        }
      />

      {/* Selettore del mese */}
      <div className="mb-4 flex items-center gap-2">
        <IconButton label="Mese precedente" onClick={() => shiftMonth(-1)} className="border border-line bg-surface"><ChevronLeft size={17} /></IconButton>
        <div className="min-w-40 text-center text-base font-extrabold first-letter:uppercase">{fmtMonthYear(month)}</div>
        <IconButton label="Mese successivo" onClick={() => shiftMonth(1)} className="border border-line bg-surface"><ChevronRight size={17} /></IconButton>
        {!isCurrent && <Button size="sm" variant="ghost" onClick={() => setMonth(new Date(now.getFullYear(), now.getMonth(), 1))}>Mese corrente</Button>}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        {/* Conti */}
        <Card title="Conti e saldi" icon={Wallet} className="xl:col-span-2" action={accountId ? <Button size="sm" variant="ghost" onClick={() => setAccountId('')}>Mostra tutti</Button> : undefined}>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setAccountId('')}
              className={cn('flex cursor-pointer flex-col justify-between gap-3 rounded-2xl p-3.5 text-left transition', !accountId ? 'bg-accent text-onaccent' : 'bg-surface2/60 hover:bg-surface2 border border-line')}
            >
              <span className="text-xs font-semibold opacity-80">Saldo totale</span>
              <span className="text-xl font-extrabold tracking-tight tabular-nums">{fmtEur(total)}</span>
            </button>
            {accounts.map((a) => (
              <AccountTile key={a.id} acc={a} balance={balances.get(a.id) || 0} active={accountId === a.id} onClick={() => setAccountId(accountId === a.id ? '' : a.id)} />
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-surface2 px-3 py-2 text-sm">
            <PiggyBank size={16} className="text-accent" />
            <span className="text-muted">Risparmi nei salvadanai</span>
            <span className="ml-auto font-bold tabular-nums">{fmtEur(savedTotal)}</span>
          </div>
        </Card>

        {/* Budget */}
        <Card
          title="Budget mensile"
          icon={BadgeEuro}
          className="xl:col-span-2"
          action={<IconButton label="Modifica budget nelle impostazioni" onClick={() => navigate('/impostazioni')}><Settings size={16} /></IconButton>}
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-4xl font-extrabold tracking-tight tabular-nums" style={{ color: pct >= 0.75 ? tone : undefined }}>{fmtEur(spentAll)}</div>
              <div className="text-sm text-muted">su {fmtEur0(monthlyBudget)} · tutti i conti</div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-extrabold tabular-nums" style={{ color: tone }}>{Math.round(pct * 100)}%</div>
              <div className="text-xs font-semibold text-muted">{pct >= 1 ? 'Budget superato' : pct >= 0.75 ? 'Ci stai arrivando' : 'Nei limiti'}</div>
            </div>
          </div>
          <Progress value={Math.min(1, pct)} color={tone} height={14} className="mt-4" />
          <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
            <div><div className="eyebrow">Residuo</div><div className={cn('font-extrabold tabular-nums', monthlyBudget - spentAll < 0 && 'text-danger')}>{fmtEur0(monthlyBudget - spentAll)}</div></div>
            <div><div className="eyebrow">{isCurrent ? 'Al giorno' : 'Media/giorno'}</div><div className="font-extrabold tabular-nums">{isCurrent ? fmtEur0(Math.max(0, monthlyBudget - spentAll) / daysLeft) : fmtEur0(spentAll / dim)}</div></div>
            <div><div className="eyebrow">Costi fissi</div><div className="font-extrabold tabular-nums">{fmtEur0(fixedMonthly)}</div></div>
          </div>
        </Card>

        {/* Spesa del mese */}
        <Card
          title="Spesa del mese"
          icon={Receipt}
          className="xl:col-span-2"
          action={<div className="text-right text-xs text-muted">Entrate <b className="text-ok tabular-nums">{fmtEur0(income)}</b></div>}
        >
          <div className="mb-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold tracking-tight tabular-nums">{fmtEur(spent)}</span>
            <span className="text-sm text-muted first-letter:uppercase">{fmtMonthYear(month)}</span>
          </div>
          <MonthSpendChart data={daily} budget={monthlyBudget} />
        </Card>

        <Card title="Spese per categoria" icon={Receipt} className="xl:col-span-2">
          <CategoryPie data={cats} />
        </Card>

        <Card title="Entrate vs uscite · 6 mesi" icon={TrendingUp} className="xl:col-span-2">
          <SixMonthsChart data={six} />
        </Card>

        <Card
          title="Confronto annuale"
          icon={TrendingUp}
          className="xl:col-span-2"
          action={
            <div className="flex items-center gap-1">
              <IconButton label="Anno precedente" onClick={() => setYear((y) => y - 1)}><ChevronLeft size={16} /></IconButton>
              <span className="w-12 text-center text-sm font-bold tabular-nums">{year}</span>
              <IconButton label="Anno successivo" onClick={() => setYear((y) => y + 1)}><ChevronRight size={16} /></IconButton>
            </div>
          }
        >
          <YearChart curr={yCurr} prev={yPrev} year={year} />
          <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
            <div><div className="eyebrow">Entrate {year}</div><div className="font-extrabold text-ok tabular-nums">{fmtEur0(yTot.income)}</div></div>
            <div><div className="eyebrow">Uscite {year}</div><div className="font-extrabold tabular-nums">{fmtEur0(yTot.expense)}</div></div>
            <div>
              <div className="eyebrow">vs {year - 1}</div>
              <div className={cn('inline-flex items-center gap-1 font-extrabold tabular-nums', delta === null ? 'text-muted' : delta > 0 ? 'text-danger' : 'text-ok')}>
                {delta === null ? '—' : <>{delta > 0 ? <ArrowUpRight size={15} /> : <ArrowDownLeft size={15} />}{Math.abs(delta).toFixed(0)}%</>}
              </div>
            </div>
          </div>
        </Card>

        {/* Costi fissi */}
        <Card
          title="Costi fissi"
          icon={Repeat}
          className="xl:col-span-2"
          action={<Button size="sm" onClick={() => setFixedForm(newFixed())}><Plus size={14} /> Aggiungi</Button>}
        >
          {fixed.length === 0 ? (
            <EmptyState icon={Repeat}>Aggiungi abbonamenti, affitto e spese ricorrenti.</EmptyState>
          ) : (
            <>
              <div className="mb-3 flex items-baseline justify-between rounded-xl bg-surface2 px-3 py-2">
                <span className="text-sm text-muted">Totale mensile equivalente</span>
                <span className="text-lg font-extrabold tabular-nums">{fmtEur(fixedMonthly)}</span>
              </div>
              <ul className="divide-y divide-line">
                {fixed
                  .slice()
                  .sort((a, b) => nextCharge(a).getTime() - nextCharge(b).getTime())
                  .map((f) => {
                    const d = nextCharge(f)
                    const cat = categories.find((c) => c.id === f.categoryId)
                    return (
                      <li key={f.id} className={cn('flex items-center gap-3 py-2.5', !f.active && 'opacity-50')}>
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: cat?.color || 'var(--muted)' }} />
                        <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => setFixedForm(f)}>
                          <div className="truncate text-sm font-semibold">{f.name}</div>
                          <div className="truncate text-xs text-muted">
                            {f.active ? `Prossimo: ${fmtDate(ymd(d))}` : 'Sospeso'} · {f.frequency === 'yearly' ? 'annuale' : 'mensile'}
                          </div>
                        </button>
                        <span className="text-sm font-bold tabular-nums">{fmtEur(f.amount)}</span>
                        <IconButton label="Registra come spesa di oggi" onClick={() => payFixed(f)}><Check size={16} /></IconButton>
                      </li>
                    )
                  })}
              </ul>
            </>
          )}
        </Card>

        {/* Salvadanai */}
        <Card
          title="Salvadanai e obiettivi"
          icon={PiggyBank}
          className="xl:col-span-2"
          action={<Button size="sm" onClick={() => setSavingsForm(newSavings())}><Plus size={14} /> Nuovo</Button>}
        >
          {savings.length === 0 ? (
            <EmptyState icon={PiggyBank}>Crea il fondo di emergenza e i tuoi obiettivi di risparmio.</EmptyState>
          ) : (
            <ul className="space-y-4">
              {savings
                .slice()
                .sort((a, b) => Number(b.kind === 'emergency') - Number(a.kind === 'emergency'))
                .map((s) => {
                  const p = s.target ? s.saved / s.target : 0
                  return (
                    <li key={s.id}>
                      <div className="mb-1.5 flex items-center gap-2">
                        <button type="button" className="min-w-0 flex-1 cursor-pointer truncate text-left text-sm font-bold hover:text-accent" onClick={() => setSavingsForm(s)}>
                          {s.name}
                          {s.kind === 'emergency' && <span className="chip ml-2 border-ok/30 bg-ok/10 text-ok">Emergenza</span>}
                        </button>
                        <span className="text-xs font-semibold text-muted tabular-nums">{fmtEur0(s.saved)} / {fmtEur0(s.target)}</span>
                        <Button size="sm" onClick={() => setDeposit(s.id)}>Versa</Button>
                      </div>
                      <Progress value={p} color={s.color} height={10} />
                      <div className="mt-1 flex justify-between text-[11px] text-muted">
                        <span>{Math.round(p * 100)}%</span>
                        {s.deadline && <span>entro {fmtDate(s.deadline, { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                      </div>
                    </li>
                  )
                })}
            </ul>
          )}
        </Card>

        {/* Movimenti */}
        <Card
          title="Movimenti"
          icon={Receipt}
          className="xl:col-span-4"
          action={<Segmented size="sm" value={scope} onChange={setScope} options={[{ value: 'month', label: 'Mese' }, { value: 'all', label: 'Tutti' }]} />}
        >
          <div className="mb-3 flex flex-wrap gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input className="input !pl-9" placeholder="Cerca movimenti…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca movimenti" />
            </div>
            <select className="input !w-auto" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label="Filtra per categoria">
              <option value="">Tutte le categorie</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          {list.length === 0 ? (
            <EmptyState icon={Receipt}>Nessun movimento da mostrare.</EmptyState>
          ) : (
            <>
              <ul className="divide-y divide-line">
                {list.slice(0, limit).map((t) => {
                  const c = catById.get(t.categoryId || '')
                  const a = accById.get(t.accountId || '')
                  const transfer = isTransfer(t, ctx)
                  return (
                    <li key={t.id}>
                      <button type="button" onClick={() => setTxForm(t)} className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left transition hover:bg-surface2/60 sm:px-2 sm:rounded-xl">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: c?.color || '#94a3b8' }}>
                          {t.amount > 0 ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold">{t.name}</div>
                          <div className="truncate text-xs text-muted">
                            {fmtDate(t.date, { day: 'numeric', month: 'short', year: 'numeric' })} · {c?.name || 'Senza categoria'}{a ? ` · ${a.name}` : ''}{t.note ? ` · ${t.note}` : ''}
                          </div>
                        </div>
                        <span className={cn('text-sm font-bold tabular-nums', t.amount > 0 && !transfer && 'text-ok', transfer && 'text-muted')}>
                          {t.amount > 0 ? '+' : ''}{fmtEur(t.amount)}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {list.length > limit && <Button className="mt-3 w-full" onClick={() => setLimit((l) => l + 50)}>Mostra altri {Math.min(50, list.length - limit)}</Button>}
              <p className="mt-3 text-xs text-muted">
                {list.length} movimenti · uscite {fmtEur(sum(list.filter((t) => isExpense(t, ctx)).map((t) => -t.amount)))} · i trasferimenti interni sono esclusi da budget e grafici.
              </p>
            </>
          )}
        </Card>
      </div>

      {txForm && <TransactionForm key={txForm.id} initial={txForm} onClose={() => setTxForm(null)} />}
      {fixedForm && <FixedCostForm key={fixedForm.id} initial={fixedForm} onClose={() => setFixedForm(null)} />}
      {savingsForm && <SavingsForm key={savingsForm.id} initial={savingsForm} onClose={() => setSavingsForm(null)} />}
      {deposit && savings.find((s) => s.id === deposit) && <DepositModal goal={savings.find((s) => s.id === deposit)!} onClose={() => setDeposit(null)} />}
      {importing && (
        <Suspense fallback={null}>
          <ImportModal open onClose={() => setImporting(false)} />
        </Suspense>
      )}
    </>
  )
}
