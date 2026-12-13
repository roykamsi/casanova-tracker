// Definizione unica di campi, opzioni ed etichette, e regole del modulo.
// Le regole rispecchiano i vincoli di supabase/schema.sql: se cambi uno, cambia l'altro.
// Logica pura (niente DOM, niente rete): testata in tests/model.test.js.

/** @typedef {'nessuna' | 'vibe_check' | 'dichiarato'} Azione */
/** @typedef {string | number | boolean | null} Valore */
/** @typedef {{ value: Valore, label: string }} Opzione */
/**
 * @typedef {'luogo' | 'luogo_nuovo' | 'tempo_pre' | 'amici'
 *   | 'motivo' | 'pentimento' | 'vibe' | 'scioltezza' | 'impressione_confermata'} CampoKey
 */
/**
 * @typedef {object} Campo
 * @property {CampoKey} key
 * @property {string} label
 * @property {'tutte' | 'nessuna' | 'parlato'} per  per quali azioni compare
 * @property {Opzione[]} options
 */
/**
 * Valori scelti nel modulo. `undefined` = non ancora scelto;
 * `null` è una risposta valida solo per "Impressione confermata?" (= Non so).
 * @typedef {Partial<Record<CampoKey, Valore>>} Valori
 */
/**
 * Una riga della tabella `interazioni` (user_id escluso: lo mette il database).
 * @typedef {object} Interazione
 * @property {string} id
 * @property {string} creata_il  ISO 8601
 * @property {Azione} azione
 * @property {string} luogo
 * @property {boolean} luogo_nuovo
 * @property {string} tempo_pre
 * @property {number} amici
 * @property {string | null} motivo
 * @property {boolean | null} pentimento
 * @property {string | null} vibe
 * @property {number | null} scioltezza
 * @property {boolean | null} impressione_confermata
 * @property {string | null} nota
 */

export const NOTA_MAX = 280;

/** @type {{ value: Azione, label: string }[]} */
export const AZIONI = [
  { value: 'nessuna', label: 'Non parlato' },
  { value: 'vibe_check', label: 'Vibe check' },
  { value: 'dichiarato', label: 'Dichiarato' },
];

/** @type {Opzione[]} */
const SI_NO = [
  { value: true, label: 'Sì' },
  { value: false, label: 'No' },
];

/** In ordine di compilazione. */
/** @type {Campo[]} */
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
  { key: 'luogo_nuovo', label: 'Luogo nuovo?', per: 'tutte', options: SI_NO },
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
      { value: 0, label: 'Da solo' },
      { value: 1, label: '1' },
      { value: 2, label: '2' },
      { value: 3, label: '3' },
      { value: 4, label: '4' },
      { value: 5, label: '5' },
      { value: 6, label: '6+' },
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
  { key: 'pentimento', label: 'Mi pento?', per: 'nessuna', options: SI_NO },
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
    options: [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) })),
  },
  {
    key: 'impressione_confermata', label: 'Impressione confermata?', per: 'parlato',
    options: [...SI_NO, { value: null, label: 'Non so' }],
  },
];

/** @param {CampoKey} key */
export function campo(key) {
  const c = CAMPI.find((c) => c.key === key);
  if (!c) throw new Error(`Campo sconosciuto: ${key}`);
  return c;
}

/**
 * @param {Campo} c
 * @param {Azione} azione
 */
export function pertinente(c, azione) {
  if (c.per === 'tutte') return true;
  return (c.per === 'nessuna') === (azione === 'nessuna');
}

/** @param {Azione} azione  Campi a scelta che compaiono per questa azione, in ordine. */
export function campiPer(azione) {
  return CAMPI.filter((c) => pertinente(c, azione));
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
  const lista = campiPer(azione);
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
 * Cambiando tab si tengono solo i valori pertinenti alla nuova azione.
 * @param {Valori} valori
 * @param {Azione} azione
 * @returns {Valori}
 */
export function cambiaAzione(valori, azione) {
  /** @type {Valori} */
  const out = {};
  for (const c of campiPer(azione)) {
    if (valori[c.key] !== undefined) out[c.key] = valori[c.key];
  }
  return out;
}

/**
 * Etichetta da mostrare per un valore ('' se non scelto).
 * @param {CampoKey} key
 * @param {Valore | undefined} value
 */
export function etichetta(key, value) {
  if (value === undefined) return '';
  return campo(key).options.find((o) => o.value === value)?.label ?? String(value);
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
    riga[c.key] = pertinente(c, azione) ? (valori[c.key] ?? null) : null;
  }
  const testo = nota.trim();
  riga.nota = testo === '' ? null : testo;
  return /** @type {Interazione} */ (riga);
}

/**
 * Da una riga salvata al modulo (per la modifica).
 * @param {Interazione} riga
 */
export function daRiga(riga) {
  /** @type {Valori} */
  const valori = {};
  for (const c of campiPer(riga.azione)) valori[c.key] = riga[c.key];
  return { id: riga.id, creata_il: riga.creata_il, azione: riga.azione, valori, nota: riga.nota ?? '' };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Controlla una riga come farebbe il database. Restituisce gli errori in italiano
 * (array vuoto = valida). Usata prima di salvare e per l'import JSON.
 * @param {any} r
 * @returns {string[]}
 */
export function validaRiga(r) {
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
    if (!pertinente(c, azione)) {
      if (v !== null && v !== undefined) errori.push(`${c.label}: deve essere vuoto per "${etichettaAzione(azione)}"`);
      continue;
    }
    const ammessi = c.options.map((o) => o.value);
    if (v === undefined || (v === null && !ammessi.includes(null))) {
      errori.push(`${c.label}: obbligatorio`);
    } else if (!ammessi.includes(v)) {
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
