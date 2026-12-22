// Zusammenführen einer Sicherung mit vorhandenen Filmen: node tests/merge.mjs (erfundene Daten)
import assert from 'node:assert/strict';
import { mergeData, live, statsOf } from '../js/model.js';
const A = '2026-01-01T00:00:00.000Z', B = '2026-02-01T00:00:00.000Z', N = '2026-03-01T00:00:00.000Z';
const e = (id, title, date, seq, o = {}) => ({ id, title, date, seq, isNew: false, cinema: false, venueId: null, personIds: [], createdAt: A, updatedAt: A, deletedAt: null, ...o });
const v = (id, name, city, o = {}) => ({ id, name, city, country: 'AT', note: '', lat: 48, lon: 16, active: true, updatedAt: A, ...o });
const p = (id, name, o = {}) => ({ id, name, active: true, linkedUserId: null, updatedAt: A, ...o });
const file = { venues: [v('f1', 'Kino Morgenstern', 'Teststadt'), v('f2', 'Orion', 'Probedorf')], people: [p('q1', 'Cosima'), p('q2', 'Balduin')], entries: [
  e('a', 'Mond', '2023-05', 1), e('b', 'Mond', '2023-05', 2), e('c', 'Zug', '2026-01-10', 1, { cinema: true, venueId: 'f1', personIds: ['q1', 'q2'] }), e('d', 'Turm', '2026-01-20', 2), e('x', 'Alt', '2026-01-25', 3, { deletedAt: A })] };
const mine = { venues: [v('m1', 'kino morgenstern', 'Teststadt', { active: false, lat: null, lon: null })], people: [p('n1', 'cosima')], entries: [
  e('m', 'MOND', '2023-05', 1), e('n', 'Garten', '2026-01-15', 1), e('o', 'Zug', '2026-01-10', 2)] };
const before = JSON.stringify([mine, file]), r = mergeData(mine, file, N), L = live(r), get = id => r.entries.find(x => x.id === id);
assert.equal(JSON.stringify([mine, file]), before, 'Ausgangsdaten bleiben unberührt');
assert.deepEqual([r.added, r.same, L.length], [3, 1, 6]);                                                   // ein „Mond“ ist schon da, der zweite kommt dazu
assert.deepEqual(L.filter(x => x.date > '2026').map(x => x.date), ['2026-01-10', '2026-01-10', '2026-01-15', '2026-01-20']);
assert.deepEqual([get('c').venueId, get('c').personIds], ['m1', ['n1', 'q2']]);                              // gleiche Namen werden verbunden
assert.deepEqual([r.venues.length, r.people.length, r.venues[0].active, r.venues[0].lat], [2, 2, true, 48]);
assert.equal(new Set(r.entries.map(x => x.id)).size, r.entries.length);
const again = mergeData(r, file, N); assert.deepEqual([again.added, again.same, live(again).length], [1 - 1, 4, 6]);   // zweites Einspielen ändert nichts
const gone = { ...file, entries: file.entries.map(x => x.id === 'd' ? { ...x, deletedAt: B, updatedAt: B } : x) }, back = mergeData(gone, file, N);
assert.deepEqual([back.added, live(back).length], [1, 4]);                                                   // Gelöschtes kommt aus der Sicherung zurück
const newer = mergeData({ ...file, entries: file.entries.map(x => x.id === 'd' ? { ...x, title: 'Neuer Turm', updatedAt: B } : x) }, file, N); assert.equal(newer.entries.find(x => x.id === 'd').title, 'Neuer Turm');
const empty = mergeData({ entries: [], venues: [], people: [] }, file, N); assert.deepEqual(statsOf(empty, live(empty)), statsOf(file, live(file)));
console.log('✓ Zusammenführen in Ordnung');
