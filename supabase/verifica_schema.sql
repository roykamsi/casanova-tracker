-- Verifica dello schema.
-- Esegui DOPO schema.sql e DOPO aver creato il tuo utente (Authentication → Users).
-- Prova inserimenti validi e non validi come se fossi loggato, poi ANNULLA tutto:
-- non lascia righe nel database.
-- Risultato atteso: tutte le righe con esito = OK.

create or replace function pg_temp.verifica_schema()
returns table (caso text, atteso text, ottenuto text, esito text)
language plpgsql as $$
declare
  utente  uuid := (select id from auth.users order by created_at limit 1);
  comune  jsonb := '{"luogo": "bar", "luogo_nuovo": "false", "tempo_pre": "subito", "amici": "0"}';
  casi    jsonb := $j$[
    {"caso": "vibe check con contatto Instagram", "atteso": "accettata",
     "riga": {"azione": "vibe_check", "vibe": "aperta", "scioltezza": "4", "impressione_confermata": "true",
              "contatto": "true", "contatto_tipo": "instagram", "nota": "ok"}},
    {"caso": "dichiarato, contatto non registrato", "atteso": "accettata",
     "riga": {"azione": "dichiarato", "vibe": "neutra", "scioltezza": "2", "impressione_confermata": "non_so"}},
    {"caso": "non parlato completo", "atteso": "accettata",
     "riga": {"azione": "nessuna", "motivo": "contesto", "pentimento": "true"}},
    {"caso": "luogo aggiunto da me (uuid)", "atteso": "accettata",
     "riga": {"luogo": "0b6f1d7e-2c55-4a8e-9a43-3f1f1c2d9e10", "azione": "vibe_check", "vibe": "aperta",
              "scioltezza": "3", "impressione_confermata": "false", "contatto": "false"}},
    {"caso": "non parlato con vibe", "atteso": "rifiutata",
     "riga": {"azione": "nessuna", "motivo": "contesto", "pentimento": "true", "vibe": "aperta"}},
    {"caso": "non parlato con impressione", "atteso": "rifiutata",
     "riga": {"azione": "nessuna", "motivo": "contesto", "pentimento": "true", "impressione_confermata": "false"}},
    {"caso": "non parlato con contatto", "atteso": "rifiutata",
     "riga": {"azione": "nessuna", "motivo": "contesto", "pentimento": "false", "contatto": "false"}},
    {"caso": "non parlato senza pentimento", "atteso": "rifiutata",
     "riga": {"azione": "nessuna", "motivo": "preferenza"}},
    {"caso": "vibe check senza scioltezza", "atteso": "rifiutata",
     "riga": {"azione": "vibe_check", "vibe": "aperta"}},
    {"caso": "vibe check con motivo", "atteso": "rifiutata",
     "riga": {"azione": "vibe_check", "vibe": "aperta", "scioltezza": "3", "motivo": "previsione"}},
    {"caso": "canale senza contatto ottenuto", "atteso": "rifiutata",
     "riga": {"azione": "vibe_check", "vibe": "aperta", "scioltezza": "3", "contatto": "false", "contatto_tipo": "telefono"}},
    {"caso": "luogo nuovo mancante", "atteso": "rifiutata",
     "riga": {"luogo_nuovo": null, "azione": "vibe_check", "vibe": "aperta", "scioltezza": "3"}}
  ]$j$;
  c        jsonb;
  esiti    jsonb[] := '{}';
  prima    int;
  dopo     int;
begin
  if utente is null then
    raise exception 'Nessun utente trovato: crealo da Authentication → Users';
  end if;

  casi := casi || jsonb_build_array(
    jsonb_build_object('caso', 'nota di 280 caratteri', 'atteso', 'accettata',
      'riga', jsonb_build_object('azione', 'vibe_check', 'vibe', 'chiusa', 'scioltezza', '1', 'nota', repeat('x', 280))),
    jsonb_build_object('caso', 'nota di 281 caratteri', 'atteso', 'rifiutata',
      'riga', jsonb_build_object('azione', 'vibe_check', 'vibe', 'chiusa', 'scioltezza', '1', 'nota', repeat('x', 281))),
    jsonb_build_object('caso', 'valore di 65 caratteri', 'atteso', 'rifiutata',
      'riga', jsonb_build_object('luogo', repeat('x', 65), 'azione', 'vibe_check', 'vibe', 'chiusa', 'scioltezza', '1')),
    jsonb_build_object('caso', 'riga intestata a un altro utente', 'atteso', 'rifiutata',
      'riga', jsonb_build_object('user_id', gen_random_uuid(), 'azione', 'vibe_check', 'vibe', 'aperta', 'scioltezza', '3'))
  );

  -- Tutto ciò che sta in questo blocco viene annullato alla fine (anche il cambio di ruolo).
  begin
    perform set_config('request.jwt.claims',
      json_build_object('sub', utente, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);

    select count(*) into prima from public.interazioni;

    for c in select value from jsonb_array_elements(casi) loop
      begin
        insert into public.interazioni
        select * from jsonb_populate_record(
          null::public.interazioni,
          jsonb_build_object('id', gen_random_uuid(), 'user_id', utente, 'creata_il', now())
            || comune || (c -> 'riga'));
        esiti := esiti || jsonb_build_object('caso', c ->> 'caso', 'atteso', c ->> 'atteso',
          'ottenuto', 'accettata');
      exception when others then
        esiti := esiti || jsonb_build_object('caso', c ->> 'caso', 'atteso', c ->> 'atteso',
          'ottenuto', 'rifiutata: ' || sqlerrm);
      end;
    end loop;

    -- Lettura: io vedo le mie 5 righe nuove
    select count(*) into dopo from public.interazioni;
    esiti := esiti || jsonb_build_object('caso', 'io vedo le righe appena inserite',
      'atteso', '+5 righe', 'ottenuto', format('+%s righe', dopo - prima));

    -- Scelte: salvo l'elenco dei luoghi; un campo inesistente viene rifiutato
    begin
      insert into public.scelte (campo, opzioni)
        values ('luogo', '[{"valore": "bar", "etichetta": "Bar", "archiviata": false}]')
        on conflict (user_id, campo) do update set opzioni = excluded.opzioni;
      esiti := esiti || jsonb_build_object('caso', 'salvo le mie scelte', 'atteso', 'accettata', 'ottenuto', 'accettata');
    exception when others then
      esiti := esiti || jsonb_build_object('caso', 'salvo le mie scelte', 'atteso', 'accettata',
        'ottenuto', 'rifiutata: ' || sqlerrm);
    end;
    begin
      insert into public.scelte (campo, opzioni) values ('nome', '[]');
      esiti := esiti || jsonb_build_object('caso', 'scelte di un campo inesistente', 'atteso', 'rifiutata', 'ottenuto', 'accettata');
    exception when others then
      esiti := esiti || jsonb_build_object('caso', 'scelte di un campo inesistente', 'atteso', 'rifiutata',
        'ottenuto', 'rifiutata: ' || sqlerrm);
    end;

    -- Conversazioni e richieste
    begin
      insert into public.conversazioni (id, stato, note) values (gen_random_uuid(), 'attiva', 'ok');
      esiti := esiti || jsonb_build_object('caso', 'salvo una conversazione', 'atteso', 'accettata', 'ottenuto', 'accettata');
    exception when others then
      esiti := esiti || jsonb_build_object('caso', 'salvo una conversazione', 'atteso', 'accettata',
        'ottenuto', 'rifiutata: ' || sqlerrm);
    end;
    begin
      insert into public.conversazioni (id, stato) values (gen_random_uuid(), 'boh');
      esiti := esiti || jsonb_build_object('caso', 'conversazione con stato inesistente', 'atteso', 'rifiutata', 'ottenuto', 'accettata');
    exception when others then
      esiti := esiti || jsonb_build_object('caso', 'conversazione con stato inesistente', 'atteso', 'rifiutata',
        'ottenuto', 'rifiutata: ' || sqlerrm);
    end;
    begin
      insert into public.richieste (id, testo) values (gen_random_uuid(), 'prova');
      esiti := esiti || jsonb_build_object('caso', 'salvo una CR', 'atteso', 'accettata', 'ottenuto', 'accettata');
    exception when others then
      esiti := esiti || jsonb_build_object('caso', 'salvo una CR', 'atteso', 'accettata',
        'ottenuto', 'rifiutata: ' || sqlerrm);
    end;
    begin
      insert into public.richieste (id, testo) values (gen_random_uuid(), '');
      esiti := esiti || jsonb_build_object('caso', 'CR vuota', 'atteso', 'rifiutata', 'ottenuto', 'accettata');
    exception when others then
      esiti := esiti || jsonb_build_object('caso', 'CR vuota', 'atteso', 'rifiutata',
        'ottenuto', 'rifiutata: ' || sqlerrm);
    end;

    -- Giorni dello streak
    begin
      insert into public.giorni (id, persone) values ('2000-01-01', 3);
      esiti := esiti || jsonb_build_object('caso', 'salvo le persone di un giorno', 'atteso', 'accettata', 'ottenuto', 'accettata');
    exception when others then
      esiti := esiti || jsonb_build_object('caso', 'salvo le persone di un giorno', 'atteso', 'accettata',
        'ottenuto', 'rifiutata: ' || sqlerrm);
    end;
    begin
      insert into public.giorni (id, persone) values ('2000-01-02', -1);
      esiti := esiti || jsonb_build_object('caso', 'persone negative', 'atteso', 'rifiutata', 'ottenuto', 'accettata');
    exception when others then
      esiti := esiti || jsonb_build_object('caso', 'persone negative', 'atteso', 'rifiutata',
        'ottenuto', 'rifiutata: ' || sqlerrm);
    end;

    -- Lettura: un altro utente loggato non vede niente
    perform set_config('request.jwt.claims',
      json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    select count(*) into dopo from public.interazioni;
    esiti := esiti || jsonb_build_object('caso', 'un altro utente non vede le mie righe',
      'atteso', '0 righe', 'ottenuto', format('%s righe', dopo));
    select count(*) into dopo from public.scelte;
    esiti := esiti || jsonb_build_object('caso', 'un altro utente non vede le mie scelte',
      'atteso', '0 righe', 'ottenuto', format('%s righe', dopo));
    select (select count(*) from public.conversazioni) + (select count(*) from public.richieste)
      + (select count(*) from public.giorni) into dopo;
    esiti := esiti || jsonb_build_object('caso', 'un altro utente non vede conversazioni, CR e giorni',
      'atteso', '0 righe', 'ottenuto', format('%s righe', dopo));

    -- Lettura: chi non è loggato (anon) non può leggere la tabella
    perform set_config('role', 'anon', true);
    begin
      perform count(*) from public.interazioni;
      esiti := esiti || jsonb_build_object('caso', 'non loggato non può leggere',
        'atteso', 'rifiutata', 'ottenuto', 'letta');
    exception when others then
      esiti := esiti || jsonb_build_object('caso', 'non loggato non può leggere',
        'atteso', 'rifiutata', 'ottenuto', 'rifiutata: ' || sqlerrm);
    end;

    raise exception using errcode = 'VC001', message = 'annulla le prove';
  exception when sqlstate 'VC001' then
    null; -- annullato: nessuna riga resta nel database
  end;

  foreach c in array esiti loop
    caso     := c ->> 'caso';
    atteso   := c ->> 'atteso';
    ottenuto := c ->> 'ottenuto';
    esito    := case
      when ottenuto = atteso then 'OK'
      when atteso = 'rifiutata' and ottenuto like 'rifiutata%' then 'OK'
      else 'ERRORE'
    end;
    return next;
  end loop;
end
$$;

select * from pg_temp.verifica_schema();
