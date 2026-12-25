// Calcoli delle statistiche. Logica pura (niente DOM, niente rete):
// testata in tests/stats.test.js.
import { catalogoBase } from './model.js';
import { chiaveGiorno } from './date.js';

/** @typedef {import('./model.js').Interazione} Interazione */
/** @typedef {import('./model.js').Catalogo} Catalogo */
/** @typedef {import('./model.js').Opzione} Opzione */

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
  const rimpianti = righe.filter((r) => r.azione === 'nessuna' && r.pentimento === 'true').length;
  const contatti = righe.filter((r) => haParlato(r) && r.contatto === 'true').length;
  return { totale: righe.length, parlate, nonParlate, rimpianti, contatti };
}

/**
 * La "combo": quante volte ho parlato dall'ultimo contatto ottenuto (che azzera).
 * I "non parlato" non contano. `contatti` = quanti contatti in tutto.
 * @param {Interazione[]} righe
 */
export function combo(righe) {
  const parlate = righe.filter(haParlato).sort((a, b) => Date.parse(a.creata_il) - Date.parse(b.creata_il));
  let serie = 0;
  let contatti = 0;
  for (const r of parlate) {
    if (r.contatto === 'true') {
      contatti++;
      serie = 0;
    } else {
      serie++;
    }
  }
  return { serie, contatti };
}

/**
 * Le opzioni da mostrare in un grafico: le attive, più le archiviate che compaiono nei dati.
 * @param {Opzione[]} opzioni
 * @param {(value: string) => boolean} usata
 */
function daMostrare(opzioni, usata) {
  return opzioni.filter((o) => !o.archiviata || usata(o.value));
}

/**
 * Conteggio per luogo, dal più frequente. Tutti i luoghi attivi compaiono, anche a zero
 * (gli archiviati solo se usati); a parità resta l'ordine delle scelte.
 * @param {Interazione[]} righe
 * @param {Catalogo} [catalogo]
 * @returns {{ luogo: string, label: string, totale: number, parlate: number, nonParlate: number }[]}
 */
export function perLuogo(righe, catalogo = catalogoBase()) {
  const out = daMostrare(catalogo.luogo, (v) => righe.some((r) => r.luogo === v)).map((o) => {
    const qui = righe.filter((r) => r.luogo === o.value);
    const parlate = qui.filter(haParlato).length;
    return { luogo: String(o.value), label: o.label, totale: qui.length, parlate, nonParlate: qui.length - parlate };
  });
  return out.sort((a, b) => b.totale - a.totale); // sort stabile: a parità tiene l'ordine
}

/**
 * Perché non ho parlato, e quante volte me ne pento. Nell'ordine delle scelte.
 * @param {Interazione[]} righe
 * @param {Catalogo} [catalogo]
 * @returns {{ motivo: string, label: string, totale: number, rimpianti: number }[]}
 */
export function motiviNonParlato(righe, catalogo = catalogoBase()) {
  const nessuna = righe.filter((r) => r.azione === 'nessuna');
  return daMostrare(catalogo.motivo, (v) => nessuna.some((r) => r.motivo === v)).map((o) => {
    const qui = nessuna.filter((r) => r.motivo === o.value);
    return {
      motivo: String(o.value),
      label: o.label,
      totale: qui.length,
      rimpianti: qui.filter((r) => r.pentimento === 'true').length,
    };
  });
}

/**
 * Approcci (vibe check e dichiarati) giorno per giorno, dal primo a oggi: anche i giorni a zero.
 * @param {Interazione[]} righe
 * @param {Date} [oggi]
 * @returns {{ giorno: string, n: number }[]}
 */
export function approcciPerGiorno(righe, oggi = new Date()) {
  /** @type {Map<string, number>} */
  const conta = new Map();
  for (const r of righe.filter(haParlato)) {
    const k = chiaveGiorno(r.creata_il);
    conta.set(k, (conta.get(k) ?? 0) + 1);
  }
  if (conta.size === 0) return [];
  const chiavi = [...conta.keys()].sort();
  const fine = [chiavi[chiavi.length - 1], chiaveGiorno(oggi)].sort()[1];
  const [y, m, d] = chiavi[0].split('-').map(Number);
  const out = [];
  // new Date(anno, mese, giorno + i) e non +24 ore: con l'ora legale un giorno ne dura 23 o 25
  for (let i = 0; ; i++) {
    const giorno = chiaveGiorno(new Date(y, m - 1, d + i));
    out.push({ giorno, n: conta.get(giorno) ?? 0 });
    if (giorno >= fine) return out;
  }
}

/**
 * Il voto di scioltezza come numero da 1 a 5, o null (scelta aggiunta da te, es. "Non ricordo").
 * @param {string | null} v
 */
export function votoScioltezza(v) {
  return v !== null && /^[1-5]$/.test(v) ? Number(v) : null;
}

/**
 * Scioltezza nel tempo: una voce per ogni interazione in cui ho parlato con un voto 1-5,
 * in ordine cronologico, con la media delle ultime `finestra` (compresa quella corrente).
 * @param {Interazione[]} righe
 * @param {number} [finestra]
 * @returns {{ n: number, id: string, creata_il: string, scioltezza: number, media: number }[]}
 */
export function andamentoScioltezza(righe, finestra = FINESTRA_MEDIA) {
  const parlate = righe
    .filter(haParlato)
    .map((r) => ({ r, voto: votoScioltezza(r.scioltezza) }))
    .filter((x) => x.voto !== null)
    .sort((a, b) => Date.parse(a.r.creata_il) - Date.parse(b.r.creata_il));
  return parlate.map(({ r, voto }, i) => {
    const ultime = parlate.slice(Math.max(0, i - finestra + 1), i + 1);
    const media = ultime.reduce((s, x) => s + /** @type {number} */ (x.voto), 0) / ultime.length;
    return { n: i + 1, id: r.id, creata_il: r.creata_il, scioltezza: /** @type {number} */ (voto), media };
  });
}

/**
 * Impressioni confermate: la percentuale esclude i "non so" (e le scelte aggiunte da te).
 * `percentuale` è null finché non c'è almeno una risposta Sì/No.
 * @param {Interazione[]} righe
 */
export function impressioni(righe) {
  const parlate = righe.filter(haParlato);
  const confermate = parlate.filter((r) => r.impressione_confermata === 'true').length;
  const smentite = parlate.filter((r) => r.impressione_confermata === 'false').length;
  const nonSo = parlate.length - confermate - smentite;
  const risposte = confermate + smentite;
  return {
    confermate,
    smentite,
    nonSo,
    percentuale: risposte === 0 ? null : Math.round((confermate / risposte) * 100),
  };
}
