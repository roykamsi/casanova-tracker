import { list, listaConversazioni, catalogo, salvaConversazione } from '../../data/store.js';
import {
  contatti, conteggi, mettiVoce, ordinate, vuota, ETICHETTE_STATO, SLOT, TESTO_MAX,
} from '../../lib/conversazioni.js';
import { toLocalInput, fromLocalInput, formatGiornoOra } from '../../lib/date.js';
import { uuid } from '../../lib/uuid.js';
import { fromTemplate, ref, doppioTocco } from '../dom.js';
import { titoloContatto } from './conversazioni.js';

/** @typedef {import('../../lib/conversazioni.js').Voce} Voce */
/** @typedef {import('../../lib/conversazioni.js').TipoVoce} TipoVoce */

/** Le note si salvano da sole, poco dopo l'ultima lettera. */
const ATTESA_NOTE_MS = 800;

/** Una ragazza: stato, note, appuntamenti e diario (#/conversazione/:id). */
/** @type {import('../router.js').View} */
export function conversazioneView(root, params) {
  const view = fromTemplate('tpl-conversazione');
  const titolo = ref(view, 'titolo', HTMLElement);
  const avviso = ref(view, 'avviso', HTMLElement);
  const contenuto = ref(view, 'contenuto', HTMLElement);
  const dettagli = ref(view, 'dettagli', HTMLElement);
  const interazione = ref(view, 'interazione', HTMLAnchorElement);
  const stato = ref(view, 'stato', HTMLElement);
  const attiva = ref(view, 'attiva', HTMLButtonElement);
  const miss = ref(view, 'miss', HTMLButtonElement);
  const pieni = ref(view, 'pieni', HTMLElement);
  const note = ref(view, 'note', HTMLTextAreaElement);
  const errore = ref(view, 'errore', HTMLElement);
  const voci = ref(view, 'voci', HTMLElement);
  const vociVuoto = ref(view, 'vociVuoto', HTMLElement);
  const dialog = ref(view, 'dialog', HTMLDialogElement);
  const dialogTitolo = ref(view, 'dialogTitolo', HTMLElement);
  const quando = ref(view, 'quando', HTMLInputElement);
  const testo = ref(view, 'testo', HTMLTextAreaElement);
  const testoLabel = ref(view, 'testoLabel', HTMLElement);
  const perche = ref(view, 'perche', HTMLTextAreaElement);
  const voceErrore = ref(view, 'voceErrore', HTMLElement);
  const eliminaVoce = ref(view, 'eliminaVoce', HTMLButtonElement);

  let conv = vuota(params.id);
  /** Slot liberi senza contare questa conversazione. */
  let liberi = 0;
  let timer = 0;
  note.maxLength = testo.maxLength = perche.maxLength = TESTO_MAX;

  Promise.all([list(), listaConversazioni(), catalogo()])
    .then(([righe, conversazioni, cat]) => {
      const tutti = contatti(righe, conversazioni);
      const mio = tutti.find((c) => c.riga.id === params.id);
      if (!mio) throw new Error('Contatto non trovato: forse l\'interazione è stata eliminata.');
      conv = mio.conv;
      liberi = conteggi(tutti.filter((c) => c !== mio)).liberi;
      const t = titoloContatto(mio, cat);
      titolo.textContent = t.luogo;
      dettagli.textContent = t.dettagli;
      interazione.href = `#/modifica/${encodeURIComponent(params.id)}`;
      note.value = conv.note;
      avviso.hidden = true;
      contenuto.hidden = false;
      render();
    })
    .catch((e) => {
      avviso.textContent = e instanceof Error ? e.message : String(e);
      avviso.classList.add('error-text');
    });

  /** @param {Partial<import('../../lib/conversazioni.js').Conversazione>} modifiche */
  function salva(modifiche) {
    conv = { ...conv, ...modifiche };
    render();
    salvaConversazione(conv).then(() => { errore.hidden = true; }, (e) => {
      errore.textContent = `Non salvato. ${e instanceof Error ? e.message : e}`;
      errore.hidden = false;
    });
  }

  // ---------- Stato ----------
  attiva.addEventListener('click', () => { if (liberi > 0) salva({ stato: 'attiva' }); });
  miss.addEventListener('click', () => salva({ stato: 'miss' }));

  // ---------- Note ----------
  function salvaNote() {
    clearTimeout(timer);
    if (!contenuto.hidden && note.value !== conv.note) salva({ note: note.value });
  }
  note.addEventListener('input', () => {
    clearTimeout(timer);
    timer = window.setTimeout(salvaNote, ATTESA_NOTE_MS);
  });
  note.addEventListener('blur', salvaNote);
  // iOS può chiudere l'app in background: si salva prima
  const inBackground = () => { if (document.visibilityState === 'hidden') salvaNote(); };
  document.addEventListener('visibilitychange', inBackground);

  // ---------- Appuntamenti e diario ----------
  /** @type {{ id: string, tipo: TipoVoce, originale: Voce | null }} */
  let aperta = { id: '', tipo: 'diario', originale: null };

  /** @param {TipoVoce} tipo @param {Voce | null} voce null = nuova */
  function apri(tipo, voce) {
    aperta = { id: voce?.id ?? uuid(), tipo, originale: voce };
    const appuntamento = tipo === 'appuntamento';
    dialogTitolo.textContent = appuntamento ? 'Appuntamento' : 'Diario';
    testoLabel.textContent = appuntamento ? 'Com\'è andata' : 'Cosa è successo';
    quando.value = toLocalInput(voce ? new Date(voce.quando) : new Date());
    testo.value = voce?.testo ?? '';
    perche.value = voce?.perche ?? '';
    voceErrore.hidden = true;
    eliminaVoce.hidden = !voce;
    dialog.returnValue = '';
    dialog.showModal();
  }
  ref(view, 'nuovoAppuntamento', HTMLButtonElement).addEventListener('click', () => apri('appuntamento', null));
  ref(view, 'nuovoDiario', HTMLButtonElement).addEventListener('click', () => apri('diario', null));

  dialog.addEventListener('submit', (e) => {
    const submitter = /** @type {SubmitEvent} */ (e).submitter;
    if (!(submitter instanceof HTMLButtonElement) || submitter.value !== 'ok') return;
    const o = aperta.originale;
    // Data non toccata: resta quella originale, secondi compresi
    const iso = o && quando.value === toLocalInput(new Date(o.quando)) ? o.quando : fromLocalInput(quando.value);
    // Un appuntamento si può segnare prima che avvenga, quindi senza testo
    const problema = !iso ? 'Scegli giorno e ora.'
      : aperta.tipo === 'diario' && !testo.value.trim() && !perche.value.trim() ? 'Scrivi qualcosa.' : null;
    if (!iso || problema) {
      e.preventDefault();
      voceErrore.textContent = problema;
      voceErrore.hidden = false;
      return;
    }
    salva({
      voci: mettiVoce(conv.voci, {
        id: aperta.id, tipo: aperta.tipo, quando: iso, testo: testo.value.trim(), perche: perche.value.trim(),
      }),
    });
  });
  const disarma = doppioTocco(eliminaVoce, () => {
    dialog.close();
    salva({ voci: conv.voci.filter((v) => v.id !== aperta.id) });
  });
  dialog.addEventListener('close', disarma);

  // ---------- Disegno ----------
  function render() {
    stato.textContent = ETICHETTE_STATO[conv.stato];
    stato.className = `badge badge--${conv.stato}`;
    attiva.hidden = conv.stato === 'attiva';
    attiva.textContent = conv.stato === 'miss' ? 'Riprendi' : 'Occupa uno slot';
    attiva.disabled = liberi === 0;
    miss.hidden = conv.stato === 'miss';
    pieni.hidden = conv.stato === 'attiva' || liberi > 0;
    pieni.textContent = `I ${SLOT} slot sono occupati: segna una conversazione come Miss per liberarne uno.`;

    vociVuoto.hidden = conv.voci.length > 0;
    voci.replaceChildren(...ordinate(conv.voci).map((v) => {
      const el = fromTemplate('tpl-voce-diario');
      const badge = ref(el, 'tipo', HTMLElement);
      badge.textContent = v.tipo === 'appuntamento' ? 'Appuntamento' : 'Diario';
      badge.classList.add(v.tipo === 'appuntamento' ? 'badge--attiva' : 'badge--attesa');
      ref(el, 'quando', HTMLElement).textContent = formatGiornoOra(new Date(v.quando));
      const t = ref(el, 'testo', HTMLElement);
      t.textContent = v.testo;
      t.hidden = !v.testo;
      ref(el, 'perche', HTMLElement).textContent = v.perche;
      ref(el, 'percheBlocco', HTMLElement).hidden = !v.perche;
      ref(el, 'apri', HTMLButtonElement).addEventListener('click', () => apri(v.tipo, v));
      return el;
    }));
  }

  root.append(view);
  return () => {
    salvaNote();
    document.removeEventListener('visibilitychange', inBackground);
  };
}
