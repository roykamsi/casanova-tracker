// Registra il service worker e tiene traccia di una nuova versione pronta.
// La nuova versione si installa da sola ma parte solo quando tocchi "Aggiorna" (vedi sw.js).

/** @type {ServiceWorker | null} */
let pronta = null;
let ricaricaAlCambio = false;
/** @type {Set<(disponibile: boolean) => void>} */
const ascoltatori = new Set();

/** @param {ServiceWorker | null} sw */
function segna(sw) {
  pronta = sw;
  for (const cb of ascoltatori) cb(Boolean(pronta));
}

export async function registraServiceWorker() {
  // Su localhost no: mentre sviluppi vuoi vedere subito ogni modifica, non la copia in cache.
  // (Sull'iPhone via IP di rete non c'è comunque: serve https.)
  if (!('serviceWorker' in navigator) || location.hostname === 'localhost') return;

  const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });

  // Una versione in attesa conta solo se ce n'è già una in uso (alla prima installazione parte subito)
  const controlla = () => {
    if (reg.waiting && navigator.serviceWorker.controller) segna(reg.waiting);
  };
  controlla();
  reg.addEventListener('updatefound', () => {
    const nuova = reg.installing;
    nuova?.addEventListener('statechange', () => {
      if (nuova.state === 'installed') controlla();
    });
  });

  // Controlla se c'è una versione nuova ogni volta che torni nell'app
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reg.update().catch(() => {});
  });

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (ricaricaAlCambio) location.reload();
  });
}

/** Passa alla nuova versione e ricarica. */
export function aggiorna() {
  if (!pronta) return;
  ricaricaAlCambio = true;
  pronta.postMessage('aggiorna');
}

/**
 * Chiama `cb` subito e quando una nuova versione è pronta. Restituisce la funzione per smettere.
 * @param {(disponibile: boolean) => void} cb
 */
export function onAggiornamento(cb) {
  ascoltatori.add(cb);
  cb(Boolean(pronta));
  return () => { ascoltatori.delete(cb); };
}
