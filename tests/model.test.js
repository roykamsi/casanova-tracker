import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  campiPer, prossimoVuoto, completo, cambiaAzione, costruisciRiga, daRiga, validaRiga, etichetta, aggiornaRiga,
  catalogoBase,
} from '../src/lib/model.js';

const ID = '3f2b8c1e-5a4d-4e6f-9a1b-2c3d4e5f6a7b';
const COMUNI = { luogo: 'bar', luogo_nuovo: 'false', tempo_pre: 'subito', amici: '0' };
const PARLATO = { vibe: 'aperta', scioltezza: '3', impressione_confermata: 'non_so', contatto: 'false' };

test('campi per azione: comuni + specifici, in ordine; "Contatto via" solo dopo un Sì', () => {
  assert.deepEqual(campiPer('nessuna').map((c) => c.key),
    ['luogo', 'luogo_nuovo', 'tempo_pre', 'amici', 'motivo', 'pentimento']);
  assert.deepEqual(campiPer('dichiarato').map((c) => c.key),
    ['luogo', 'luogo_nuovo', 'tempo_pre', 'amici', 'vibe', 'scioltezza', 'impressione_confermata', 'contatto']);
  assert.deepEqual(campiPer('vibe_check', { contatto: 'true' }).map((c) => c.key).slice(-2), ['contatto', 'contatto_tipo']);
});

test('prossimo vuoto: parte da Luogo, poi va avanti e ricomincia da capo', () => {
  assert.equal(prossimoVuoto('vibe_check', {}), 'luogo');
  assert.equal(prossimoVuoto('vibe_check', { luogo: 'bar' }, 'luogo'), 'luogo_nuovo');
  // Riapro Luogo con tutto compilato tranne Vibe: dopo la scelta va a Vibe
  assert.equal(prossimoVuoto('vibe_check', { ...COMUNI, ...PARLATO, vibe: undefined }, 'luogo'), 'vibe');
  // Dopo l'ultimo campo ricomincia dall'inizio
  assert.equal(prossimoVuoto('vibe_check', { ...COMUNI, luogo: undefined, vibe: 'aperta', scioltezza: '2' }, 'scioltezza'),
    'impressione_confermata');
});

test('contatto: Sì chiede il canale, No no', () => {
  const quasi = { ...COMUNI, ...PARLATO };
  assert.equal(completo('vibe_check', quasi), true);
  const si = { ...quasi, contatto: 'true' };
  assert.equal(prossimoVuoto('vibe_check', si, 'contatto'), 'contatto_tipo');
  assert.equal(completo('vibe_check', { ...si, contatto_tipo: 'instagram' }), true);
  // Da Sì a No: il canale non serve più e non finisce nella riga
  const riga = costruisciRiga({ id: ID, creata_il: '2026-12-12T17:30:00.000Z', azione: 'vibe_check',
    valori: { ...si, contatto: 'false', contatto_tipo: 'instagram' }, nota: '' });
  assert.equal(riga.contatto_tipo, null);
  assert.deepEqual(validaRiga(riga), []);
  assert.deepEqual(cambiaAzione({ ...si, contatto: 'false', contatto_tipo: 'telefono' }, 'vibe_check').contatto_tipo, undefined);
});

test('cambio tab: tiene i campi comuni e quelli pertinenti, azzera gli altri', () => {
  const valori = { ...COMUNI, ...PARLATO };
  assert.deepEqual(cambiaAzione(valori, 'dichiarato'), valori);
  assert.deepEqual(cambiaAzione(valori, 'nessuna'), COMUNI);
});

test('costruisciRiga: non pertinenti a null, nota vuota a null', () => {
  const riga = costruisciRiga({
    id: ID, creata_il: '2026-12-12T17:30:00.000Z', azione: 'nessuna',
    valori: { ...COMUNI, motivo: 'contesto', pentimento: 'true', vibe: 'aperta', contatto: 'true' }, nota: '   ',
  });
  assert.equal(riga.vibe, null);
  assert.equal(riga.scioltezza, null);
  assert.equal(riga.impressione_confermata, null);
  assert.equal(riga.contatto, null);
  assert.equal(riga.nota, null);
  assert.deepEqual(validaRiga(riga), []);
});

test('daRiga → costruisciRiga restituisce la stessa riga', () => {
  const riga = {
    id: ID, creata_il: '2026-12-12T17:30:00.000Z', azione: /** @type {const} */ ('vibe_check'),
    ...COMUNI, motivo: null, pentimento: null, ...PARLATO, contatto: 'true', contatto_tipo: 'telefono', nota: 'ok',
  };
  assert.deepEqual(costruisciRiga(daRiga(riga)), riga);
});

test('modificando una riga vecchia il contatto "non registrato" resta da compilare', () => {
  const vecchia = { id: ID, creata_il: '2026-12-12T17:30:00.000Z', azione: /** @type {const} */ ('vibe_check'),
    ...COMUNI, motivo: null, pentimento: null, ...PARLATO, contatto: null, contatto_tipo: null, nota: null };
  const m = daRiga(vecchia);
  assert.equal(m.valori.contatto, undefined);
  assert.equal(prossimoVuoto('vibe_check', m.valori), 'contatto');
});

test('validaRiga rispecchia i vincoli del database e il catalogo', () => {
  const ok = {
    id: ID, creata_il: '2026-12-12T17:30:00Z', azione: 'vibe_check', ...COMUNI,
    motivo: null, pentimento: null, ...PARLATO, contatto_tipo: null, nota: null,
  };
  assert.deepEqual(validaRiga(ok), []);
  assert.deepEqual(validaRiga({ ...ok, contatto: null }), [], 'contatto non registrato ammesso');
  assert.ok(validaRiga({ ...ok, scioltezza: null }).length, 'scioltezza obbligatoria');
  assert.ok(validaRiga({ ...ok, scioltezza: '6' }).length, 'scioltezza: solo scelte del catalogo');
  assert.ok(validaRiga({ ...ok, motivo: 'contesto' }).length, 'motivo vietato se ho parlato');
  assert.ok(validaRiga({ ...ok, luogo: 'spiaggia' }).length, 'luogo non nel catalogo');
  assert.ok(validaRiga({ ...ok, amici: 2 }).length, 'valori come testo');
  assert.ok(validaRiga({ ...ok, contatto_tipo: 'instagram' }).length, 'canale senza contatto');
  assert.ok(validaRiga({ ...ok, id: 'abc' }).length, 'id uuid');
  assert.ok(validaRiga({ ...ok, nota: 'x'.repeat(281) }).length, 'nota max 280');
  assert.deepEqual(validaRiga({ ...ok, nota: '😀'.repeat(280) }), [], 'emoji = 1 carattere, come Postgres');
  assert.ok(validaRiga({ ...ok, azione: 'nessuna' }).length, 'non parlato senza motivo/pentimento');
  const cat = catalogoBase();
  cat.luogo.push({ value: 'u1', label: 'Spiaggia', archiviata: true });
  assert.deepEqual(validaRiga({ ...ok, luogo: 'u1' }, cat), [], 'scelta aggiunta, anche archiviata');
});

test('aggiornaRiga: dalla forma vecchia (boolean, numeri, non so = null) a quella attuale', () => {
  const r = aggiornaRiga(/** @type {Record<string, any>} */ ({ id: ID, azione: 'vibe_check', luogo: 'bar', luogo_nuovo: true, amici: 0, tempo_pre: 'subito',
    motivo: null, pentimento: null, vibe: 'aperta', scioltezza: 4, impressione_confermata: null, nota: null }));
  assert.deepEqual([r.luogo_nuovo, r.amici, r.scioltezza, r.impressione_confermata, r.contatto, r.contatto_tipo],
    ['true', '0', '4', 'non_so', null, null]);
  const n = aggiornaRiga({ azione: 'nessuna', vibe: null, impressione_confermata: null, pentimento: false });
  assert.equal(n.impressione_confermata, null);
  assert.equal(n.pentimento, 'false');
});

test('etichette', () => {
  assert.equal(etichetta('amici', '0'), 'Da solo');
  assert.equal(etichetta('amici', '6'), '6+');
  assert.equal(etichetta('impressione_confermata', 'non_so'), 'Non so');
  assert.equal(etichetta('impressione_confermata', undefined), '');
  assert.equal(etichetta('contatto', null), 'Non registrato');
  const cat = catalogoBase();
  cat.luogo[2] = { ...cat.luogo[2], label: 'Pub' };
  assert.equal(etichetta('luogo', 'bar', cat), 'Pub');
});
