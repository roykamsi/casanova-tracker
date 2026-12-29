// Coda delle modifiche non ancora arrivate a Supabase.
// Logica pura: il deposito (IndexedDB nell'app, una Map nei test) e il server sono iniettati.
//
// Regole:
// - una sola operazione per id: l'ultima vince (modifica dopo modifica, eliminazione dopo modifica…);
// - un'operazione esce dalla coda solo quando il server l'ha accettata;
// - errore di rete → ci si ferma e si riprova al prossimo giro;
// - errore definitivo (il server rifiuta la riga) → l'operazione resta in coda, segnalata, e si passa alle altre.

/** @typedef {import('./model.js').Interazione} Interazione */

/**
 * Le scelte di un campo, come vanno nella tabella `scelte`. L'id in coda è 'scelte:<campo>'.
 * @typedef {{ id: string, campo: import('./model.js').CampoKey, opzioni: import('./scelte.js').OpzioneSalvata[] }} RigaScelte
 */

/**
 * Tabelle semplici (una riga per id). In coda l'id è '<tabella>:<id>': una conversazione ha
 * lo stesso id della sua interazione e non deve prenderne il posto.
 * @typedef {{ conversazioni: import('./conversazioni.js').Conversazione, richieste: import('./richieste.js').Richiesta,
 *   giorni: import('./giorni.js').Giorno }} Righe
 */
/** @typedef {keyof Righe} Tabella */
/** @typedef {{ [T in Tabella]: { tipo: 'upsert', tabella: T, riga: Righe[T] } | { tipo: 'delete', tabella: T, rigaId: string } }[Tabella]} RichiestaTabella */

/**
 * Senza `tabella` l'operazione riguarda le interazioni.
 * @typedef {{ id: string, tipo: 'upsert', tabella?: undefined, riga: Interazione, quando: number }
 *   | { id: string, tipo: 'upsert', tabella: 'scelte', riga: RigaScelte, quando: number }
 *   | { id: string, tipo: 'delete', tabella?: undefined, quando: number }
 *   | (RichiestaTabella & { id: string, quando: number })} Operazione
 */
/**
 * @typedef {{ tipo: 'upsert', tabella?: undefined, riga: Interazione }
 *   | { tipo: 'upsert', tabella: 'scelte', riga: RigaScelte }
 *   | { tipo: 'delete', tabella?: undefined, id: string }
 *   | RichiestaTabella} Richiesta
 */

/**
 * Dove vive la coda. `togliSe` toglie l'operazione solo se è ancora quella inviata
 * (stesso `quando`): se nel frattempo l'hai modificata di nuovo, la nuova versione resta.
 * @typedef {{
 *   tutte: () => Promise<Operazione[]>,
 *   metti: (op: Operazione) => Promise<void>,
 *   togliSe: (id: string, quando: number) => Promise<void>,
 * }} Deposito
 */

/**
 * Il server. Ogni metodo lancia un errore se l'operazione non va a buon fine.
 * @typedef {{
 *   upsert: (riga: Interazione) => Promise<void>,
 *   upsertScelte: (riga: RigaScelte) => Promise<void>,
 *   elimina: (id: string) => Promise<void>,
 *   upsertIn: (tabella: Tabella, riga: Righe[Tabella]) => Promise<void>,
 *   eliminaDa: (tabella: Tabella, id: string) => Promise<void>,
 * }} Remoto
 */

/**
 * @typedef {{
 *   pendenti: number,
 *   ids: Set<string>,
 *   errori: Map<string, string>,
 *   inCorso: boolean,
 * }} StatoCoda
 */

/**
 * Errore che conviene riprovare più tardi (rete assente, server irraggiungibile, sessione da rinnovare)?
 * I codici Postgres delle classi 22 (dato non valido), 23 (vincolo violato) e 42 (permessi, colonne)
 * sono definitivi: riprovare non cambia niente. Così PGRST20x (tabella o colonna che manca: schema
 * da aggiornare): non deve bloccare le altre modifiche né sembrare "offline".
 * @param {unknown} err
 */
export function eTransitorio(err) {
  const codice = err && typeof err === 'object' && 'code' in err ? String(err.code ?? '') : '';
  return !/^(22|23|42|PGRST20)/.test(codice);
}

/**
 * @param {{ deposito: Deposito, remoto: Remoto, adesso?: () => number }} dipendenze
 */
export function creaCoda({ deposito, remoto, adesso = Date.now }) {
  /** @type {Map<string, string>} id → messaggio del server, solo in memoria */
  const errori = new Map();
  /** @type {Set<(stato: StatoCoda) => void>} */
  const ascoltatori = new Set();
  /** @type {Promise<{ inviate: number, offline: boolean }> | null} */
  let giro = null;
  let ancora = false;
  let ultimo = 0;

  // Sempre crescente, anche con due modifiche nello stesso millisecondo
  const tick = () => (ultimo = Math.max(ultimo + 1, adesso()));

  async function avvisa() {
    if (ascoltatori.size === 0) return;
    const ops = await deposito.tutte();
    const stato = {
      pendenti: ops.length,
      ids: new Set(ops.map((o) => o.id)),
      errori: new Map([...errori].filter(([id]) => ops.some((o) => o.id === id))),
      inCorso: giro !== null,
    };
    for (const cb of ascoltatori) cb(stato);
  }

  /** @param {Richiesta} richiesta */
  async function accoda(richiesta) {
    /** @type {Operazione} */
    const op = richiesta.tabella === 'conversazioni' || richiesta.tabella === 'richieste' || richiesta.tabella === 'giorni'
      ? { ...richiesta, id: `${richiesta.tabella}:${richiesta.tipo === 'delete' ? richiesta.rigaId : richiesta.riga.id}`, quando: tick() }
      : richiesta.tipo === 'delete'
      ? { id: richiesta.id, tipo: 'delete', quando: tick() }
      : richiesta.tabella === 'scelte'
        ? { id: richiesta.riga.id, tipo: 'upsert', tabella: 'scelte', riga: richiesta.riga, quando: tick() }
        : { id: richiesta.riga.id, tipo: 'upsert', riga: richiesta.riga, quando: tick() };
    await deposito.metti(op); // stesso id → sostituisce l'operazione precedente
    errori.delete(op.id);
    await avvisa();
  }

  async function unGiro() {
    let inviate = 0;
    const ops = (await deposito.tutte()).sort((a, b) => a.quando - b.quando);
    for (const op of ops) {
      try {
        if (op.tabella === 'conversazioni' || op.tabella === 'richieste' || op.tabella === 'giorni') {
          if (op.tipo === 'delete') await remoto.eliminaDa(op.tabella, op.rigaId);
          else await remoto.upsertIn(op.tabella, op.riga);
        } else if (op.tipo === 'delete') await remoto.elimina(op.id);
        else if (op.tabella === 'scelte') await remoto.upsertScelte(op.riga);
        else await remoto.upsert(op.riga);
      } catch (err) {
        if (eTransitorio(err)) return { inviate, offline: true };
        errori.set(op.id, err instanceof Error ? err.message : String(err));
        continue;
      }
      errori.delete(op.id);
      await deposito.togliSe(op.id, op.quando);
      inviate++;
    }
    return { inviate, offline: false };
  }

  /**
   * Invia tutto quello che è in coda. Se un giro è già in corso non ne parte un secondo
   * in parallelo: quello in corso, finito, ne fa un altro per le modifiche arrivate nel frattempo.
   */
  function sincronizza() {
    if (giro) {
      ancora = true;
      return giro;
    }
    giro = (async () => {
      let totale = 0;
      let offline = false;
      try {
        do {
          ancora = false;
          const esito = await unGiro();
          totale += esito.inviate;
          offline = esito.offline;
        } while (ancora && !offline);
      } finally {
        giro = null;
        await avvisa();
      }
      return { inviate: totale, offline };
    })();
    avvisa().catch(() => {});
    return giro;
  }

  return {
    accoda,
    sincronizza,
    /** Riavvisa gli ascoltatori (per esempio dopo aver svuotato il deposito). */
    avvisa,
    /** Le operazioni in attesa, dalla più vecchia. */
    pendenti: async () => (await deposito.tutte()).sort((a, b) => a.quando - b.quando),
    /**
     * Chiama `cb` subito e a ogni cambiamento. Restituisce la funzione per smettere.
     * @param {(stato: StatoCoda) => void} cb
     */
    ascolta(cb) {
      ascoltatori.add(cb);
      avvisa().catch(() => {});
      return () => { ascoltatori.delete(cb); };
    },
  };
}

/**
 * Le righe come le vedresti se la coda fosse già arrivata al server.
 * @param {Interazione[]} righe dal server o dalla copia locale
 * @param {Operazione[]} ops
 * @returns {Interazione[]} dalla più recente
 */
export function applicaCoda(righe, ops) {
  const perId = new Map(righe.map((r) => [r.id, r]));
  for (const op of [...ops].sort((a, b) => a.quando - b.quando)) {
    if (op.tabella) continue;
    if (op.tipo === 'delete') perId.delete(op.id);
    else perId.set(op.id, op.riga);
  }
  // Date.parse e non confronto di stringhe: il server scrive "+00:00", toISOString scrive "Z"
  return [...perId.values()].sort((a, b) => Date.parse(b.creata_il) - Date.parse(a.creata_il));
}

/**
 * Come applicaCoda, per una delle tabelle semplici.
 * @template {Tabella} T
 * @param {T} tabella
 * @param {Righe[T][]} righe
 * @param {Operazione[]} ops
 * @returns {Righe[T][]}
 */
export function applicaCodaA(tabella, righe, ops) {
  const perId = new Map(righe.map((r) => [r.id, r]));
  for (const op of [...ops].sort((a, b) => a.quando - b.quando)) {
    if (op.tabella !== tabella) continue;
    if (op.tipo === 'delete') perId.delete(/** @type {{ rigaId: string }} */ (op).rigaId);
    else perId.set(op.riga.id, /** @type {Righe[T]} */ (op.riga));
  }
  return [...perId.values()];
}

/**
 * Cosa dire all'utente sullo stato della coda, o null se non c'è niente da dire.
 * @param {StatoCoda & { offline: boolean }} s
 * @returns {{ testo: string, errore: boolean } | null}
 */
export function descriviStato(s) {
  const n = s.pendenti;
  const modifiche = n === 1 ? '1 modifica' : `${n} modifiche`;
  if (s.errori.size > 0) {
    const [primo] = s.errori.values();
    const quante = s.errori.size === 1 ? '1 modifica rifiutata' : `${s.errori.size} modifiche rifiutate`;
    return { testo: `${quante} dal server: ${primo}`, errore: true };
  }
  if (n === 0) return s.offline ? { testo: 'Offline · dati dell\'ultima sincronizzazione', errore: false } : null;
  if (s.inCorso) return { testo: `Invio di ${modifiche}…`, errore: false };
  if (s.offline) return { testo: `Offline · ${modifiche} da inviare`, errore: false };
  return { testo: `${modifiche} da inviare · tocca per riprovare`, errore: false };
}
