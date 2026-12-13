import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaBackup, leggiBackup, confronta, nomeFile, FORMATO } from '../src/lib/backup.js';
import { catalogoBase } from '../src/lib/model.js';
import { aggiungi, archivia } from '../src/lib/scelte.js';

/** @typedef {import('../src/lib/model.js').Interazione} Interazione */

/** @param {Partial<Interazione>} [extra] @returns {Interazione} */
function vibe(extra = {}) {
  return {
    id: 'aaaaaaaa-0000-4000-8000-000000000001', creata_il: '2026-12-12T18:30:00+00:00',
    azione: 'vibe_check', luogo: 'bar', luogo_nuovo: 'false', tempo_pre: 'subito', amici: '0',
    motivo: null, pentimento: null, vibe: 'aperta', scioltezza: '4', impressione_confermata: 'non_so',
    contatto: 'true', contatto_tipo: 'telefono', nota: null,
    ...extra,
  };
}
/** @param {Partial<Interazione>} [extra] @returns {Interazione} */
function nonParlato(extra = {}) {
  return {
    id: 'aaaaaaaa-0000-4000-8000-000000000002', creata_il: '2026-12-11T09:00:00.000Z',
    azione: 'nessuna', luogo: 'palestra', luogo_nuovo: 'true', tempo_pre: 'oltre_2min', amici: '6',
    motivo: 'contesto', pentimento: 'true', vibe: null, scioltezza: null, impressione_confermata: null,
    contatto: null, contatto_tipo: null, nota: 'ok',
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
  const dalFile = [vibe(), nonParlato({ pentimento: 'false' }), vibe({ id: 'aaaaaaaa-0000-4000-8000-000000000009' })];
  const c = confronta(dalFile, attuali);
  assert.equal(c.identiche, 1);
  assert.deepEqual(c.sostituite.map((r) => r.id.slice(-1)), ['2']);
  assert.deepEqual(c.nuove.map((r) => r.id.slice(-1)), ['9']);
});

test('backup della versione 1 (Sì/No e numeri come JSON, niente contatto): si legge e si aggiorna', () => {
  const v1 = {
    formato: FORMATO, versione: 1, esportato_il: '2026-12-12T00:00:00Z',
    interazioni: [{
      id: 'aaaaaaaa-0000-4000-8000-000000000003', creata_il: '2026-12-12T10:00:00Z', azione: 'vibe_check',
      luogo: 'bar', luogo_nuovo: true, tempo_pre: 'subito', amici: 2, motivo: null, pentimento: null,
      vibe: 'neutra', scioltezza: 3, impressione_confermata: null, nota: null,
    }],
  };
  const letto = leggiBackup(JSON.stringify(v1));
  assert.ok(letto.ok, JSON.stringify(letto));
  assert.deepEqual(
    [letto.righe[0].luogo_nuovo, letto.righe[0].amici, letto.righe[0].scioltezza, letto.righe[0].impressione_confermata, letto.righe[0].contatto],
    ['true', '2', '3', 'non_so', null]);
});

test('scelte personalizzate: viaggiano nel backup e si uniscono a quelle attuali senza perderne', () => {
  let mio = catalogoBase();
  const az = aggiungi(mio.luogo, 'Azienda', 'aaaaaaaa-1111-4111-8111-111111111111');
  mio = { ...mio, luogo: archivia(az.opzioni, 'fiera') };
  const b = creaBackup([vibe({ luogo: az.valore })], new Date(), mio);
  assert.deepEqual(Object.keys(b.scelte), ['luogo'], 'solo i campi personalizzati');

  // Su un dispositivo "pulito": la riga col luogo nuovo si legge grazie alle scelte del file
  const letto = leggiBackup(JSON.stringify(b));
  assert.ok(letto.ok);
  const luoghi = letto.scelte.luogo ?? [];
  assert.equal(luoghi.find((o) => o.value === az.valore)?.label, 'Azienda');
  assert.equal(luoghi.find((o) => o.value === 'fiera')?.archiviata, undefined, 'quello che ho già resta com\'è');

  // Senza le scelte nel file la stessa riga è rifiutata
  const senza = leggiBackup(JSON.stringify({ ...b, scelte: {} }));
  assert.ok(!senza.ok && /Luogo: valore non ammesso/.test(senza.errori[0]));

  // Stesse scelte già presenti: niente da cambiare
  const again = leggiBackup(JSON.stringify(b), mio);
  assert.ok(again.ok && Object.keys(again.scelte).length === 0);

  // "Azienda" creata anche qui (altro valore): niente doppione, la riga usa la mia
  const qui = aggiungi(catalogoBase().luogo, 'azienda', 'bbbbbbbb-2222-4222-8222-222222222222');
  const altrove = leggiBackup(JSON.stringify(b), { ...catalogoBase(), luogo: qui.opzioni });
  assert.ok(altrove.ok);
  assert.equal(altrove.scelte.luogo, undefined, 'nessuna scelta nuova');
  assert.equal(altrove.righe[0].luogo, qui.valore);
});

test('nomeFile usa la data locale', () => {
  assert.equal(nomeFile(new Date(2026, 0, 5, 23, 59)), 'vibe-check-2026-01-05.json');
});
