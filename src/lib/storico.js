// Logica dello storico: raggruppamento per giorno e riassunto di ogni voce.
// Logica pura: testata in tests/storico.test.js.
import { etichetta } from './model.js';
import { chiaveGiorno } from './date.js';

/** @typedef {import('./model.js').Interazione} Interazione */
/** @typedef {import('./model.js').Catalogo} Catalogo */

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
 * Due righe di testo per la lista dello storico. I valori predefiniti diventano frasi
 * ("con 2 amici", "mi pento"); le scelte aggiunte da te compaiono col loro nome.
 * @param {Interazione} r
 * @param {Catalogo} [catalogo]
 * @returns {{ contesto: string, esito: string }}
 */
export function riassunto(r, catalogo) {
  /** @param {import('./model.js').CampoKey} k @param {string | null} v */
  const e = (k, v) => etichetta(k, v, catalogo);
  const numero = (/** @type {string | null} */ v) => v !== null && /^\d+$/.test(v);

  const contesto = [
    e('luogo', r.luogo),
    r.luogo_nuovo === 'true' ? 'nuovo' : r.luogo_nuovo === 'false' ? null : `luogo nuovo: ${e('luogo_nuovo', r.luogo_nuovo)}`,
    r.amici === '0' ? 'da solo'
      : r.amici === '1' ? 'con 1 amico'
        : numero(r.amici) ? `con ${e('amici', r.amici)} amici`
          : `amici: ${e('amici', r.amici)}`,
    r.tempo_pre === 'subito' ? 'subito' : `attesa ${e('tempo_pre', r.tempo_pre)}`,
  ].filter(Boolean).join(' · ');

  const esito = r.azione === 'nessuna'
    ? [
        e('motivo', r.motivo),
        r.pentimento === 'true' ? 'mi pento' : r.pentimento === 'false' ? 'non mi pento' : `mi pento: ${e('pentimento', r.pentimento)}`,
      ].join(' · ')
    : [
        `vibe ${e('vibe', r.vibe).toLowerCase()}`,
        /^[1-5]$/.test(r.scioltezza ?? '') ? `scioltezza ${r.scioltezza}/5` : `scioltezza: ${e('scioltezza', r.scioltezza)}`,
        r.impressione_confermata === 'true' ? 'impressione confermata'
          : r.impressione_confermata === 'false' ? 'impressione smentita'
            : r.impressione_confermata === 'non_so' ? 'impressione: non so'
              : `impressione: ${e('impressione_confermata', r.impressione_confermata)}`,
        r.contatto === null ? null
          : r.contatto === 'true' ? `contatto${r.contatto_tipo ? ` ${e('contatto_tipo', r.contatto_tipo)}` : ''}`
            : r.contatto === 'false' ? 'niente contatto'
              : `contatto: ${e('contatto', r.contatto)}`,
      ].filter(Boolean).join(' · ');

  return { contesto, esito: esito.charAt(0).toUpperCase() + esito.slice(1) };
}
