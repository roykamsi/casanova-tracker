import { list, listaConversazioni, catalogo } from '../../data/store.js';
import {
  riepilogo, perLuogo, motiviNonParlato, andamentoScioltezza, impressioni, approcciPerGiorno, FINESTRA_MEDIA,
} from '../../lib/stats.js';
import { contatti, conteggi } from '../../lib/conversazioni.js';
import { formatGiorno, formatGiornoOra } from '../../lib/date.js';
import { fromTemplate, ref } from '../dom.js';
import { disegnaLinea, decimale } from '../grafico-linea.js';
import { creaBarre } from '../grafico-barre.js';

/** @type {import('../router.js').View} */
export function statisticheView(root) {
  const view = fromTemplate('tpl-statistiche');
  const r = {
    stato: ref(view, 'stato', HTMLElement),
    kpi: ref(view, 'kpi', HTMLElement),
    kpiTotale: ref(view, 'kpiTotale', HTMLElement),
    kpiParlate: ref(view, 'kpiParlate', HTMLElement),
    kpiRimpianti: ref(view, 'kpiRimpianti', HTMLElement),
    kpiContatti: ref(view, 'kpiContatti', HTMLElement),
    kpiAppuntamenti: ref(view, 'kpiAppuntamenti', HTMLElement),
    kpiMiss: ref(view, 'kpiMiss', HTMLElement),
    cardGiorni: ref(view, 'cardGiorni', HTMLElement),
    giorniSub: ref(view, 'giorniSub', HTMLElement),
    periodi: ref(view, 'periodi', HTMLElement),
    graficoGiorni: ref(view, 'graficoGiorni', HTMLElement),
    tooltipGiorni: ref(view, 'tooltipGiorni', HTMLElement),
    tabellaGiorni: ref(view, 'tabellaGiorni', HTMLElement),
    cardLuoghi: ref(view, 'cardLuoghi', HTMLElement),
    luoghi: ref(view, 'luoghi', HTMLElement),
    tabellaLuoghi: ref(view, 'tabellaLuoghi', HTMLElement),
    cardMotivi: ref(view, 'cardMotivi', HTMLElement),
    motivi: ref(view, 'motivi', HTMLElement),
    motiviVuoto: ref(view, 'motiviVuoto', HTMLElement),
    tabellaMotivi: ref(view, 'tabellaMotivi', HTMLElement),
    cardScioltezza: ref(view, 'cardScioltezza', HTMLElement),
    legendaScioltezza: ref(view, 'legendaScioltezza', HTMLElement),
    grafico: ref(view, 'grafico', HTMLElement),
    tooltip: ref(view, 'tooltip', HTMLElement),
    scioltezzaVuoto: ref(view, 'scioltezzaVuoto', HTMLElement),
    tabellaScioltezza: ref(view, 'tabellaScioltezza', HTMLElement),
    cardImpressioni: ref(view, 'cardImpressioni', HTMLElement),
    impressioniValore: ref(view, 'impressioniValore', HTMLElement),
    impressioniMeter: ref(view, 'impressioniMeter', HTMLElement),
    impressioniFill: ref(view, 'impressioniFill', HTMLElement),
    impressioniDettaglio: ref(view, 'impressioniDettaglio', HTMLElement),
  };

  /** Ridisegno dei grafici quando cambia la larghezza (rotazione). */
  /** @type {(() => void)[]} */
  const ridisegna = [];
  const onResize = () => { for (const fn of ridisegna) fn(); };
  window.addEventListener('resize', onResize);

  Promise.all([list(), catalogo(), listaConversazioni()])
    .then(([righe, cat, conversazioni]) => {
      if (righe.length === 0) {
        r.stato.textContent = 'Ancora nessun dato. Le statistiche compaiono dopo la prima interazione.';
        return;
      }
      r.stato.hidden = true;

      // Numeri di testa
      const tot = riepilogo(righe);
      r.kpiTotale.textContent = String(tot.totale);
      r.kpiParlate.textContent = String(tot.parlate);
      r.kpiRimpianti.textContent = String(tot.rimpianti);
      r.kpiContatti.textContent = String(tot.contatti);
      const conv = conteggi(contatti(righe, conversazioni));
      r.kpiAppuntamenti.textContent = String(conv.appuntamenti);
      r.kpiMiss.textContent = String(conv.miss);
      r.kpi.hidden = false;

      // Approcci per giorno: grafico con zoom
      const giorni = approcciPerGiorno(righe);
      if (giorni.length > 0) {
        r.cardGiorni.hidden = false;
        /** @param {import('../../lib/finestra.js').Finestra} f */
        const descrivi = (f) => {
          const visibili = giorni.slice(Math.floor(f.da + 0.5), Math.floor(f.da + f.giorni + 0.5));
          const n = visibili.reduce((s, g) => s + g.n, 0);
          r.giorniSub.textContent = `${n} ${n === 1 ? 'approccio' : 'approcci'} in ${visibili.length} ${visibili.length === 1 ? 'giorno' : 'giorni'}`;
          for (const b of r.periodi.querySelectorAll('[data-giorni]')) {
            // Se si vede già tutto è acceso solo "Tutto", anche quando i dati coprono meno di un mese
            const tutto = f.giorni > giorni.length - 0.01;
            const voluti = Number(/** @type {HTMLElement} */ (b).dataset.giorni); // NaN per "Tutto"
            const on = tutto ? Number.isNaN(voluti)
              : Math.abs(f.giorni - voluti) < 0.01 && f.da + f.giorni > giorni.length - 0.01;
            b.classList.toggle('periodi__btn--attivo', on);
            b.setAttribute('aria-pressed', String(on));
          }
        };
        const barre = creaBarre(r.graficoGiorni, r.tooltipGiorni, giorni, descrivi);
        ridisegna.push(barre.disegna);
        r.periodi.addEventListener('click', (e) => {
          const b = /** @type {HTMLElement} */ (e.target).closest('[data-giorni]');
          if (b instanceof HTMLElement) barre.mostraUltimi(Number(b.dataset.giorni) || giorni.length);
        });
        requestAnimationFrame(() => barre.mostraUltimi(30));
        r.tabellaGiorni.replaceChildren(tabella(
          ['Giorno', 'Approcci'],
          giorni.filter((g) => g.n > 0).reverse().map((g) => [formatGiorno(`${g.giorno}T00:00`), g.n]),
        ));
      }

      // Per luogo: barre ordinate, un solo colore
      const luoghi = perLuogo(righe, cat);
      const maxLuogo = Math.max(1, ...luoghi.map((l) => l.totale));
      r.luoghi.replaceChildren(...luoghi.map((l) =>
        barra(l.label, String(l.totale), l.totale / maxLuogo, [{ valore: l.totale, classe: 'seg--accent' }])));
      r.tabellaLuoghi.replaceChildren(tabella(
        ['Luogo', 'Totale', 'Ho parlato', 'Non parlato'],
        luoghi.map((l) => [l.label, l.totale, l.parlate, l.nonParlate]),
      ));
      r.cardLuoghi.hidden = false;

      // Motivi: barra in due parti, rimpianti in evidenza
      const motivi = motiviNonParlato(righe, cat);
      const maxMotivo = Math.max(...motivi.map((m) => m.totale));
      r.cardMotivi.hidden = false;
      if (maxMotivo === 0) {
        r.motiviVuoto.hidden = false;
      } else {
        r.motivi.replaceChildren(...motivi.map((m) => barra(
          m.label,
          m.totale === 0 ? '0' : `${m.totale} · ${m.rimpianti === 1 ? '1 rimpianto' : `${m.rimpianti} rimpianti`}`,
          m.totale / maxMotivo,
          [
            { valore: m.rimpianti, classe: 'seg--accent' },
            { valore: m.totale - m.rimpianti, classe: 'seg--muted' },
          ],
        )));
        r.tabellaMotivi.replaceChildren(tabella(
          ['Motivo', 'Volte', 'Mi pento', 'Non mi pento'],
          motivi.map((m) => [m.label, m.totale, m.rimpianti, m.totale - m.rimpianti]),
        ));
      }

      // Scioltezza nel tempo
      const punti = andamentoScioltezza(righe);
      r.cardScioltezza.hidden = false;
      if (punti.length < 2) {
        r.scioltezzaVuoto.hidden = false;
        r.legendaScioltezza.hidden = true;
        r.grafico.hidden = true;
      } else {
        const linea = () => disegnaLinea(r.grafico, r.tooltip, punti);
        ridisegna.push(linea);
        requestAnimationFrame(linea); // serve la larghezza reale, dopo l'inserimento
        r.tabellaScioltezza.replaceChildren(tabella(
          ['N°', 'Giorno', 'Scioltezza', `Media ultime ${FINESTRA_MEDIA}`],
          punti.map((p) => [p.n, formatGiornoOra(new Date(p.creata_il)), p.scioltezza, decimale(p.media)]),
        ));
      }

      // Impressioni: un numero + metro
      const imp = impressioni(righe);
      r.cardImpressioni.hidden = false;
      if (imp.percentuale === null) {
        r.impressioniValore.textContent = '–';
        r.impressioniMeter.hidden = true;
        r.impressioniDettaglio.textContent = imp.nonSo
          ? `Finora solo "non so" (${imp.nonSo}).`
          : 'Ancora nessuna risposta.';
      } else {
        r.impressioniValore.textContent = `${imp.percentuale}%`;
        r.impressioniFill.style.width = `${imp.percentuale}%`;
        r.impressioniMeter.setAttribute('aria-valuenow', String(imp.percentuale));
        const risposte = imp.confermate + imp.smentite;
        r.impressioniDettaglio.textContent =
          `${imp.confermate} confermate su ${risposte}` + (imp.nonSo ? ` · ${imp.nonSo} "non so" esclusi` : '');
      }
    })
    .catch((e) => {
      r.stato.textContent = e instanceof Error ? e.message : String(e);
      r.stato.classList.add('error-text');
    });

  root.append(view);
  return () => window.removeEventListener('resize', onResize);
}

/**
 * Una riga "nome · valore" con la barra sotto. La barra è lunga `quota` (0–1)
 * della traccia; dentro, i segmenti si dividono lo spazio in proporzione al valore.
 * @param {string} nome
 * @param {string} valore
 * @param {number} quota
 * @param {{ valore: number, classe: string }[]} segmenti
 */
function barra(nome, valore, quota, segmenti) {
  const riga = fromTemplate('tpl-barra');
  ref(riga, 'nome', HTMLElement).textContent = nome;
  ref(riga, 'valore', HTMLElement).textContent = valore;
  const b = ref(riga, 'barra', HTMLElement);
  b.style.width = `${quota * 100}%`;
  for (const s of segmenti) {
    if (s.valore <= 0) continue; // un segmento a zero non disegna niente
    const seg = document.createElement('span');
    seg.className = `seg ${s.classe}`;
    seg.style.flexGrow = String(s.valore);
    b.append(seg);
  }
  return riga;
}

/**
 * Tabella apribile con gli stessi numeri del grafico.
 * @param {string[]} intestazioni
 * @param {(string | number)[][]} righe
 */
function tabella(intestazioni, righe) {
  const details = document.createElement('details');
  details.className = 'tabella';
  const summary = document.createElement('summary');
  summary.textContent = 'Mostra tabella';
  const table = document.createElement('table');
  const thead = table.createTHead().insertRow();
  for (const h of intestazioni) {
    const th = document.createElement('th');
    th.textContent = h;
    thead.append(th);
  }
  const tbody = table.createTBody();
  for (const r of righe) {
    const tr = tbody.insertRow();
    for (const c of r) tr.insertCell().textContent = String(c);
  }
  details.append(summary, table);
  return details;
}
