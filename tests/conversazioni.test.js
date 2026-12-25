import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contatti, conteggi, mettiVoce, validaConversazione, vuota } from '../src/lib/conversazioni.js';
import { creaBackup, leggiBackup, conversazioniDiverse, richiesteDiverse } from '../src/lib/backup.js';
import { ordinaRichieste, validaRichiesta } from '../src/lib/richieste.js';

/** @typedef {import('../src/lib/conversazioni.js').Voce} Voce */
const id = (/** @type {number} */ n) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;

/** @param {number} n @param {string} contatto @returns {import('../src/lib/model.js').Interazione} */
const riga = (n, contatto = 'true') => ({
  id: id(n), creata_il: `2026-12-0${n}T10:00:00.000Z`, azione: 'vibe_check', luogo: 'bar', luogo_nuovo: 'false',
  tempo_pre: 'subito', amici: '0', motivo: null, pentimento: null, vibe: 'aperta', scioltezza: '3',
  impressione_confermata: 'non_so', contatto, contatto_tipo: contatto === 'true' ? 'instagram' : null, nota: null,
});
/** @param {number} n @param {'appuntamento' | 'diario'} tipo @param {string} quando @returns {Voce} */
const voce = (n, tipo, quando = '2026-12-10T20:00:00.000Z') => ({ id: id(n), tipo, quando, testo: 'a\nb', perche: 'c' });

test('contatti: solo chi ha dato il contatto, dal più recente, in attesa se non c\'è altro', () => {
  const lista = contatti([riga(1), riga(2, 'false'), riga(3)], [
    { ...vuota(id(1)), stato: 'miss' },
    { ...vuota(id(2)), stato: 'attiva' }, // contatto corretto in No: non occupa uno slot
    { ...vuota(id(9)), stato: 'attiva' }, // interazione eliminata
  ]);
  assert.deepEqual(lista.map((c) => [c.riga.id, c.conv.stato]), [[id(3), 'attesa'], [id(1), 'miss']]);
  assert.deepEqual(conteggi(lista), { attive: 0, liberi: 2, miss: 1, appuntamenti: 0 });
});

test('conteggi: slot liberi e appuntamenti (il diario non conta, le Miss sì)', () => {
  const lista = contatti([riga(1), riga(2), riga(3)], [
    { ...vuota(id(1)), stato: 'attiva', voci: [voce(4, 'appuntamento'), voce(5, 'diario')] },
    { ...vuota(id(2)), stato: 'attiva' },
    { ...vuota(id(3)), stato: 'miss', voci: [voce(6, 'appuntamento')] },
  ]);
  assert.deepEqual(conteggi(lista), { attive: 2, liberi: 0, miss: 1, appuntamenti: 2 });
});

test('mettiVoce: aggiunge, sostituisce per id e ordina dalla più recente', () => {
  let v = mettiVoce([], voce(1, 'diario', '2026-12-01T10:00:00Z'));
  v = mettiVoce(v, voce(2, 'appuntamento', '2026-12-05T10:00:00Z'));
  assert.deepEqual(v.map((x) => x.id), [id(2), id(1)]);
  v = mettiVoce(v, voce(1, 'diario', '2026-12-09T10:00:00Z'));
  assert.deepEqual(v.map((x) => x.id), [id(1), id(2)]);
});

test('backup: conversazioni e CR fanno andata e ritorno; i file vecchi restano leggibili', () => {
  const conv = { ...vuota(id(1)), stato: /** @type {const} */ ('attiva'), note: 'x', voci: [voce(4, 'appuntamento')] };
  const cr = { id: id(7), creata_il: '2026-12-01T10:00:00+00:00', testo: 'Grafico', fatta: false };
  const b = creaBackup([riga(1)], new Date(), undefined, { conversazioni: [conv], richieste: [cr] });
  const letto = leggiBackup(JSON.stringify(b));
  assert.ok(letto.ok);
  assert.deepEqual(letto.conversazioni, [conv]);
  assert.deepEqual(conversazioniDiverse(letto.conversazioni, [conv]), []);
  assert.deepEqual(richiesteDiverse(letto.richieste, [cr]), [], 'stessa data scritta in modo diverso');
  assert.equal(conversazioniDiverse(letto.conversazioni, [{ ...conv, note: 'y' }]).length, 1);

  const { conversazioni, richieste, ...v2 } = b;
  const vecchio = leggiBackup(JSON.stringify({ ...v2, versione: 2 }));
  assert.ok(vecchio.ok && vecchio.conversazioni.length === 0 && vecchio.richieste.length === 0);

  const rotto = leggiBackup(JSON.stringify({ ...b, conversazioni: [{ ...conv, stato: 'boh' }] }));
  assert.ok(!rotto.ok && /Conversazione 1: stato/.test(rotto.errori[0]));
  assert.ok(validaConversazione({ ...conv, voci: [{}] }).length === 1);
});

test('CR: prima le aperte, dalla più vecchia; testo obbligatorio', () => {
  const cr = (/** @type {number} */ n, fatta = false) => ({ id: id(n), creata_il: `2026-12-0${n}T10:00:00Z`, testo: 't', fatta });
  assert.deepEqual(ordinaRichieste([cr(1, true), cr(3), cr(2)]).map((r) => r.id), [id(2), id(3), id(1)]);
  assert.deepEqual(validaRichiesta(cr(1)), []);
  assert.deepEqual(validaRichiesta({ ...cr(1), testo: ' ' }), ['testo non valido']);
});
