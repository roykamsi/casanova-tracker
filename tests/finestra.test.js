import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limita, ultimi, ancora } from '../src/lib/finestra.js';
import { approcciPerGiorno } from '../src/lib/stats.js';

test('finestra: resta nei dati, minimo 7 giorni (o tutti, se sono meno)', () => {
  assert.deepEqual(limita({ da: -5, giorni: 30 }, 100), { da: 0, giorni: 30 });
  assert.deepEqual(limita({ da: 90, giorni: 30 }, 100), { da: 70, giorni: 30 });
  assert.deepEqual(limita({ da: 10, giorni: 1 }, 100), { da: 10, giorni: 7 });
  assert.deepEqual(ultimi(30, 3), { da: 0, giorni: 3 });
});

test('zoom: il giorno sotto le dita resta fermo', () => {
  const f = ancora(50, 0.25, 20, 100);
  assert.deepEqual(f, { da: 45, giorni: 20 });
  assert.equal(f.da + 0.25 * f.giorni, 50);
  assert.deepEqual(ancora(50, 0.5, 1000, 100), { da: 0, giorni: 100 });
});

test('approcciPerGiorno: fino a oggi, zeri compresi, senza i "non parlato", anche col cambio dell\'ora', () => {
  /** @param {string} creata_il @param {string} azione */
  const r = (creata_il, azione = 'vibe_check') => /** @type {any} */ ({ creata_il, azione });
  const g = approcciPerGiorno([
    r(new Date(2026, 9, 24, 23, 30).toISOString()), r(new Date(2026, 9, 24, 1).toISOString()),
    r(new Date(2026, 9, 26, 0, 5).toISOString(), 'dichiarato'), r(new Date(2026, 9, 20).toISOString(), 'nessuna'),
  ], new Date(2026, 9, 27, 9));
  assert.deepEqual(g, [
    { giorno: '2026-10-24', n: 2 }, { giorno: '2026-10-25', n: 0 }, { giorno: '2026-10-26', n: 1 }, { giorno: '2026-10-27', n: 0 },
  ]);
  assert.deepEqual(approcciPerGiorno([]), []);
});
