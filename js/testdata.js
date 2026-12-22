// Nur für den Mini-Test: erfundene Filme, Kinos und Namen in realistischer Menge.
const A = ['Der letzte', 'Der rote', 'Der stille', 'Der gläserne', 'Der ferne', 'Der verlorene', 'Der gelbe', 'Der blinde', 'Der zweite', 'Der goldene', 'Der kalte', 'Der singende', 'Der dritte', 'Der schiefe', 'Der blaue', 'Der alte', 'Der müde', 'Der schnelle'];
const B = ['Leuchtturm', 'Sommer', 'Koffer', 'Kapitän', 'Garten', 'Zeuge', 'Zug', 'Winter', 'Uhrmacher', 'Berg', 'Brief', 'Tänzer', 'Mond', 'Fluss', 'Gast', 'Regenschirm', 'Zirkus', 'Bäcker', 'Turm', 'Hafen'];
const V = ['Lichtspiele Mondgasse', 'Kino Morgenstern', 'Palast am Ring', 'Astra-Lichtspielhaus Nord', 'Filmtheater Krähenfeld', 'Kino Kupferdach', 'Orion', 'Sternwarte Open Air', 'Kino Zur Alten Weberei', 'Metropol Falkenau', 'Capitol Seestern', 'Bellevue', 'Kino am Hang', 'Roxy Lindental', 'Kleines Haus', 'Panorama Silberwald', 'Rialto'];
const P = ['Adelheid', 'Balduin', 'Cosima', 'Dagobert', 'Edeltraud', 'Friedbert', 'Gundula', 'Hartwig', 'Isolde', 'Jodokus', 'Kunigunde', 'Leberecht', 'Mechthild', 'Notburga', 'Ottokar', 'Philomena', 'Quirin', 'Roswitha', 'Sieglinde', 'Traugott', 'Ulrike'];

export function testData() {
  let s = 7;
  const rnd = n => (s = (s * 48271) % 2147483647) % n;
  const at = new Date().toISOString();
  const venues = V.map((name, i) => ({ id: 'test-v' + i, name, city: 'Teststadt ' + (i % 4 + 1), country: i % 5 === 4 ? 'DE' : 'AT', note: '', lat: null, lon: null, active: true, updatedAt: at }));
  const people = P.map((name, i) => ({ id: 'test-p' + i, name, active: true, linkedUserId: null, updatedAt: at }));
  const entries = [], seen = new Set(), day = 864e5, start = Date.now() - 1100 * day;
  for (let i = 0; i < 550; i++) {
    const title = A[rnd(A.length)] + ' ' + B[rnd(B.length)], cinema = i % 7 === 3;
    const date = new Date(start + i * 1.99 * day).toISOString().slice(0, 10);
    const personIds = cinema ? [...new Set([rnd(21) % (rnd(20) + 1), rnd(21)].slice(0, rnd(3)))].map(n => 'test-p' + n) : [];
    entries.push({ id: 'test-e' + i, title, date, seq: i + 1, isNew: !seen.has(title), cinema, venueId: cinema ? 'test-v' + rnd(rnd(17) + 1) : null, personIds, createdAt: at, updatedAt: at, deletedAt: null });
    seen.add(title);
  }
  return { entries, venues, people };
}
export const isTest = id => String(id).startsWith('test-');
