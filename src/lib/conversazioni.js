// Le conversazioni con le ragazze di cui ho avuto il contatto: stato, note, appuntamenti e diario.
// Logica pura: testata in tests/conversazioni.test.js.
//
// Una conversazione ha lo stesso id dell'interazione in cui ho avuto il contatto. L'elenco parte
// sempre dalle interazioni: un contatto senza riga in `conversazioni` è semplicemente "in attesa".
import { UUID } from './model.js';

/** @typedef {import('./model.js').Interazione} Interazione */
/** @typedef {'attesa' | 'attiva' | 'miss'} Stato  in attesa di uno slot, ci sto parlando, conversazione morta */
/** @typedef {'appuntamento' | 'diario'} TipoVoce */
/**
 * Una voce datata: un appuntamento o una pagina di diario.
 * @typedef {{ id: string, tipo: TipoVoce, quando: string, testo: string, perche: string }} Voce
 */
/** @typedef {{ id: string, stato: Stato, note: string, voci: Voce[] }} Conversazione */
/** @typedef {{ riga: Interazione, conv: Conversazione }} Contatto */

/** Con quante ragazze posso parlare nello stesso periodo. */
export const SLOT = 2;
export const TESTO_MAX = 2000;

/** @type {Record<Stato, string>} */
export const ETICHETTE_STATO = { attesa: 'In attesa', attiva: 'Attiva', miss: 'Miss' };

/** @param {string} id @returns {Conversazione} */
export function vuota(id) {
  return { id, stato: 'attesa', note: '', voci: [] };
}

/**
 * Un contatto per ogni interazione con "Contatto ottenuto? Sì", dal più recente.
 * Le conversazioni rimaste senza interazione (o col contatto poi corretto in No) non contano.
 * @param {Interazione[]} righe
 * @param {Conversazione[]} conversazioni
 * @returns {Contatto[]}
 */
export function contatti(righe, conversazioni) {
  const perId = new Map(conversazioni.map((c) => [c.id, c]));
  return righe
    .filter((r) => r.azione !== 'nessuna' && r.contatto === 'true')
    .sort((a, b) => Date.parse(b.creata_il) - Date.parse(a.creata_il))
    .map((riga) => ({ riga, conv: perId.get(riga.id) ?? vuota(riga.id) }));
}

/** @param {Contatto[]} lista */
export function conteggi(lista) {
  const attive = lista.filter((c) => c.conv.stato === 'attiva').length;
  return {
    attive,
    liberi: Math.max(0, SLOT - attive),
    miss: lista.filter((c) => c.conv.stato === 'miss').length,
    appuntamenti: lista.reduce((n, c) => n + c.conv.voci.filter((v) => v.tipo === 'appuntamento').length, 0),
  };
}

/** Voci dalla più recente. @param {Voce[]} voci */
export function ordinate(voci) {
  return [...voci].sort((a, b) => Date.parse(b.quando) - Date.parse(a.quando));
}

/** Aggiunge la voce o sostituisce quella con lo stesso id. @param {Voce[]} voci @param {Voce} voce */
export function mettiVoce(voci, voce) {
  return ordinate([...voci.filter((v) => v.id !== voce.id), voce]);
}

/**
 * Controlla una conversazione letta da un backup. Array vuoto = valida.
 * @param {any} c
 * @returns {string[]}
 */
export function validaConversazione(c) {
  if (c === null || typeof c !== 'object') return ['non è un oggetto'];
  /** @type {string[]} */
  const errori = [];
  if (typeof c.id !== 'string' || !UUID.test(c.id)) errori.push('id non valido');
  if (!Object.hasOwn(ETICHETTE_STATO, c.stato)) errori.push('stato non valido');
  if (typeof c.note !== 'string' || c.note.length > TESTO_MAX) errori.push('note non valide');
  if (!Array.isArray(c.voci) || !c.voci.every(voceValida)) errori.push('diario non valido');
  return errori;
}

/** @param {any} v */
function voceValida(v) {
  return v !== null && typeof v === 'object'
    && typeof v.id === 'string' && UUID.test(v.id)
    && (v.tipo === 'appuntamento' || v.tipo === 'diario')
    && typeof v.quando === 'string' && !Number.isNaN(Date.parse(v.quando))
    && typeof v.testo === 'string' && v.testo.length <= TESTO_MAX
    && typeof v.perche === 'string' && v.perche.length <= TESTO_MAX;
}
