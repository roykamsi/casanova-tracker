// La parte di grafico visibile: `da` = primo giorno (anche frazionario), `giorni` = quanti se ne vedono.
// Logica pura dello zoom e dello scorrimento: testata in tests/finestra.test.js.

/** @typedef {{ da: number, giorni: number }} Finestra */

/** Più di così non si ingrandisce. */
export const GIORNI_MIN = 7;

/** Riporta la finestra dentro i dati. @param {Finestra} f @param {number} totale @returns {Finestra} */
export function limita(f, totale) {
  const giorni = Math.min(totale, Math.max(Math.min(GIORNI_MIN, totale), f.giorni));
  return { giorni, da: Math.min(totale - giorni, Math.max(0, f.da)) };
}

/** Gli ultimi `giorni`. @param {number} giorni @param {number} totale */
export function ultimi(giorni, totale) {
  return limita({ da: totale - giorni, giorni }, totale);
}

/**
 * Zoom tenendo fermo un punto: il giorno `giorno` resta alla frazione `quota` (0–1) della larghezza.
 * @param {number} giorno
 * @param {number} quota
 * @param {number} giorni  quanti se ne vedono dopo lo zoom
 * @param {number} totale
 */
export function ancora(giorno, quota, giorni, totale) {
  const g = limita({ da: 0, giorni }, totale).giorni;
  return limita({ da: giorno - quota * g, giorni: g }, totale);
}
