// Dati sul dispositivo, in IndexedDB:
// - "coda":  le modifiche non ancora arrivate a Supabase (una per id);
// - "righe": l'ultima copia scaricata dal server, per vedere storico e statistiche offline;
// - "scelte": l'ultima copia delle scelte personalizzate (una voce per campo);
// - "conversazioni", "richieste" e "giorni": l'ultima copia di queste tabelle.

/** @typedef {import('../lib/model.js').Interazione} Interazione */
/** @typedef {import('../lib/coda.js').Operazione} Operazione */
/** @typedef {import('../lib/coda.js').RigaScelte} RigaScelte */
/** @typedef {import('../lib/coda.js').Tabella} Tabella */
/** @typedef {import('../lib/coda.js').Righe} Righe */

const NOME = 'vibe-check';
const VERSIONE = 4;

/** @type {Promise<IDBDatabase> | null} */
let aperto = null;

function db() {
  aperto ??= new Promise((ok, ko) => {
    const req = indexedDB.open(NOME, VERSIONE);
    req.onupgradeneeded = () => {
      const nomi = req.result.objectStoreNames;
      if (!nomi.contains('coda')) req.result.createObjectStore('coda', { keyPath: 'id' });
      if (!nomi.contains('righe')) req.result.createObjectStore('righe', { keyPath: 'id' });
      if (!nomi.contains('scelte')) req.result.createObjectStore('scelte', { keyPath: 'campo' }); // dalla versione 2
      for (const n of /** @type {const} */ (['conversazioni', 'richieste', 'giorni'])) { // dalla versione 3; giorni dalla 4
        if (!nomi.contains(n)) req.result.createObjectStore(n, { keyPath: 'id' });
      }
    };
    // Un'altra scheda con la versione nuova chiede di aggiornare il database: chiudo e riapro alla prossima
    req.onblocked = () => console.warn('IndexedDB: aggiornamento in attesa che si chiudano le altre schede');
    req.onsuccess = () => {
      req.result.onversionchange = () => { req.result.close(); aperto = null; };
      ok(req.result);
    };
    req.onerror = () => { aperto = null; ko(req.error); };
  });
  return aperto;
}

/**
 * Esegue `fn` in una transazione e risolve quando la transazione è scritta su disco.
 * @template T
 * @param {'coda' | 'righe' | 'scelte' | import('../lib/coda.js').Tabella} nome
 * @param {IDBTransactionMode} modo
 * @param {(store: IDBObjectStore) => IDBRequest<T> | void} fn
 * @returns {Promise<T | undefined>}
 */
async function tx(nome, modo, fn) {
  const t = (await db()).transaction(nome, modo);
  const req = fn(t.objectStore(nome));
  return new Promise((ok, ko) => {
    t.oncomplete = () => ok(req ? req.result : undefined);
    t.onerror = () => ko(t.error);
    t.onabort = () => ko(t.error);
  });
}

/** @type {import('../lib/coda.js').Deposito} */
export const depositoCoda = {
  tutte: async () => /** @type {Operazione[]} */ (await tx('coda', 'readonly', (s) => s.getAll())) ?? [],
  metti: async (op) => { await tx('coda', 'readwrite', (s) => s.put(op)); },
  // Lettura e cancellazione nella stessa transazione: nessuno può infilarsi in mezzo
  togliSe: async (id, quando) => {
    await tx('coda', 'readwrite', (s) => {
      const req = s.get(id);
      req.onsuccess = () => { if (req.result?.quando === quando) s.delete(id); };
    });
  },
};

export const copiaLocale = {
  /** @returns {Promise<Interazione[]>} */
  tutte: async () => /** @type {Interazione[]} */ (await tx('righe', 'readonly', (s) => s.getAll())) ?? [],
  /** @param {string} id @returns {Promise<Interazione | null>} */
  una: async (id) => /** @type {Interazione | undefined} */ (await tx('righe', 'readonly', (s) => s.get(id))) ?? null,
  /** @param {Interazione} riga */
  metti: async (riga) => { await tx('righe', 'readwrite', (s) => s.put(riga)); },
  /** @param {string} id */
  togli: async (id) => { await tx('righe', 'readwrite', (s) => s.delete(id)); },
  /** Sostituisce tutta la copia con quella appena scaricata. @param {Interazione[]} righe */
  sostituisci: async (righe) => {
    await tx('righe', 'readwrite', (s) => {
      s.clear();
      for (const r of righe) s.put(r);
    });
  },
};

export const scelteLocali = {
  /** @returns {Promise<{ campo: string, opzioni: unknown }[]>} */
  tutte: async () => /** @type {{ campo: string, opzioni: unknown }[]} */ (await tx('scelte', 'readonly', (s) => s.getAll())) ?? [],
  /** @param {{ campo: string, opzioni: unknown }} riga */
  metti: async (riga) => { await tx('scelte', 'readwrite', (s) => s.put(riga)); },
  /** @param {{ campo: string, opzioni: unknown }[]} righe */
  sostituisci: async (righe) => {
    await tx('scelte', 'readwrite', (s) => {
      s.clear();
      for (const r of righe) s.put(r);
    });
  },
};

/** Copia locale delle tabelle semplici (conversazioni, richieste, giorni). */
export const tabelleLocali = {
  /** @template {Tabella} T @param {T} tabella @returns {Promise<Righe[T][]>} */
  tutte: async (tabella) => /** @type {Righe[T][]} */ (await tx(tabella, 'readonly', (s) => s.getAll())) ?? [],
  /** @template {Tabella} T @param {T} tabella @param {Righe[T]} riga */
  metti: async (tabella, riga) => { await tx(tabella, 'readwrite', (s) => s.put(riga)); },
  /** @param {Tabella} tabella @param {string} id */
  togli: async (tabella, id) => { await tx(tabella, 'readwrite', (s) => s.delete(id)); },
  /** @template {Tabella} T @param {T} tabella @param {Righe[T][]} righe */
  sostituisci: async (tabella, righe) => {
    await tx(tabella, 'readwrite', (s) => {
      s.clear();
      for (const r of righe) s.put(r);
    });
  },
};

/** Cancella tutti i dati dal dispositivo (all'uscita). */
export async function svuotaTutto() {
  await tx('coda', 'readwrite', (s) => { s.clear(); });
  await tx('righe', 'readwrite', (s) => { s.clear(); });
  await tx('scelte', 'readwrite', (s) => { s.clear(); });
  await tx('conversazioni', 'readwrite', (s) => { s.clear(); });
  await tx('richieste', 'readwrite', (s) => { s.clear(); });
  await tx('giorni', 'readwrite', (s) => { s.clear(); });
}
