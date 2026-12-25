import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaCoda, applicaCoda, applicaCodaA, eTransitorio } from '../src/lib/coda.js';

/** @typedef {import('../src/lib/coda.js').Operazione} Operazione */
/** @typedef {import('../src/lib/model.js').Interazione} Interazione */

/** Deposito in memoria, con la stessa semantica di quello IndexedDB. */
function depositoFinto() {
  /** @type {Map<string, Operazione>} */
  const m = new Map();
  return {
    m,
    tutte: async () => [...m.values()],
    /** @param {Operazione} op */
    metti: async (op) => { m.set(op.id, op); },
    /** @param {string} id @param {number} quando */
    togliSe: async (id, quando) => { if (m.get(id)?.quando === quando) m.delete(id); },
  };
}

const errRete = () => Object.assign(new Error('TypeError: Failed to fetch'), { code: '' });
const errVincolo = () => Object.assign(new Error('violates check constraint'), { code: '23514' });

/** Server finto: registra le chiamate; `guasto(op)` può lanciare un errore. */
function remotoFinto(guasto = (/** @type {string} */ _chiamata) => {}) {
  /** @type {string[]} */
  const chiamate = [];
  return {
    chiamate,
    /** @param {Interazione} riga */
    upsert: async (riga) => { guasto(`upsert ${riga.id}`); chiamate.push(`upsert ${riga.id} ${riga.nota ?? ''}`.trim()); },
    /** @param {import('../src/lib/coda.js').RigaScelte} r */
    upsertScelte: async (r) => { guasto(`scelte ${r.campo}`); chiamate.push(`scelte ${r.campo}`); },
    /** @param {string} id */
    elimina: async (id) => { guasto(`delete ${id}`); chiamate.push(`delete ${id}`); },
    /** @param {string} t @param {{ id: string }} r */
    upsertIn: async (t, r) => { guasto(`${t} ${r.id}`); chiamate.push(`${t} ${r.id}`); },
    /** @param {string} t @param {string} id */
    eliminaDa: async (t, id) => { chiamate.push(`delete ${t} ${id}`); },
  };
}

/** @param {string} id @param {string} creata_il @param {string | null} [nota] @returns {Interazione} */
function riga(id, creata_il = '2026-12-01T10:00:00.000Z', nota = null) {
  return {
    id, creata_il, azione: 'vibe_check', luogo: 'bar', luogo_nuovo: 'false', tempo_pre: 'subito', amici: '0',
    motivo: null, pentimento: null, vibe: 'aperta', scioltezza: '3', impressione_confermata: 'non_so',
    contatto: 'false', contatto_tipo: null, nota,
  };
}

/** Orologio finto che non avanza: verifica che `quando` cresca lo stesso. */
const fermo = () => 1000;

test('una sola operazione per id: vince l\'ultima', async () => {
  const deposito = depositoFinto();
  const coda = creaCoda({ deposito, remoto: remotoFinto(), adesso: fermo });
  await coda.accoda({ tipo: 'upsert', riga: riga('a', undefined, 'prima') });
  await coda.accoda({ tipo: 'upsert', riga: riga('a', undefined, 'dopo') });
  await coda.accoda({ tipo: 'upsert', riga: riga('b') });
  let ops = await coda.pendenti();
  assert.equal(ops.length, 2);
  assert.equal(ops[0].tipo === 'upsert' && !ops[0].tabella && ops[0].riga.nota, 'dopo');
  assert.ok(ops[0].quando > 1000, 'quando cresce anche se l\'orologio è fermo');

  await coda.accoda({ tipo: 'delete', id: 'a' });
  ops = await coda.pendenti();
  assert.deepEqual(ops.map((o) => `${o.tipo} ${o.id}`), ['upsert b', 'delete a']);
});

test('sincronizza invia in ordine e svuota la coda', async () => {
  const deposito = depositoFinto();
  const remoto = remotoFinto();
  const coda = creaCoda({ deposito, remoto });
  await coda.accoda({ tipo: 'upsert', riga: riga('a') });
  await coda.accoda({ tipo: 'upsert', riga: riga('b') });
  await coda.accoda({ tipo: 'delete', id: 'c' });
  const esito = await coda.sincronizza();
  assert.deepEqual(esito, { inviate: 3, offline: false });
  assert.deepEqual(remoto.chiamate, ['upsert a', 'upsert b', 'delete c']);
  assert.equal(deposito.m.size, 0);
});

test('senza rete si ferma, non perde niente e riprova al giro dopo', async () => {
  const deposito = depositoFinto();
  let rete = false;
  const remoto = remotoFinto(() => { if (!rete) throw errRete(); });
  const coda = creaCoda({ deposito, remoto });
  await coda.accoda({ tipo: 'upsert', riga: riga('a') });
  await coda.accoda({ tipo: 'delete', id: 'b' });

  assert.deepEqual(await coda.sincronizza(), { inviate: 0, offline: true });
  assert.equal(deposito.m.size, 2);
  assert.deepEqual(remoto.chiamate, []);

  rete = true;
  assert.deepEqual(await coda.sincronizza(), { inviate: 2, offline: false });
  assert.equal(deposito.m.size, 0);
});

test('rete che cade a metà: le operazioni già inviate escono, le altre restano', async () => {
  const deposito = depositoFinto();
  const remoto = remotoFinto((c) => { if (c === 'upsert b') throw errRete(); });
  const coda = creaCoda({ deposito, remoto });
  await coda.accoda({ tipo: 'upsert', riga: riga('a') });
  await coda.accoda({ tipo: 'upsert', riga: riga('b') });
  await coda.accoda({ tipo: 'upsert', riga: riga('c') });
  assert.deepEqual(await coda.sincronizza(), { inviate: 1, offline: true });
  assert.deepEqual([...deposito.m.keys()].sort(), ['b', 'c']);
});

test('riga rifiutata dal server: resta in coda segnalata, le altre passano', async () => {
  const deposito = depositoFinto();
  let rifiuta = true;
  const remoto = remotoFinto((c) => { if (rifiuta && c === 'upsert a') throw errVincolo(); });
  const coda = creaCoda({ deposito, remoto });
  /** @type {import('../src/lib/coda.js').StatoCoda[]} */
  const stati = [];
  coda.ascolta((s) => stati.push(s));
  await coda.accoda({ tipo: 'upsert', riga: riga('a') });
  await coda.accoda({ tipo: 'upsert', riga: riga('b') });

  assert.deepEqual(await coda.sincronizza(), { inviate: 1, offline: false });
  assert.deepEqual([...deposito.m.keys()], ['a']);
  const ultimo = stati.at(-1);
  assert.equal(ultimo?.pendenti, 1);
  assert.equal(ultimo?.inCorso, false);
  assert.equal(ultimo?.errori.get('a'), 'violates check constraint');

  // La correggi (nuova versione): l'errore sparisce e al giro dopo passa
  rifiuta = false;
  await coda.accoda({ tipo: 'upsert', riga: riga('a', undefined, 'corretta') });
  assert.equal(stati.at(-1)?.errori.size, 0);
  await coda.sincronizza();
  assert.equal(deposito.m.size, 0);
});

test('modifica fatta mentre la versione precedente è in viaggio: non va persa', async () => {
  const deposito = depositoFinto();
  /** @type {(() => void) | null} */
  let sblocca = null;
  const chiamate = /** @type {string[]} */ ([]);
  const remoto = {
    /** @param {Interazione} r */
    upsert: async (r) => {
      chiamate.push(r.nota ?? '');
      if (r.nota === 'v1') await new Promise((ok) => { sblocca = () => ok(undefined); });
    },
    upsertScelte: async () => {},
    elimina: async () => {},
    upsertIn: async () => {},
    eliminaDa: async () => {},
  };
  const coda = creaCoda({ deposito, remoto });
  await coda.accoda({ tipo: 'upsert', riga: riga('a', undefined, 'v1') });
  const inViaggio = coda.sincronizza();
  await new Promise((ok) => setImmediate(ok)); // v1 è partita
  await coda.accoda({ tipo: 'upsert', riga: riga('a', undefined, 'v2') });
  const secondo = coda.sincronizza(); // si accoda al giro in corso, non ne parte un altro
  assert.equal(secondo, inViaggio);
  /** @type {() => void} */ (/** @type {unknown} */ (sblocca))();
  await inViaggio;
  assert.deepEqual(chiamate, ['v1', 'v2']);
  assert.equal(deposito.m.size, 0);
});

test('due sincronizza insieme non mandano la stessa operazione due volte', async () => {
  const deposito = depositoFinto();
  const remoto = remotoFinto();
  const coda = creaCoda({ deposito, remoto });
  await coda.accoda({ tipo: 'upsert', riga: riga('a') });
  await Promise.all([coda.sincronizza(), coda.sincronizza(), coda.sincronizza()]);
  assert.deepEqual(remoto.chiamate, ['upsert a']);
});

test('ascolta: conteggio e ids aggiornati, e si può smettere', async () => {
  const deposito = depositoFinto();
  const coda = creaCoda({ deposito, remoto: remotoFinto() });
  /** @type {number[]} */
  const conteggi = [];
  const smetti = coda.ascolta((s) => conteggi.push(s.pendenti));
  await coda.accoda({ tipo: 'upsert', riga: riga('a') });
  await coda.accoda({ tipo: 'upsert', riga: riga('b') });
  await coda.sincronizza();
  assert.equal(conteggi.at(-1), 0);
  assert.ok(conteggi.includes(2));
  smetti();
  const prima = conteggi.length;
  await coda.accoda({ tipo: 'upsert', riga: riga('c') });
  assert.equal(conteggi.length, prima);
});

test('applicaCoda: sovrappone modifiche ed eliminazioni, ordina dalla più recente', () => {
  const server = [
    riga('a', '2026-12-01T10:00:00+00:00', 'server'),
    riga('b', '2026-12-02T10:00:00+00:00'),
  ];
  /** @type {Operazione[]} */
  const ops = [
    { id: 'a', tipo: 'upsert', riga: riga('a', '2026-12-01T10:00:00.000Z', 'locale'), quando: 1 },
    { id: 'b', tipo: 'delete', quando: 2 },
    { id: 'c', tipo: 'upsert', riga: riga('c', '2026-12-01T10:00:00.500Z'), quando: 3 },
  ];
  const viste = applicaCoda(server, ops);
  assert.deepEqual(viste.map((r) => `${r.id} ${r.nota ?? ''}`.trim()), ['c', 'a locale']);
  assert.deepEqual(applicaCoda(server, []).map((r) => r.id), ['b', 'a']);
});

test('scelte: vanno alla loro tabella, nell\'ordine, e non compaiono tra le interazioni', async () => {
  const deposito = depositoFinto();
  const remoto = remotoFinto();
  const coda = creaCoda({ deposito, remoto });
  const scelte = { id: 'scelte:luogo', campo: /** @type {const} */ ('luogo'), opzioni: [{ valore: 'bar', etichetta: 'Pub', archiviata: false }] };
  await coda.accoda({ tipo: 'upsert', tabella: 'scelte', riga: scelte });
  await coda.accoda({ tipo: 'upsert', riga: riga('a') });
  assert.deepEqual(applicaCoda([], await coda.pendenti()).map((r) => r.id), ['a']);
  await coda.sincronizza();
  assert.deepEqual(remoto.chiamate, ['scelte luogo', 'upsert a']);
});

test('conversazioni: stesso id dell\'interazione, ma in coda non si sostituiscono', async () => {
  const remoto = remotoFinto();
  const coda = creaCoda({ deposito: depositoFinto(), remoto });
  const conv = { id: 'a', stato: /** @type {const} */ ('attiva'), note: 'x', voci: [] };
  await coda.accoda({ tipo: 'upsert', riga: riga('a') });
  await coda.accoda({ tipo: 'upsert', tabella: 'conversazioni', riga: conv });
  await coda.accoda({ tipo: 'delete', tabella: 'richieste', rigaId: 'a' });
  const ops = await coda.pendenti();
  assert.equal(ops.length, 3);
  assert.deepEqual(applicaCoda([], ops).map((r) => r.id), ['a'], 'la delete di una CR non tocca le interazioni');
  assert.deepEqual(applicaCodaA('conversazioni', [{ ...conv, note: 'vecchia' }], ops), [conv]);
  assert.deepEqual(applicaCodaA('richieste', [{ id: 'a', creata_il: '2026-12-01T10:00:00Z', testo: 't', fatta: false }], ops), []);
  await coda.sincronizza();
  assert.deepEqual(remoto.chiamate, ['upsert a', 'conversazioni a', 'delete richieste a']);
});

test('tabella mancante sul server: le interazioni partono lo stesso', async () => {
  const deposito = depositoFinto();
  const remoto = remotoFinto((c) => { if (c.startsWith('conversazioni')) throw Object.assign(new Error('no table'), { code: 'PGRST205' }); });
  const coda = creaCoda({ deposito, remoto });
  await coda.accoda({ tipo: 'upsert', tabella: 'conversazioni', riga: { id: 'a', stato: 'attesa', note: '', voci: [] } });
  await coda.accoda({ tipo: 'upsert', riga: riga('b') });
  assert.deepEqual(await coda.sincronizza(), { inviate: 1, offline: false });
  assert.deepEqual([...deposito.m.keys()], ['conversazioni:a']);
});

test('eTransitorio: rete e sessione si riprovano, dati rifiutati no', () => {
  assert.equal(eTransitorio(errRete()), true);
  assert.equal(eTransitorio(new Error('timeout')), true);
  assert.equal(eTransitorio({ code: 'PGRST301' }), true); // token scaduto
  assert.equal(eTransitorio({ code: '23514' }), false); // check violato
  assert.equal(eTransitorio({ code: '22P02' }), false); // valore non valido
  assert.equal(eTransitorio({ code: '42501' }), false); // permessi
});

test('descriviStato: offline, in invio, da riprovare, rifiutate', async () => {
  const { descriviStato } = await import('../src/lib/coda.js');
  const base = { pendenti: 0, ids: new Set(), errori: new Map(), inCorso: false, offline: false };
  assert.equal(descriviStato(base), null);
  assert.equal(descriviStato({ ...base, offline: true })?.testo, "Offline · dati dell'ultima sincronizzazione");
  assert.equal(descriviStato({ ...base, pendenti: 1, offline: true })?.testo, 'Offline · 1 modifica da inviare');
  assert.equal(descriviStato({ ...base, pendenti: 3, inCorso: true })?.testo, 'Invio di 3 modifiche…');
  assert.equal(descriviStato({ ...base, pendenti: 2 })?.testo, '2 modifiche da inviare · tocca per riprovare');
  const rifiutata = descriviStato({ ...base, pendenti: 2, errori: new Map([['a', 'violates check constraint']]) });
  assert.deepEqual(rifiutata, { testo: '1 modifica rifiutata dal server: violates check constraint', errore: true });
});
