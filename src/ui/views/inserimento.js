import {
  AZIONI, CAMPI, NOTA_MAX, campo, pertinente, prossimoVuoto, completo, cambiaAzione,
  etichetta, etichettaAzione, costruisciRiga, daRiga, validaRiga, lunghezza,
} from '../../lib/model.js';
import { toLocalInput, fromLocalInput, formatGiornoOra } from '../../lib/date.js';
import { uuid } from '../../lib/uuid.js';
import { save, get, remove } from '../../data/store.js';
import { fromTemplate, ref, conferma } from '../dom.js';
import { torna, proteggiIndietro } from '../router.js';

/** @typedef {import('../../lib/model.js').Azione} Azione */
/** @typedef {import('../../lib/model.js').CampoKey} CampoKey */
/** @typedef {import('../../lib/model.js').Valori} Valori */
/** Cosa mostra il pannello in basso: l'azione (i tre tab) o un campo a scelta. */
/** @typedef {CampoKey | 'azione'} Passo */

/** Entro quanto deve arrivare il secondo tocco su "indietro" per uscire con modifiche in corso. */
const DOPPIO_TOCCO_MS = 1000;

/**
 * Nuova interazione (#/nuova) o modifica di una esistente (#/modifica/:id).
 * @type {import('../router.js').View}
 */
export function inserimentoView(root, params) {
  const modifica = Boolean(params.id);
  const view = fromTemplate('tpl-inserimento');
  const screen = ref(view, 'screen', HTMLElement);
  const back = ref(view, 'back', HTMLAnchorElement);
  const backLabel = ref(view, 'backLabel', HTMLElement);
  const title = ref(view, 'title', HTMLElement);
  const tabs = ref(view, 'tabs', HTMLElement);
  const form = ref(view, 'form', HTMLFormElement);
  const giorno = ref(view, 'giorno', HTMLInputElement);
  const giornoTesto = ref(view, 'giornoTesto', HTMLElement);
  const righe = ref(view, 'righe', HTMLElement);
  const nota = ref(view, 'nota', HTMLTextAreaElement);
  const notaContatore = ref(view, 'notaContatore', HTMLElement);
  const error = ref(view, 'error', HTMLElement);
  const salva = ref(view, 'salva', HTMLButtonElement);
  const sheet = ref(view, 'sheet', HTMLElement);
  const sheetTitle = ref(view, 'sheetTitle', HTMLElement);
  const sheetClose = ref(view, 'sheetClose', HTMLButtonElement);
  const grid = ref(view, 'grid', HTMLElement);
  const elimina = ref(view, 'elimina', HTMLButtonElement);
  const indietro = ref(view, 'indietro', HTMLButtonElement);
  const avviso = ref(view, 'avviso', HTMLElement);
  const dialogElimina = ref(view, 'dialogElimina', HTMLDialogElement);

  const state = {
    id: params.id ?? uuid(),
    /** @type {Azione} */ azione: 'vibe_check',
    giorno: toLocalInput(new Date()),
    /** @type {Valori} */ valori: {},
    nota: '',
    /** Cosa mostra il pannello, o null se è chiuso. Nuova: si parte dall'azione. */
    /** @type {Passo | null} */ attivo: modifica ? null : 'azione',
    /** In modifica: data originale, per non perdere i secondi se "Giorno" non cambia. */
    /** @type {{ giorno: string, creata_il: string } | null} */ originale: null,
    caricamento: modifica,
    saving: false,
    error: '',
  };

  // ---------- Costruzione (una volta) ----------

  for (const a of AZIONI) {
    const tab = fromTemplate('tpl-tab').firstElementChild;
    if (!(tab instanceof HTMLButtonElement)) throw new Error('tpl-tab');
    tab.dataset.azione = a.value;
    tab.textContent = a.label;
    tabs.append(tab);
  }

  /** @type {Map<CampoKey, HTMLButtonElement>} */
  const righeEl = new Map();
  for (const c of CAMPI) {
    const riga = fromTemplate('tpl-riga');
    const btn = ref(riga, 'riga', HTMLButtonElement);
    btn.dataset.key = c.key;
    ref(riga, 'label', HTMLElement).textContent = c.label;
    righeEl.set(c.key, btn);
    righe.append(riga);
  }

  giorno.value = state.giorno;
  nota.maxLength = NOTA_MAX;
  back.href = modifica ? '#/storico' : '#/';
  backLabel.textContent = modifica ? 'Storico' : 'Home';
  elimina.hidden = !modifica;

  if (modifica) {
    get(state.id)
      .then((riga) => {
        if (!riga) throw new Error('Interazione non trovata: forse è stata eliminata.');
        const m = daRiga(riga);
        state.azione = m.azione;
        state.valori = m.valori;
        state.nota = m.nota;
        state.giorno = toLocalInput(new Date(m.creata_il));
        state.originale = { giorno: state.giorno, creata_il: m.creata_il };
        giorno.value = state.giorno;
        nota.value = state.nota;
        partenza = istantanea();
      })
      .catch((e) => {
        state.error = e instanceof Error ? e.message : String(e);
      })
      .finally(() => {
        state.caricamento = false;
        render();
      });
  }

  // ---------- Eventi ----------

  tabs.addEventListener('click', (e) => {
    const tab = /** @type {HTMLElement} */ (e.target).closest('[data-azione]');
    if (!(tab instanceof HTMLElement)) return;
    const azione = /** @type {Azione} */ (tab.dataset.azione);
    if (azione === state.azione) return;
    scegliAzione(azione);
  });

  /** @param {Azione} azione */
  function scegliAzione(azione) {
    state.azione = azione;
    state.valori = cambiaAzione(state.valori, azione);
    state.attivo = prossimoVuoto(azione, state.valori);
    state.error = '';
    render();
  }

  righe.addEventListener('click', (e) => {
    const btn = /** @type {HTMLElement} */ (e.target).closest('[data-key]');
    if (!(btn instanceof HTMLElement)) return;
    chiudiTastiera();
    state.attivo = /** @type {CampoKey} */ (btn.dataset.key);
    render();
  });

  grid.addEventListener('click', (e) => {
    const cell = /** @type {HTMLElement} */ (e.target).closest('[data-index]');
    if (!(cell instanceof HTMLElement) || !state.attivo) return;
    if (state.attivo === 'azione') return scegliAzione(AZIONI[Number(cell.dataset.index)].value);
    const scelta = campo(state.attivo).options[Number(cell.dataset.index)];
    state.valori = { ...state.valori, [state.attivo]: scelta.value };
    state.attivo = prossimoVuoto(state.azione, state.valori, state.attivo);
    state.error = '';
    render();
  });

  sheetClose.addEventListener('click', () => {
    state.attivo = null;
    render();
  });

  // Giorno: il testo "sab 12/12/2026" è visibile, l'input nativo è trasparente sopra.
  giorno.addEventListener('click', () => {
    try { giorno.showPicker(); } catch { /* iOS apre comunque il selettore */ }
  });
  giorno.addEventListener('focus', chiudiPannello);
  giorno.addEventListener('input', () => {
    state.giorno = giorno.value;
    render();
  });

  nota.addEventListener('focus', chiudiPannello);
  nota.addEventListener('input', () => {
    state.nota = nota.value;
    render();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.saving) return;
    const creata_il = state.originale && state.giorno === state.originale.giorno
      ? state.originale.creata_il
      : fromLocalInput(state.giorno);
    if (!creata_il) {
      state.error = 'Scegli giorno e ora.';
      return render();
    }
    const riga = costruisciRiga({ ...state, creata_il });
    const errori = validaRiga(riga);
    if (errori.length) {
      state.error = errori.join(' · ');
      return render();
    }
    state.saving = true;
    state.error = '';
    render();
    try {
      await save(riga);
      partenza = istantanea(); // salvato: niente più da proteggere
      torna(fallback);
    } catch (err) {
      state.saving = false;
      state.error = `Salvataggio non riuscito. ${err instanceof Error ? err.message : err}`;
      render();
    }
  });

  elimina.addEventListener('click', async () => {
    if (!(await conferma(dialogElimina))) return;
    state.saving = true;
    render();
    try {
      await remove(state.id);
      partenza = istantanea();
      torna('/storico');
    } catch (err) {
      state.saving = false;
      state.error = `Eliminazione non riuscita. ${err instanceof Error ? err.message : err}`;
      render();
    }
  });

  // ---------- Uscita: doppio tocco se ci sono modifiche non salvate ----------

  const fallback = modifica ? '/storico' : '/';
  const istantanea = () => JSON.stringify([state.azione, state.valori, state.nota.trim(), state.giorno]);
  let partenza = istantanea();
  /** @type {HTMLElement | null} */
  let armato = null;
  let timerArmato = 0;

  /**
   * true = si può uscire. Senza modifiche basta un tocco; con modifiche il primo tocco
   * "arma" `el` e serve il secondo entro DOPPIO_TOCCO_MS.
   * @param {HTMLElement} el
   */
  function puoiUscire(el) {
    if (state.caricamento || istantanea() === partenza || armato === el) return true;
    disarma();
    armato = el;
    el.classList.add('is-armed');
    avviso.hidden = false;
    timerArmato = window.setTimeout(disarma, DOPPIO_TOCCO_MS);
    return false;
  }
  function disarma() {
    clearTimeout(timerArmato);
    armato?.classList.remove('is-armed');
    armato = null;
    avviso.hidden = true;
  }

  indietro.addEventListener('click', () => {
    if (puoiUscire(indietro)) torna(fallback);
  });
  back.addEventListener('click', (e) => {
    e.preventDefault();
    if (puoiUscire(back)) torna(fallback);
  });
  // Swipe verso destra: stessa regola (il secondo swipe entro un secondo esce)
  proteggiIndietro(() => puoiUscire(indietro));

  function chiudiPannello() {
    if (state.attivo === null) return;
    state.attivo = null;
    render();
  }

  function chiudiTastiera() {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  // ---------- Disegno: allinea il DOM allo stato ----------

  /** @type {Passo | null} */
  let grigliaDi = null;
  /** @type {Passo | null} */
  let attivoPrima = null;

  function render() {
    title.textContent = modifica ? 'Modifica' : etichettaAzione(state.azione);
    // Mentre carica la riga da modificare, niente tocchi
    tabs.inert = state.caricamento;
    form.inert = state.caricamento;
    screen.classList.toggle('is-loading', state.caricamento);

    for (const tab of tabs.children) {
      if (!(tab instanceof HTMLElement)) continue;
      const on = tab.dataset.azione === state.azione;
      tab.classList.toggle('tab--active', on);
      tab.setAttribute('aria-selected', String(on));
    }

    const data = new Date(state.giorno);
    giornoTesto.textContent = Number.isNaN(data.getTime()) ? 'Scegli…' : formatGiornoOra(data);

    for (const c of CAMPI) {
      const btn = /** @type {HTMLButtonElement} */ (righeEl.get(c.key));
      btn.hidden = !pertinente(c, state.azione);
      btn.classList.toggle('row--active', state.attivo === c.key);
      ref(btn, 'value', HTMLElement).textContent = etichetta(c.key, state.valori[c.key]);
    }

    notaContatore.textContent = state.nota ? `${lunghezza(state.nota)}/${NOTA_MAX}` : '';

    // Pannello in basso con la griglia del campo attivo
    sheet.hidden = state.attivo === null;
    screen.classList.toggle('has-sheet', state.attivo !== null);
    if (state.attivo) {
      const passo = state.attivo;
      const c = passo === 'azione'
        ? { label: 'Azione', options: AZIONI, scelto: state.azione }
        : { ...campo(passo), scelto: state.valori[passo] };
      sheetTitle.textContent = c.label;
      if (grigliaDi !== passo) {
        const celle = c.options.map((o, i) => {
          const cell = fromTemplate('tpl-cella').firstElementChild;
          if (!(cell instanceof HTMLElement)) throw new Error('tpl-cella');
          cell.dataset.index = String(i);
          cell.textContent = o.label;
          return cell;
        });
        // Caselle vuote per completare l'ultima fila da 3
        while (celle.length % 3) {
          const vuota = document.createElement('span');
          vuota.className = 'cell cell--empty';
          celle.push(vuota);
        }
        grid.replaceChildren(...celle);
        grid.scrollTop = 0;
        grigliaDi = passo;
      }
      /** @type {{ value: unknown }[]} */ (c.options).forEach((o, i) => {
        grid.children[i].classList.toggle('cell--selected', c.scelto !== undefined && o.value === c.scelto);
      });
      if (attivoPrima !== passo && passo !== 'azione') righeEl.get(passo)?.scrollIntoView({ block: 'nearest' });
    }
    attivoPrima = state.attivo;

    salva.disabled = state.saving || !completo(state.azione, state.valori);
    salva.textContent = state.saving ? 'Salvataggio…' : 'Salva';
    elimina.disabled = state.saving;
    indietro.disabled = state.saving;

    error.textContent = state.error;
    error.hidden = !state.error;
  }

  render();
  root.append(view);
}
