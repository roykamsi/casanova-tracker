# Progetto: PWA "100 vibe check"

Crea una PWA personale, per un solo utente, da aggiungere alla Home dell'iPhone.
Serve a registrare le mie interazioni dal vivo (obiettivo: 100) e i dubbi che
mi frenano, per rileggerli a freddo. UI in italiano.

## Stack
- HTML, CSS e JavaScript vanilla (ES modules), senza framework né build step
- Supabase (Postgres + Auth) tramite supabase-js
- Hosting statico su Vercel
- URL e chiave publishable in `config.js`. Mai usare la service_role nel client

## Database
Crea `supabase/schema.sql` con:
- tabella `interazioni`:
  - id uuid PK (generato dal client)
  - user_id uuid not null default auth.uid(), FK auth.users
  - creata_il timestamptz not null default now()
  - luogo: palestra | cassa | bar | centro | fiera | altro
  - azione: nessuna | vibe_check | dichiarato
  - motivo: preferenza | contesto | previsione
  - vibe: aperta | neutra | chiusa
  - scioltezza: smallint 1-5
  - pentimento: boolean
  - impressione_confermata: boolean (null = non so)
  - nota: text, max 280 caratteri
- check constraint coerenti: se azione = nessuna sono obbligatori motivo e
  pentimento, e vibe, scioltezza, impressione_confermata sono null; altrimenti
  sono obbligatori vibe e scioltezza, e motivo e pentimento sono null
- Row Level Security attiva, con policy che permette solo le proprie righe

## Auth
Login con email e password. Nessuna schermata di registrazione (creo l'utente
dalla dashboard). Sessione persistente.

## Inserimento (come Money Manager, vedi screenshot allegato)
UNA sola schermata, non un wizard a pagine.

In alto: header con "indietro" e titolo.
Sotto: tre tab affiancati, "Non parlato" | "Vibe check" | "Dichiarato"
(corrispondono ad `azione`; default "Vibe check"; quello attivo ha bordo
e testo in colore accento).

Poi un modulo a righe, etichetta a sinistra e valore a destra, con linea
sottile sotto e linea in colore accento sul campo attivo:
- Giorno (precompilato con adesso, modificabile; salva in creata_il)
- Luogo nuovo
- Luogo
- Tempo pre-approccio
- Con 1,2,3,4,5,6+ amici
- Vibe (ko, ok, top)
- se "Non parlato": Motivo, Mi pento?
- altrimenti: Vibe, Scioltezza, Impressione confermata?
- Nota (facoltativa)

In basso: pannello ancorato (bottom sheet) con barra scura che mostra il nome
del campo attivo e una X, e sotto una griglia a 3 colonne di celle grandi con
le opzioni di quel campo.

Comportamento:
- all'apertura è attivo "Luogo" con la griglia già visibile
- toccando un'opzione si compila il campo e si passa da solo al successivo
  campo obbligatorio vuoto
- toccando una riga già compilata si riapre la sua griglia
- finiti i campi obbligatori il pannello si chiude e compare "Salva"
- cambiando tab si mantengono Giorno, Luogo e Nota e si azzerano i campi
  non pertinenti
- "Nota" apre la tastiera normale

## Schermate
- Home: contatore X/100 con barra e pulsante "+". Contano solo vibe_check e
  dichiarato
- Storico: raggruppato per giorno, con modifica ed eliminazione (con conferma)
- Statistiche: conteggio per luogo, motivi per cui non ho parlato e quanti
  rimpianti per ciascuno, andamento della scioltezza, percentuale di
  impressioni confermate (esclusi i "non so")
- Impostazioni: esporta e importa JSON, logout


## PWA e iPhone
- manifest, icone, apple-touch-icon, modalità standalone
- safe area, input con font di almeno 16px, tema chiaro e scuro automatico
- service worker per l'app shell, con strategia di aggiornamento chiara

## Offline
Ogni salvataggio, modifica o eliminazione passa da una coda in IndexedDB e si
sincronizza con upsert/delete all'apertura, al ritorno in primo piano e al
ritorno della rete (non contare su Background Sync, assente su iOS).
Mostra quanti elementi sono in attesa.

## Privacy
Nessun campo per nomi, foto o contatti. Sotto la nota scrivi:
"Niente dettagli che la rendano riconoscibile". Nessun analytics.

## Come lavorare
1. Prima proponimi struttura dei file e piano, e aspetta il mio ok
2. Poi procedi a fasi: schema → login → wizard → storico → statistiche →
   offline → PWA. Dopo ogni fase dimmi come provarla
3. Scrivi test per la coda offline e il calcolo delle statistiche
4. Chiudi con un README: setup Supabase (incluso disattivare le nuove
   registrazioni), deploy su Vercel, installazione su iPhone