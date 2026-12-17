// Impostazioni: tema e colore d'accento, budget e obiettivi, Supabase (config + login + sync), calendari esterni, backup e dati.
import { useRef, useState, type ReactNode } from 'react'
import {
  AlertTriangle, CalendarSync, Cloud, CloudOff, Database, Download, FileJson, FileSpreadsheet, KeyRound, LogIn, LogOut, Moon, Palette, RefreshCw, Sun, Trash2, Upload, UserPlus, Wallet, RotateCcw,
} from 'lucide-react'
import type { DataState } from '@/types'
import { actions, COLLECTIONS, useStore } from '@/store/store'
import { useTheme } from '@/store/theme'
import { Button, Card, Field, PageHeader, Segmented } from '@/components/ui'
import { confirmDialog, toast } from '@/components/ui/feedback'
import { cn, downloadFile, readFileText } from '@/lib/utils'
import { DEFAULT_ACCENT, baseData, demoData } from '@/lib/mock'
import { getEnvConfig, getStoredConfig, saveConfig } from '@/lib/supabase'
import { connect, firstSync, signIn, signOut, signUp, syncNow, useSync } from '@/lib/sync'
import { googleSignIn, googleSignOut, googleSignedIn } from '@/lib/google'
import { clearExternal, importIcsFile, refreshExternalCalendars, refreshGoogle } from '../calendar/external'
import { transactionsToCsv } from '@/lib/importers'
import { fmtDate, todayStr } from '@/lib/dates'

const PALETTE = [
  { name: 'Navy', hex: DEFAULT_ACCENT }, { name: 'Cobalto', hex: '#1d4ed8' }, { name: 'Indaco', hex: '#4338ca' }, { name: 'Viola', hex: '#7e22ce' },
  { name: 'Rosa', hex: '#be185d' }, { name: 'Rosso', hex: '#b91c1c' }, { name: 'Arancio', hex: '#c2410c' }, { name: 'Ambra', hex: '#b45309' },
  { name: 'Verde', hex: '#15803d' }, { name: 'Smeraldo', hex: '#047857' }, { name: 'Teal', hex: '#0f766e' }, { name: 'Ardesia', hex: '#334155' },
]

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface2/60 px-3.5 py-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold">{title}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

// ── Aspetto ──────────────────────────────────────────────────────────────────
function AppearanceCard() {
  const { dark, setDark } = useTheme()
  const accent = useStore((s) => s.settings.accent)
  const timer = useRef<number | undefined>(undefined)
  const preview = useTheme((s) => s.setAccent)

  // Anteprima immediata sul sito; il salvataggio nelle impostazioni (sincronizzate) è "debounced".
  const choose = (hex: string) => {
    preview(hex)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => actions().setSettings({ accent: hex }), 350)
  }
  return (
    <Card title="Aspetto" icon={Palette} className="h-full">
      <div className="space-y-4">
        <Row title="Tema" hint="Salvato su questo dispositivo">
          <Segmented value={dark ? 'dark' : 'light'} onChange={(v) => setDark(v === 'dark')} options={[{ value: 'light', label: 'Chiaro', icon: Sun }, { value: 'dark', label: 'Scuro', icon: Moon }]} />
        </Row>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold">Colore d'accento</span>
            <button type="button" className="cursor-pointer text-xs font-semibold text-muted hover:text-accent" onClick={() => choose(DEFAULT_ACCENT)}>Ripristina navy</button>
          </div>
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-12 xl:grid-cols-6 2xl:grid-cols-12">
            {PALETTE.map((p) => (
              <button
                key={p.hex}
                type="button"
                title={p.name}
                aria-label={p.name}
                aria-pressed={accent.toLowerCase() === p.hex}
                onClick={() => choose(p.hex)}
                className={cn('aspect-square cursor-pointer rounded-xl ring-offset-2 ring-offset-surface transition hover:scale-105', accent.toLowerCase() === p.hex && 'ring-2 ring-fg')}
                style={{ background: p.hex }}
              />
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <label className="relative size-10 cursor-pointer overflow-hidden rounded-xl border border-line" style={{ background: accent }} title="Scegli un colore personalizzato">
              <input type="color" className="absolute -inset-3 size-16 cursor-pointer opacity-0" value={accent} onChange={(e) => choose(e.target.value)} aria-label="Colore personalizzato" />
            </label>
            <input className="input !w-32 font-mono" value={accent} maxLength={7} onChange={(e) => /^#[0-9a-fA-F]{6}$/.test(e.target.value) && choose(e.target.value)} aria-label="Valore esadecimale" />
            <span className="text-xs text-muted">Aggiorna tutto il sito: pulsanti, grafici, barre, evidenziazioni.</span>
          </div>
        </div>
      </div>
    </Card>
  )
}

// ── Budget e obiettivi ───────────────────────────────────────────────────────
function GoalsCard() {
  const s = useStore((st) => st.settings)
  const num = (v: string, fallback: number) => (Number.isFinite(Number(v)) && v !== '' ? Number(v) : fallback)
  return (
    <Card title="Budget e obiettivi" icon={Wallet} className="h-full">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Budget mensile (€)" hint="Predefinito 650 €">
          <input type="number" min={0} step={10} className="input" value={s.monthlyBudget} onChange={(e) => actions().setSettings({ monthlyBudget: Math.max(0, num(e.target.value, 0)) })} />
        </Field>
        <Field label="Ore di studio al mese">
          <input type="number" min={1} className="input" value={s.studyGoalHours} onChange={(e) => actions().setSettings({ studyGoalHours: Math.max(1, num(e.target.value, 1)) })} />
        </Field>
        <Field label="CFU totali della laurea">
          <input type="number" min={1} className="input" value={s.degree.totalCfu} onChange={(e) => actions().setSettings({ degree: { ...s.degree, totalCfu: Math.max(1, num(e.target.value, 180)) } })} />
        </Field>
        <Field label="Città per il meteo (Homepage)" hint="Facoltativo. Il nome viene inviato a Open-Meteo solo se lo compili.">
          <input className="input" placeholder="es. Milano" value={s.weatherCity} onChange={(e) => actions().setSettings({ weatherCity: e.target.value })} />
        </Field>
      </div>
    </Card>
  )
}

// ── Supabase ─────────────────────────────────────────────────────────────────
function SyncCard() {
  const sync = useSync()
  const demo = useStore((s) => s.demo)
  const stored = getStoredConfig()
  const env = getEnvConfig()
  const [url, setUrl] = useState(stored?.url ?? env?.url ?? '')
  const [key, setKey] = useState(stored?.anonKey ?? env?.anonKey ?? '')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true)
    try {
      await fn()
      if (ok) toast(ok)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  const saveCfg = () =>
    run(async () => {
      if (!/^https:\/\/.+/.test(url.trim())) throw new Error("L'URL deve iniziare con https://")
      if (key.trim().length < 20) throw new Error('Anon Key non valida')
      saveConfig({ url, anonKey: key })
      await connect()
    }, 'Supabase configurato')

  return (
    <Card title="Database e sincronizzazione" icon={Database} className="h-full">
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Senza Supabase l'app funziona già, salvando tutto nel browser (localStorage). Collegando un progetto Supabase i dati si sincronizzano tra smartphone, iPad e desktop.
          {env && !stored && <> Configurazione letta dal file <code className="rounded bg-surface2 px-1">.env</code>.</>}
        </p>

        <div className="grid gap-3">
          <Field label="Project URL"><input className="input font-mono text-xs" placeholder="https://xxxx.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
          <Field label="Anon (public) key" hint="È pubblica per progettazione: la protezione dei dati è affidata alle policy RLS dello schema SQL.">
            <input className="input font-mono text-xs" type="password" placeholder="eyJhbGciOi…" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={busy} onClick={saveCfg}><KeyRound size={15} /> Salva e connetti</Button>
            {stored && <Button disabled={busy} onClick={() => run(async () => { saveConfig(null); setUrl(env?.url ?? ''); setKey(env?.anonKey ?? ''); await connect() }, 'Configurazione rimossa')}>Rimuovi configurazione</Button>}
          </div>
        </div>

        {sync.configured && (
          <div className="rounded-2xl border border-line p-4">
            {sync.user ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-ok/15 text-ok"><Cloud size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold">{sync.user.email}</div>
                    <div className="text-xs text-muted">
                      {sync.status === 'syncing' ? 'Sincronizzazione in corso…' : sync.status === 'error' ? <span className="text-danger">{sync.error}</span> : sync.lastSync ? `Ultima sync: ${new Date(sync.lastSync).toLocaleTimeString('it-IT')}` : 'Connesso'}
                    </div>
                  </div>
                  <Button size="sm" disabled={sync.status === 'syncing' || sync.needsFirstSync} onClick={() => void syncNow()}><RefreshCw size={14} className={sync.status === 'syncing' ? 'animate-spin' : ''} /> Sincronizza</Button>
                  <Button size="sm" variant="ghost" onClick={() => void signOut()}><LogOut size={14} /> Esci</Button>
                </div>

                {sync.needsFirstSync && (
                  <div className="anim-fade space-y-3 rounded-xl border border-warn/40 bg-warn/10 p-3.5">
                    <div className="flex items-start gap-2 text-sm">
                      <AlertTriangle size={17} className="mt-0.5 shrink-0 text-warn" />
                      <div>
                        <b>Primo collegamento: nel cloud ci sono già dei dati.</b>
                        <p className="text-muted">{demo ? 'Qui hai ancora i dati demo: conviene scaricare quelli del cloud.' : 'Scegli come unire i dati di questo dispositivo con quelli del cloud.'}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant={demo ? 'primary' : 'default'} size="sm" onClick={() => void firstSync('cloud')}>Usa i dati del cloud</Button>
                      <Button variant={demo ? 'default' : 'primary'} size="sm" onClick={() => void firstSync('merge')}>Unisci i due insiemi</Button>
                      <Button size="sm" variant="danger" onClick={async () => { if (await confirmDialog({ title: 'Sovrascrivere il cloud?', message: 'Tutti i dati nel cloud verranno sostituiti con quelli di questo dispositivo.', confirmLabel: 'Sovrascrivi', danger: true })) void firstSync('local') }}>Carica questi dati (sovrascrive il cloud)</Button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form className="space-y-3" onSubmit={(e) => e.preventDefault()}>
                <div className="flex items-center gap-2 text-sm font-bold"><CloudOff size={16} className="text-muted" /> Accedi per sincronizzare</div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Email"><input type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
                  <Field label="Password"><input type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="primary" disabled={busy || !email || password.length < 6} onClick={() => run(() => signIn(email.trim(), password), 'Accesso effettuato')}><LogIn size={15} /> Accedi</Button>
                  <Button type="button" disabled={busy || !email || password.length < 6} onClick={() => run(async () => { const logged = await signUp(email.trim(), password); toast(logged ? 'Account creato' : 'Account creato: conferma l\'email e poi accedi', 'info') })}><UserPlus size={15} /> Registrati</Button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}

// ── Calendari esterni ────────────────────────────────────────────────────────
function CalendarCard() {
  const s = useStore((st) => st.settings)
  const external = useStore((st) => st.external)
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const counts = {
    ics: external.filter((e) => e.id.startsWith('ics:')).length,
    file: external.filter((e) => e.id.startsWith('file:')).length,
    google: external.filter((e) => e.id.startsWith('google:')).length,
  }

  const refresh = async () => {
    setBusy(true)
    const r = await refreshExternalCalendars(true)
    setBusy(false)
    if (r.error) toast(r.error, 'error')
    else toast(`Calendari aggiornati${r.ics !== undefined ? ` · ICS: ${r.ics}` : ''}${r.google !== undefined ? ` · Google: ${r.google}` : ''}`)
  }

  return (
    <Card title="Calendari esterni" icon={CalendarSync} className="h-full">
      <div className="space-y-5">
        <div className="space-y-3">
          <div className="text-sm font-bold">Feed .ics (Google Calendar, iCloud, Outlook…)</div>
          <Field label="URL del feed" hint="Google Calendar → Impostazioni calendario → “Indirizzo segreto in formato iCal”.">
            <input className="input font-mono text-xs" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" value={s.ics.url} onChange={(e) => actions().setSettings({ ics: { ...s.ics, url: e.target.value.trim() } })} />
          </Field>
          <Field label="Proxy CORS (facoltativo)" hint="Se il browser blocca il feed, indica un proxy: l'URL del calendario viene aggiunto in coda (codificato). Esempio: https://corsproxy.io/?url=">
            <input className="input font-mono text-xs" placeholder="https://corsproxy.io/?url=" value={s.ics.proxy} onChange={(e) => actions().setSettings({ ics: { ...s.ics, proxy: e.target.value.trim() } })} />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={busy || !s.ics.url} onClick={refresh}><RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> Aggiorna feed</Button>
            <Button onClick={() => file.current?.click()}><Upload size={14} /> Importa file .ics</Button>
            <input ref={file} type="file" hidden accept=".ics,text/calendar" onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try { toast(`Importati ${importIcsFile(await readFileText(f))} eventi`) } catch { toast('File .ics non valido', 'error') }
            }} />
            {(counts.ics > 0 || counts.file > 0) && <Button variant="danger" size="sm" onClick={() => { clearExternal('ics:'); clearExternal('file:'); toast('Eventi .ics rimossi') }}>Rimuovi ({counts.ics + counts.file})</Button>}
          </div>
        </div>

        <div className="space-y-3 border-t border-line pt-5">
          <div className="text-sm font-bold">Google Calendar via OAuth (sola lettura)</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="OAuth Client ID" hint="Google Cloud Console → Credenziali → ID client OAuth (Web). Aggiungi l'URL dell'app tra le origini JavaScript autorizzate.">
              <input className="input font-mono text-xs" placeholder="xxxx.apps.googleusercontent.com" value={s.google.clientId} onChange={(e) => actions().setSettings({ google: { ...s.google, clientId: e.target.value.trim() } })} />
            </Field>
            <Field label="ID calendario"><input className="input" placeholder="primary" value={s.google.calendarId} onChange={(e) => actions().setSettings({ google: { ...s.google, calendarId: e.target.value.trim() || 'primary' } })} /></Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              disabled={busy || !s.google.clientId}
              onClick={async () => {
                setBusy(true)
                try {
                  await googleSignIn(s.google.clientId)
                  toast(`Google collegato · ${await refreshGoogle()} eventi`)
                } catch (e) {
                  toast(e instanceof Error ? e.message : String(e), 'error')
                } finally { setBusy(false) }
              }}
            >
              <Cloud size={14} /> {googleSignedIn() ? 'Aggiorna da Google' : 'Collega Google Calendar'}
            </Button>
            {counts.google > 0 && <Button variant="danger" size="sm" onClick={() => { clearExternal('google:'); googleSignOut(); toast('Google scollegato') }}>Scollega ({counts.google})</Button>}
          </div>
          <p className="text-xs text-muted">Il token resta solo in memoria: dopo un refresh della pagina serve ricollegare. Gli eventi importati non vengono mai salvati su Supabase.</p>
        </div>
      </div>
    </Card>
  )
}

// ── Backup e dati ────────────────────────────────────────────────────────────
function snapshot(): DataState {
  const s = useStore.getState()
  const out = {} as Record<string, unknown>
  for (const c of COLLECTIONS) out[c] = (s[c] as { deletedAt?: number }[]).filter((x) => !x.deletedAt)
  out.settings = s.settings
  return out as unknown as DataState
}

function BackupCard() {
  const file = useRef<HTMLInputElement>(null)
  const st = useStore.getState

  const exportJson = () => {
    downloadFile(`the-bees-backup-${todayStr()}.json`, JSON.stringify({ app: 'the-bees', version: 1, exportedAt: new Date().toISOString(), data: snapshot() }, null, 2))
    toast('Backup scaricato')
  }

  const importJson = async (f: File) => {
    try {
      const json = JSON.parse(await readFileText(f)) as { app?: string; data?: Partial<DataState> }
      const src = json.data
      if (json.app !== 'the-bees' || !src) throw new Error('Non è un backup di The Bees')
      const now = Date.now()
      const next = baseData()
      for (const c of COLLECTIONS) {
        const arr = (src[c] as { id?: string }[] | undefined) ?? []
        if (!Array.isArray(arr)) throw new Error(`Dati non validi in "${c}"`)
        ;(next[c] as unknown[]) = arr.filter((x) => x && x.id).map((x) => ({ ...x, updatedAt: now, deletedAt: undefined }))
      }
      if (src.settings) next.settings = { ...next.settings, ...src.settings, id: 'main', updatedAt: now }
      const counts = COLLECTIONS.map((c) => (next[c] as unknown[]).length).reduce((a, b) => a + b, 0)
      if (!(await confirmDialog({ title: 'Ripristinare il backup?', message: `Verranno sostituiti tutti i dati attuali con quelli del file (${counts} elementi).`, confirmLabel: 'Ripristina', danger: true }))) return
      st().replaceAll(next, { dirty: true })
      toast('Backup ripristinato')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'File non valido', 'error')
    }
  }

  return (
    <Card title="Backup e dati" icon={FileJson} className="h-full">
      <div className="space-y-3">
        <Row title="Esporta tutto (.json)" hint="Note, finanze, calendario, studio, viaggi, abitudini e impostazioni.">
          <Button onClick={exportJson}><Download size={15} /> Esporta</Button>
        </Row>
        <Row title="Importa backup (.json)" hint="Sostituisce i dati attuali.">
          <Button onClick={() => file.current?.click()}><Upload size={15} /> Importa</Button>
          <input ref={file} type="file" hidden accept=".json,application/json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importJson(f) }} />
        </Row>
        <Row title="Esporta finanze (.csv)" hint="Compatibile con Excel; si può reimportare dalla sezione Finanze.">
          <Button onClick={() => { const s = st(); downloadFile(`finanze-${todayStr()}.csv`, transactionsToCsv(s.transactions, s.categories, s.accounts), 'text/csv;charset=utf-8'); toast('CSV scaricato') }}><FileSpreadsheet size={15} /> Esporta CSV</Button>
        </Row>
        <div className="border-t border-line pt-3">
          <Row title="Dati demo" hint="Rimetti i dati di esempio per provare grafici, liste e countdown.">
            <Button onClick={async () => { if (await confirmDialog({ message: 'Sostituire i dati attuali con quelli demo?', confirmLabel: 'Ripristina demo', danger: true })) { st().replaceAll(demoData(), { dirty: true, demo: true }); toast('Dati demo ripristinati') } }}><RotateCcw size={15} /> Ripristina demo</Button>
          </Row>
          <div className="mt-3" />
          <Row title="Cancella tutti i dati" hint="Parti da zero (restano conti, categorie e tag di base). Non annullabile.">
            <Button variant="danger" onClick={async () => { if (await confirmDialog({ title: 'Cancellare tutto?', message: 'Verranno eliminati note, movimenti, eventi e tutto il resto da questo dispositivo (e dal cloud, se sincronizzato). Fai prima un backup.', confirmLabel: 'Cancella tutto', danger: true })) {
              const s = st()
              // Tombstone su tutto, così la cancellazione si propaga anche agli altri dispositivi.
              for (const c of COLLECTIONS) for (const x of s[c] as { id: string; deletedAt?: number }[]) if (!x.deletedAt) s.remove(c, x.id)
              const fresh = baseData()
              for (const k of ['tags', 'categories', 'accounts'] as const) for (const x of fresh[k]) s.upsert(k, x as never)
              toast('Dati cancellati')
            } }}><Trash2 size={15} /> Cancella</Button>
          </Row>
        </div>
        <p className="text-xs text-muted">Ultimo salvataggio locale: {fmtDate(todayStr(), { day: 'numeric', month: 'long', year: 'numeric' })}. I dati restano nel browser finché non cancelli la cache del sito.</p>
      </div>
    </Card>
  )
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Impostazioni" subtitle="Tema, obiettivi, sincronizzazione e backup" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <AppearanceCard />
        <GoalsCard />
        <SyncCard />
        <CalendarCard />
        <BackupCard />
      </div>
    </>
  )
}
