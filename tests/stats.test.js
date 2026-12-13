import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  contaParlate, riepilogo, perLuogo, motiviNonParlato, andamentoScioltezza, impressioni, combo,
} from '../src/lib/stats.js';
import { catalogoBase } from '../src/lib/model.js';
import { aggiungi, archivia } from '../src/lib/scelte.js';

/** @typedef {import('../src/lib/model.js').Interazione} Interazione */

let seq = 0;
/** @param {Partial<Interazione>} r @returns {Interazione} */
const parlato = (r = {}) => ({
  id: `p${++seq}`, creata_il: `2026-12-${String(10 + (seq % 20)).padStart(2, '0')}T10:00:00Z`,
  azione: 'vibe_check', luogo: 'bar', luogo_nuovo: 'false', tempo_pre: 'subito', amici: '0',
  motivo: null, pentimento: null, vibe: 'aperta', scioltezza: '3', impressione_confermata: 'non_so',
  contatto: 'false', contatto_tipo: null, nota: null, ...r,
});
/** @param {Partial<Interazione>} r @returns {Interazione} */
const nonParlato = (r = {}) => parlato({
  azione: 'nessuna', vibe: null, scioltezza: null, impressione_confermata: null, contatto: null,
  motivo: 'contesto', pentimento: 'false', ...r,
});

test('nessun dato: tutto a zero, nessuna divisione per zero', () => {
  assert.equal(contaParlate([]), 0);
  assert.deepEqual(riepilogo([]), { totale: 0, parlate: 0, nonParlate: 0, rimpianti: 0, contatti: 0 });
  assert.equal(perLuogo([]).length, 6);
  assert.ok(perLuogo([]).every((l) => l.totale === 0));
  assert.deepEqual(motiviNonParlato([]).map((m) => m.totale), [0, 0, 0]);
  assert.deepEqual(andamentoScioltezza([]), []);
  assert.deepEqual(impressioni([]), { confermate: 0, smentite: 0, nonSo: 0, percentuale: null });
});

test('contatore: contano vibe check e dichiarati, non i "non parlato"', () => {
  const righe = [parlato(), parlato({ azione: 'dichiarato' }), nonParlato(), nonParlato({ pentimento: 'true' })];
  assert.equal(contaParlate(righe), 2);
  assert.deepEqual(riepilogo(righe), { totale: 4, parlate: 2, nonParlate: 2, rimpianti: 1, contatti: 0 });
});

test('per luogo: dal più frequente, a parità ordine del modulo, con parlate/non parlate', () => {
  const righe = [
    parlato({ luogo: 'centro' }), nonParlato({ luogo: 'centro' }), parlato({ luogo: 'centro' }),
    parlato({ luogo: 'fiera' }), nonParlato({ luogo: 'palestra' }),
  ];
  const r = perLuogo(righe);
  assert.deepEqual(r.map((l) => `${l.luogo}:${l.totale}`),
    ['centro:3', 'palestra:1', 'fiera:1', 'cassa:0', 'bar:0', 'altro:0']);
  assert.deepEqual(r[0], { luogo: 'centro', label: 'Centro', totale: 3, parlate: 2, nonParlate: 1 });
});

test('motivi: quante volte e quanti rimpianti per ciascuno', () => {
  const righe = [
    nonParlato({ motivo: 'previsione', pentimento: 'true' }),
    nonParlato({ motivo: 'previsione', pentimento: 'true' }),
    nonParlato({ motivo: 'previsione', pentimento: 'false' }),
    nonParlato({ motivo: 'preferenza', pentimento: 'false' }),
    parlato(), // non conta
  ];
  assert.deepEqual(motiviNonParlato(righe), [
    { motivo: 'preferenza', label: 'Preferenza', totale: 1, rimpianti: 0 },
    { motivo: 'contesto', label: 'Contesto', totale: 0, rimpianti: 0 },
    { motivo: 'previsione', label: 'Previsione', totale: 3, rimpianti: 2 },
  ]);
});

test('andamento scioltezza: ordine cronologico, media mobile sulle ultime 5', () => {
  const valori = [1, 2, 3, 4, 5, 5, 5];
  // Inserite in ordine sparso: deve riordinarle per data
  const righe = valori.map((s, i) => parlato({ id: `s${i}`, scioltezza: String(s), creata_il: `2026-12-0${i + 1}T10:00:00Z` })).reverse();
  righe.push(parlato({ scioltezza: 'c0ffee00-0000-4000-8000-000000000000', creata_il: '2026-12-03T12:00:00Z' })); // "Non ricordo": esclusa
  righe.push(nonParlato({ creata_il: '2026-12-04T12:00:00Z' })); // esclusa
  const a = andamentoScioltezza(righe);
  assert.deepEqual(a.map((p) => p.n), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(a.map((p) => p.scioltezza), valori);
  assert.deepEqual(a.map((p) => p.media), [1, 1.5, 2, 2.5, 3, 3.8, 4.4]);
  assert.equal(a[0].id, 's0');
});

test('andamento: la finestra si può cambiare', () => {
  const righe = [2, 4, 4].map((s, i) => parlato({ scioltezza: String(s), creata_il: `2026-11-0${i + 1}T10:00:00Z` }));
  assert.deepEqual(andamentoScioltezza(righe, 2).map((p) => p.media), [2, 3, 4]);
});

test('impressioni: percentuale senza i "non so", arrotondata', () => {
  const righe = [
    parlato({ impressione_confermata: 'true' }), parlato({ impressione_confermata: 'true' }),
    parlato({ impressione_confermata: 'false' }), parlato({ impressione_confermata: 'non_so' }),
    parlato({ impressione_confermata: 'una-scelta-mia' }), nonParlato(),
  ];
  assert.deepEqual(impressioni(righe), { confermate: 2, smentite: 1, nonSo: 2, percentuale: 67 });
  assert.equal(impressioni([parlato({ impressione_confermata: 'non_so' })]).percentuale, null, 'solo "non so" → nessuna %');
});

test('combo: le volte che ho parlato dall\'ultimo contatto; i "non parlato" non contano', () => {
  const t = (/** @type {number} */ g) => `2026-12-${String(g).padStart(2, '0')}T10:00:00Z`;
  assert.deepEqual(combo([]), { serie: 0, contatti: 0 });
  const righe = [
    parlato({ creata_il: t(1) }), parlato({ creata_il: t(2), contatto: null }), // non registrato: conta
    parlato({ creata_il: t(3), contatto: 'true', contatto_tipo: 'instagram' }), // azzera
    parlato({ creata_il: t(5) }), nonParlato({ creata_il: t(6) }), parlato({ creata_il: t(7), azione: 'dichiarato' }),
  ].reverse(); // in ordine sparso: conta la data
  assert.deepEqual(combo(righe), { serie: 2, contatti: 1 });
  assert.deepEqual(combo([...righe, parlato({ creata_il: t(8), contatto: 'true' })]), { serie: 0, contatti: 2 });
  assert.equal(riepilogo(righe).contatti, 1);
});

test('scelte personalizzate: luoghi aggiunti compaiono, gli archiviati solo se usati', () => {
  let cat = catalogoBase();
  const { opzioni, valore } = aggiungi(cat.luogo, 'Azienda', 'aaaaaaaa-1111-4111-8111-111111111111');
  cat = { ...cat, luogo: archivia(opzioni, 'fiera') };
  const r = perLuogo([parlato({ luogo: valore }), parlato({ luogo: valore })], cat);
  assert.deepEqual(r.map((l) => `${l.label}:${l.totale}`), ['Azienda:2', 'Palestra:0', 'Cassa:0', 'Bar:0', 'Centro:0', 'Altro:0']);
  const conFiera = perLuogo([parlato({ luogo: 'fiera' })], cat);
  assert.equal(conFiera[0].label, 'Fiera', 'archiviato ma usato: c\'è');
});
