import { currentSession, signOut } from '../../data/auth.js';
import { list, listaConversazioni, listaRichieste, listaGiorni, importa, nonInviate, dimenticaDispositivo, catalogo } from '../../data/store.js';
import { CAMPI, catalogoBase } from '../../lib/model.js';
import { creaBackup, leggiBackup, confronta, conversazioniDiverse, richiesteDiverse, giorniDiversi, nomeFile } from '../../lib/backup.js';
import { fromTemplate, ref, conferma } from '../dom.js';

const MAX_BYTE = 5_000_000; // un backup vero pesa pochi KB: oltre è quasi certamente il file sbagliato

/** @param {number} n */
const interazioni = (n) => (n === 1 ? '1 interazione' : `${n} interazioni`);

/** @type {import('../router.js').View} */
export function impostazioniView(root) {
  const view = fromTemplate('tpl-impostazioni');
  const esporta = ref(view, 'esporta', HTMLButtonElement);
  const esportaMeta = ref(view, 'esportaMeta', HTMLElement);
  const file = ref(view, 'file', HTMLInputElement);
  const esito = ref(view, 'esito', HTMLElement);
  const esitoTitolo = ref(view, 'esitoTitolo', HTMLElement);
  const esitoErrori = ref(view, 'esitoErrori', HTMLElement);
  const dialogImporta = ref(view, 'dialogImporta', HTMLDialogElement);
  const dialogImportaTesto = ref(view, 'dialogImportaTesto', HTMLElement);
  const email = ref(view, 'email', HTMLElement);
  const esci = ref(view, 'esci', HTMLButtonElement);
  const dialogEsci = ref(view, 'dialogEsci', HTMLDialogElement);
  const dialogEsciTesto = ref(view, 'dialogEsciTesto', HTMLElement);
  const tema = ref(view, 'tema', HTMLElement);
  const campi = ref(view, 'campi', HTMLElement);

  // Un link per ogni campo a scelta, col numero di scelte attive
  /** @type {import('../../lib/model.js').Catalogo} */
  let cat = catalogoBase();
  /** @type {Map<string, HTMLElement>} */
  const conteggi = new Map();
  campi.replaceChildren(...CAMPI.map((c) => {
    const a = document.createElement('a');
    a.className = 'menu__item';
    a.href = `#/impostazioni/scelte/${c.key}`;
    const nome = document.createElement('span');
    nome.textContent = c.label;
    const meta = document.createElement('span');
    meta.className = 'menu__meta';
    conteggi.set(c.key, meta);
    a.append(nome, meta);
    return a;
  }));
  function mostraConteggi() {
    for (const c of CAMPI) {
      const n = cat[c.key].filter((o) => !o.archiviata).length;
      /** @type {HTMLElement} */ (conteggi.get(c.key)).textContent = String(n);
    }
  }
  mostraConteggi();

  /** Le interazioni come le vedi nell'app (server o copia locale, più la coda). */
  let righe = /** @type {import('../../lib/model.js').Interazione[]} */ ([]);
  /** @type {import('../../lib/conversazioni.js').Conversazione[]} */
  let conversazioni = [];
  /** @type {import('../../lib/richieste.js').Richiesta[]} */
  let richieste = [];
  /** @type {import('../../lib/giorni.js').Giorno[]} */
  let giorni = [];
  const crMeta = ref(view, 'crMeta', HTMLElement);
  function carica() {
    return Promise.all([list(), catalogo(), listaConversazioni(), listaRichieste(), listaGiorni()])
      .then(([r, c, conv, cr, gg]) => {
        giorni = gg;
        conversazioni = conv;
        richieste = cr;
        crMeta.textContent = `${cr.filter((x) => !x.fatta).length} da fare`;
        righe = r;
        cat = c;
        mostraConteggi();
        esportaMeta.textContent = interazioni(r.length);
        esporta.disabled = r.length === 0 && cr.length === 0 && gg.length === 0;
      })
      .catch((e) => mostra(`Dati non caricati: ${e instanceof Error ? e.message : e}`, [], true));
  }
  carica();

  /**
   * @param {string} titolo
   * @param {string[]} [errori]
   * @param {boolean} [errore]
   */
  function mostra(titolo, errori = [], errore = false) {
    esito.hidden = false;
    esito.classList.toggle('esito--errore', errore);
    esitoTitolo.textContent = titolo;
    esitoErrori.replaceChildren(...errori.map((t) => {
      const li = document.createElement('li');
      li.textContent = t;
      return li;
    }));
  }

  // ---------- Esporta ----------
  esporta.addEventListener('click', async () => {
    const contenuto = JSON.stringify(creaBackup(righe, new Date(), cat, { conversazioni, richieste, giorni }), null, 2);
    const f = new File([contenuto], nomeFile(), { type: 'application/json' });
    // Sul telefono il foglio di condivisione ("Salva su File", AirDrop…); sul computer un normale download
    const telefono = matchMedia('(pointer: coarse)').matches;
    if (telefono && navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f] });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return; // hai chiuso il foglio
      }
    }
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });

  // ---------- Importa ----------
  file.addEventListener('change', async () => {
    const scelto = file.files?.[0];
    file.value = ''; // così puoi riscegliere lo stesso file
    if (!scelto) return;
    if (scelto.size > MAX_BYTE) return mostra('File troppo grande per essere un backup di questa app.', [], true);

    const letto = leggiBackup(await scelto.text(), cat);
    if (!letto.ok) return mostra('Backup non importato: niente è stato modificato.', letto.errori, true);

    const { nuove, sostituite, identiche } = confronta(letto.righe, righe);
    const daImportare = [...nuove, ...sostituite];
    const campiScelte = Object.keys(letto.scelte).length;
    const altro = {
      conversazioni: conversazioniDiverse(letto.conversazioni, conversazioni),
      richieste: richiesteDiverse(letto.richieste, richieste),
      giorni: giorniDiversi(letto.giorni, giorni),
    };
    const nAltro = altro.conversazioni.length + altro.richieste.length + altro.giorni.length;
    if (daImportare.length === 0 && campiScelte === 0 && nAltro === 0) {
      return mostra(`Niente da importare: ${letto.righe.length === 1 ? "l'interazione del file c'è già" : `le ${letto.righe.length} interazioni del file ci sono già`}, identiche.`);
    }

    dialogImportaTesto.textContent = [
      nuove.length && `${interazioni(nuove.length)} ${nuove.length === 1 ? 'nuova' : 'nuove'}.`,
      sostituite.length && `${sostituite.length === 1 ? '1 sostituisce quella' : `${sostituite.length} sostituiscono quelle`} con lo stesso id.`,
      identiche && `${identiche === 1 ? '1 è già presente, identica: saltata' : `${identiche} sono già presenti, identiche: saltate`}.`,
      campiScelte && `Scelte nuove per ${campiScelte === 1 ? '1 campo' : `${campiScelte} campi`}.`,
      altro.conversazioni.length && `Conversazioni nuove o diverse: ${altro.conversazioni.length}.`,
      altro.richieste.length && `CR nuove o diverse: ${altro.richieste.length}.`,
      altro.giorni.length && `Giorni dello streak nuovi o diversi: ${altro.giorni.length}.`,
    ].filter(Boolean).join(' ');
    if (!(await conferma(dialogImporta))) return;

    try {
      await importa(daImportare, letto.scelte, altro);
    } catch (e) {
      return mostra(`Import non riuscito: ${e instanceof Error ? e.message : e}`, [], true);
    }
    mostra(daImportare.length
      ? `Importate ${interazioni(daImportare.length)}. Partono verso il server appena c'è rete.`
      : 'Backup importato.');
    carica();
  });

  // ---------- Aspetto (applicato da src/ui/tema.js) ----------
  function mostraTema() {
    const scelta = localStorage.getItem('tema') ?? 'auto';
    for (const b of tema.querySelectorAll('[data-tema]')) {
      const on = /** @type {HTMLElement} */ (b).dataset.tema === scelta;
      b.classList.toggle('tab--active', on);
      b.setAttribute('aria-checked', String(on));
    }
  }
  tema.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-tema]');
    if (!(b instanceof HTMLElement) || !b.dataset.tema) return;
    localStorage.setItem('tema', b.dataset.tema);
    window.dispatchEvent(new Event('tema'));
    mostraTema();
  });
  mostraTema();

  // ---------- Account ----------
  currentSession().then((session) => {
    email.textContent = session?.user.email ?? '';
  });
  esci.addEventListener('click', async () => {
    const n = await nonInviate();
    if (n > 0) {
      dialogEsciTesto.textContent = n === 1
        ? '1 modifica non è ancora arrivata al server: uscendo la perdi. Prima riconnettiti e aspetta che parta.'
        : `${n} modifiche non sono ancora arrivate al server: uscendo le perdi. Prima riconnettiti e aspetta che partano.`;
      if (!(await conferma(dialogEsci))) return;
    }
    esci.disabled = true;
    await dimenticaDispositivo(); // niente dati di un account sul dispositivo dopo l'uscita
    await signOut();
  });

  root.append(view);
}
