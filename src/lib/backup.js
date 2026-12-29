// Backup in JSON: creazione, lettura con verifica, confronto con i dati attuali. Logica pura.
import { validaRiga, aggiornaRiga, catalogoBase } from './model.js';
import { perBackup, unisciBackup } from './scelte.js';
import { validaConversazione } from './conversazioni.js';
import { validaRichiesta } from './richieste.js';
import { validaGiorno } from './giorni.js';

/** @typedef {import('./model.js').Interazione} Interazione */
/** @typedef {import('./model.js').Catalogo} Catalogo */
/** @typedef {import('./model.js').CampoKey} CampoKey */
/** @typedef {import('./model.js').Opzione} Opzione */
/** @typedef {import('./conversazioni.js').Conversazione} Conversazione */
/** @typedef {import('./richieste.js').Richiesta} Richiesta */
/** @typedef {import('./giorni.js').Giorno} Giorno */

export const FORMATO = '100-vibe-check';
/** 1: solo interazioni, Sì/No e numeri come JSON. 2: valori come testo, contatto, scelte personalizzate.
 * 3: conversazioni e richieste (CR). 4: persone per giorno (streak). */
export const VERSIONE_FORMATO = 4;

/** Le colonne che finiscono nel file, in quest'ordine. Niente user_id: il file vale per qualunque account. */
export const CHIAVI = /** @type {const} */ ([
  'id', 'creata_il', 'azione', 'luogo', 'luogo_nuovo', 'tempo_pre', 'amici',
  'motivo', 'pentimento', 'vibe', 'scioltezza', 'impressione_confermata', 'contatto', 'contatto_tipo', 'nota',
]);

const MAX_ERRORI = 5;

/**
 * @param {Interazione[]} righe
 * @param {Date} [adesso]
 * @param {Catalogo} [catalogo]  le scelte personalizzate finiscono nel file (servono a leggere le righe)
 * @param {{ conversazioni?: Conversazione[], richieste?: Richiesta[], giorni?: Giorno[] }} [altro]
 */
export function creaBackup(righe, adesso = new Date(), catalogo = catalogoBase(), { conversazioni = [], richieste = [], giorni = [] } = {}) {
  return {
    formato: FORMATO,
    versione: VERSIONE_FORMATO,
    esportato_il: adesso.toISOString(),
    scelte: perBackup(catalogo),
    interazioni: [...righe]
      .sort((a, b) => Date.parse(a.creata_il) - Date.parse(b.creata_il))
      .map(normalizza),
    conversazioni: conversazioni.map(soloConversazione),
    richieste: richieste.map(soloRichiesta),
    giorni: giorni.map(soloGiorno),
  };
}

/** "vibe-check-2026-12-13.json", con la data locale. @param {Date} adesso */
export function nomeFile(adesso = new Date()) {
  const p = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return `vibe-check-${adesso.getFullYear()}-${p(adesso.getMonth() + 1)}-${p(adesso.getDate())}.json`;
}

/**
 * Legge un file di backup. Accetta il formato di creaBackup (versioni da 1 a 4) o una semplice
 * lista di interazioni. Le scelte del file si uniscono alle attuali (niente si perde):
 * `scelte` contiene solo i campi che cambiano, da salvare prima delle righe.
 * Se anche una sola riga non va, rifiuta tutto il file: meglio niente che metà.
 * @param {string} testo
 * @param {Catalogo} [attuale]
 * @returns {{ ok: true, righe: Interazione[], scelte: Partial<Record<CampoKey, Opzione[]>>,
 *     conversazioni: Conversazione[], richieste: Richiesta[], giorni: Giorno[] }
 *   | { ok: false, errori: string[] }}
 */
export function leggiBackup(testo, attuale = catalogoBase()) {
  /** @type {unknown} */
  let dati;
  try {
    dati = JSON.parse(testo);
  } catch {
    return { ok: false, errori: ['Il file non è un JSON valido.'] };
  }

  /** @type {unknown} */
  let lista = dati;
  /** @type {Partial<Record<CampoKey, Opzione[]>>} */
  let scelte = {};
  /** @type {Partial<Record<CampoKey, Record<string, string>>>} */
  let rimappa = {};
  /** @type {unknown} */
  let conversazioni = [];
  /** @type {unknown} */
  let richieste = [];
  /** @type {unknown} */
  let giorni = [];
  if (dati && typeof dati === 'object' && !Array.isArray(dati)) {
    const d = /** @type {Record<string, unknown>} */ (dati);
    if (d.formato !== FORMATO) return { ok: false, errori: ['Non è un backup di 100 vibe check.'] };
    if (typeof d.versione !== 'number' || d.versione > VERSIONE_FORMATO) {
      return { ok: false, errori: ['Backup creato da una versione più recente dell\'app: aggiornala e riprova.'] };
    }
    lista = d.interazioni;
    conversazioni = d.conversazioni ?? [];
    richieste = d.richieste ?? [];
    giorni = d.giorni ?? [];
    if (d.scelte && typeof d.scelte === 'object') {
      ({ cambiati: scelte, rimappa } = unisciBackup(attuale, /** @type {any} */ (d.scelte)));
    }
  }
  const catalogo = /** @type {Catalogo} */ ({ ...attuale, ...scelte });
  if (!Array.isArray(lista)) return { ok: false, errori: ['Nel file non c\'è una lista di interazioni.'] };

  /** @type {string[]} */
  const errori = [];
  /** @type {Interazione[]} */
  const righe = [];
  const visti = new Set();
  lista.forEach((r, i) => {
    const n = i + 1;
    const aggiornata = aggiornaRiga(r); // backup della versione 1: true → 'true', 3 → '3'
    // Scelte del file che ho già con lo stesso nome: si usa la mia
    for (const [k, mappa] of Object.entries(rimappa)) {
      if (aggiornata && typeof aggiornata === 'object' && mappa[aggiornata[k]]) aggiornata[k] = mappa[aggiornata[k]];
    }
    const problemi = validaRiga(aggiornata, catalogo);
    if (problemi.length) {
      errori.push(`Interazione ${n}: ${problemi.join(', ')}`);
      return;
    }
    const riga = normalizza(aggiornata);
    if (visti.has(riga.id)) errori.push(`Interazione ${n}: id ripetuto nel file`);
    visti.add(riga.id);
    righe.push(riga);
  });

  /**
   * @param {unknown} elenco @param {string} nome @param {(x: any) => string[]} valida
   * @returns {any[]}
   */
  const controlla = (elenco, nome, valida) => {
    if (!Array.isArray(elenco)) {
      errori.push(`${nome}: non è una lista`);
      return [];
    }
    elenco.forEach((x, i) => {
      const problemi = valida(x);
      if (problemi.length) errori.push(`${nome} ${i + 1}: ${problemi.join(', ')}`);
    });
    return elenco;
  };
  const conv = controlla(conversazioni, 'Conversazione', validaConversazione);
  const cr = controlla(richieste, 'Richiesta', validaRichiesta);
  const gg = controlla(giorni, 'Giorno', validaGiorno);

  if (errori.length) {
    const altri = errori.length - MAX_ERRORI;
    return { ok: false, errori: altri > 0 ? [...errori.slice(0, MAX_ERRORI), `… e altri ${altri} problemi`] : errori };
  }
  return { ok: true, righe, scelte, conversazioni: conv.map(soloConversazione), richieste: cr.map(soloRichiesta), giorni: gg.map(soloGiorno) };
}

/**
 * Cosa cambierebbe importando: le nuove, quelle che sostituiscono una con lo stesso id,
 * e quante sono già identiche (che non serve reinviare).
 * @param {Interazione[]} dalFile
 * @param {Interazione[]} attuali
 */
export function confronta(dalFile, attuali) {
  const perId = new Map(attuali.map((r) => [r.id, r]));
  /** @type {Interazione[]} */
  const nuove = [];
  /** @type {Interazione[]} */
  const sostituite = [];
  let identiche = 0;
  for (const r of dalFile) {
    const c = perId.get(r.id);
    if (!c) nuove.push(r);
    else if (uguali(r, c)) identiche++;
    else sostituite.push(r);
  }
  return { nuove, sostituite, identiche };
}

/**
 * Le voci del file (conversazioni, richieste o giorni) nuove o diverse da quelle che ho.
 * @template {{ id: string }} T
 * @param {T[]} dalFile già normalizzate da leggiBackup
 * @param {T[]} attuali
 * @param {(x: T) => T} normalizza
 */
function diverse(dalFile, attuali, normalizza) {
  const perId = new Map(attuali.map((x) => [x.id, JSON.stringify(normalizza(x))]));
  return dalFile.filter((x) => perId.get(x.id) !== JSON.stringify(x));
}
/** @param {Conversazione[]} dalFile @param {Conversazione[]} attuali */
export const conversazioniDiverse = (dalFile, attuali) => diverse(dalFile, attuali, soloConversazione);
/** @param {Richiesta[]} dalFile @param {Richiesta[]} attuali */
export const richiesteDiverse = (dalFile, attuali) => diverse(dalFile, attuali, soloRichiesta);
/** @param {Giorno[]} dalFile @param {Giorno[]} attuali */
export const giorniDiversi = (dalFile, attuali) => diverse(dalFile, attuali, soloGiorno);

/** @param {Conversazione} c @returns {Conversazione} */
function soloConversazione({ id, stato, note, voci }) {
  return {
    id, stato, note,
    voci: voci.map(({ id, tipo, quando, testo, perche }) => ({ id, tipo, quando, testo, perche })),
  };
}

/** @param {Richiesta} r @returns {Richiesta} */
function soloRichiesta({ id, creata_il, testo, fatta }) {
  return { id, creata_il: new Date(creata_il).toISOString(), testo, fatta };
}

/** @param {Giorno} g @returns {Giorno} */
function soloGiorno({ id, persone }) {
  return { id, persone };
}

/**
 * Solo le colonne note; data in ISO; campi assenti → null; nota vuota → null.
 * @param {any} r riga già validata
 * @returns {Interazione}
 */
function normalizza(r) {
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const k of CHIAVI) out[k] = r[k] ?? null;
  out.creata_il = new Date(r.creata_il).toISOString();
  if (out.nota === '') out.nota = null;
  return /** @type {Interazione} */ (out);
}

/** @param {Interazione} a @param {Interazione} b */
function uguali(a, b) {
  return CHIAVI.every((k) => (k === 'creata_il'
    ? Date.parse(a.creata_il) === Date.parse(b.creata_il)
    : (a[k] ?? null) === (b[k] ?? null)));
}
