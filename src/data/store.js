// Unico punto da cui le viste leggono e scrivono i dati.
// Le scritture vanno prima nella coda locale (IndexedDB) e poi, appena si può, a Supabase:
// salvare funziona anche senza rete. Le letture usano il server se risponde,
// altrimenti l'ultima copia scaricata; in entrambi i casi con sopra le modifiche ancora in coda.
import { supabase } from './supabase.js';
import { depositoCoda, copiaLocale, scelteLocali, tabelleLocali, svuotaTutto } from './locale.js';
import { creaCoda, applicaCoda, applicaCodaA, eTransitorio } from '../lib/coda.js';
import { aggiornaRiga } from '../lib/model.js';
import { unisci, daSalvare, campoValido } from '../lib/scelte.js';

/** @typedef {import('../lib/model.js').Interazione} Interazione */
/** @typedef {import('../lib/coda.js').StatoCoda & { offline: boolean }} StatoSync */
/** @typedef {import('../lib/model.js').Catalogo} Catalogo */
/** @typedef {import('../lib/model.js').CampoKey} CampoKey */
/** @typedef {import('../lib/model.js').Opzione} Opzione */
/** @typedef {import('../lib/coda.js').Tabella} Tabella */
/** @typedef {import('../lib/coda.js').Righe} Righe */
/** @typedef {import('../lib/conversazioni.js').Conversazione} Conversazione */
/** @typedef {import('../lib/richieste.js').Richiesta} Richiesta */
/** @typedef {import('../lib/giorni.js').Giorno} Giorno */

const COLONNE = 'id, creata_il, azione, luogo, luogo_nuovo, tempo_pre, amici, motivo, pentimento, vibe, scioltezza, impressione_confermata, contatto, contatto_tipo, nota';

/** @type {Record<Tabella, string>} */
const COLONNE_TABELLE = {
  conversazioni: 'id, stato, note, voci',
  richieste: 'id, creata_il, testo, fatta',
  giorni: 'id, persone',
};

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
    async upsertScelte({ campo, opzioni }) {
      const { error } = await supabase.from('scelte')
        .upsert({ campo, opzioni, aggiornata_il: new Date().toISOString() }, { onConflict: 'user_id,campo' });
      if (error) throw errore(error);
      await scelteLocali.metti({ campo, opzioni });
    },
    async elimina(id) {
      const { error } = await supabase.from('interazioni').delete().eq('id', id);
      if (error) throw errore(error);
      await copiaLocale.togli(id);
    },
    async upsertIn(tabella, riga) {
      const { error } = await supabase.from(tabella).upsert(/** @type {any} */ (riga));
      if (error) throw errore(error);
      await tabelleLocali.metti(tabella, riga);
    },
    async eliminaDa(tabella, id) {
      const { error } = await supabase.from(tabella).delete().eq('id', id);
      if (error) throw errore(error);
      await tabelleLocali.togli(tabella, id);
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
  // aggiornaRiga: la copia locale (o la coda) può avere righe scritte da una versione precedente
  return applicaCoda(righe, await coda.pendenti()).map(aggiornaRiga);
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
  if (op) return op.tipo === 'upsert' && !op.tabella ? aggiornaRiga(op.riga) : null;
  if (navigator.onLine) {
    try {
      const { data, error } = await supabase.from('interazioni').select(COLONNE).eq('id', id).maybeSingle();
      if (error) throw errore(error);
      return data ? aggiornaRiga(/** @type {Interazione} */ (data)) : null;
    } catch (err) {
      if (!eTransitorio(err)) throw err;
      segnaOffline(true);
    }
  }
  const locale = await copiaLocale.una(id);
  return locale ? aggiornaRiga(locale) : null;
}

/** Elimina l'interazione e, se c'è, la sua conversazione. @param {string} id */
export async function remove(id) {
  const conversazioni = applicaCodaA('conversazioni', await tabelleLocali.tutte('conversazioni'), await coda.pendenti());
  if (conversazioni.some((c) => c.id === id)) await coda.accoda({ tipo: 'delete', tabella: 'conversazioni', rigaId: id });
  await coda.accoda({ tipo: 'delete', id });
  sincronizza();
}

/**
 * Mette in coda molte righe (più interazioni insieme, import da backup) e scelte nuove,
 * poi le invia in un solo giro. Le scelte prima: le righe possono usarle.
 * @param {Interazione[]} righe
 * @param {Partial<Record<CampoKey, Opzione[]>>} [scelte]
 * @param {{ conversazioni?: Conversazione[], richieste?: Richiesta[], giorni?: Giorno[] }} [altro]
 */
export async function importa(righe, scelte = {}, { conversazioni = [], richieste = [], giorni = [] } = {}) {
  for (const [campo, opzioni] of Object.entries(scelte)) {
    if (campoValido(campo) && opzioni) await accodaScelte(campo, opzioni);
  }
  for (const riga of righe) await coda.accoda({ tipo: 'upsert', riga });
  for (const riga of conversazioni) await coda.accoda({ tipo: 'upsert', tabella: 'conversazioni', riga });
  for (const riga of richieste) await coda.accoda({ tipo: 'upsert', tabella: 'richieste', riga });
  for (const riga of giorni) await coda.accoda({ tipo: 'upsert', tabella: 'giorni', riga });
  sincronizza();
}

/** Quante modifiche non sono ancora arrivate al server. */
export async function nonInviate() {
  return (await coda.pendenti()).length;
}

// ---------- Conversazioni, richieste e giorni ----------

/**
 * Dal server se risponde, altrimenti l'ultima copia, con sopra la coda. Un errore del server
 * (es. schema non ancora aggiornato) non blocca il resto dell'app: si usa la copia.
 * @template {Tabella} T
 * @param {T} tabella
 * @returns {Promise<Righe[T][]>}
 */
async function leggi(tabella) {
  const irraggiungibile = await sincronizza();
  /** @type {Righe[T][] | null} */
  let righe = null;
  if (!irraggiungibile) {
    try {
      const { data, error } = await supabase.from(tabella).select(COLONNE_TABELLE[tabella]);
      if (error) throw errore(error);
      righe = /** @type {Righe[T][]} */ (/** @type {unknown} */ (data));
      await tabelleLocali.sostituisci(tabella, righe);
    } catch (err) {
      if (eTransitorio(err)) segnaOffline(true);
      else console.error(`Tabella ${tabella} non letta dal server`, err);
    }
  }
  righe ??= await tabelleLocali.tutte(tabella);
  return applicaCodaA(tabella, righe, await coda.pendenti());
}

export const listaConversazioni = () => leggi('conversazioni');
export const listaRichieste = () => leggi('richieste');
export const listaGiorni = () => leggi('giorni');

/** @param {Giorno} riga */
export async function salvaGiorno(riga) {
  await coda.accoda({ tipo: 'upsert', tabella: 'giorni', riga });
  sincronizza();
}

/** @param {Conversazione} riga */
export async function salvaConversazione(riga) {
  await coda.accoda({ tipo: 'upsert', tabella: 'conversazioni', riga });
  sincronizza();
}

/** @param {Richiesta} riga */
export async function salvaRichiesta(riga) {
  await coda.accoda({ tipo: 'upsert', tabella: 'richieste', riga });
  sincronizza();
}

/** @param {string} id */
export async function eliminaRichiesta(id) {
  await coda.accoda({ tipo: 'delete', tabella: 'richieste', rigaId: id });
  sincronizza();
}

// ---------- Scelte personalizzate ----------

/** Ultimo catalogo noto in questa sessione, per averlo subito senza aspettare IndexedDB. */
/** @type {Catalogo | null} */
let ultimoCatalogo = null;

/**
 * Le scelte di ogni campo: dal server se `rete` e risponde, altrimenti dall'ultima copia,
 * con sopra le modifiche ancora in coda. Non lancia: al peggio restano le predefinite.
 * @param {{ rete?: boolean }} [opzioni]
 * @returns {Promise<Catalogo>}
 */
export async function catalogo({ rete = true } = {}) {
  /** @type {{ campo: string, opzioni: unknown }[] | null} */
  let righe = null;
  if (rete && navigator.onLine && !offline) {
    try {
      const { data, error } = await supabase.from('scelte').select('campo, opzioni');
      if (error) throw errore(error);
      righe = /** @type {{ campo: string, opzioni: unknown }[]} */ (data);
      await scelteLocali.sostituisci(righe);
    } catch (err) {
      if (eTransitorio(err)) segnaOffline(true);
      else console.error('Scelte non lette dal server', err);
    }
  }
  try {
    righe ??= await scelteLocali.tutte();
  } catch (err) {
    console.error('Scelte locali non lette', err);
    righe = [];
  }
  /** @type {import('../lib/scelte.js').SceltePerCampo} */
  const perCampo = {};
  for (const r of righe) if (campoValido(r.campo) && Array.isArray(r.opzioni)) perCampo[r.campo] = r.opzioni;
  for (const op of await coda.pendenti()) {
    if (op.tipo === 'upsert' && op.tabella === 'scelte') perCampo[op.riga.campo] = op.riga.opzioni;
  }
  ultimoCatalogo = unisci(perCampo);
  return ultimoCatalogo;
}

/** Il catalogo già caricato in questa sessione, se c'è (per disegnare subito). */
export function catalogoInMemoria() {
  return ultimoCatalogo;
}

/**
 * Salva l'elenco intero di un campo (aggiunta, nome, ordine, archivio).
 * @param {CampoKey} campo
 * @param {Opzione[]} opzioni
 */
export async function salvaScelte(campo, opzioni) {
  await accodaScelte(campo, opzioni);
  if (ultimoCatalogo) ultimoCatalogo = { ...ultimoCatalogo, [campo]: opzioni };
  sincronizza();
}

/** @param {CampoKey} campo @param {Opzione[]} opzioni */
function accodaScelte(campo, opzioni) {
  return coda.accoda({ tipo: 'upsert', tabella: 'scelte', riga: { id: `scelte:${campo}`, campo, opzioni: daSalvare(opzioni) } });
}

/** Cancella dal dispositivo coda e copia locale (all'uscita). */
export async function dimenticaDispositivo() {
  ultimoCatalogo = null;
  await svuotaTutto();
  await coda.avvisa();
}

async function scarica() {
  const { data, error } = await supabase
    .from('interazioni')
    .select(COLONNE)
    .order('creata_il', { ascending: false });
  if (error) throw errore(error);
  return /** @type {Interazione[]} */ (data).map(aggiornaRiga);
}
