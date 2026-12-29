import { list, listaConversazioni, listaGiorni, salvaGiorno, onStato, sincronizza } from '../../data/store.js';
import { contaParlate, combo, OBIETTIVO } from '../../lib/stats.js';
import { contatti, conteggi, SLOT } from '../../lib/conversazioni.js';
import { streak, personeDi, PERSONE_STREAK, PERSONE_MAX } from '../../lib/giorni.js';
import { chiaveGiorno } from '../../lib/date.js';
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
  const streakEl = ref(view, 'streak', HTMLElement);
  const streakInfo = ref(view, 'streakInfo', HTMLButtonElement);
  const dialogStreak = ref(view, 'dialogStreak', HTMLDialogElement);
  const meno = ref(view, 'meno', HTMLButtonElement);
  const piu = ref(view, 'piu', HTMLButtonElement);
  const oggi = ref(view, 'oggi', HTMLElement);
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
    .catch(mostraErrore);

  /** @param {unknown} e */
  function mostraErrore(e) {
    error.textContent = e instanceof Error ? e.message : String(e);
    error.hidden = false;
  }

  // ---------- Streak: persone diverse di oggi, segnate a mano ----------
  /** @type {import('../../lib/giorni.js').Giorno[] | null} null = non ancora caricati */
  let giorni = null;

  function mostraStreak() {
    if (!giorni) return;
    const n = personeDi(giorni, chiaveGiorno(new Date()));
    streakEl.textContent = String(streak(giorni));
    oggi.textContent = `${n}/${PERSONE_STREAK}`;
    oggi.classList.toggle('is-fatto', n >= PERSONE_STREAK);
    meno.disabled = n === 0;
    piu.disabled = n >= PERSONE_MAX;
  }

  /** @param {number} passo */
  function segna(passo) {
    if (!giorni) return;
    const id = chiaveGiorno(new Date()); // al momento del tocco: l'app può restare aperta oltre mezzanotte
    const persone = Math.min(PERSONE_MAX, Math.max(0, personeDi(giorni, id) + passo));
    giorni = [...giorni.filter((g) => g.id !== id), { id, persone }];
    mostraStreak();
    salvaGiorno({ id, persone }).catch(mostraErrore);
  }
  meno.addEventListener('click', () => segna(-1));
  piu.addEventListener('click', () => segna(1));
  streakInfo.addEventListener('click', () => dialogStreak.showModal());
  listaGiorni().then((g) => { giorni = g; mostraStreak(); }).catch(mostraErrore);
  // Tornando nell'app il giorno dopo, il conteggio di oggi riparte da zero
  document.addEventListener('visibilitychange', mostraStreak);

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
    document.removeEventListener('visibilitychange', mostraStreak);
  };
}
