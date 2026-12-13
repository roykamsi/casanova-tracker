// Scelte personalizzabili: per ogni campo l'elenco ordinato delle opzioni, con quelle
// aggiunte da te e quelle archiviate. Logica pura: testata in tests/scelte.test.js.
//
// Nel database (tabella `scelte`) c'è una riga per campo con la lista intera, in ordine.
// Un campo senza riga usa le opzioni predefinite di model.js.
// Archiviare non cancella: l'opzione sparisce dal pannello ma il suo nome resta nelle interazioni.
import { CAMPI, ETICHETTA_MAX, catalogoBase } from './model.js';

/** @typedef {import('./model.js').CampoKey} CampoKey */
/** @typedef {import('./model.js').Opzione} Opzione */
/** @typedef {import('./model.js').Catalogo} Catalogo */
/** Come un'opzione viene salvata. @typedef {{ valore: string, etichetta: string, archiviata: boolean }} OpzioneSalvata */
/** @typedef {Partial<Record<CampoKey, OpzioneSalvata[]>>} SceltePerCampo */

const CHIAVI = new Set(CAMPI.map((c) => c.key));

/** @param {string} campo @returns {campo is CampoKey} */
export function campoValido(campo) {
  return CHIAVI.has(/** @type {CampoKey} */ (campo));
}

/**
 * Catalogo completo: le predefinite, sostituite campo per campo da quelle salvate.
 * Un'opzione predefinita che manca dalla lista salvata viene aggiunta in fondo (non si perde mai).
 * Archiviate in fondo, dopo le attive.
 * @param {SceltePerCampo} salvate
 * @returns {Catalogo}
 */
export function unisci(salvate) {
  const out = catalogoBase();
  for (const c of CAMPI) {
    const lista = salvate[c.key];
    if (!Array.isArray(lista)) continue;
    const base = out[c.key];
    /** @type {Opzione[]} */
    const opzioni = [];
    for (const s of lista) {
      if (!s || typeof s.valore !== 'string' || opzioni.some((o) => o.value === s.valore)) continue;
      const predefinita = base.find((o) => o.value === s.valore);
      opzioni.push({
        value: s.valore,
        label: typeof s.etichetta === 'string' && s.etichetta.trim() ? s.etichetta : (predefinita?.label ?? s.valore),
        ...(predefinita?.fissa ? { fissa: true } : {}),
        ...(s.archiviata && !predefinita?.fissa ? { archiviata: true } : {}),
      });
    }
    for (const o of base) if (!opzioni.some((x) => x.value === o.value)) opzioni.push(o);
    out[c.key] = ordina(opzioni);
  }
  return out;
}

/** Attive prima, archiviate dopo; dentro ogni gruppo l'ordine resta. @param {Opzione[]} opzioni */
function ordina(opzioni) {
  return [...opzioni.filter((o) => !o.archiviata), ...opzioni.filter((o) => o.archiviata)];
}

/**
 * Da salvare nel database per un campo.
 * @param {Opzione[]} opzioni
 * @returns {OpzioneSalvata[]}
 */
export function daSalvare(opzioni) {
  return ordina(opzioni).map((o) => ({ valore: o.value, etichetta: o.label, archiviata: Boolean(o.archiviata) }));
}

/** @param {string} testo */
const pulisci = (testo) => testo.trim().replace(/\s+/g, ' ');
/** @param {string} a @param {string} b */
const stesso = (a, b) => a.toLocaleLowerCase('it') === b.toLocaleLowerCase('it');

/**
 * Il nome va bene? null = sì, altrimenti il motivo.
 * @param {Opzione[]} opzioni
 * @param {string} testo
 * @param {string} [escluso] valore dell'opzione che si sta rinominando
 */
export function problemaEtichetta(opzioni, testo, escluso) {
  const t = pulisci(testo);
  if (!t) return 'Scrivi un nome.';
  if ([...t].length > ETICHETTA_MAX) return `Massimo ${ETICHETTA_MAX} caratteri.`;
  if (opzioni.some((o) => o.value !== escluso && !o.archiviata && stesso(o.label, t))) return 'Esiste già.';
  return null;
}

/**
 * Aggiunge una scelta in fondo alle attive. Se ce n'è un'archiviata con lo stesso nome
 * la ripristina invece di crearne un doppione.
 * @param {Opzione[]} opzioni
 * @param {string} testo
 * @param {string} nuovoValore un uuid nuovo
 * @returns {{ opzioni: Opzione[], valore: string }}
 */
export function aggiungi(opzioni, testo, nuovoValore) {
  const problema = problemaEtichetta(opzioni, testo);
  if (problema) throw new Error(problema);
  const t = pulisci(testo);
  const archiviata = opzioni.find((o) => o.archiviata && stesso(o.label, t));
  if (archiviata) {
    const resto = opzioni.filter((o) => o !== archiviata);
    const { archiviata: _, ...ripristinata } = archiviata;
    return { opzioni: ordina([...resto.filter((o) => !o.archiviata), ripristinata, ...resto.filter((o) => o.archiviata)]), valore: archiviata.value };
  }
  const attive = opzioni.filter((o) => !o.archiviata);
  return {
    opzioni: [...attive, { value: nuovoValore, label: t }, ...opzioni.filter((o) => o.archiviata)],
    valore: nuovoValore,
  };
}

/**
 * @param {Opzione[]} opzioni
 * @param {string} valore
 * @param {string} testo
 */
export function rinomina(opzioni, valore, testo) {
  const problema = problemaEtichetta(opzioni, testo, valore);
  if (problema) throw new Error(problema);
  return opzioni.map((o) => (o.value === valore ? { ...o, label: pulisci(testo) } : o));
}

/**
 * Si può archiviare? null = sì, altrimenti il motivo.
 * @param {Opzione[]} opzioni
 * @param {string} valore
 */
export function problemaArchivia(opzioni, valore) {
  const o = opzioni.find((x) => x.value === valore);
  if (!o || o.archiviata) return 'Già archiviata.';
  if (o.fissa) return 'I Sì/No servono all\'app: puoi rinominarli ma non archiviarli.';
  if (opzioni.filter((x) => !x.archiviata).length <= 1) return 'Deve restare almeno una scelta.';
  return null;
}

/**
 * @param {Opzione[]} opzioni
 * @param {string} valore
 */
export function archivia(opzioni, valore) {
  const problema = problemaArchivia(opzioni, valore);
  if (problema) throw new Error(problema);
  return ordina(opzioni.map((o) => (o.value === valore ? { ...o, archiviata: true } : o)));
}

/**
 * Torna tra le attive, in fondo.
 * @param {Opzione[]} opzioni
 * @param {string} valore
 */
export function ripristina(opzioni, valore) {
  const o = opzioni.find((x) => x.value === valore);
  if (!o || !o.archiviata) return opzioni;
  const { archiviata: _, ...attiva } = o;
  const resto = opzioni.filter((x) => x !== o);
  return [...resto.filter((x) => !x.archiviata), attiva, ...resto.filter((x) => x.archiviata)];
}

/**
 * Sposta un'opzione attiva alla posizione `a` tra le attive (drag & drop).
 * @param {Opzione[]} opzioni
 * @param {string} valore
 * @param {number} a
 */
export function sposta(opzioni, valore, a) {
  const attive = opzioni.filter((o) => !o.archiviata);
  const da = attive.findIndex((o) => o.value === valore);
  if (da < 0) return opzioni;
  const [o] = attive.splice(da, 1);
  attive.splice(Math.max(0, Math.min(a, attive.length)), 0, o);
  return [...attive, ...opzioni.filter((x) => x.archiviata)];
}

/**
 * Le scelte di un backup unite alle attuali: niente si perde. Per un valore già presente
 * vince quello attuale (nome, posizione); quelli nuovi si aggiungono, archiviati se lo erano.
 * Una scelta del file con lo stesso nome di una che ho già (ma valore diverso: creata
 * altrove) non si duplica: `rimappa` dice quale valore usare al suo posto nelle righe.
 * `cambiati` contiene solo i campi che cambiano.
 * @param {Catalogo} attuale
 * @param {SceltePerCampo} dalFile
 * @returns {{ cambiati: Partial<Record<CampoKey, Opzione[]>>, rimappa: Partial<Record<CampoKey, Record<string, string>>> }}
 */
export function unisciBackup(attuale, dalFile) {
  const file = unisci(dalFile);
  /** @type {Partial<Record<CampoKey, Opzione[]>>} */
  const cambiati = {};
  /** @type {Partial<Record<CampoKey, Record<string, string>>>} */
  const rimappa = {};
  for (const c of CAMPI) {
    /** @type {Opzione[]} */
    const nuove = [];
    for (const o of file[c.key]) {
      if (attuale[c.key].some((x) => x.value === o.value)) continue;
      const omonima = attuale[c.key].find((x) => stesso(x.label, o.label));
      if (omonima) (rimappa[c.key] ??= {})[o.value] = omonima.value;
      else nuove.push(o);
    }
    if (nuove.length) cambiati[c.key] = ordina([...attuale[c.key], ...nuove]);
  }
  return { cambiati, rimappa };
}

/**
 * Il catalogo come va nel backup: solo i campi personalizzati.
 * @param {Catalogo} catalogo
 * @returns {SceltePerCampo}
 */
export function perBackup(catalogo) {
  const base = catalogoBase();
  /** @type {SceltePerCampo} */
  const out = {};
  for (const c of CAMPI) {
    const salvate = daSalvare(catalogo[c.key]);
    if (JSON.stringify(salvate) !== JSON.stringify(daSalvare(base[c.key]))) out[c.key] = salvate;
  }
  return out;
}
