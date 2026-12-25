import { list, listaConversazioni, onStato, sincronizza } from '../../data/store.js';
import { contaParlate, combo, OBIETTIVO } from '../../lib/stats.js';
import { contatti, conteggi, SLOT } from '../../lib/conversazioni.js';
import { descriviStato } from '../../lib/coda.js';
import { fromTemplate, ref } from '../dom.js';
import { onAggiornamento, aggiorna } from '../aggiornamenti.js';

/** @type {import('../router.js').View} */
export function homeView(root) {
  const view = fromTemplate('tpl-home');
  const count = ref(view, 'count', HTMLElement);
  const progress = ref(view, 'progress', HTMLElement);
  const bar = ref(view, 'bar', HTMLElement);
  const nuovaVersione = ref(view, 'aggiorna', HTMLButtonElement);
  const sync = ref(view, 'sync', HTMLButtonElement);
  const syncTesto = ref(view, 'syncTesto', HTMLElement);
  const error = ref(view, 'error', HTMLElement);
  const totale = ref(view, 'totale', HTMLElement);
  const comboEl = ref(view, 'combo', HTMLElement);
  const comboNumero = ref(view, 'comboNumero', HTMLElement);
  const comboTesto = ref(view, 'comboTesto', HTMLElement);

  const appuntamenti = ref(view, 'appuntamenti', HTMLElement);
  const miss = ref(view, 'miss', HTMLElement);
  const missNumero = ref(view, 'missNumero', HTMLElement);
  const slot = ref(view, 'slot', HTMLElement);

  Promise.all([list(), listaConversazioni()])
    .then(([righe, conversazioni]) => {
      const n = contaParlate(righe);
      count.textContent = String(n);
      bar.style.width = `${Math.min(n / OBIETTIVO, 1) * 100}%`;
      progress.setAttribute('aria-valuenow', String(n));
      totale.textContent = righe.length === 1 ? '1 voce' : `${righe.length} voci`;
      // Combo: volte che ho parlato dall'ultimo contatto ottenuto
      const c = combo(righe);
      comboNumero.textContent = String(c.serie);
      comboTesto.textContent = c.contatti > 0 ? "dall'ultimo contatto" : 'senza contatti finora';
      comboEl.hidden = n === 0;
      const k = conteggi(contatti(righe, conversazioni));
      appuntamenti.textContent = String(k.appuntamenti);
      missNumero.textContent = String(k.miss);
      miss.hidden = n === 0;
      slot.textContent = `${k.attive} di ${SLOT} slot`;
    })
    .catch((e) => {
      error.textContent = e instanceof Error ? e.message : String(e);
      error.hidden = false;
    });

  const smetti = onStato((stato) => {
    const d = descriviStato(stato);
    sync.hidden = !d;
    syncTesto.textContent = d?.testo ?? '';
    sync.classList.toggle('is-error', Boolean(d?.errore));
    sync.classList.toggle('is-running', stato.inCorso);
  });
  sync.addEventListener('click', () => sincronizza());

  const smettiAggiornamenti = onAggiornamento((disponibile) => { nuovaVersione.hidden = !disponibile; });
  nuovaVersione.addEventListener('click', () => {
    nuovaVersione.disabled = true;
    aggiorna();
  });

  root.append(view);
  return () => {
    smetti();
    smettiAggiornamenti();
  };
}
