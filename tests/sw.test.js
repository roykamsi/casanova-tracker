import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RADICE, blocco, bloccoAttuale, fileDaSalvare } from '../scripts/aggiorna-sw.js';

test('sw.js è allineato ai file dell\'app (altrimenti: npm run sw)', () => {
  assert.equal(bloccoAttuale().testo, blocco(),
    'sw.js ha una lista di file o una versione vecchia: lancia "npm run sw" prima del deploy');
});

test('i file salvati per l\'offline esistono e coprono tutto ciò che index.html carica', () => {
  const file = fileDaSalvare();
  assert.ok(file.includes('index.html'));
  assert.match(blocco(), /^ {2}'\.\/',$/m, 'la pagina va salvata come "./"');
  for (const f of file) assert.ok(existsSync(join(RADICE, f)), `manca ${f}`);
  const html = readFileSync(join(RADICE, 'index.html'), 'utf8');
  const riferiti = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map((m) => m[1]);
  assert.ok(riferiti.length >= 5);
  for (const r of riferiti) assert.ok(file.includes(r), `index.html usa ${r} ma il service worker non lo salva`);
  const manifest = JSON.parse(readFileSync(join(RADICE, 'manifest.webmanifest'), 'utf8'));
  for (const i of manifest.icons) assert.ok(file.includes(i.src), `manifest usa ${i.src}`);
});
