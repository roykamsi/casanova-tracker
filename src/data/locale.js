// Dati sul dispositivo, in IndexedDB:
// - "coda":  le modifiche non ancora arrivate a Supabase (una per id);
// - "righe": l'ultima copia scaricata dal server, per vedere storico e statistiche offline.

/** @typedef {import('../lib/model.js').Interazione} Interazione */
/** @typedef {import('../lib/coda.js').Operazione} Operazione */

const NOME = 'vibe-check';
const VERSIONE = 1;

/** @type {Promise<IDBDatabase> | null} */
let aperto = null;

function db() {
  aperto ??= new Promise((ok, ko) => {
    const req = indexedDB.open(NOME, VERSIONE);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('coda', { keyPath: 'id' });
      req.result.createObjectStore('righe', { keyPath: 'id' });
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => { aperto = null; ko(req.error); };
  });
  return aperto;
}

/**
 * Esegue `fn` in una transazione e risolve quando la transazione è scritta su disco.
 * @template T
 * @param {'coda' | 'righe'} nome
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

/** Cancella coda e copia locale (all'uscita). */
export async function svuotaTutto() {
  await tx('coda', 'readwrite', (s) => { s.clear(); });
  await tx('righe', 'readwrite', (s) => { s.clear(); });
}
