// Unico punto da cui le viste leggono e scrivono le interazioni.
// Le scritture vanno prima nella coda locale (IndexedDB) e poi, appena si può, a Supabase:
// salvare funziona anche senza rete. Le letture usano il server se risponde,
// altrimenti l'ultima copia scaricata; in entrambi i casi con sopra le modifiche ancora in coda.
import { supabase } from './supabase.js';
import { depositoCoda, copiaLocale, svuotaTutto } from './locale.js';
import { creaCoda, applicaCoda, eTransitorio } from '../lib/coda.js';

/** @typedef {import('../lib/model.js').Interazione} Interazione */
/** @typedef {import('../lib/coda.js').StatoCoda & { offline: boolean }} StatoSync */

const COLONNE = 'id, creata_il, azione, luogo, luogo_nuovo, tempo_pre, amici, motivo, pentimento, vibe, scioltezza, impressione_confermata, nota';

/**
 * Errore di Supabase → Error che conserva il codice, per distinguere rete assente da riga rifiutata.
 * @param {{ message: string, code?: string }} e
 */
const errore = (e) => Object.assign(new Error(e.message), { code: e.code ?? '' });

const coda = creaCoda({
  deposito: depositoCoda,
  remoto: {
    async upsert(riga) {
      const { error } = await supabase.from('interazioni').upsert(riga);
      if (error) throw errore(error);
      await copiaLocale.metti(riga);
    },
    async elimina(id) {
      const { error } = await supabase.from('interazioni').delete().eq('id', id);
      if (error) throw errore(error);
      await copiaLocale.togli(id);
    },
  },
});

/** Esito dell'ultimo tentativo di parlare col server. */
let offline = !navigator.onLine;

/** @param {boolean} valore */
function segnaOffline(valore) {
  if (valore === offline) return;
  offline = valore;
  coda.avvisa().catch(() => {});
}

/**
 * Invia la coda, se c'è rete e una sessione. Non lancia mai.
 * @returns {Promise<boolean>} true se il server si è rivelato irraggiungibile
 */
export async function sincronizza() {
  if (!navigator.onLine) {
    segnaOffline(true);
    return true;
  }
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return false;
    const esito = await coda.sincronizza();
    segnaOffline(esito.offline);
    return esito.offline;
  } catch (err) {
    console.error('Sincronizzazione non riuscita', err);
    return false;
  }
}

/** Sincronizza all'apertura, al ritorno in primo piano e quando torna la rete. Da chiamare una volta. */
export function avviaSincronizzazione() {
  sincronizza();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sincronizza();
  });
  window.addEventListener('online', () => sincronizza());
  window.addEventListener('offline', () => segnaOffline(true));
}

/**
 * Stato della coda per l'interfaccia: subito e a ogni cambiamento. Restituisce la funzione per smettere.
 * @param {(stato: StatoSync) => void} cb
 */
export function onStato(cb) {
  return coda.ascolta((s) => cb({ ...s, offline }));
}

/** Tutte le mie interazioni, dalla più recente. */
export async function list() {
  // Se l'invio della coda ha appena trovato il server muto, inutile aspettare un altro timeout
  const irraggiungibile = await sincronizza();
  /** @type {Interazione[] | null} */
  let righe = null;
  if (!irraggiungibile) {
    try {
      righe = await scarica();
      await copiaLocale.sostituisci(righe);
      segnaOffline(false);
    } catch (err) {
      if (!eTransitorio(err)) throw err;
      segnaOffline(true);
    }
  }
  righe ??= await copiaLocale.tutte();
  return applicaCoda(righe, await coda.pendenti());
}

/**
 * Crea o aggiorna (stesso id = aggiornamento). Torna appena la modifica è salvata sul dispositivo.
 * @param {Interazione} riga
 */
export async function save(riga) {
  await coda.accoda({ tipo: 'upsert', riga });
  sincronizza();
}

/**
 * Una sola interazione, o null se non esiste.
 * @param {string} id
 */
export async function get(id) {
  const op = (await coda.pendenti()).find((o) => o.id === id);
  if (op) return op.tipo === 'upsert' ? op.riga : null;
  if (navigator.onLine) {
    try {
      const { data, error } = await supabase.from('interazioni').select(COLONNE).eq('id', id).maybeSingle();
      if (error) throw errore(error);
      return /** @type {Interazione | null} */ (data);
    } catch (err) {
      if (!eTransitorio(err)) throw err;
      segnaOffline(true);
    }
  }
  return copiaLocale.una(id);
}

/** @param {string} id */
export async function remove(id) {
  await coda.accoda({ tipo: 'delete', id });
  sincronizza();
}

/**
 * Mette in coda molte righe (import da backup) e poi le invia in un solo giro.
 * @param {Interazione[]} righe
 */
export async function importa(righe) {
  for (const riga of righe) await coda.accoda({ tipo: 'upsert', riga });
  sincronizza();
}

/** Quante modifiche non sono ancora arrivate al server. */
export async function nonInviate() {
  return (await coda.pendenti()).length;
}

/** Cancella dal dispositivo coda e copia locale (all'uscita). */
export async function dimenticaDispositivo() {
  await svuotaTutto();
  await coda.avvisa();
}

async function scarica() {
  const { data, error } = await supabase
    .from('interazioni')
    .select(COLONNE)
    .order('creata_il', { ascending: false });
  if (error) throw errore(error);
  return /** @type {Interazione[]} */ (data);
}
