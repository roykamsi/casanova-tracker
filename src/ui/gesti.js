// Gesti a livello di app: swipe orizzontale per indietro/avanti e niente zoom.
import { indietroDaGesto, avantiDaGesto } from './router.js';

/** Quanto deve scorrere il dito, in orizzontale, perché sia uno swipe. */
const MIN_DX = 70;
/** Oltre questo tempo è un trascinamento lento, non uno swipe. */
const MAX_MS = 700;

/** Dove lo swipe non deve navigare: grafico (ci scorri il dito sopra), campi di testo, dialog, maniglie del drag & drop. */
const ESCLUSI = '.linea, input, textarea, dialog, .scelta__maniglia';

export function attivaGesti() {
  /** @type {{ x: number, y: number, t: number } | null} */
  let inizio = null;

  document.addEventListener('touchstart', (e) => {
    const target = /** @type {Element} */ (e.target);
    if (e.touches.length !== 1 || target.closest?.(ESCLUSI) || document.querySelector('dialog[open]')) {
      inizio = null;
      return;
    }
    const t = e.touches[0];
    inizio = { x: t.clientX, y: t.clientY, t: e.timeStamp };
  }, { passive: true });

  document.addEventListener('touchend', (e) => {
    if (!inizio || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - inizio.x;
    const dy = t.clientY - inizio.y;
    const veloce = e.timeStamp - inizio.t < MAX_MS;
    inizio = null;
    // Orizzontale netto: lo scroll verticale con un po' di deriva laterale non conta
    if (!veloce || Math.abs(dx) < MIN_DX || Math.abs(dy) > Math.abs(dx) / 2) return;
    if (dx > 0) indietroDaGesto();
    else avantiDaGesto();
  }, { passive: true });

  document.addEventListener('touchcancel', () => { inizio = null; }, { passive: true });

  // Pinch-zoom: Safari iOS ignora user-scalable=no, ma rispetta questi eventi.
  // (Il doppio tocco è già spento da touch-action: manipulation nel CSS.)
  for (const tipo of ['gesturestart', 'gesturechange']) {
    document.addEventListener(tipo, (e) => e.preventDefault(), { passive: false });
  }
}
