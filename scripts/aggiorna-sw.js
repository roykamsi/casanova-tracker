// Aggiorna in sw.js la lista dei file da salvare sul telefono e la versione (hash del loro contenuto).
// Da lanciare dopo ogni modifica all'app, prima del deploy:  npm run sw
// tests/sw.test.js fallisce se te ne dimentichi.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RADICE = fileURLToPath(new URL('..', import.meta.url));
const INIZIO = '// <generato da scripts/aggiorna-sw.js: non modificare a mano>';
const FINE = '// </generato>';

/** @param {string} dir @returns {string[]} */
function tutti(dir) {
  return readdirSync(dir).filter((nome) => !nome.startsWith('.')).flatMap((nome) => { // niente .DS_Store
    const p = join(dir, nome);
    return statSync(p).isDirectory() ? tutti(p) : [p];
  });
}

/** Tutto quello che serve per aprire l'app senza rete, con percorsi relativi alla radice. */
export function fileDaSalvare(radice = RADICE) {
  const percorsi = [
    'index.html',
    'config.js',
    'manifest.webmanifest',
    ...['css', 'src'].flatMap((d) => tutti(join(radice, d))),
    ...tutti(join(radice, 'vendor')).filter((p) => p.endsWith('.js')),
    ...tutti(join(radice, 'icons')).filter((p) => /\.(png|svg)$/.test(p)),
  ];
  return percorsi
    .map((p) => (p.startsWith(radice) ? relative(radice, p) : p).split(sep).join('/'))
    .sort();
}

/** @param {string[]} file @param {string} radice */
export function versione(file, radice = RADICE) {
  const h = createHash('sha256');
  for (const f of file) h.update(f).update('\0').update(readFileSync(join(radice, f))).update('\0');
  return h.digest('hex').slice(0, 12);
}

export function blocco(radice = RADICE) {
  const file = fileDaSalvare(radice);
  return [
    INIZIO,
    // Anche vercel.json entra nella versione: le intestazioni (es. Content-Security-Policy)
    // vengono salvate in cache con la pagina, quindi se cambiano serve una nuova cache.
    `const VERSIONE = '${versione([...file, 'vercel.json'], radice)}';`,
    'const FILE = [',
    // La pagina si salva come "./": alcuni server rispondono a /index.html con un redirect,
    // e un redirect salvato in cache non è una risposta valida per aprire l'app.
    ...file.map((f) => `  '${f === 'index.html' ? './' : f}',`),
    '];',
    FINE,
  ].join('\n');
}

/** Il blocco generato attualmente scritto in sw.js. */
export function bloccoAttuale(radice = RADICE) {
  const sw = readFileSync(join(radice, 'sw.js'), 'utf8');
  const a = sw.indexOf(INIZIO);
  const b = sw.indexOf(FINE);
  if (a < 0 || b < 0) throw new Error('Marcatori non trovati in sw.js');
  return { sw, a, b, testo: sw.slice(a, b + FINE.length) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { sw, a, b } = bloccoAttuale();
  const nuovo = blocco();
  writeFileSync(join(RADICE, 'sw.js'), sw.slice(0, a) + nuovo + sw.slice(b + FINE.length));
  console.log(`sw.js aggiornato: ${nuovo.match(/VERSIONE = '(\w+)'/)?.[1]}`);
}
