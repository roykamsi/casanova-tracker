# 100 vibe check

PWA personale, per un solo utente, da tenere sulla Home dell'iPhone. Registra le
interazioni dal vivo (obiettivo: 100 tra vibe check e dichiarazioni), i "non parlato"
con il motivo, e mostra statistiche da rileggere a freddo.

- HTML, CSS e JavaScript vanilla (ES modules), senza build step
- Supabase (Postgres + Auth) per i dati, con Row Level Security
- Hosting statico su Vercel
- Funziona offline: le modifiche aspettano in una coda sul telefono

Il brief di partenza è in [BRIEF.md](BRIEF.md), le richieste successive in [CR.md](CR.md).

---

## 1. Supabase

### Prima installazione

1. Crea un progetto su [supabase.com](https://supabase.com).
2. **SQL Editor → New query**: incolla [supabase/schema.sql](supabase/schema.sql) e premi **Run**.
3. **Authentication → Users → Add user → Create new user**: email e password, con
   **Auto Confirm User** spuntato. L'app non ha una schermata di registrazione.
4. **Authentication → Sign In / Providers**: disattiva **Allow new users to sign up**.
   Da qui in poi nessuno può creare un account, nemmeno chiamando l'API direttamente.
5. Facoltativo: nel SQL Editor esegui [supabase/verifica_schema.sql](supabase/verifica_schema.sql).
   Prova inserimenti validi e non validi come se fossi loggato e poi annulla tutto.
   Ogni riga deve dire `OK`.
6. **Project Settings → API Keys**: copia l'URL del progetto e la chiave **publishable**
   (`sb_publishable_…`) e mettili in [config.js](config.js).
7. Metti lo stesso URL anche nella `connect-src` della Content-Security-Policy in
   [vercel.json](vercel.json): senza, il browser blocca le chiamate a Supabase.

La chiave publishable è fatta per stare nel client: i dati sono protetti dalle policy
RLS, che permettono a ogni utente solo le proprie righe. **La chiave secret / service_role
non va mai nel client.**

### Aggiornare lo schema

[supabase/schema.sql](supabase/schema.sql) si può rieseguire: su un database nuovo crea
tutto, su uno esistente lo porta alla versione attuale senza cancellare dati. Quando cambia,
eseguilo **prima** di pubblicare la nuova versione dell'app. Prima, per sicurezza, fai un
backup da Impostazioni → Esporta.

Tabelle:
- `interazioni`: una riga per interazione. I campi a scelta sono testo (`'true'`/`'false'`
  per i Sì/No, `'0'`…`'6'` per gli amici, un uuid per le scelte aggiunte da te).
- `scelte`: una riga per campo, solo per i campi che hai personalizzato (ordine, nomi,
  scelte aggiunte o archiviate). Gli altri usano le scelte predefinite di
  [src/lib/model.js](src/lib/model.js).
- `conversazioni`: stato (in attesa / attiva / Miss), note, appuntamenti e diario di ogni
  ragazza di cui hai il contatto. L'id è quello dell'interazione.
- `richieste`: le CR che ti segni in Impostazioni.
- `giorni`: quante persone diverse hai segnato ogni giorno, per lo streak.

---

## 2. Sviluppo

```sh
npm install
npm run dev     # http://localhost:3000
npm test        # coda offline, statistiche, scelte, backup, service worker
```

Controllo dei tipi (JSDoc), facoltativo:

```sh
npx -p typescript@5 tsc -p jsconfig.json
```

`npm run vendor` ricostruisce [vendor/supabase.js](vendor/supabase.js) da
`@supabase/supabase-js`. Serve solo quando aggiorni quella dipendenza.

### Struttura

```
index.html            tutte le schermate, come <template>
config.js             URL e chiave publishable di Supabase
sw.js                 service worker (lista file generata da npm run sw)
css/app.css           stili, temi chiaro e scuro
src/lib/              logica pura, testata: modello, scelte, statistiche, coda, backup
src/data/             Supabase, IndexedDB, auth, store (coda + cache)
src/ui/               router, gesti, tema, aggiornamenti
src/ui/views/         una vista per schermata
supabase/             schema e verifica
scripts/aggiorna-sw.js
tests/
```

---

## 3. Deploy su Vercel

La prima volta:

```sh
npm i -g vercel
vercel login
vercel link     # root ./ · framework "Other" · nessun build command, nessuna output directory
```

Ogni volta:

```sh
npm run deploy
```

Questo comando fa tre cose in fila:
1. `npm run sw` aggiorna in [sw.js](sw.js) la lista dei file e la versione;
2. `npm test` fa i controlli; se uno fallisce, il deploy non parte;
3. `vercel deploy --prod` pubblica.

[.vercelignore](.vercelignore) esclude sorgenti di sviluppo, test, SQL e i `.md`.
**Tutti gli altri file nella cartella del progetto vengono pubblicati.** Non metterci
backup o export: tienili fuori, per esempio in Download.

Se modifichi un file e lanci `npm test` senza `npm run sw`, il test `sw.test.js` fallisce
apposta: altrimenti gli iPhone non vedrebbero la nuova versione.

---

## 4. Installazione su iPhone

1. Apri l'URL di Vercel in **Safari**.
2. **Condividi → Aggiungi alla schermata Home**.
3. Apri l'app dall'icona ed entra con email e password. La sessione resta attiva.

L'app installata ha uno spazio dati separato da Safari. Se l'hai già usata in Safari,
dall'icona devi rifare il login.

### Aggiornamenti

Dopo un deploy, l'app scarica la nuova versione da sola, quando la apri o quando torna in
primo piano. Non la applica subito: in home compare **"Nuova versione disponibile ·
Aggiorna"** e parte solo quando la tocchi. Così l'app non si ricarica mentre stai
compilando un'interazione.

---

## 5. Come funziona

### Offline
Ogni salvataggio, modifica o eliminazione va prima in una coda in IndexedDB. La coda si
svuota verso Supabase in tre momenti:
- quando apri l'app;
- quando torna in primo piano;
- quando torna la rete.

Non usa Background Sync, che su iOS non esiste. La home mostra quante modifiche sono in
attesa, e nello storico quelle non ancora partite hanno l'icona di un orologio. **Esci** (in Impostazioni) cancella i dati dal dispositivo e avvisa se qualcosa non
è ancora partito.

### Backup
Impostazioni → **Esporta in JSON** salva in un file tutte le interazioni, note comprese,
e le scelte personalizzate. Dalla versione 3 del formato ci sono anche conversazioni e CR,
dalla 4 i giorni dello streak.
**Importa da JSON** legge anche i file delle versioni precedenti. Le interazioni con lo stesso id vengono sostituite e nessuna viene cancellata,
quindi reimportare lo stesso file non crea doppioni. Le scelte del file con lo stesso nome
di una che hai già vengono unite a quella.

### Scelte personalizzate
Per aggiungere una scelta al volo, usa il "+" nel pannello dell'inserimento.

Impostazioni → **Scelte dell'inserimento** permette, per ogni campo, di:
- riordinare trascinando ≡;
- rinominare toccando il nome;
- archiviare o ripristinare.

Una scelta archiviata sparisce dal pannello ma resta col suo nome nello storico e nelle
statistiche. Alcuni limiti:
- L'azione (Non parlato / Vibe check / Dichiarato) è fissa.
- I Sì/No si possono rinominare ma non archiviare, perché combo e statistiche dipendono
  da loro.
- Le scelte aggiunte a Scioltezza restano fuori dal grafico, che usa solo i voti da 1 a 5.

### Conversazioni
Ogni interazione con "Contatto ottenuto? Sì" compare in **Conversazioni**, in attesa.
Puoi tenerne attive al massimo 2 alla volta: quando una conversazione muore, segnala come
**Miss** e lo slot si libera. Una Miss si può riprendere, se c'è uno slot.
Per ognuna ci sono note libere, appuntamenti e diario, con data e "cosa posso imparare, e perché".
Eliminando l'interazione si elimina anche la sua conversazione.

### Contatori
- **Appuntamenti**: tutti quelli segnati, anche se la data deve ancora arrivare.
- **Streak**: giorni di fila con almeno 3 interazioni con persone diverse. Le segni a mano con
  − e + sotto il numero (gli approcci registrati non si sommano da soli). Finché oggi non arrivi
  a 3 resta lo streak fino a ieri; si azzera se un giorno finisce con meno di 3.
- **Miss**: conversazioni segnate come morte.
- **X/100**: vibe check + dichiarati.
- **Combo**: interazioni parlate dall'ultimo contatto ottenuto. Riparte da zero a ogni
  "Contatto ottenuto? Sì".

---

## 6. Privacy e sicurezza

- Nessun campo per nomi, foto o contatti. Del contatto si salva solo il canale
  (Instagram / Telefono), mai il profilo o il numero. Sotto le note l'app ricorda:
  "Niente dettagli che la rendano riconoscibile".
- Nessun analytics e nessuno script esterno. La CSP in [vercel.json](vercel.json) permette
  solo l'app stessa e il tuo progetto Supabase.
- RLS su tutte le tabelle: ogni utente vede solo le proprie righe. Le nuove
  registrazioni sono disattivate dalla dashboard.
- Il file di backup contiene le note in chiaro: tienilo in un posto privato.

### Da sapere
Sul piano gratuito, Supabase mette in pausa i progetti che restano a lungo senza
attività. Se succede, l'app continua a funzionare offline e la coda tiene le modifiche:
riattiva il progetto dalla dashboard e partono alla prossima apertura.
