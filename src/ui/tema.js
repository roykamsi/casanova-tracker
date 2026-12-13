// Tema chiaro/scuro. Script normale (non modulo), caricato nel <head> prima del CSS:
// mette data-tema su <html> prima che la pagina venga disegnata.
// La scelta sta in localStorage 'tema': 'auto' (segue l'iPhone), 'chiaro' o 'scuro'.
// Impostazioni la cambia e manda l'evento 'tema' su window per riapplicarla subito.
(() => {
  const sistema = matchMedia('(prefers-color-scheme: dark)');

  function applica() {
    let scelta = null;
    try { scelta = localStorage.getItem('tema'); } catch { /* storage non disponibile */ }
    const scuro = scelta === 'scuro' || (scelta !== 'chiaro' && sistema.matches);
    document.documentElement.dataset.tema = scuro ? 'scuro' : 'chiaro';
  }

  applica();
  sistema.addEventListener('change', applica);
  window.addEventListener('tema', applica);
})();
