// Erstes Verbinden eines Geräts mit dem Konto, nur erfundene Daten: node tests/join.mjs
import assert from 'node:assert/strict';
import { joinFirst, live } from '../js/model.js';
import { newer } from '../js/store.js';
const A = '2026-01-01T10:00:00.000Z', B = '2026-02-01T10:00:00.000Z', N = '2026-03-01T10:00:00.000Z';
const e = (id, title, date, seq, o = {}) => ({ id, title, date, seq, isNew: true, cinema: false, venueId: null, personIds: [], createdAt: A, updatedAt: A, deletedAt: null, ...o });
const v = (id, name, o = {}) => ({ id, name, city: 'Teststadt', country: 'AT', note: '', lat: 1, lon: 1, active: true, updatedAt: A, ...o }), p = (id, name) => ({ id, name, active: true, linkedUserId: null, updatedAt: A });
const R = { entries: [e('a', 'Alpha', '2026-01-02', 1), e('b', 'Beta', '2026-01-10', 2), e('c', 'Gamma', '2026-01-20', 3, { deletedAt: B, updatedAt: B }), e('t', 'Zwilling', '2026-01-25', 4)], venues: [v('v1', 'Lichtspiele')], people: [p('p1', 'Adelheid')] };
const none = { entries: [], venues: [], people: [] };
let r = joinFirst(none, R, N, newer); assert.deepEqual([r.entries.length, r.dirty], [4, {}]);                 // leeres Gerät: nur laden
r = joinFirst(R, none, N, newer); assert.deepEqual([r.entries.length, Object.keys(r.dirty).length], [4, 6]);  // leeres Konto: alles hochladen
const L = { entries: [e('c', 'Gamma', '2026-01-20', 3), e('b', 'Beta neu', '2026-01-10', 2, { updatedAt: B }), e('x', 'Kinofilm', '2026-01-05', 1, { cinema: true, venueId: 'w1', personIds: ['q1', 'q2'] }), e('u', 'Zwilling', '2026-01-25', 2)], venues: [v('w1', 'lichtspiele'), v('w2', 'Anderswo')], people: [p('q1', 'Adelheid'), p('q2', 'Balduin')] };
r = joinFirst(L, R, N, newer); const get = id => r.entries.find(x => x.id === id);
assert.ok(get('c').deletedAt);                                             // im Konto gelöscht bleibt gelöscht
assert.equal(get('b').title, 'Beta neu'); assert.ok(!get('u') && get('t'));
assert.deepEqual([get('x').venueId, get('x').personIds], ['v1', ['p1', 'q2']]);
assert.deepEqual([r.venues.map(x => x.id).sort(), r.people.map(x => x.id).sort()], [['v1', 'w2'], ['p1', 'q2']]);
assert.deepEqual(live(r).map(x => x.id), ['a', 'x', 'b', 't']);
for (const k in r.dirty) { const [kind, id] = k.split(':'); assert.equal(r[kind].find(x => x.id === id).updatedAt, r.dirty[k]); }
assert.ok(!('entries:a' in r.dirty) && 'entries:x' in r.dirty && 'venues:w2' in r.dirty);
console.log('✓ Erstes Verbinden in Ordnung');
