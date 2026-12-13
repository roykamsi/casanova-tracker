import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  campiPer, prossimoVuoto, completo, cambiaAzione, costruisciRiga, daRiga, validaRiga, etichetta,
} from '../src/lib/model.js';

const ID = '3f2b8c1e-5a4d-4e6f-9a1b-2c3d4e5f6a7b';
const COMUNI = { luogo: 'bar', luogo_nuovo: false, tempo_pre: 'subito', amici: 0 };

test('campi per azione: comuni + specifici, in ordine', () => {
  assert.deepEqual(campiPer('nessuna').map((c) => c.key),
    ['luogo', 'luogo_nuovo', 'tempo_pre', 'amici', 'motivo', 'pentimento']);
  assert.deepEqual(campiPer('dichiarato').map((c) => c.key),
    ['luogo', 'luogo_nuovo', 'tempo_pre', 'amici', 'vibe', 'scioltezza', 'impressione_confermata']);
});

test('prossimo vuoto: parte da Luogo, poi va avanti e ricomincia da capo', () => {
  assert.equal(prossimoVuoto('vibe_check', {}), 'luogo');
  assert.equal(prossimoVuoto('vibe_check', { luogo: 'bar' }, 'luogo'), 'luogo_nuovo');
  // Riapro Luogo con tutto compilato tranne Vibe: dopo la scelta va a Vibe
  assert.equal(prossimoVuoto('vibe_check', { ...COMUNI, scioltezza: 3, impressione_confermata: true }, 'luogo'), 'vibe');
  // Dopo l'ultimo campo ricomincia dall'inizio
  assert.equal(prossimoVuoto('vibe_check', { ...COMUNI, luogo: undefined, vibe: 'aperta', scioltezza: 2 }, 'scioltezza'),
    'impressione_confermata');
});

test('"Non so" (null) conta come risposta, undefined no', () => {
  const base = { ...COMUNI, vibe: 'aperta', scioltezza: 3 };
  assert.equal(completo('vibe_check', base), false);
  assert.equal(completo('vibe_check', { ...base, impressione_confermata: null }), true);
});

test('cambio tab: tiene i campi comuni e quelli pertinenti, azzera gli altri', () => {
  const valori = { ...COMUNI, vibe: 'aperta', scioltezza: 4, impressione_confermata: true };
  assert.deepEqual(cambiaAzione(valori, 'dichiarato'), valori);
  assert.deepEqual(cambiaAzione(valori, 'nessuna'), COMUNI);
});

test('costruisciRiga: non pertinenti a null, nota vuota a null', () => {
  const riga = costruisciRiga({
    id: ID, creata_il: '2026-12-12T17:30:00.000Z', azione: 'nessuna',
    valori: { ...COMUNI, motivo: 'contesto', pentimento: true, vibe: 'aperta' }, nota: '   ',
  });
  assert.equal(riga.vibe, null);
  assert.equal(riga.scioltezza, null);
  assert.equal(riga.impressione_confermata, null);
  assert.equal(riga.nota, null);
  assert.deepEqual(validaRiga(riga), []);
});

test('daRiga → costruisciRiga restituisce la stessa riga', () => {
  const riga = {
    id: ID, creata_il: '2026-12-12T17:30:00.000Z', azione: /** @type {const} */ ('vibe_check'),
    ...COMUNI, motivo: null, pentimento: null, vibe: 'neutra', scioltezza: 2, impressione_confermata: null, nota: 'ok',
  };
  assert.deepEqual(costruisciRiga(daRiga(riga)), riga);
});

test('validaRiga rispecchia i vincoli del database', () => {
  const ok = {
    id: ID, creata_il: '2026-12-12T17:30:00Z', azione: 'vibe_check', ...COMUNI,
    motivo: null, pentimento: null, vibe: 'aperta', scioltezza: 4, impressione_confermata: true, nota: null,
  };
  assert.deepEqual(validaRiga(ok), []);
  assert.ok(validaRiga({ ...ok, scioltezza: null }).length, 'scioltezza obbligatoria');
  assert.ok(validaRiga({ ...ok, scioltezza: 6 }).length, 'scioltezza 1-5');
  assert.ok(validaRiga({ ...ok, motivo: 'contesto' }).length, 'motivo vietato se ho parlato');
  assert.ok(validaRiga({ ...ok, luogo: 'spiaggia' }).length, 'luogo ammesso');
  assert.ok(validaRiga({ ...ok, amici: '2' }).length, 'amici è un numero');
  assert.ok(validaRiga({ ...ok, id: 'abc' }).length, 'id uuid');
  assert.ok(validaRiga({ ...ok, nota: 'x'.repeat(281) }).length, 'nota max 280');
  assert.deepEqual(validaRiga({ ...ok, nota: '😀'.repeat(280) }), [], 'emoji = 1 carattere, come Postgres');
  assert.ok(validaRiga({ ...ok, azione: 'nessuna' }).length, 'non parlato senza motivo/pentimento');
});

test('etichette', () => {
  assert.equal(etichetta('amici', 0), 'Da solo');
  assert.equal(etichetta('amici', 6), '6+');
  assert.equal(etichetta('impressione_confermata', null), 'Non so');
  assert.equal(etichetta('impressione_confermata', undefined), '');
});
