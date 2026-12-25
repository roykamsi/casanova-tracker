-- 100 vibe check — schema Supabase
-- Da eseguire in: Dashboard → SQL Editor → New query → Run.
-- Si può rieseguire senza errori e non cancella dati: su un database nuovo crea tutto,
-- su uno già esistente lo porta alla versione attuale (vedi "Aggiornamento" sotto).

-- ============ Interazioni ============
-- I campi a scelta sono testo: le opzioni (e quelle che aggiungi tu) stanno nella tabella `scelte`.
-- Sì/No = 'true'/'false', numeri = '0'…'6', scelte aggiunte = un uuid.
create table if not exists public.interazioni (
  id                      uuid primary key default gen_random_uuid(), -- di norma lo genera il client
  user_id                 uuid not null default auth.uid()
                          references auth.users (id) on delete cascade,
  creata_il               timestamptz not null default now(),

  -- campi comuni a tutte le azioni
  luogo                   text not null,
  luogo_nuovo             text not null,
  tempo_pre               text not null,
  amici                   text not null,
  azione                  text not null
                          check (azione in ('nessuna', 'vibe_check', 'dichiarato')),

  -- solo se azione = 'nessuna'
  motivo                  text,
  pentimento              text,

  -- solo se azione <> 'nessuna'
  vibe                    text,
  scioltezza              text,
  impressione_confermata  text,
  contatto                text, -- null = non registrato (interazioni salvate prima del campo)
  contatto_tipo           text, -- solo il canale (Instagram, Telefono…), mai il contatto

  nota                    text check (char_length(nota) <= 280),

  constraint coerenza_azione check (
    (
      azione = 'nessuna'
      and motivo is not null and pentimento is not null
      and vibe is null and scioltezza is null and impressione_confermata is null
    ) or (
      azione <> 'nessuna'
      and vibe is not null and scioltezza is not null
      and motivo is null and pentimento is null
    )
  )
);

-- ============ Aggiornamento da una versione precedente ============
-- Su un database appena creato questi passaggi non cambiano niente.

-- 1. Via gli elenchi fissi di valori: ora le scelte le gestisci dall'app.
alter table public.interazioni
  drop constraint if exists interazioni_luogo_check,
  drop constraint if exists interazioni_tempo_pre_check,
  drop constraint if exists interazioni_amici_check,
  drop constraint if exists interazioni_motivo_check,
  drop constraint if exists interazioni_vibe_check,
  drop constraint if exists interazioni_scioltezza_check;

-- 2. Sì/No e numeri diventano testo: true → 'true', 3 → '3'.
alter table public.interazioni
  alter column luogo_nuovo            type text using luogo_nuovo::text,
  alter column amici                  type text using amici::text,
  alter column pentimento             type text using pentimento::text,
  alter column scioltezza             type text using scioltezza::text,
  alter column impressione_confermata type text using impressione_confermata::text;

-- 3. "Non so" prima era un vuoto; ora è una scelta come le altre.
update public.interazioni
  set impressione_confermata = 'non_so'
  where azione <> 'nessuna' and impressione_confermata is null;

-- 4. Contatto ottenuto e canale.
alter table public.interazioni
  add column if not exists contatto      text,
  add column if not exists contatto_tipo text;

-- ============ Vincoli (rieseguibili) ============
alter table public.interazioni
  drop constraint if exists coerenza_contatto,
  add constraint coerenza_contatto check (
    (azione = 'nessuna' and contatto is null and contatto_tipo is null)
    or (azione <> 'nessuna' and (contatto_tipo is null or contatto = 'true'))
  ),
  drop constraint if exists scelte_brevi,
  add constraint scelte_brevi check (
    char_length(luogo) <= 64 and char_length(luogo_nuovo) <= 64 and char_length(tempo_pre) <= 64
    and char_length(amici) <= 64 and char_length(motivo) <= 64 and char_length(pentimento) <= 64
    and char_length(vibe) <= 64 and char_length(scioltezza) <= 64
    and char_length(impressione_confermata) <= 64
    and char_length(contatto) <= 64 and char_length(contatto_tipo) <= 64
  );

create index if not exists interazioni_user_creata_idx
  on public.interazioni (user_id, creata_il desc);

-- ============ Scelte personalizzate ============
-- Una riga per campo con l'elenco intero, in ordine: [{ valore, etichetta, archiviata }, …].
-- Un campo senza riga usa le scelte predefinite dell'app.
create table if not exists public.scelte (
  user_id        uuid not null default auth.uid()
                 references auth.users (id) on delete cascade,
  campo          text not null check (campo in (
                   'luogo', 'luogo_nuovo', 'tempo_pre', 'amici', 'motivo', 'pentimento',
                   'vibe', 'scioltezza', 'impressione_confermata', 'contatto', 'contatto_tipo')),
  opzioni        jsonb not null check (jsonb_typeof(opzioni) = 'array'),
  aggiornata_il  timestamptz not null default now(),
  primary key (user_id, campo)
);

-- ============ Seguito delle interazioni ============
-- Come prosegue un'interazione già registrata. Niente nomi né contatti, come per la nota.
-- La chiave esterna comprende user_id: una riga può collegarsi solo a un'interazione dello
-- stesso utente. Eliminando l'interazione si elimina anche il suo seguito.
create unique index if not exists interazioni_id_user_idx
  on public.interazioni (id, user_id);

-- Una riga per ogni conversazione avuta dopo l'interazione.
create table if not exists public.conversazioni (
  id              uuid primary key default gen_random_uuid(), -- di norma lo genera il client
  user_id         uuid not null default auth.uid()
                  references auth.users (id) on delete cascade,
  interazione_id  uuid not null,
  avvenuta_il     timestamptz not null default now(),
  esito           text not null check (char_length(esito) <= 64),
  nota            text check (char_length(nota) <= 280),
  constraint conversazioni_interazione_fkey foreign key (interazione_id, user_id)
    references public.interazioni (id, user_id) on delete cascade
);

-- Una riga per ogni invito fatto (es. uscire).
create table if not exists public.richieste (
  id              uuid primary key default gen_random_uuid(), -- di norma lo genera il client
  user_id         uuid not null default auth.uid()
                  references auth.users (id) on delete cascade,
  interazione_id  uuid not null,
  fatta_il        timestamptz not null default now(),
  tipo            text not null check (char_length(tipo) <= 64), -- che invito era
  risposta        text not null default 'in_attesa'
                  check (risposta in ('in_attesa', 'si', 'no', 'forse')),
  nota            text check (char_length(nota) <= 280),
  constraint richieste_interazione_fkey foreign key (interazione_id, user_id)
    references public.interazioni (id, user_id) on delete cascade
);

create index if not exists conversazioni_interazione_idx
  on public.conversazioni (interazione_id, user_id);
create index if not exists conversazioni_user_avvenuta_idx
  on public.conversazioni (user_id, avvenuta_il desc);
create index if not exists richieste_interazione_idx
  on public.richieste (interazione_id, user_id);
create index if not exists richieste_user_fatta_idx
  on public.richieste (user_id, fatta_il desc);

-- ============ Accesso: solo utenti loggati, e solo alle proprie righe ============
revoke all on public.interazioni from anon;
grant select, insert, update, delete on public.interazioni to authenticated;
alter table public.interazioni enable row level security;
drop policy if exists "solo le proprie righe" on public.interazioni;
create policy "solo le proprie righe" on public.interazioni
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.scelte from anon;
grant select, insert, update, delete on public.scelte to authenticated;
alter table public.scelte enable row level security;
drop policy if exists "solo le proprie righe" on public.scelte;
create policy "solo le proprie righe" on public.scelte
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.conversazioni from anon;
grant select, insert, update, delete on public.conversazioni to authenticated;
alter table public.conversazioni enable row level security;
drop policy if exists "solo le proprie righe" on public.conversazioni;
create policy "solo le proprie righe" on public.conversazioni
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.richieste from anon;
grant select, insert, update, delete on public.richieste to authenticated;
alter table public.richieste enable row level security;
drop policy if exists "solo le proprie righe" on public.richieste;
create policy "solo le proprie righe" on public.richieste
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- L'API di Supabase rilegge subito tabelle e colonne
notify pgrst, 'reload schema';
