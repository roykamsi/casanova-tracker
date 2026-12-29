// Persone diverse con cui ho interagito ogni giorno, segnate a mano con + e − in home.
// Logica pura: testata in tests/giorni.test.js.
import { chiaveGiorno } from './date.js';

/** id = giorno locale "2026-12-12". @typedef {{ id: string, persone: number }} Giorno */

/** Quante persone servono perché il giorno valga per lo streak. */
export const PERSONE_STREAK = 3;
export const PERSONE_MAX = 999;

/** Quante persone in un giorno. @param {Giorno[]} giorni @param {string} chiave */
export const personeDi = (giorni, chiave) => giorni.find((g) => g.id === chiave)?.persone ?? 0;

/**
 * Lo "streak": giorni di fila con almeno PERSONE_STREAK persone, fino a oggi.
 * Se oggi non ci sono ancora arrivato, vale quello fino a ieri: si azzera solo a giornata finita.
 * @param {Giorno[]} giorni
 * @param {Date} [oggi]
 */
export function streak(giorni, oggi = new Date()) {
  const validi = new Set(giorni.filter((g) => g.persone >= PERSONE_STREAK).map((g) => g.id));
  // Per giorno di calendario e non -24 ore: con l'ora legale un giorno ne dura 23 o 25
  /** @param {number} i */
  const fatto = (i) => validi.has(chiaveGiorno(new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - i)));
  const inizio = fatto(0) ? 0 : 1;
  let n = 0;
  while (fatto(inizio + n)) n++;
  return n;
}

/** Array vuoto = valido. @param {any} g @returns {string[]} */
export function validaGiorno(g) {
  if (g === null || typeof g !== 'object') return ['non è un oggetto'];
  /** @type {string[]} */
  const errori = [];
  const data = typeof g.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g.id) ? new Date(`${g.id}T00:00:00Z`) : null;
  // Il confronto scarta anche "2026-02-30", che Date sposterebbe al 2 marzo
  if (!data || Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== g.id) errori.push('giorno non valido');
  if (!Number.isInteger(g.persone) || g.persone < 0 || g.persone > PERSONE_MAX) errori.push('numero di persone non valido');
  return errori;
}
