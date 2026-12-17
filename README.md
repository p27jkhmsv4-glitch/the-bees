# The Bees — dashboard personale

Web app modulare e responsive (desktop · iPad · smartphone) in stile **Bento Grid**: finanze, liste & note,
calendario, università, viaggi, hobby, volontariato, personale. Funziona subito in locale (localStorage, con
dati demo) e si sincronizza tra dispositivi collegando **Supabase**. Si pubblica gratis su **GitHub Pages**.

- **Stack**: React 19 · Vite · TypeScript · Tailwind CSS 4 · Zustand · Recharts · @dnd-kit · SheetJS (xlsx) · marked + DOMPurify · Lucide
- **Font**: Fustat (Google Fonts) · **Tema**: chiaro/scuro + colore d'accento personalizzabile (variabili CSS)

## Struttura del progetto

```
.
├─ index.html                      # entry + font Fustat + tema applicato prima del render
├─ vite.config.ts                  # base per GitHub Pages (VITE_BASE) + alias @
├─ package.json · tsconfig.json
├─ .env.example                    # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (facoltative)
├─ .github/workflows/deploy.yml    # GitHub Action: build + deploy su Pages
├─ supabase/schema.sql             # tabelle, RLS, trigger, realtime
├─ public/favicon.svg
└─ src/
   ├─ main.tsx · App.tsx           # bootstrap, router a sezioni lazy, init sync
   ├─ index.css                    # design token (CSS vars), Tailwind, stile Markdown
   ├─ types.ts                     # tipi di dominio
   ├─ store/
   │  ├─ store.ts                  # zustand + persistenza localStorage + tracking "dirty" per il sync
   │  ├─ theme.ts                  # dark/light + accento dinamico
   │  └─ ui.ts                     # stato UI effimero (apri nota da altre sezioni)
   ├─ lib/
   │  ├─ supabase.ts · sync.ts     # client configurabile (.env o UI) + motore di sync pull/push/realtime
   │  ├─ mock.ts                   # dati demo deterministici al primo avvio
   │  ├─ notes.ts · recurrence.ts  # stati, priorità, ordinamento automatico, ricorrenze
   │  ├─ finance.ts · importers.ts # calcoli budget/grafici · import .json/.csv/.xlsx con mappatura
   │  ├─ calendar.ts · ics.ts · google.ts   # aggregatore eventi · parser .ics + RRULE · Google OAuth
   │  ├─ habits.ts · countries.ts · markdown.ts · dates.ts · utils.ts · router.ts
   ├─ components/
   │  ├─ ui/                       # Card, Modal, Progress, Ring, Toggle, Segmented, toast/confirm…
   │  └─ layout/                   # AppShell (sidebar collassabile · bottom bar mobile), nav
   └─ features/
      ├─ dashboard/                # Homepage Bento + widget + drag & drop bloccabile
      ├─ notes/                    # Liste & Note (card Keep, editor Markdown, liste annidate, tag)
      ├─ calendar/                 # Mese · Settimana · Giorno · Agenda + eventi esterni
      ├─ finance/                  # conti, budget, costi fissi, salvadanai, grafici, import
      ├─ study/                    # Pomodoro globale, registro ore, grafico, laurea/esami
      ├─ travel/                   # mete, % per continente, countdown
      ├─ sections/                 # Hobby · Volontariato · Personale (+ Habit Tracker)
      └─ settings/                 # tema, accento, Supabase, calendari, backup
```

## Avvio in locale

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # build di produzione in dist/
```

Al primo avvio compaiono **dati demo** (movimenti, liste, eventi, viaggi, abitudini…) per provare tutto.
Impostazioni → Backup e dati → *Cancella tutti i dati* per partire da zero, *Ripristina demo* per riaverli.

## Collegare Supabase (sync tra dispositivi)

1. Crea un progetto gratuito su <https://supabase.com>.
2. **SQL Editor** → incolla ed esegui [`supabase/schema.sql`](supabase/schema.sql).
3. **Authentication → Providers → Email**: abilitato di default. Per provare più in fretta puoi disattivare
   *Confirm email* (altrimenti dopo la registrazione devi cliccare il link ricevuto per email).
4. **Project Settings → API**: copia *Project URL* e *anon public key*.
5. Inseriscili in uno di questi modi:
   - **UI**: Impostazioni → *Database e sincronizzazione* → Salva e connetti → Registrati/Accedi;
   - **.env**: copia `.env.example` in `.env.local` e compila le due variabili (valgono anche per la build su GitHub, vedi sotto).
6. Al **primo accesso** su un dispositivo, se nel cloud ci sono già dati, l'app chiede come procedere:
   *usa i dati del cloud* · *unisci* · *carica questi dati (sovrascrive il cloud)*.

Come funziona il sync: ogni modifica locale segna la riga come "dirty" e dopo ~2,5 s la invia con upsert;
le righe cambiate sul cloud arrivano in tempo reale (Realtime) e al ritorno sulla scheda/online/ogni 60 s.
Conflitti: vince l'ultima modifica (`updatedAt`). Le cancellazioni sono "soft" e si propagano.
Senza Supabase configurato non parte nessuna richiesta di rete verso il cloud.

## Pubblicare su GitHub Pages (gratis)

1. Crea un repository su GitHub (es. `the-bees`) e carica il progetto:
   ```bash
   git init && git add . && git commit -m "Prima versione"
   git branch -M main
   git remote add origin https://github.com/<utente>/the-bees.git
   git push -u origin main
   ```
2. Sul repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. *(Facoltativo, per avere Supabase già configurato nel sito pubblicato)* **Settings → Secrets and variables →
   Actions → tab Variables** → aggiungi `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
   Non serve: puoi sempre inserirli dalla UI (restano nel browser di ciascun dispositivo).
4. Ogni `git push` su `main` lancia l'Action [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)
   (tab **Actions**); a fine job il sito è su `https://<utente>.github.io/the-bees/`.
5. Se il repo si chiama `<utente>.github.io` o usi un dominio personalizzato, nel workflow imposta `VITE_BASE: /`.

Il routing usa l'hash (`#/finanze`), quindi funziona su Pages senza redirect né file `404.html`.

## Google Calendar

- **Feed .ics (più semplice)**: Google Calendar → Impostazioni del calendario → *Indirizzo segreto in formato iCal*
  → incollalo in Impostazioni → Calendari esterni. Se il browser blocca la richiesta (CORS) usa un proxy CORS
  (campo dedicato) oppure scarica il file `.ics` e usa *Importa file .ics*.
- **OAuth (sola lettura)**: Google Cloud Console → crea un *ID client OAuth* di tipo *Web*, aggiungi l'URL dell'app
  tra le *Authorized JavaScript origins*, abilita la *Google Calendar API*, poi incolla il Client ID nelle impostazioni
  e premi *Collega Google Calendar*. Il token resta in memoria (non viene salvato).
- Gli eventi importati restano in cache locale e **non** vanno su Supabase.

## Note sulla privacy

- Tutti i dati restano nel browser (e nel tuo progetto Supabase, se lo colleghi, protetto da RLS).
- Richieste esterne facoltative: Google Fonts (Fustat), Open-Meteo (solo se imposti una città per il meteo),
  il feed/proxy del calendario e Google (solo se li configuri).
