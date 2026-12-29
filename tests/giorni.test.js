import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streak, personeDi, validaGiorno } from '../src/lib/giorni.js';
import { chiaveGiorno } from '../src/lib/date.js';
import { creaBackup, leggiBackup, giorniDiversi } from '../src/lib/backup.js';
import { creaCoda, applicaCodaA } from '../src/lib/coda.js';

/** @param {number} g @param {number} [persone] */
const il = (g, persone = 3) => ({ id: `2026-12-${String(g).padStart(2, '0')}`, persone });
const oggi = new Date(2026, 11, 28, 9, 0);

test('streak: giorni di fila con almeno 3 persone, oggi compreso se già fatto', () => {
  assert.equal(streak([], oggi), 0);
  assert.equal(streak([il(28, 2)], oggi), 0);
  assert.equal(streak([il(28)], oggi), 1);
  assert.equal(streak([il(26), il(28, 7), il(27)], oggi), 3);
  assert.equal(streak([il(26), il(27), il(28, 1)], oggi), 2, 'oggi non ancora: resta');
  assert.equal(streak([il(25), il(26)], oggi), 0, 'ieri saltato');
  assert.equal(streak([il(26), il(27, 2), il(28)], oggi), 1, 'ieri solo 2 persone');
});

test('streak: attraversa cambio di mese e di ora legale', () => {
  const giorni = Array.from({ length: 10 }, (_, i) => ({ id: chiaveGiorno(new Date(2026, 2, 25 + i)), persone: 3 }));
  assert.equal(streak(giorni, new Date(2026, 3, 3, 23, 30)), 10);
});

test('personeDi e validaGiorno', () => {
  assert.equal(personeDi([il(28, 2)], '2026-12-28'), 2);
  assert.equal(personeDi([il(28, 2)], '2026-12-27'), 0);
  assert.deepEqual(validaGiorno(il(28, 0)), []);
  for (const g of [null, {}, il(28, -1), il(28, 1.5), il(28, 1000), { id: '2026-02-30', persone: 1 }, { id: '2026-13-01', persone: 1 }]) {
    assert.ok(validaGiorno(g).length > 0, JSON.stringify(g));
  }
});

test('backup: i giorni fanno andata e ritorno; i file della versione 3 restano leggibili', () => {
  const b = creaBackup([], new Date(), undefined, { giorni: [il(28)] });
  const letto = leggiBackup(JSON.stringify(b));
  assert.ok(letto.ok);
  assert.deepEqual(letto.giorni, [il(28)]);
  assert.deepEqual(giorniDiversi(letto.giorni, [il(28)]), []);
  assert.equal(giorniDiversi(letto.giorni, [il(28, 4)]).length, 1);
  const { giorni, ...v3 } = b;
  const vecchio = leggiBackup(JSON.stringify({ ...v3, versione: 3 }));
  assert.ok(vecchio.ok && vecchio.giorni.length === 0);
  const rotto = leggiBackup(JSON.stringify({ ...b, giorni: [il(28, -1)] }));
  assert.ok(!rotto.ok && /Giorno 1/.test(rotto.errori[0]));
});

test('coda: più tocchi nello stesso giorno diventano un solo invio, con l\'ultimo valore', async () => {
  /** @type {Map<string, import('../src/lib/coda.js').Operazione>} */
  const m = new Map();
  /** @type {unknown[]} */
  const inviati = [];
  const no = async () => { throw new Error('non atteso'); };
  const coda = creaCoda({
    deposito: {
      tutte: async () => [...m.values()],
      metti: async (op) => { m.set(op.id, op); },
      togliSe: async (id, quando) => { if (m.get(id)?.quando === quando) m.delete(id); },
    },
    remoto: { upsert: no, upsertScelte: no, elimina: no, eliminaDa: no, upsertIn: async (t, r) => { inviati.push([t, r]); } },
  });
  for (const n of [1, 2, 3]) await coda.accoda({ tipo: 'upsert', tabella: 'giorni', riga: il(28, n) });
  assert.deepEqual(applicaCodaA('giorni', [il(27), il(28, 1)], await coda.pendenti()), [il(27), il(28, 3)]);
  await coda.sincronizza();
  assert.deepEqual(inviati, [['giorni', il(28, 3)]]);
  assert.equal(m.size, 0);
});
