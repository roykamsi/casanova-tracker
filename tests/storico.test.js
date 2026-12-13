import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.TZ = 'Europe/Rome'; // i giorni dello storico sono locali: fissiamo il fuso

const { raggruppaPerGiorno, riassunto } = await import('../src/lib/storico.js');
const { titoloGiorno, chiaveGiorno } = await import('../src/lib/date.js');
const { catalogoBase } = await import('../src/lib/model.js');

/** @param {Partial<import('../src/lib/model.js').Interazione>} r */
const riga = (r) => /** @type {import('../src/lib/model.js').Interazione} */ ({
  id: 'x', creata_il: '2026-12-12T10:00:00Z', azione: 'vibe_check', luogo: 'bar', luogo_nuovo: 'false',
  tempo_pre: 'subito', amici: '0', motivo: null, pentimento: null, vibe: 'aperta', scioltezza: '4',
  impressione_confermata: 'true', contatto: null, contatto_tipo: null, nota: null, ...r,
});

test('raggruppa per giorno locale, dal più recente', () => {
  const gruppi = raggruppaPerGiorno([
    riga({ id: 'a', creata_il: '2026-12-11T09:00:00Z' }),
    riga({ id: 'b', creata_il: '2026-12-12T23:30:00Z' }), // a Roma è già il 13 alle 00:30
    riga({ id: 'c', creata_il: '2026-12-12T08:00:00Z' }),
    riga({ id: 'd', creata_il: '2026-12-12T18:00:00Z' }),
  ]);
  assert.deepEqual(gruppi.map((g) => [g.giorno, g.righe.map((r) => r.id)]), [
    ['2026-12-13', ['b']],
    ['2026-12-12', ['d', 'c']],
    ['2026-12-11', ['a']],
  ]);
});

test('lista vuota → nessun gruppo', () => {
  assert.deepEqual(raggruppaPerGiorno([]), []);
});

test('titolo del giorno: Oggi, Ieri, poi data (anno solo se diverso)', () => {
  const oggi = new Date(2026, 11, 12, 15, 0);
  assert.equal(titoloGiorno('2026-12-12', oggi), 'Oggi');
  assert.equal(titoloGiorno('2026-12-11', oggi), 'Ieri');
  assert.equal(titoloGiorno('2026-12-10', oggi), 'Giovedì 10 dicembre');
  assert.equal(titoloGiorno('2025-12-31', oggi), 'Mercoledì 31 dicembre 2025');
  assert.equal(titoloGiorno('2026-12-31', new Date(2027, 0, 1)), 'Ieri', 'ieri attraverso il capodanno');
  assert.equal(chiaveGiorno(new Date(2026, 0, 5)), '2026-01-05');
});

test('riassunto: parlato', () => {
  assert.deepEqual(riassunto(riga({ luogo_nuovo: 'true', amici: '1', tempo_pre: 'sotto_30s', impressione_confermata: 'non_so' })), {
    contesto: 'Bar · nuovo · con 1 amico · attesa < 30 s',
    esito: 'Vibe aperta · scioltezza 4/5 · impressione: non so',
  });
  assert.equal(riassunto(riga({ impressione_confermata: 'false' })).esito, 'Vibe aperta · scioltezza 4/5 · impressione smentita');
  assert.equal(riassunto(riga({ amici: '6' })).contesto, 'Bar · con 6+ amici · subito');
});

test('riassunto: non parlato', () => {
  const r = riga({ azione: 'nessuna', vibe: null, scioltezza: null, impressione_confermata: null, motivo: 'previsione', pentimento: 'true' });
  assert.equal(riassunto(r).esito, 'Previsione · mi pento');
  assert.equal(riassunto({ ...r, pentimento: 'false' }).esito, 'Previsione · non mi pento');
});

test('riassunto: contatto e scelte aggiunte da me', () => {
  assert.equal(riassunto(riga({ contatto: 'true', contatto_tipo: 'instagram' })).esito,
    'Vibe aperta · scioltezza 4/5 · impressione confermata · contatto Instagram');
  assert.equal(riassunto(riga({ contatto: 'false' })).esito, 'Vibe aperta · scioltezza 4/5 · impressione confermata · niente contatto');
  const cat = catalogoBase();
  cat.luogo.push({ value: 'u1', label: 'Azienda', archiviata: true });
  cat.amici.push({ value: 'u2', label: 'Non ricordo' });
  cat.scioltezza.push({ value: 'u3', label: 'Non ricordo' });
  const r = riassunto(riga({ luogo: 'u1', amici: 'u2', scioltezza: 'u3' }), cat);
  assert.equal(r.contesto, 'Azienda · amici: Non ricordo · subito', 'archiviata: il nome resta');
  assert.equal(r.esito, 'Vibe aperta · scioltezza: Non ricordo · impressione confermata');
});
