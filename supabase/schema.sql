-- 100 vibe check — schema Supabase
-- Da eseguire una volta in: Dashboard → SQL Editor → New query → Run.
-- Si può rieseguire senza errori (non cancella dati).

create table if not exists public.interazioni (
  id                      uuid primary key default gen_random_uuid(), -- di norma lo genera il client
  user_id                 uuid not null default auth.uid()
                          references auth.users (id) on delete cascade,
  creata_il               timestamptz not null default now(),

  -- campi comuni a tutte le azioni
  luogo                   text not null
                          check (luogo in ('palestra', 'cassa', 'bar', 'centro', 'fiera', 'altro')),
  luogo_nuovo             boolean not null,
  tempo_pre               text not null
                          check (tempo_pre in ('subito', 'sotto_30s', 'da_30s_a_2min', 'oltre_2min')),
  amici                   smallint not null check (amici between 0 and 6), -- 0 = da solo, 6 = 6+
  azione                  text not null
                          check (azione in ('nessuna', 'vibe_check', 'dichiarato')),

  -- solo se azione = 'nessuna'
  motivo                  text check (motivo in ('preferenza', 'contesto', 'previsione')),
  pentimento              boolean,

  -- solo se azione <> 'nessuna'
  vibe                    text check (vibe in ('aperta', 'neutra', 'chiusa')),
  scioltezza              smallint check (scioltezza between 1 and 5),
  impressione_confermata  boolean, -- null = non so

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

create index if not exists interazioni_user_creata_idx
  on public.interazioni (user_id, creata_il desc);

-- Accesso: solo utenti loggati, e solo alle proprie righe.
revoke all on public.interazioni from anon;
grant select, insert, update, delete on public.interazioni to authenticated;

alter table public.interazioni enable row level security;

drop policy if exists "solo le proprie righe" on public.interazioni;
create policy "solo le proprie righe" on public.interazioni
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
