import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaBackup, leggiBackup, confronta, nomeFile, FORMATO } from '../src/lib/backup.js';

/** @typedef {import('../src/lib/model.js').Interazione} Interazione */

/** @param {Partial<Interazione>} [extra] @returns {Interazione} */
function vibe(extra = {}) {
  return {
    id: 'aaaaaaaa-0000-4000-8000-000000000001', creata_il: '2026-12-12T18:30:00+00:00',
    azione: 'vibe_check', luogo: 'bar', luogo_nuovo: false, tempo_pre: 'subito', amici: 0,
    motivo: null, pentimento: null, vibe: 'aperta', scioltezza: 4, impressione_confermata: null, nota: null,
    ...extra,
  };
}
/** @param {Partial<Interazione>} [extra] @returns {Interazione} */
function nonParlato(extra = {}) {
  return {
    id: 'aaaaaaaa-0000-4000-8000-000000000002', creata_il: '2026-12-11T09:00:00.000Z',
    azione: 'nessuna', luogo: 'palestra', luogo_nuovo: true, tempo_pre: 'oltre_2min', amici: 6,
    motivo: 'contesto', pentimento: true, vibe: null, scioltezza: null, impressione_confermata: null, nota: 'ok',
    ...extra,
  };
}

test('andata e ritorno: quello che esporti lo reimporti identico', () => {
  const b = creaBackup([vibe(), nonParlato()], new Date('2026-12-13T10:00:00Z'));
  assert.equal(b.formato, FORMATO);
  assert.equal(b.esportato_il, '2026-12-13T10:00:00.000Z');
  assert.deepEqual(b.interazioni.map((r) => r.azione), ['nessuna', 'vibe_check'], 'dalla più vecchia');
  const letto = leggiBackup(JSON.stringify(b));
  assert.ok(letto.ok);
  assert.deepEqual(letto.righe, b.interazioni);
  assert.equal(letto.righe[1].creata_il, '2026-12-12T18:30:00.000Z', 'date in ISO');
});

test('accetta anche una semplice lista; toglie colonne estranee e riempie i campi assenti', () => {
  const { motivo, pentimento, ...senzaCampiVuoti } = vibe();
  const letto = leggiBackup(JSON.stringify([{ ...senzaCampiVuoti, user_id: 'x', nota: '' }]));
  assert.ok(letto.ok);
  assert.equal('user_id' in letto.righe[0], false);
  assert.equal(letto.righe[0].motivo, null);
  assert.equal(letto.righe[0].nota, null);
});

test('rifiuta file non validi con un messaggio chiaro', () => {
  /** @param {string} t */
  const errori = (t) => { const r = leggiBackup(t); return r.ok ? [] : r.errori; };
  assert.deepEqual(errori('{ rotto'), ['Il file non è un JSON valido.']);
  assert.deepEqual(errori('{"formato":"altro"}'), ['Non è un backup di 100 vibe check.']);
  assert.match(errori(JSON.stringify({ formato: FORMATO, versione: 99, interazioni: [] }))[0], /più recente/);
  assert.deepEqual(errori('{"formato":"100-vibe-check","versione":1}'), ['Nel file non c\'è una lista di interazioni.']);
});

test('una riga sbagliata fa rifiutare tutto, indicando quale', () => {
  const r = leggiBackup(JSON.stringify([vibe(), nonParlato({ vibe: 'aperta' }), vibe({ id: 'non-uuid' })]));
  assert.equal(r.ok, false);
  assert.ok(!r.ok && r.errori.length === 2);
  assert.ok(!r.ok && r.errori[0].startsWith('Interazione 2: Vibe'));
  assert.ok(!r.ok && r.errori[1].startsWith('Interazione 3: id non valido'));
});

test('id ripetuto nel file e troppi errori riassunti', () => {
  const doppio = leggiBackup(JSON.stringify([vibe(), vibe()]));
  assert.ok(!doppio.ok && doppio.errori[0] === 'Interazione 2: id ripetuto nel file');
  const tanti = leggiBackup(JSON.stringify(Array.from({ length: 8 }, () => ({}))));
  assert.ok(!tanti.ok && tanti.errori.length === 6 && tanti.errori[5] === '… e altri 3 problemi');
});

test('confronta: nuove, sostituite, identiche (stessa data scritta in modo diverso conta come uguale)', () => {
  const attuali = [vibe({ creata_il: '2026-12-12T18:30:00.000Z' }), nonParlato()];
  const dalFile = [vibe(), nonParlato({ pentimento: false }), vibe({ id: 'aaaaaaaa-0000-4000-8000-000000000009' })];
  const c = confronta(dalFile, attuali);
  assert.equal(c.identiche, 1);
  assert.deepEqual(c.sostituite.map((r) => r.id.slice(-1)), ['2']);
  assert.deepEqual(c.nuove.map((r) => r.id.slice(-1)), ['9']);
});

test('nomeFile usa la data locale', () => {
  assert.equal(nomeFile(new Date(2026, 0, 5, 23, 59)), 'vibe-check-2026-01-05.json');
});
