import { listaRichieste, salvaRichiesta, eliminaRichiesta } from '../../data/store.js';
import { ordinaRichieste, RICHIESTA_MAX } from '../../lib/richieste.js';
import { uuid } from '../../lib/uuid.js';
import { fromTemplate, ref, doppioTocco } from '../dom.js';

/** @typedef {import('../../lib/richieste.js').Richiesta} Richiesta */

/** Le change request per l'app (#/impostazioni/cr). */
/** @type {import('../router.js').View} */
export function richiesteView(root) {
  const view = fromTemplate('tpl-richieste');
  const stato = ref(view, 'stato', HTMLElement);
  const errore = ref(view, 'errore', HTMLElement);
  const lista = ref(view, 'lista', HTMLElement);
  const nuova = ref(view, 'nuova', HTMLButtonElement);
  const dialog = ref(view, 'dialog', HTMLDialogElement);
  const dialogTitolo = ref(view, 'dialogTitolo', HTMLElement);
  const testo = ref(view, 'testo', HTMLTextAreaElement);
  const elimina = ref(view, 'elimina', HTMLButtonElement);

  /** @type {Richiesta[]} */
  let richieste = [];
  /** @type {Richiesta | null} quella aperta nel dialog, null = nuova */
  let aperta = null;
  testo.maxLength = RICHIESTA_MAX;

  /** @param {unknown} e */
  const mostraErrore = (e) => {
    errore.textContent = e instanceof Error ? e.message : String(e);
    errore.hidden = false;
  };

  listaRichieste().then((r) => {
    richieste = r;
    nuova.disabled = false;
    render();
  }).catch((e) => {
    stato.hidden = true;
    mostraErrore(e);
  });

  /** @param {Richiesta} r */
  function salva(r) {
    richieste = [...richieste.filter((x) => x.id !== r.id), r];
    render();
    salvaRichiesta(r).catch(mostraErrore);
  }

  /** @param {Richiesta | null} r */
  function apri(r) {
    aperta = r;
    dialogTitolo.textContent = r ? 'Modifica CR' : 'Nuova CR';
    testo.value = r?.testo ?? '';
    elimina.hidden = !r;
    dialog.returnValue = '';
    dialog.showModal();
    testo.focus();
  }
  nuova.addEventListener('click', () => apri(null));

  dialog.addEventListener('submit', (e) => {
    const submitter = /** @type {SubmitEvent} */ (e).submitter;
    if (!(submitter instanceof HTMLButtonElement) || submitter.value !== 'ok') return;
    const t = testo.value.trim();
    if (!t) return e.preventDefault();
    salva(aperta ? { ...aperta, testo: t } : { id: uuid(), creata_il: new Date().toISOString(), testo: t, fatta: false });
  });
  const disarma = doppioTocco(elimina, () => {
    const id = aperta?.id;
    dialog.close();
    if (!id) return;
    richieste = richieste.filter((r) => r.id !== id);
    render();
    eliminaRichiesta(id).catch(mostraErrore);
  });
  dialog.addEventListener('close', disarma);

  function render() {
    stato.hidden = richieste.length > 0;
    stato.textContent = 'Nessuna CR. Segnati qui cosa vuoi cambiare nell\'app.';
    lista.replaceChildren(...ordinaRichieste(richieste).map((r) => {
      const el = fromTemplate('tpl-richiesta');
      const fatta = ref(el, 'fatta', HTMLInputElement);
      const t = ref(el, 'testo', HTMLButtonElement);
      fatta.checked = r.fatta;
      fatta.setAttribute('aria-label', `Fatta: ${r.testo}`);
      fatta.addEventListener('change', () => salva({ ...r, fatta: fatta.checked }));
      t.textContent = r.testo;
      t.addEventListener('click', () => apri(r));
      return el;
    }));
  }

  root.append(view);
}
