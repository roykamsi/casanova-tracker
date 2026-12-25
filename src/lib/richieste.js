// Le change request (CR) che mi segno per l'app. Logica pura: testata in tests/conversazioni.test.js.
import { UUID } from './model.js';

/** @typedef {{ id: string, creata_il: string, testo: string, fatta: boolean }} Richiesta */

export const RICHIESTA_MAX = 1000;

/** Prima quelle da fare, poi le fatte; in ogni gruppo dalla più vecchia. @param {Richiesta[]} lista */
export function ordinaRichieste(lista) {
  return [...lista].sort((a, b) => Number(a.fatta) - Number(b.fatta) || Date.parse(a.creata_il) - Date.parse(b.creata_il));
}

/** Array vuoto = valida. @param {any} r @returns {string[]} */
export function validaRichiesta(r) {
  if (r === null || typeof r !== 'object') return ['non è un oggetto'];
  /** @type {string[]} */
  const errori = [];
  if (typeof r.id !== 'string' || !UUID.test(r.id)) errori.push('id non valido');
  if (typeof r.creata_il !== 'string' || Number.isNaN(Date.parse(r.creata_il))) errori.push('data non valida');
  if (typeof r.testo !== 'string' || r.testo.trim() === '' || r.testo.length > RICHIESTA_MAX) errori.push('testo non valido');
  if (typeof r.fatta !== 'boolean') errori.push('stato non valido');
  return errori;
}
