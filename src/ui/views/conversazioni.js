import { list, listaConversazioni, catalogo } from '../../data/store.js';
import { contatti, conteggi, ordinate, SLOT } from '../../lib/conversazioni.js';
import { etichetta } from '../../lib/model.js';
import { formatGiorno, formatOra } from '../../lib/date.js';
import { fromTemplate, ref } from '../dom.js';

/** @typedef {import('../../lib/conversazioni.js').Contatto} Contatto */

/**
 * Come si riconosce una conversazione senza nomi: luogo, giorno e canale.
 * @param {Contatto} c
 * @param {import('../../lib/model.js').Catalogo} cat
 */
export function titoloContatto({ riga }, cat) {
  return {
    luogo: etichetta('luogo', riga.luogo, cat),
    dettagli: [`${formatGiorno(riga.creata_il)} ${formatOra(riga.creata_il)}`, etichetta('contatto_tipo', riga.contatto_tipo, cat)].filter(Boolean).join(' · '),
  };
}

/** @type {import('../router.js').View} */
export function conversazioniView(root) {
  const view = fromTemplate('tpl-conversazioni');
  const stato = ref(view, 'stato', HTMLElement);
  const contenuto = ref(view, 'contenuto', HTMLElement);
  const slotTitolo = ref(view, 'slotTitolo', HTMLElement);
  const slot = ref(view, 'slot', HTMLElement);

  Promise.all([list(), listaConversazioni(), catalogo()])
    .then(([righe, conversazioni, cat]) => {
      const tutti = contatti(righe, conversazioni);
      if (tutti.length === 0) {
        stato.textContent = 'Ancora nessun contatto. Quando in un\'interazione segni "Contatto ottenuto? Sì", la ragazza compare qui.';
        return;
      }
      stato.hidden = true;
      contenuto.hidden = false;

      /** @param {Contatto} c */
      const voce = (c) => {
        const v = fromTemplate('tpl-contatto');
        const t = titoloContatto(c, cat);
        ref(v, 'link', HTMLAnchorElement).href = `#/conversazione/${encodeURIComponent(c.riga.id)}`;
        ref(v, 'luogo', HTMLElement).textContent = t.luogo;
        ref(v, 'dettagli', HTMLElement).textContent = t.dettagli;
        const nota = ref(v, 'nota', HTMLElement);
        nota.textContent = c.conv.note || ordinate(c.conv.voci)[0]?.testo || '';
        nota.hidden = !nota.textContent;
        const n = c.conv.voci.filter((x) => x.tipo === 'appuntamento').length;
        ref(v, 'appuntamenti', HTMLElement).textContent = n === 0 ? '' : n === 1 ? '1 appuntamento' : `${n} appuntamenti`;
        return v;
      };

      const { attive, liberi } = conteggi(tutti);
      slotTitolo.textContent = `Slot · ${attive} di ${SLOT}`;
      slot.replaceChildren(
        ...tutti.filter((c) => c.conv.stato === 'attiva').map(voce),
        ...Array.from({ length: liberi }, () => fromTemplate('tpl-slot-libero')),
      );
      for (const s of /** @type {const} */ (['attesa', 'miss'])) {
        const lista = tutti.filter((c) => c.conv.stato === s);
        ref(contenuto, `${s}Blocco`, HTMLElement).hidden = lista.length === 0;
        ref(contenuto, `${s}Titolo`, HTMLElement).textContent = `${s === 'miss' ? 'Miss' : 'In attesa'} · ${lista.length}`;
        ref(contenuto, s, HTMLElement).replaceChildren(...lista.map(voce));
      }
    })
    .catch((e) => {
      stato.textContent = e instanceof Error ? e.message : String(e);
      stato.classList.add('error-text');
    });

  root.append(view);
}
