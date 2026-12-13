// Calcoli delle statistiche. Logica pura (niente DOM, niente rete):
// testata in tests/stats.test.js.
import { campo } from './model.js';

/** @typedef {import('./model.js').Interazione} Interazione */

export const OBIETTIVO = 100;
/** Quante interazioni entrano nella media mobile della scioltezza. */
export const FINESTRA_MEDIA = 5;

/** @param {Interazione} r */
const haParlato = (r) => r.azione !== 'nessuna';

/**
 * Interazioni che contano per l'obiettivo: vibe check e dichiarati.
 * @param {Interazione[]} righe
 */
export function contaParlate(righe) {
  return righe.filter(haParlato).length;
}

/**
 * Numeri di testa.
 * @param {Interazione[]} righe
 */
export function riepilogo(righe) {
  const parlate = contaParlate(righe);
  const nonParlate = righe.length - parlate;
  const rimpianti = righe.filter((r) => r.azione === 'nessuna' && r.pentimento === true).length;
  return { totale: righe.length, parlate, nonParlate, rimpianti };
}

/**
 * Conteggio per luogo, dal più frequente. Tutti i luoghi compaiono, anche a zero;
 * a parità resta l'ordine del modulo.
 * @param {Interazione[]} righe
 * @returns {{ luogo: string, label: string, totale: number, parlate: number, nonParlate: number }[]}
 */
export function perLuogo(righe) {
  const out = campo('luogo').options.map((o) => {
    const qui = righe.filter((r) => r.luogo === o.value);
    const parlate = qui.filter(haParlato).length;
    return { luogo: String(o.value), label: o.label, totale: qui.length, parlate, nonParlate: qui.length - parlate };
  });
  return out.sort((a, b) => b.totale - a.totale); // sort stabile: a parità tiene l'ordine
}

/**
 * Perché non ho parlato, e quante volte me ne pento. Nell'ordine del modulo.
 * @param {Interazione[]} righe
 * @returns {{ motivo: string, label: string, totale: number, rimpianti: number }[]}
 */
export function motiviNonParlato(righe) {
  const nessuna = righe.filter((r) => r.azione === 'nessuna');
  return campo('motivo').options.map((o) => {
    const qui = nessuna.filter((r) => r.motivo === o.value);
    return {
      motivo: String(o.value),
      label: o.label,
      totale: qui.length,
      rimpianti: qui.filter((r) => r.pentimento === true).length,
    };
  });
}

/**
 * Scioltezza nel tempo: una voce per ogni interazione in cui ho parlato, in ordine
 * cronologico, con la media delle ultime `finestra` (compresa quella corrente).
 * @param {Interazione[]} righe
 * @param {number} [finestra]
 * @returns {{ n: number, id: string, creata_il: string, scioltezza: number, media: number }[]}
 */
export function andamentoScioltezza(righe, finestra = FINESTRA_MEDIA) {
  const parlate = righe
    .filter((r) => haParlato(r) && typeof r.scioltezza === 'number')
    .sort((a, b) => Date.parse(a.creata_il) - Date.parse(b.creata_il));
  return parlate.map((r, i) => {
    const ultime = parlate.slice(Math.max(0, i - finestra + 1), i + 1);
    const media = ultime.reduce((s, x) => s + /** @type {number} */ (x.scioltezza), 0) / ultime.length;
    return { n: i + 1, id: r.id, creata_il: r.creata_il, scioltezza: /** @type {number} */ (r.scioltezza), media };
  });
}

/**
 * Impressioni confermate: la percentuale esclude i "non so".
 * `percentuale` è null finché non c'è almeno una risposta Sì/No.
 * @param {Interazione[]} righe
 */
export function impressioni(righe) {
  const parlate = righe.filter(haParlato);
  const confermate = parlate.filter((r) => r.impressione_confermata === true).length;
  const smentite = parlate.filter((r) => r.impressione_confermata === false).length;
  const nonSo = parlate.length - confermate - smentite;
  const risposte = confermate + smentite;
  return {
    confermate,
    smentite,
    nonSo,
    percentuale: risposte === 0 ? null : Math.round((confermate / risposte) * 100),
  };
}
