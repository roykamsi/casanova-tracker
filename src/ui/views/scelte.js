import { campo, catalogoBase, ETICHETTA_MAX } from '../../lib/model.js';
import {
  aggiungi, rinomina, archivia, ripristina, sposta, problemaEtichetta, problemaArchivia, campoValido,
} from '../../lib/scelte.js';
import { uuid } from '../../lib/uuid.js';
import { catalogo, catalogoInMemoria, salvaScelte } from '../../data/store.js';
import { fromTemplate, ref } from '../dom.js';

/** @typedef {import('../../lib/model.js').Opzione} Opzione */

/**
 * Le scelte di un campo (#/impostazioni/scelte/:campo): ordine con drag & drop,
 * nomi, aggiunta, archivio.
 * @type {import('../router.js').View}
 */
export function scelteView(root, params) {
  if (!campoValido(params.campo)) throw new Error(`Campo sconosciuto: ${params.campo}`);
  const key = /** @type {import('../../lib/model.js').CampoKey} */ (params.campo);
  const c = campo(key);

  const view = fromTemplate('tpl-scelte');
  const titolo = ref(view, 'titolo', HTMLElement);
  const listaAttive = ref(view, 'attive', HTMLElement);
  const listaArchiviate = ref(view, 'archiviate', HTMLElement);
  const bloccoArchiviate = ref(view, 'bloccoArchiviate', HTMLElement);
  const bottoneAggiungi = ref(view, 'aggiungi', HTMLButtonElement);
  const errore = ref(view, 'errore', HTMLElement);
  const dialogNome = ref(view, 'dialogNome', HTMLDialogElement);
  const dialogNomeTitolo = ref(view, 'dialogNomeTitolo', HTMLElement);
  const nome = ref(view, 'nomeInput', HTMLInputElement);
  const nomeErrore = ref(view, 'nomeErrore', HTMLElement);
  const nomeOk = ref(view, 'nomeOk', HTMLButtonElement);

  titolo.textContent = c.label;
  nome.maxLength = ETICHETTA_MAX;

  /** @type {Opzione[]} */
  let opzioni = (catalogoInMemoria() ?? catalogoBase())[key];
  catalogo()
    .then((cat) => { opzioni = cat[key]; disegna(); })
    .catch((e) => mostraErrore(`Scelte non caricate: ${e instanceof Error ? e.message : e}`));

  /** @param {string} testo */
  function mostraErrore(testo) {
    errore.textContent = testo;
    errore.hidden = !testo;
  }

  /** @param {Opzione[]} nuove */
  function salva(nuove) {
    opzioni = nuove;
    mostraErrore('');
    disegna();
    salvaScelte(key, nuove).catch((e) => mostraErrore(`Non salvato: ${e instanceof Error ? e.message : e}`));
  }

  /** @param {Opzione} o @param {boolean} archiviata */
  function voce(o, archiviata) {
    const frammento = fromTemplate('tpl-scelta');
    const li = ref(frammento, 'voce', HTMLElement);
    li.dataset.valore = o.value;
    ref(frammento, 'nome', HTMLButtonElement).textContent = o.label;
    const azione = ref(frammento, 'azione', HTMLButtonElement);
    if (archiviata) {
      azione.textContent = 'Ripristina';
      azione.dataset.fai = 'ripristina';
    } else {
      azione.textContent = 'Archivia';
      azione.dataset.fai = 'archivia';
      const problema = problemaArchivia(opzioni, o.value);
      azione.disabled = Boolean(problema);
      if (problema) azione.title = problema;
    }
    return li;
  }

  function disegna() {
    listaAttive.replaceChildren(...opzioni.filter((o) => !o.archiviata).map((o) => voce(o, false)));
    const archiviate = opzioni.filter((o) => o.archiviata);
    listaArchiviate.replaceChildren(...archiviate.map((o) => voce(o, true)));
    bloccoArchiviate.hidden = archiviate.length === 0;
  }

  // ---------- Nome: nuovo o rinomina, nello stesso dialog ----------
  /** @type {string | null} null = nuova scelta */
  let rinominando = null;
  /** @param {string | null} valore */
  function apriNome(valore) {
    rinominando = valore;
    const o = opzioni.find((x) => x.value === valore);
    dialogNomeTitolo.textContent = o ? `Rinomina "${o.label}"` : `Nuova scelta · ${c.label}`;
    nomeOk.textContent = o ? 'Salva' : 'Aggiungi';
    nome.value = o?.label ?? '';
    nomeErrore.hidden = true;
    dialogNome.returnValue = '';
    dialogNome.showModal();
    nome.focus();
  }
  bottoneAggiungi.addEventListener('click', () => apriNome(null));
  nome.addEventListener('input', () => { nomeErrore.hidden = true; });
  nome.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    nomeOk.click();
  });
  dialogNome.addEventListener('submit', (e) => {
    const submitter = /** @type {SubmitEvent} */ (e).submitter;
    if (submitter !== nomeOk) return;
    const problema = problemaEtichetta(opzioni, nome.value, rinominando ?? undefined);
    if (problema) {
      e.preventDefault();
      nomeErrore.textContent = problema;
      nomeErrore.hidden = false;
      return;
    }
    salva(rinominando === null ? aggiungi(opzioni, nome.value, uuid()).opzioni : rinomina(opzioni, rinominando, nome.value));
  });

  // ---------- Tocchi sulle voci ----------
  /** @param {MouseEvent} e */
  function suVoce(e) {
    const t = /** @type {HTMLElement} */ (e.target);
    const li = t.closest('[data-valore]');
    if (!(li instanceof HTMLElement) || !li.dataset.valore) return;
    const valore = li.dataset.valore;
    const azione = t.closest('[data-fai]');
    if (azione instanceof HTMLElement) {
      try {
        salva(azione.dataset.fai === 'ripristina' ? ripristina(opzioni, valore) : archivia(opzioni, valore));
      } catch (err) {
        mostraErrore(err instanceof Error ? err.message : String(err));
      }
    } else if (t.closest('.scelta__nome')) {
      apriNome(valore);
    }
  }
  listaAttive.addEventListener('click', suVoce);
  listaArchiviate.addEventListener('click', suVoce);

  // ---------- Drag & drop dalla maniglia ≡ ----------
  // La voce trascinata scambia posto con la vicina appena il dito ne supera la metà.
  /** @type {{ li: HTMLElement, id: number } | null} */
  let trascina = null;
  listaAttive.addEventListener('pointerdown', (e) => {
    const maniglia = /** @type {HTMLElement} */ (e.target).closest('.scelta__maniglia');
    const li = maniglia?.closest('li');
    if (!(maniglia instanceof HTMLElement) || !(li instanceof HTMLElement)) return;
    e.preventDefault();
    maniglia.setPointerCapture(e.pointerId);
    trascina = { li, id: e.pointerId };
    li.classList.add('is-trascinata');
  });
  listaAttive.addEventListener('pointermove', (e) => {
    if (!trascina || e.pointerId !== trascina.id) return;
    const { li } = trascina;
    const prima = li.previousElementSibling;
    const dopo = li.nextElementSibling;
    /** @param {Element} el */
    const meta = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    if (dopo && e.clientY > meta(dopo)) listaAttive.insertBefore(dopo, li);
    else if (prima && e.clientY < meta(prima)) listaAttive.insertBefore(li, prima);
  });
  /** @param {PointerEvent} e */
  function lascia(e) {
    if (!trascina || e.pointerId !== trascina.id) return;
    const { li } = trascina;
    trascina = null;
    li.classList.remove('is-trascinata');
    const valore = li.dataset.valore ?? '';
    const posizione = [...listaAttive.children].indexOf(li);
    const prima = opzioni.filter((o) => !o.archiviata).findIndex((o) => o.value === valore);
    if (posizione !== prima) salva(sposta(opzioni, valore, posizione));
  }
  listaAttive.addEventListener('pointerup', lascia);
  listaAttive.addEventListener('pointercancel', lascia);

  disegna();
  root.append(view);
}
