import { list, onStato, catalogo } from '../../data/store.js';
import { raggruppaPerGiorno, riassunto } from '../../lib/storico.js';
import { titoloGiorno, formatOra } from '../../lib/date.js';
import { etichettaAzione } from '../../lib/model.js';
import { fromTemplate, ref } from '../dom.js';

/** @type {import('../router.js').View} */
export function storicoView(root) {
  const view = fromTemplate('tpl-storico');
  const stato = ref(view, 'stato', HTMLElement);
  const lista = ref(view, 'lista', HTMLElement);

  Promise.all([list(), catalogo()])
    .then(([righe, cat]) => {
      if (righe.length === 0) {
        stato.textContent = 'Ancora nessuna interazione. Tocca + per aggiungerne una.';
        return;
      }
      stato.hidden = true;
      const oggi = new Date();
      lista.replaceChildren(...raggruppaPerGiorno(righe).map((g) => {
        const giorno = fromTemplate('tpl-storico-giorno');
        ref(giorno, 'titolo', HTMLElement).textContent = titoloGiorno(g.giorno, oggi);
        ref(giorno, 'conteggio', HTMLElement).textContent = String(g.righe.length);
        ref(giorno, 'voci', HTMLElement).append(...g.righe.map((r) => {
          const voce = fromTemplate('tpl-storico-voce');
          ref(voce, 'attesa', HTMLElement).dataset.id = r.id;
          const { contesto, esito } = riassunto(r, cat);
          ref(voce, 'link', HTMLAnchorElement).href = `#/modifica/${encodeURIComponent(r.id)}`;
          ref(voce, 'ora', HTMLElement).textContent = formatOra(r.creata_il);
          const badge = ref(voce, 'azione', HTMLElement);
          badge.textContent = etichettaAzione(r.azione);
          badge.classList.add(`badge--${r.azione}`);
          ref(voce, 'contesto', HTMLElement).textContent = contesto;
          ref(voce, 'esito', HTMLElement).textContent = esito;
          const nota = ref(voce, 'nota', HTMLElement);
          nota.textContent = r.nota ?? '';
          nota.hidden = !r.nota;
          return voce;
        }));
        return giorno;
      }));
      segnaInAttesa();
    })
    .catch((e) => {
      stato.textContent = e instanceof Error ? e.message : String(e);
      stato.classList.add('error-text');
    });

  // "Da inviare" sulle voci ancora in coda; sparisce da solo quando la coda parte
  /** @type {Set<string>} */
  let inAttesa = new Set();
  function segnaInAttesa() {
    for (const el of lista.querySelectorAll('[data-ref=attesa]')) {
      if (el instanceof HTMLElement) el.hidden = !inAttesa.has(el.dataset.id ?? '');
    }
  }
  const smetti = onStato((stato) => {
    inAttesa = stato.ids;
    segnaInAttesa();
  });

  root.append(view);
  return smetti;
}
