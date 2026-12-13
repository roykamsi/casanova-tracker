// Logica dello storico: raggruppamento per giorno e riassunto di ogni voce.
// Logica pura: testata in tests/storico.test.js.
import { etichetta } from './model.js';
import { chiaveGiorno } from './date.js';

/** @typedef {import('./model.js').Interazione} Interazione */

/**
 * Raggruppa per giorno locale, dal più recente. Dentro ogni giorno: dalla più recente.
 * @param {Interazione[]} righe
 * @returns {{ giorno: string, righe: Interazione[] }[]}
 */
export function raggruppaPerGiorno(righe) {
  const ordinate = [...righe].sort((a, b) => Date.parse(b.creata_il) - Date.parse(a.creata_il));
  /** @type {Map<string, Interazione[]>} */
  const gruppi = new Map();
  for (const r of ordinate) {
    const k = chiaveGiorno(r.creata_il);
    const g = gruppi.get(k);
    if (g) g.push(r);
    else gruppi.set(k, [r]);
  }
  return [...gruppi].map(([giorno, righe]) => ({ giorno, righe }));
}

/**
 * Due righe di testo per la lista dello storico.
 * @param {Interazione} r
 * @returns {{ contesto: string, esito: string }}
 */
export function riassunto(r) {
  const contesto = [
    etichetta('luogo', r.luogo),
    r.luogo_nuovo ? 'nuovo' : null,
    r.amici === 0 ? 'da solo' : r.amici === 1 ? 'con 1 amico' : `con ${etichetta('amici', r.amici)} amici`,
    r.tempo_pre === 'subito' ? 'subito' : `attesa ${etichetta('tempo_pre', r.tempo_pre)}`,
  ].filter(Boolean).join(' · ');

  const esito = r.azione === 'nessuna'
    ? [
        etichetta('motivo', r.motivo),
        r.pentimento ? 'mi pento' : 'non mi pento',
      ].join(' · ')
    : [
        `vibe ${etichetta('vibe', r.vibe).toLowerCase()}`,
        `scioltezza ${r.scioltezza}/5`,
        r.impressione_confermata === null
          ? 'impressione: non so'
          : r.impressione_confermata ? 'impressione confermata' : 'impressione smentita',
      ].join(' · ');

  return { contesto, esito: esito.charAt(0).toUpperCase() + esito.slice(1) };
}
