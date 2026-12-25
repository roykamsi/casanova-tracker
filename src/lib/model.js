// Definizione unica di campi, opzioni predefinite ed etichette, e regole del modulo.
// Le regole rispecchiano i vincoli di supabase/schema.sql: se cambi uno, cambia l'altro.
// Logica pura (niente DOM, niente rete): testata in tests/model.test.js.
//
// Tutti i valori dei campi a scelta sono testo: i Sì/No sono 'true'/'false', i numeri '0'…'6'.
// Le scelte aggiunte dall'utente hanno come valore un uuid; l'elenco di ogni campo
// (ordine, nomi, archiviate) è il "catalogo": vedi src/lib/scelte.js.

/** @typedef {'nessuna' | 'vibe_check' | 'dichiarato'} Azione */
/** @typedef {string | null} Valore */
/**
 * @typedef {object} Opzione
 * @property {string} value  quello che finisce nel database
 * @property {string} label
 * @property {boolean} [archiviata]  non si sceglie più, ma resta nelle interazioni vecchie
 * @property {boolean} [fissa]  serve alla logica dell'app (i Sì/No): si rinomina, non si archivia
 */
/**
 * @typedef {'luogo' | 'luogo_nuovo' | 'tempo_pre' | 'amici'
 *   | 'motivo' | 'pentimento' | 'vibe' | 'scioltezza' | 'impressione_confermata'
 *   | 'contatto' | 'contatto_tipo'} CampoKey
 */
/**
 * Valori scelti nel modulo. `undefined` = non ancora scelto.
 * @typedef {Partial<Record<CampoKey, string>>} Valori
 */
/**
 * @typedef {object} Campo
 * @property {CampoKey} key
 * @property {string} label
 * @property {'tutte' | 'nessuna' | 'parlato'} per  per quali azioni compare
 * @property {(valori: Partial<Record<CampoKey, Valore | undefined>>) => boolean} [se]  compare solo se…
 * @property {boolean} [puoMancare]  vuoto ammesso nel database (interazioni salvate prima del campo)
 * @property {Opzione[]} options  le predefinite, prima di ogni personalizzazione
 */
/** Per ogni campo, tutte le sue opzioni (archiviate comprese) nell'ordine scelto. */
/** @typedef {Record<CampoKey, Opzione[]>} Catalogo */
/**
 * Una riga della tabella `interazioni` (user_id escluso: lo mette il database).
 * @typedef {object} Interazione
 * @property {string} id
 * @property {string} creata_il  ISO 8601
 * @property {Azione} azione
 * @property {string} luogo
 * @property {string} luogo_nuovo
 * @property {string} tempo_pre
 * @property {string} amici
 * @property {string | null} motivo
 * @property {string | null} pentimento
 * @property {string | null} vibe
 * @property {string | null} scioltezza
 * @property {string | null} impressione_confermata
 * @property {string | null} contatto  null = non registrato (interazioni salvate prima del campo)
 * @property {string | null} contatto_tipo  solo il canale (Instagram, Telefono…), mai il contatto
 * @property {string | null} nota
 */

export const NOTA_MAX = 280;
/** Lunghezza massima del nome di una scelta. */
export const ETICHETTA_MAX = 30;

/** @type {{ value: Azione, label: string }[]} */
export const AZIONI = [
  { value: 'nessuna', label: 'Non parlato' },
  { value: 'vibe_check', label: 'Vibe check' },
  { value: 'dichiarato', label: 'Dichiarato' },
];

/** @returns {Opzione[]} */
const siNo = () => [
  { value: 'true', label: 'Sì', fissa: true },
  { value: 'false', label: 'No', fissa: true },
];

/** In ordine di compilazione. */
/** @type {readonly Campo[]} */
export const CAMPI = [
  {
    key: 'luogo', label: 'Luogo', per: 'tutte',
    options: [
      { value: 'palestra', label: 'Palestra' },
      { value: 'cassa', label: 'Cassa' },
      { value: 'bar', label: 'Bar' },
      { value: 'centro', label: 'Centro' },
      { value: 'fiera', label: 'Fiera' },
      { value: 'altro', label: 'Altro' },
    ],
  },
  { key: 'luogo_nuovo', label: 'Luogo nuovo?', per: 'tutte', options: siNo() },
  {
    key: 'tempo_pre', label: 'Tempo pre-approccio', per: 'tutte',
    options: [
      { value: 'subito', label: 'Subito' },
      { value: 'sotto_30s', label: '< 30 s' },
      { value: 'da_30s_a_2min', label: '30 s – 2 min' },
      { value: 'oltre_2min', label: '> 2 min' },
    ],
  },
  {
    key: 'amici', label: 'Con amici', per: 'tutte',
    options: [
      { value: '0', label: 'Da solo' },
      ...['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: n })),
      { value: '6', label: '6+' },
    ],
  },
  {
    key: 'motivo', label: 'Motivo', per: 'nessuna',
    options: [
      { value: 'preferenza', label: 'Preferenza' },
      { value: 'contesto', label: 'Contesto' },
      { value: 'previsione', label: 'Previsione' },
    ],
  },
  { key: 'pentimento', label: 'Mi pento?', per: 'nessuna', options: siNo() },
  {
    key: 'vibe', label: 'Vibe', per: 'parlato',
    options: [
      { value: 'aperta', label: 'Aperta' },
      { value: 'neutra', label: 'Neutra' },
      { value: 'chiusa', label: 'Chiusa' },
    ],
  },
  {
    key: 'scioltezza', label: 'Scioltezza', per: 'parlato',
    options: ['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: n })),
  },
  {
    key: 'impressione_confermata', label: 'Impressione confermata?', per: 'parlato',
    options: [...siNo(), { value: 'non_so', label: 'Non so' }],
  },
  { key: 'contatto', label: 'Contatto ottenuto?', per: 'parlato', puoMancare: true, options: siNo() },
  {
    key: 'contatto_tipo', label: 'Contatto via', per: 'parlato', se: (v) => v.contatto === 'true',
    options: [
      { value: 'instagram', label: 'Instagram' },
      { value: 'telefono', label: 'Telefono' },
    ],
  },
];

/** Il catalogo senza personalizzazioni (copia: si può modificare). */
/** @returns {Catalogo} */
export function catalogoBase() {
  return /** @type {Catalogo} */ (Object.fromEntries(CAMPI.map((c) => [c.key, c.options.map((o) => ({ ...o }))])));
}

const BASE = catalogoBase();

/**
 * Le opzioni che si possono scegliere ora (non archiviate), nell'ordine del catalogo.
 * @param {Catalogo} catalogo
 * @param {CampoKey} key
 */
export function attive(catalogo, key) {
  return catalogo[key].filter((o) => !o.archiviata);
}

/** @param {CampoKey} key */
export function campo(key) {
  const c = CAMPI.find((c) => c.key === key);
  if (!c) throw new Error(`Campo sconosciuto: ${key}`);
  return c;
}

/**
 * Il campo compare per questa azione (e, se dipende da un'altra risposta, per questi valori)?
 * @param {Campo} c
 * @param {Azione} azione
 * @param {Partial<Record<CampoKey, Valore | undefined>>} [valori]
 */
export function pertinente(c, azione, valori = {}) {
  if (c.per !== 'tutte' && (c.per === 'nessuna') !== (azione === 'nessuna')) return false;
  return c.se ? c.se(valori) : true;
}

/**
 * Campi a scelta che compaiono per questa azione e questi valori, in ordine.
 * @param {Azione} azione
 * @param {Partial<Record<CampoKey, Valore | undefined>>} [valori]
 */
export function campiPer(azione, valori = {}) {
  return CAMPI.filter((c) => pertinente(c, azione, valori));
}

/**
 * Il prossimo campo ancora da scegliere, cercando dopo `dopo` e ricominciando
 * dall'inizio se serve. null = tutto compilato.
 * @param {Azione} azione
 * @param {Valori} valori
 * @param {CampoKey | null} [dopo]
 * @returns {CampoKey | null}
 */
export function prossimoVuoto(azione, valori, dopo = null) {
  const lista = campiPer(azione, valori);
  // `dopo` può essere sparito dalla lista (es. "Contatto via" dopo aver risposto No): si riparte da capo
  const start = dopo ? lista.findIndex((c) => c.key === dopo) + 1 : 0;
  for (let i = 0; i < lista.length; i++) {
    const c = lista[(start + i) % lista.length];
    if (valori[c.key] === undefined) return c.key;
  }
  return null;
}

/**
 * @param {Azione} azione
 * @param {Valori} valori
 */
export function completo(azione, valori) {
  return prossimoVuoto(azione, valori) === null;
}

/**
 * Tiene solo i valori pertinenti (cambiando tab, o cambiando una risposta da cui dipende un campo).
 * @param {Valori} valori
 * @param {Azione} azione
 * @returns {Valori}
 */
export function cambiaAzione(valori, azione) {
  /** @type {Valori} */
  const out = {};
  for (const c of campiPer(azione, valori)) {
    if (valori[c.key] !== undefined) out[c.key] = valori[c.key];
  }
  return out;
}

/**
 * Etichetta da mostrare per un valore ('' se non scelto). Cerca anche tra le archiviate.
 * @param {CampoKey} key
 * @param {Valore | undefined} value
 * @param {Catalogo} [catalogo]
 */
export function etichetta(key, value, catalogo = BASE) {
  if (value === undefined) return '';
  if (value === null) return key === 'contatto' ? 'Non registrato' : '';
  return catalogo[key].find((o) => o.value === value)?.label
    ?? BASE[key].find((o) => o.value === value)?.label
    ?? 'Scelta sconosciuta';
}

/**
 * Dal modulo alla riga da salvare. I campi non pertinenti diventano null.
 * @param {{ id: string, creata_il: string, azione: Azione, valori: Valori, nota: string }} modulo
 * @returns {Interazione}
 */
export function costruisciRiga({ id, creata_il, azione, valori, nota }) {
  /** @type {Record<string, unknown>} */
  const riga = { id, creata_il, azione };
  for (const c of CAMPI) {
    riga[c.key] = pertinente(c, azione, valori) ? (valori[c.key] ?? null) : null;
  }
  const testo = nota.trim();
  riga.nota = testo === '' ? null : testo;
  return /** @type {Interazione} */ (riga);
}

/**
 * Da una riga salvata al modulo (per la modifica). Un campo vuoto (es. contatto
 * "non registrato") resta da compilare.
 * @param {Interazione} riga
 */
export function daRiga(riga) {
  /** @type {Valori} */
  const valori = {};
  for (const c of campiPer(riga.azione, riga)) {
    const v = riga[c.key];
    if (v !== null) valori[c.key] = v;
  }
  return { id: riga.id, creata_il: riga.creata_il, azione: riga.azione, valori, nota: riga.nota ?? '' };
}

/**
 * Riga arrivata da fuori (server, copia locale, backup) nella forma attuale:
 * valori a scelta come testo (true → 'true', 3 → '3'), "non so" vecchio (null) → 'non_so',
 * campi nuovi mancanti → null. Non controlla niente: per quello c'è validaRiga.
 * @template {Record<string, any>} T
 * @param {T} r
 * @returns {T}
 */
export function aggiornaRiga(r) {
  if (r === null || typeof r !== 'object') return r;
  /** @type {Record<string, any>} */
  const out = { ...r };
  for (const c of CAMPI) {
    const v = r[c.key];
    out[c.key] = v === null || v === undefined ? null : typeof v === 'object' ? v : String(v);
  }
  if (r.azione !== 'nessuna' && out.impressione_confermata === null && 'vibe' in r) {
    out.impressione_confermata = 'non_so';
  }
  return /** @type {T} */ (out);
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Controlla una riga come farebbe il database, più: ogni valore deve essere una scelta
 * del catalogo (anche archiviata). Restituisce gli errori in italiano (array vuoto = valida).
 * Usata prima di salvare e per l'import JSON.
 * @param {any} r
 * @param {Catalogo} [catalogo]
 * @returns {string[]}
 */
export function validaRiga(r, catalogo = BASE) {
  if (r === null || typeof r !== 'object') return ['non è un oggetto'];
  /** @type {string[]} */
  const errori = [];
  if (typeof r.id !== 'string' || !UUID.test(r.id)) errori.push('id non valido');
  if (typeof r.creata_il !== 'string' || Number.isNaN(Date.parse(r.creata_il))) {
    errori.push('data non valida');
  }
  const azione = AZIONI.find((a) => a.value === r.azione)?.value;
  if (!azione) return [...errori, 'azione non valida'];

  for (const c of CAMPI) {
    const v = r[c.key];
    if (!pertinente(c, azione, r)) {
      if (v !== null && v !== undefined) errori.push(`${c.label}: deve essere vuoto qui`);
      continue;
    }
    if (v === null || v === undefined) {
      if (!c.puoMancare) errori.push(`${c.label}: obbligatorio`);
    } else if (typeof v !== 'string' || !catalogo[c.key].some((o) => o.value === v)) {
      errori.push(`${c.label}: valore non ammesso (${JSON.stringify(v)})`);
    }
  }
  if (r.nota !== null && r.nota !== undefined) {
    if (typeof r.nota !== 'string') errori.push('nota non valida');
    else if (lunghezza(r.nota) > NOTA_MAX) errori.push(`nota oltre ${NOTA_MAX} caratteri`);
  }
  return errori;
}

/**
 * Lunghezza contata come Postgres (un'emoji = 1 carattere).
 * @param {string} testo
 */
export function lunghezza(testo) {
  return [...testo].length;
}

/** @param {Azione} azione */
export function etichettaAzione(azione) {
  return AZIONI.find((a) => a.value === azione)?.label ?? azione;
}
