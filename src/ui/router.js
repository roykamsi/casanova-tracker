/**
 * Una vista riceve il contenitore e lo riempie. `params` contiene le parti
 * variabili del percorso (es. `/modifica/:id` → { id }). Può restituire una
 * funzione di pulizia, chiamata quando si passa a un'altra vista.
 * @typedef {(root: HTMLElement, params: Record<string, string>) => void | (() => void)} View
 */

/** @type {HTMLElement} */
let root;
/** @type {Record<string, View>} */
let routes = {};
/** @type {() => View | null} */
let gate = () => null;
/** @type {(() => void) | void} */
let cleanup;
/**
 * Posizione nella cronologia dell'app: 0 = prima schermata aperta. Salvata in
 * history.state, così "indietro" sa se c'è una schermata dell'app a cui tornare.
 */
let indice = 0;
/** @type {(() => boolean) | null} */
let guardiaIndietro = null;

/**
 * Avvia il router basato sull'hash (#/, #/nuova, #/storico…).
 * @param {HTMLElement} container
 * @param {Record<string, View>} table  percorso → vista ('/modifica/:id' per i parametri); '/' è la partenza
 * @param {() => View | null} guard  se restituisce una vista, quella vince su tutto (es. login)
 */
export function startRouter(container, table, guard) {
  root = container;
  routes = table;
  gate = guard;
  window.addEventListener('hashchange', () => {
    segnaPosizione(indice + 1);
    render();
  });
  segnaPosizione(0);
  render();
}

/**
 * Un link cambia l'hash e crea una voce senza state: le diamo il numero successivo.
 * Tornando indietro/avanti la voce ha già il suo numero.
 * @param {number} seNuova
 */
function segnaPosizione(seNuova) {
  const st = history.state;
  if (st && typeof st.indice === 'number') {
    indice = st.indice;
  } else {
    indice = seNuova;
    history.replaceState({ indice }, '');
  }
}

/**
 * All'avvio: mette `sotto` come voce precedente e apre `path` sopra,
 * così "indietro" da `path` porta a `sotto`. Da chiamare prima di startRouter.
 * @param {string} sotto
 * @param {string} path
 */
export function apriSopra(sotto, path) {
  history.replaceState({ indice: 0 }, '', `#${sotto}`);
  history.pushState({ indice: 1 }, '', `#${path}`);
}

/**
 * Torna alla schermata precedente dell'app; se non c'è (app aperta direttamente qui),
 * sostituisce questa con `fallback`.
 * @param {string} fallback ad esempio '/'
 */
export function torna(fallback) {
  if (indice > 0) {
    history.back();
  } else {
    history.replaceState({ indice }, '', `#${fallback}`); // niente hashchange: ridisegno a mano
    render();
  }
}

/**
 * La vista attuale può bloccare lo swipe "indietro" (es. modifiche non salvate).
 * La guardia restituisce true per lasciar passare. Si azzera a ogni cambio vista.
 * @param {() => boolean} guardia
 */
export function proteggiIndietro(guardia) {
  guardiaIndietro = guardia;
}

/** Swipe verso destra: indietro, se la vista lo permette. */
export function indietroDaGesto() {
  if (indice === 0) return;
  if (guardiaIndietro && !guardiaIndietro()) return;
  history.back();
}

/** Swipe verso sinistra: avanti (se c'è una voce dopo). */
export function avantiDaGesto() {
  history.forward();
}

/** Mostra la vista giusta per l'hash attuale. */
export function render() {
  if (cleanup) cleanup();
  guardiaIndietro = null;
  const path = location.hash.slice(1) || '/';
  const guarded = gate();
  const { view, params } = guarded ? { view: guarded, params: {} } : match(path);
  root.replaceChildren();
  window.scrollTo(0, 0);
  try {
    cleanup = view(root, params);
  } catch (e) {
    // Mai una schermata vuota: mostra l'errore e la via d'uscita.
    console.error(e);
    cleanup = undefined;
    root.replaceChildren(schermataErrore(e));
  }
}

/**
 * Trova la vista per un percorso. Percorso sconosciuto → home.
 * @param {string} path
 * @returns {{ view: View, params: Record<string, string> }}
 */
function match(path) {
  const parti = path.split('/');
  for (const [pattern, view] of Object.entries(routes)) {
    const attese = pattern.split('/');
    if (attese.length !== parti.length) continue;
    /** @type {Record<string, string>} */
    const params = {};
    const ok = attese.every((a, i) => {
      if (a.startsWith(':')) {
        params[a.slice(1)] = decodeURIComponent(parti[i]);
        return parti[i] !== '';
      }
      return a === parti[i];
    });
    if (ok) return { view, params };
  }
  return { view: routes['/'], params: {} };
}

/** @param {unknown} e */
function schermataErrore(e) {
  const box = document.createElement('section');
  box.className = 'page';
  const titolo = document.createElement('h1');
  titolo.textContent = 'Qualcosa è andato storto';
  const dettaglio = document.createElement('p');
  dettaglio.className = 'error-text';
  dettaglio.textContent = e instanceof Error ? e.message : String(e);
  const home = document.createElement('a');
  home.className = 'btn btn--secondary';
  home.href = '#/';
  home.textContent = 'Torna alla home';
  home.style.cssText = 'display:grid;place-items:center;text-decoration:none';
  box.append(titolo, dettaglio, home);
  return box;
}

/** @param {string} path ad esempio '/storico' */
export function go(path) {
  location.hash = path;
}
