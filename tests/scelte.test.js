import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoBase, attive } from '../src/lib/model.js';
import {
  unisci, daSalvare, aggiungi, rinomina, archivia, ripristina, sposta, problemaEtichetta, problemaArchivia, perBackup,
} from '../src/lib/scelte.js';

const U1 = 'aaaaaaaa-1111-4111-8111-111111111111';
const U2 = 'aaaaaaaa-2222-4222-8222-222222222222';
/** @param {import('../src/lib/model.js').Opzione[]} o */
const nomi = (o) => o.map((x) => x.label + (x.archiviata ? '*' : ''));

test('senza nulla di salvato: le predefinite', () => {
  assert.deepEqual(unisci({}), catalogoBase());
  assert.deepEqual(perBackup(catalogoBase()), {});
});

test('aggiungi in fondo alle attive, anche con archiviate; nomi doppi rifiutati', () => {
  const base = archivia(catalogoBase().luogo, 'cassa');
  const { opzioni, valore } = aggiungi(base, '  Azienda   x ', U1);
  assert.equal(valore, U1);
  assert.deepEqual(nomi(opzioni), ['Palestra', 'Bar', 'Centro', 'Fiera', 'Altro', 'Azienda x', 'Cassa*']);
  assert.throws(() => aggiungi(opzioni, 'bar', U2), /Esiste già/);
  assert.throws(() => aggiungi(opzioni, '   ', U2), /Scrivi un nome/);
  assert.equal(problemaEtichetta(opzioni, 'x'.repeat(31)), 'Massimo 30 caratteri.');
});

test('aggiungere il nome di un\'archiviata la ripristina invece di duplicarla', () => {
  const base = archivia(catalogoBase().luogo, 'cassa');
  const { opzioni, valore } = aggiungi(base, 'CASSA', U1);
  assert.equal(valore, 'cassa');
  assert.deepEqual(nomi(opzioni), ['Palestra', 'Bar', 'Centro', 'Fiera', 'Altro', 'Cassa']);
});

test('rinomina, archivia, ripristina; i Sì/No non si archiviano e ne resta sempre una', () => {
  let o = rinomina(catalogoBase().luogo, 'bar', 'Pub');
  assert.equal(o.find((x) => x.value === 'bar')?.label, 'Pub');
  assert.throws(() => rinomina(o, 'bar', 'palestra'), /Esiste già/);
  assert.doesNotThrow(() => rinomina(o, 'bar', 'pub'), 'cambiare solo le maiuscole va bene');
  o = archivia(o, 'bar');
  assert.deepEqual(nomi(o), ['Palestra', 'Cassa', 'Centro', 'Fiera', 'Altro', 'Pub*']);
  o = ripristina(o, 'bar');
  assert.deepEqual(nomi(o), ['Palestra', 'Cassa', 'Centro', 'Fiera', 'Altro', 'Pub']);
  assert.match(String(problemaArchivia(catalogoBase().pentimento, 'true')), /Sì\/No/);
  const una = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B', archiviata: true }];
  assert.equal(problemaArchivia(una, 'a'), 'Deve restare almeno una scelta.');
});

test('sposta (drag & drop) tra le attive', () => {
  const base = archivia(catalogoBase().luogo, 'altro');
  assert.deepEqual(nomi(sposta(base, 'fiera', 0)), ['Fiera', 'Palestra', 'Cassa', 'Bar', 'Centro', 'Altro*']);
  assert.deepEqual(nomi(sposta(base, 'palestra', 99)), ['Cassa', 'Bar', 'Centro', 'Fiera', 'Palestra', 'Altro*']);
});

test('salvate → catalogo: ordine e nomi miei, "fissa" dal codice, predefinite mancanti in fondo', () => {
  const salvate = {
    luogo: [
      { valore: U1, etichetta: 'Azienda', archiviata: false },
      { valore: 'bar', etichetta: 'Pub', archiviata: false },
      { valore: 'palestra', etichetta: 'Palestra', archiviata: true },
    ],
    pentimento: [{ valore: 'false', etichetta: 'Nah', archiviata: true }, { valore: 'true', etichetta: 'Sì', archiviata: false }],
  };
  const cat = unisci(salvate);
  assert.deepEqual(nomi(cat.luogo), ['Azienda', 'Pub', 'Cassa', 'Centro', 'Fiera', 'Altro', 'Palestra*']);
  assert.deepEqual(nomi(cat.pentimento), ['Nah', 'Sì'], 'un Sì/No non resta archiviato');
  assert.equal(cat.pentimento[0].fissa, true);
  assert.deepEqual(nomi(attive(cat, 'luogo')).length, 6);
  // andata e ritorno
  assert.deepEqual(unisci({ luogo: daSalvare(cat.luogo) }).luogo, cat.luogo);
});
