-- ═════════════════════════════════════════════════════════════════════════════
--  THE BEES — schema Supabase
--  Incolla tutto nel SQL Editor di Supabase (Dashboard → SQL Editor → New query) ed esegui.
--  È idempotente: puoi rieseguirlo senza danni.
--
--  Modello dati: ogni entità dell'app è una riga
--      (user_id, id)  →  chiave primaria composta, `id` è generato dal client (uuid in formato testo)
--      data           →  l'oggetto completo in JSONB (stessa forma dei tipi in src/types.ts)
--      deleted_at     →  "soft delete": la cancellazione si propaga agli altri dispositivi
--      updated_at     →  impostato dal SERVER (trigger): è il cursore del pull incrementale
--  Perché JSONB: l'app può evolvere (nuovi campi) senza migrazioni, e il merge last-write-wins
--  usa `data.updatedAt` calcolato dal client.
--
--  Sicurezza: Row Level Security attiva su TUTTE le tabelle → ogni utente vede/modifica solo
--  le proprie righe (user_id = auth.uid()). L'anon key nel frontend è pubblica per progettazione.
-- ═════════════════════════════════════════════════════════════════════════════

-- 1) Trigger: aggiorna updated_at con l'ora del server ad ogni insert/update
create or replace function public.bees_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2) Funzione di utilità: crea una tabella "di sync" con indice, RLS, trigger e realtime
create or replace function public.bees_create_table(tbl text)
returns void
language plpgsql
as $$
begin
  execute format($f$
    create table if not exists public.%1$I (
      user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
      id         text        not null,
      data       jsonb       not null,
      deleted_at timestamptz,
      updated_at timestamptz not null default now(),
      primary key (user_id, id)
    )$f$, tbl);

  -- indice per il pull incrementale (where user_id = … and updated_at >= cursore)
  execute format('create index if not exists %I on public.%I (user_id, updated_at)', tbl || '_sync_idx', tbl);

  -- Row Level Security: solo le proprie righe
  execute format('alter table public.%I enable row level security', tbl);
  execute format('drop policy if exists "own rows" on public.%I', tbl);
  execute format($f$
    create policy "own rows" on public.%1$I
      for all to authenticated
      using      (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()))$f$, tbl);

  -- updated_at server-side
  execute format('drop trigger if exists %I on public.%I', tbl || '_touch', tbl);
  execute format(
    'create trigger %I before insert or update on public.%I for each row execute function public.bees_touch_updated_at()',
    tbl || '_touch', tbl);

  -- Realtime (aggiornamenti istantanei tra dispositivi)
  begin
    execute format('alter publication supabase_realtime add table public.%I', tbl);
  exception
    when duplicate_object then null;   -- già nella publication
    when undefined_object then null;   -- publication assente (progetto self-hosted senza realtime)
  end;
end;
$$;

-- 3) Le tabelle (nome ⇄ collezione dell'app)
select public.bees_create_table('notes');          -- Liste & Note: {kind, title, body(markdown), items[ricorsivo: status, priority, due, recurrence, children], tagIds, folderId, pinnedHome…}
select public.bees_create_table('tags');           -- Tag colorati: {name, color, important, section}
select public.bees_create_table('folders');        -- Cartelle: {name}
select public.bees_create_table('accounts');       -- Conti/Carte: Trade Republic, Intesa Sanpaolo, Revolut… {name, kind, color, openingBalance}
select public.bees_create_table('categories');     -- Categorie spese/entrate: {name, color, kind: expense|income|transfer}
select public.bees_create_table('transactions');   -- Movimenti: {date YYYY-MM-DD, amount(+/-), name, categoryId, accountId, note}
select public.bees_create_table('fixed_costs');    -- Costi fissi: {name, amount, day, frequency, month, accountId, categoryId, active}
select public.bees_create_table('savings_goals');  -- Salvadanai: {name, kind: emergency|goal, target, saved, color, deadline}
select public.bees_create_table('events');         -- Eventi calendario (locali): {title, date, endDate, startTime, endTime, allDay, recurrence, countdown…}
select public.bees_create_table('study_sessions'); -- Ore di studio: {date, minutes, source: timer|manual, subject, taskLabel}
select public.bees_create_table('exams');          -- Esami / CFU: {name, cfu, grade, date, passed}
select public.bees_create_table('bookmarks');      -- Link rapidi: {title, url, section}
select public.bees_create_table('milestones');     -- Traguardi: {section, title, date, done}
select public.bees_create_table('trips');          -- Viaggi: {place, country(ISO2), status: visited|wishlist, startDate, endDate, notes}
select public.bees_create_table('habits');         -- Abitudini: {name, color, frequency: daily|weekly, target}
select public.bees_create_table('habit_logs');     -- Spunte giornaliere: {habitId, date}
select public.bees_create_table('app_settings');   -- Impostazioni (una riga, id = 'main'): {accent, monthlyBudget, degree, pomodoro, layout…}

-- 4) (Facoltativo) Verifica: elenco tabelle create con RLS attiva
-- select tablename, rowsecurity from pg_tables
--  where schemaname = 'public' and tablename in
--  ('notes','tags','folders','accounts','categories','transactions','fixed_costs','savings_goals','events',
--   'study_sessions','exams','bookmarks','milestones','trips','habits','habit_logs','app_settings');
