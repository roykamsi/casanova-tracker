// Grafico della scioltezza: punti grigi (singole interazioni) + linea d'accento
// (media mobile). Mirino e tooltip al tocco/passaggio, frecce da tastiera.
import { formatGiornoOra } from '../lib/date.js';

/** @typedef {{ n: number, creata_il: string, scioltezza: number, media: number }} Punto */

const SVG = 'http://www.w3.org/2000/svg';
const ALTEZZA = 200;
const M = { top: 12, right: 36, bottom: 28, left: 28 };

/**
 * @param {string} tag
 * @param {Record<string, string | number>} attrs
 */
export function el(tag, attrs) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/** @param {number} x */
export const decimale = (x) => x.toLocaleString('it-IT', { maximumFractionDigits: 1 });

/**
 * Disegna il grafico dentro `box` (che contiene già il tooltip). Ridisegnabile:
 * ogni chiamata sostituisce l'SVG precedente, con la larghezza attuale del box.
 * @param {HTMLElement} box
 * @param {HTMLElement} tooltip
 * @param {Punto[]} punti  almeno 2
 */
export function disegnaLinea(box, tooltip, punti) {
  box.querySelector('svg')?.remove();
  const W = Math.max(box.clientWidth, 240);
  const N = punti.length;
  const larg = W - M.left - M.right;
  const alt = ALTEZZA - M.top - M.bottom;
  /** @param {number} n */
  const x = (n) => M.left + ((n - 1) / (N - 1)) * larg;
  /** @param {number} v */
  const y = (v) => M.top + ((5 - v) / 4) * alt;

  const svg = el('svg', {
    viewBox: `0 0 ${W} ${ALTEZZA}`, width: W, height: ALTEZZA, tabindex: 0,
    role: 'img', 'aria-label': `Scioltezza in ${N} interazioni: ultima media ${decimale(punti[N - 1].media)} su 5`,
  });

  // Griglia orizzontale 1–5 (hairline) e valori a sinistra
  for (let v = 1; v <= 5; v++) {
    svg.append(el('line', { x1: M.left, x2: W - M.right, y1: y(v), y2: y(v), class: 'linea__grid' }));
    const t = el('text', { x: M.left - 10, y: y(v), class: 'linea__tick', 'text-anchor': 'end', 'dominant-baseline': 'middle' });
    t.textContent = String(v);
    svg.append(t);
  }
  // Asse x: prima, metà, ultima interazione
  const ticks = [...new Set([1, N > 4 ? Math.round((N + 1) / 2) : 1, N])];
  for (const n of ticks) {
    const t = el('text', { x: x(n), y: ALTEZZA - 8, class: 'linea__tick', 'text-anchor': n === 1 ? 'start' : n === N ? 'end' : 'middle' });
    t.textContent = `n° ${n}`;
    svg.append(t);
  }

  // Punti: singole interazioni (grigio, anello del colore dello sfondo)
  for (const p of punti) {
    svg.append(el('circle', { cx: x(p.n), cy: y(p.scioltezza), r: 4, class: 'linea__dot' }));
  }
  // Linea: media mobile (accento, 2px)
  const d = punti.map((p, i) => `${i ? 'L' : 'M'}${x(p.n).toFixed(1)},${y(p.media).toFixed(1)}`).join('');
  svg.append(el('path', { d, class: 'linea__media' }));
  // Etichetta diretta solo all'ultimo punto della media
  const ultimo = punti[N - 1];
  svg.append(el('circle', { cx: x(N), cy: y(ultimo.media), r: 4, class: 'linea__end' }));
  const lab = el('text', { x: x(N) + 8, y: y(ultimo.media), class: 'linea__label', 'dominant-baseline': 'middle' });
  lab.textContent = decimale(ultimo.media);
  svg.append(lab);

  // Mirino (nascosto finché non si tocca)
  const mirino = el('g', { class: 'linea__mirino', visibility: 'hidden' });
  const vLine = el('line', { y1: M.top, y2: ALTEZZA - M.bottom, class: 'linea__crosshair' });
  const dotSel = el('circle', { r: 5, class: 'linea__dot linea__dot--sel' });
  const mediaSel = el('circle', { r: 5, class: 'linea__end' });
  mirino.append(vLine, dotSel, mediaSel);
  svg.append(mirino);

  /** @type {number | null} */
  let attivo = null;

  /** @param {number | null} i */
  function mostra(i) {
    attivo = i;
    if (i === null) {
      mirino.setAttribute('visibility', 'hidden');
      tooltip.hidden = true;
      return;
    }
    const p = punti[i];
    const px = x(p.n);
    vLine.setAttribute('x1', String(px));
    vLine.setAttribute('x2', String(px));
    dotSel.setAttribute('cx', String(px));
    dotSel.setAttribute('cy', String(y(p.scioltezza)));
    mediaSel.setAttribute('cx', String(px));
    mediaSel.setAttribute('cy', String(y(p.media)));
    mirino.setAttribute('visibility', 'visible');

    // Il valore guida, l'etichetta segue
    tooltip.replaceChildren(
      riga('dot', String(p.scioltezza), 'scioltezza'),
      riga('line', decimale(p.media), 'media ultime 5'),
      testo('tooltip__meta', `n° ${p.n} · ${formatGiornoOra(new Date(p.creata_il))}`),
    );
    tooltip.hidden = false;
    const tw = tooltip.offsetWidth;
    tooltip.style.left = `${Math.min(Math.max(px - tw / 2, 0), W - tw)}px`;
  }

  /** @param {PointerEvent} e */
  function daPuntatore(e) {
    const r = svg.getBoundingClientRect();
    const rel = (e.clientX - r.left - M.left) / larg;
    mostra(Math.min(N - 1, Math.max(0, Math.round(rel * (N - 1)))));
  }

  svg.addEventListener('pointerdown', daPuntatore);
  svg.addEventListener('pointermove', daPuntatore);
  svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') mostra(null); });
  svg.addEventListener('focus', () => mostra(attivo ?? N - 1));
  svg.addEventListener('blur', () => mostra(null));
  svg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') mostra(Math.max(0, (attivo ?? N) - 1));
    else if (e.key === 'ArrowRight') mostra(Math.min(N - 1, (attivo ?? -1) + 1));
    else if (e.key === 'Escape') mostra(null);
    else return;
    e.preventDefault();
  });

  box.prepend(svg);
}

/**
 * @param {'dot' | 'line'} key
 * @param {string} valore
 * @param {string} nome
 */
function riga(key, valore, nome) {
  const r = document.createElement('div');
  r.className = 'tooltip__riga';
  const k = document.createElement('span');
  k.className = `legenda__key legenda__key--${key}`;
  const v = document.createElement('strong');
  v.textContent = valore;
  const n = document.createElement('span');
  n.textContent = nome;
  r.append(k, v, n);
  return r;
}

/**
 * @param {string} cls
 * @param {string} t
 */
function testo(cls, t) {
  const p = document.createElement('div');
  p.className = cls;
  p.textContent = t;
  return p;
}
