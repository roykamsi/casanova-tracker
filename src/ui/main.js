import { currentSession, onSessionChange } from '../data/auth.js';
import { avviaSincronizzazione, sincronizza } from '../data/store.js';
import { startRouter, render, apriSopra } from './router.js';
import { attivaGesti } from './gesti.js';
import { registraServiceWorker } from './aggiornamenti.js';
import { loginView } from './views/login.js';
import { homeView } from './views/home.js';
import { inserimentoView } from './views/inserimento.js';
import { storicoView } from './views/storico.js';
import { statisticheView } from './views/statistiche.js';
import { impostazioniView } from './views/impostazioni.js';
import { scelteView } from './views/scelte.js';
import { conversazioniView } from './views/conversazioni.js';
import { conversazioneView } from './views/conversazione.js';
import { richiesteView } from './views/richieste.js';

const app = /** @type {HTMLElement} */ (document.getElementById('app'));

let loggedIn = Boolean(await currentSession());

// Aprendo l'app si parte dall'inserimento, con la home "sotto" (indietro → home).
// Solo alla prima apertura: dopo un ricaricamento (es. "Aggiorna") resti dov'eri.
if (!sessionStorage.getItem('avviata') && (location.hash === '' || location.hash === '#/')) {
  apriSopra('/', '/nuova');
}
sessionStorage.setItem('avviata', '1');
attivaGesti();

startRouter(
  app,
  {
    '/': homeView,
    '/nuova': inserimentoView,
    '/modifica/:id': inserimentoView,
    '/storico': storicoView,
    '/conversazioni': conversazioniView,
    '/conversazione/:id': conversazioneView,
    '/statistiche': statisticheView,
    '/impostazioni': impostazioniView,
    '/impostazioni/scelte/:campo': scelteView,
    '/impostazioni/cr': richiesteView,
  },
  () => (loggedIn ? null : loginView),
);

registraServiceWorker().catch((err) => console.error('Service worker non registrato', err));

// Coda offline: all'apertura, al ritorno in primo piano, quando torna la rete
avviaSincronizzazione();

// Ridisegna solo quando cambia lo stato di accesso, non a ogni rinnovo del token.
onSessionChange((session) => {
  const now = Boolean(session);
  if (now !== loggedIn) {
    loggedIn = now;
    if (now) sincronizza(); // modifiche rimaste in coda da prima che la sessione scadesse
    render();
  }
});
