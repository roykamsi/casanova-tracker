// Grafico degli approcci giornalieri: una barra per giorno. Si ingrandisce col pinch (o ctrl+rotella),
// si scorre con un dito, un tocco mostra il giorno. Frecce, + e − da tastiera.
import { limita, ultimi, ancora } from '../lib/finestra.js';
import { el } from './grafico-linea.js';

/** @typedef {import('../lib/finestra.js').Finestra} Finestra */
/** @typedef {{ giorno: string, n: number }} Giorno */

const ALTEZZA = 200;
const M = { top: 12, right: 8, bottom: 28, left: 28 };
/** Sotto questo spostamento il dito ha toccato, non trascinato. */
const SOGLIA_TOCCO = 6;
const PASSI_X = [1, 2, 7, 14, 30, 60, 90, 180, 365, 730];

const breve = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });
const meseAnno = new Intl.DateTimeFormat('it-IT', { month: 'short', year: '2-digit' });
const esteso = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** @param {string} giorno "2026-12-12" */
function data(giorno) {
  const [y, m, d] = giorno.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * @param {HTMLElement} box  contiene già il tooltip
 * @param {HTMLElement} tooltip
 * @param {Giorno[]} giorni  almeno 1, senza buchi
 * @param {(f: Finestra) => void} onCambio  chiamata a ogni zoom o scorrimento
 */
export function creaBarre(box, tooltip, giorni, onCambio) {
  const N = giorni.length;
  let f = ultimi(30, N);
  /** @type {number | null} */
  let scelto = null;
  let W = 300;

  // L'svg resta sempre lo stesso: ricrearlo durante il pinch farebbe perdere le dita.
  const svg = el('svg', { tabindex: 0, role: 'img', class: 'barre-giorni' });
  box.prepend(svg);

  const largo = () => W - M.left - M.right;
  /** Giorno (frazionario) sotto una x dello schermo. @param {number} clientX */
  const quota = (clientX) => Math.min(1, Math.max(0, (clientX - svg.getBoundingClientRect().left - M.left) / largo()));
  /** @param {number} clientX */
  const giornoA = (clientX) => f.da + quota(clientX) * f.giorni;

  function disegna() {
    W = Math.max(box.clientWidth, 240);
    const alt = ALTEZZA - M.top - M.bottom;
    const passo = largo() / f.giorni;
    /** @param {number} i */
    const x = (i) => M.left + (i - f.da) * passo;
    const primo = Math.max(0, Math.floor(f.da));
    const ultimo = Math.min(N - 1, Math.ceil(f.da + f.giorni) - 1);
    const visibili = giorni.slice(primo, ultimo + 1);

    // Asse y: numeri interi, al massimo 4 intervalli, sul massimo visibile
    const max = Math.max(1, ...visibili.map((g) => g.n));
    const tacca = [1, 2, 5, 10, 20, 50, 100].find((t) => max / t <= 4) ?? Math.ceil(max / 4);
    const cima = Math.ceil(max / tacca) * tacca;
    /** @param {number} v */
    const y = (v) => M.top + (1 - v / cima) * alt;

    svg.setAttribute('viewBox', `0 0 ${W} ${ALTEZZA}`);
    svg.setAttribute('width', String(W));
    svg.setAttribute('height', String(ALTEZZA));
    const totale = visibili.reduce((s, g) => s + g.n, 0);
    svg.setAttribute('aria-label', `Approcci dal ${esteso.format(data(giorni[primo].giorno))} al ${esteso.format(data(giorni[ultimo].giorno))}: ${totale}`);

    /** @type {SVGElement[]} */
    const pezzi = [];
    for (let v = 0; v <= cima; v += tacca) {
      pezzi.push(el('line', { x1: M.left, x2: W - M.right, y1: y(v), y2: y(v), class: 'linea__grid' }));
      const t = el('text', { x: M.left - 10, y: y(v), class: 'linea__tick', 'text-anchor': 'end', 'dominant-baseline': 'middle' });
      t.textContent = String(v);
      pezzi.push(t);
    }

    // Barre ritagliate ai bordi: scorrendo, la prima e l'ultima possono essere a metà
    const spazio = passo >= 5 ? 2 : passo >= 2.5 ? 1 : 0;
    const larg = Math.min(24, Math.max(1, passo - spazio));
    for (let i = primo; i <= ultimo; i++) {
      const g = giorni[i];
      if (g.n === 0 && i !== scelto) continue;
      const centro = x(i) + passo / 2;
      const a = Math.max(M.left, centro - larg / 2);
      const b = Math.min(W - M.right, centro + larg / 2);
      if (b <= a) continue;
      if (i === scelto) pezzi.push(el('line', { x1: (a + b) / 2, x2: (a + b) / 2, y1: M.top, y2: y(0), class: 'linea__crosshair' }));
      if (g.n === 0) continue;
      const r = Math.min(4, (b - a) / 2, y(0) - y(g.n));
      pezzi.push(el('path', {
        d: `M${a},${y(0)}V${y(g.n) + r}Q${a},${y(g.n)} ${a + r},${y(g.n)}H${b - r}Q${b},${y(g.n)} ${b},${y(g.n) + r}V${y(0)}Z`,
        class: scelto === null || i === scelto ? 'barre-giorni__barra' : 'barre-giorni__barra barre-giorni__barra--altra',
      }));
    }

    // Asse x: etichette a passo fisso contando da oggi, così scorrendo si muovono coi dati
    const ogni = PASSI_X.find((p) => f.giorni / p <= 4.5) ?? Math.ceil(f.giorni / 4);
    const fmt = f.giorni > 300 ? meseAnno : breve;
    for (let i = primo; i <= ultimo; i++) {
      if ((N - 1 - i) % ogni !== 0) continue;
      const cx = x(i) + passo / 2;
      if (cx < M.left - 1 || cx > W - M.right + 1) continue;
      const lato = cx > W - 28 ? 'end' : cx < M.left + 20 ? 'start' : 'middle';
      const t = el('text', { x: lato === 'end' ? W - M.right : lato === 'start' ? M.left : cx, y: ALTEZZA - 8, class: 'linea__tick', 'text-anchor': lato });
      t.textContent = fmt.format(data(giorni[i].giorno));
      pezzi.push(t);
    }
    svg.replaceChildren(...pezzi);

    // Tooltip sul giorno scelto, finché è visibile
    tooltip.hidden = scelto === null || scelto < primo || scelto > ultimo;
    if (scelto !== null && !tooltip.hidden) {
      const g = giorni[scelto];
      const valore = document.createElement('strong');
      valore.textContent = String(g.n);
      const nome = document.createElement('span');
      nome.textContent = g.n === 1 ? 'approccio' : 'approcci';
      const riga = document.createElement('div');
      riga.className = 'tooltip__riga';
      riga.append(valore, nome);
      const meta = document.createElement('div');
      meta.className = 'tooltip__meta';
      meta.textContent = esteso.format(data(g.giorno));
      tooltip.replaceChildren(riga, meta);
      const tw = tooltip.offsetWidth;
      tooltip.style.left = `${Math.min(Math.max(x(scelto) + passo / 2 - tw / 2, 0), W - tw)}px`;
    }
  }

  /** @param {Finestra} nuova */
  function vai(nuova) {
    f = limita(nuova, N);
    disegna();
    onCambio(f);
  }

  // ---------- Dita ----------
  /** @type {Map<number, number>} pointerId → x */
  const dita = new Map();
  /** @type {{ giorno: number, distanza: number, giorni: number } | null} */
  let pinch = null;
  /** @type {{ x: number, da: number, mosso: boolean } | null} */
  let trascina = null;

  const coppia = () => {
    const [a, b] = [...dita.values()];
    return { centro: (a + b) / 2, distanza: Math.max(20, Math.abs(a - b)) };
  };

  svg.addEventListener('pointerdown', (e) => {
    if (dita.size >= 2) return;
    svg.setPointerCapture(e.pointerId);
    dita.set(e.pointerId, e.clientX);
    if (dita.size === 2) {
      const { centro, distanza } = coppia();
      pinch = { giorno: giornoA(centro), distanza, giorni: f.giorni };
      trascina = null;
    } else {
      trascina = { x: e.clientX, da: f.da, mosso: false };
    }
  });
  svg.addEventListener('pointermove', (e) => {
    if (!dita.has(e.pointerId)) {
      if (e.pointerType === 'mouse') scegli(giornoA(e.clientX)); // passaggio del mouse
      return;
    }
    dita.set(e.pointerId, e.clientX);
    if (pinch && dita.size === 2) {
      const { centro, distanza } = coppia();
      vai(ancora(pinch.giorno, quota(centro), pinch.giorni * (pinch.distanza / distanza), N));
    } else if (trascina) {
      const dx = e.clientX - trascina.x;
      if (Math.abs(dx) > SOGLIA_TOCCO) trascina.mosso = true;
      if (trascina.mosso) vai({ ...f, da: trascina.da - (dx / largo()) * f.giorni });
    }
  });
  /** @param {PointerEvent} e */
  function alza(e) {
    if (!dita.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && trascina && !trascina.mosso) scegli(giornoA(e.clientX));
    trascina = null;
    if (pinch && dita.size === 1) {
      // Tolto un dito dopo il pinch: l'altro continua a scorrere, senza salti
      const [resta] = dita.values();
      trascina = { x: resta, da: f.da, mosso: true };
    }
    pinch = null;
  }
  svg.addEventListener('pointerup', alza);
  svg.addEventListener('pointercancel', alza);
  svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && dita.size === 0) scegli(null); });
  // Con due dita la pagina non deve scorrere (altrimenti il browser interrompe il pinch)
  for (const tipo of /** @type {const} */ (['touchstart', 'touchmove'])) {
    svg.addEventListener(tipo, (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
  }
  // Trackpad: il pinch arriva come rotella con ctrl
  svg.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    vai(ancora(giornoA(e.clientX), quota(e.clientX), f.giorni * Math.exp(e.deltaY / 100), N));
  }, { passive: false });

  /** @param {number | null} g */
  function scegli(g) {
    const nuovo = g === null ? null : Math.min(N - 1, Math.max(0, Math.floor(g)));
    if (nuovo === scelto) return;
    scelto = nuovo;
    disegna();
  }

  svg.addEventListener('keydown', (e) => {
    const centro = f.da + f.giorni / 2;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const i = Math.min(N - 1, Math.max(0, (scelto ?? N) + (e.key === 'ArrowLeft' ? -1 : 1)));
      scelto = i;
      vai({ ...f, da: i < f.da ? i : i + 1 > f.da + f.giorni ? i + 1 - f.giorni : f.da });
    } else if (e.key === '+') vai(ancora(centro, 0.5, f.giorni / 1.5, N));
    else if (e.key === '-') vai(ancora(centro, 0.5, f.giorni * 1.5, N));
    else if (e.key === 'Escape') scegli(null);
    else return;
    e.preventDefault();
  });

  return {
    disegna,
    /** Mostra gli ultimi `n` giorni. @param {number} n */
    mostraUltimi(n) {
      scelto = null;
      vai(ultimi(n, N));
    },
  };
}
