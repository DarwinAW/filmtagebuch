// Schnelle Prüfung ohne Browser: node tests/check.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
let bad = 0; const no = m => { bad++; console.error('✗ ' + m); };
const files = []; (function walk(d) { for (const n of readdirSync(d)) { if (n.startsWith('.') || n === 'node_modules') continue; const p = join(d, n); statSync(p).isDirectory() ? walk(p) : files.push(relative(root, p)); } })(root);

// 1. Beide Sprachen haben dieselben Schlüssel, und jeder verwendete Text ist vorhanden
const de = (await import('../js/lang/de.js')).default, en = (await import('../js/lang/en.js')).default;
for (const k of Object.keys(de)) { if (!(k in en)) no('fehlt in en: ' + k); else if (typeof de[k] !== typeof en[k] || de[k].length !== en[k].length && typeof de[k] === 'function') no('unterschiedliche Art: ' + k); }
for (const k of Object.keys(en)) if (!(k in de)) no('fehlt in de: ' + k);
const code = files.filter(f => /^js\/[^/]+\.js$/.test(f) || f === 'index.html').map(read).join('\n');
const used = new Set([...code.matchAll(/data-(?:t|ph|al)="(\w+)"/g)].map(m => m[1]));
for (const k of used) if (!(k in de)) no('Text fehlt: ' + k);
for (const k of Object.keys(de)) if (!used.has(k) && !code.includes(`'${k}'`)) no('Text unbenutzt: ' + k);

// 2. Alle App-Dateien sind für den Offline-Betrieb gelistet
const list = [...read('sw.js').matchAll(/'((?:css|js|fonts|icons)\/[^']+|manifest\.webmanifest)'/g)].map(m => m[1]);
const app = files.filter(f => /^(css|js|fonts|icons)\//.test(f) && !f.endsWith('.txt'));
for (const f of app) if (!list.includes(f)) no('nicht offline verfügbar: ' + f);
for (const f of list) if (!files.includes(f)) no('gibt es nicht: ' + f);

// 3. Keine externen Adressen, keine Datendateien
for (const f of files.filter(f => /\.(js|css|html|webmanifest)$/.test(f))) if (/https?:\/\//.test(read(f))) no('externe Adresse in ' + f);
for (const f of files.filter(f => f !== 'package.json')) if (/\.(json|csv|pdf|xlsx|zip)$/i.test(f) || /sicherung|backup/i.test(f)) no('Datendatei im Repository: ' + f);
console.log(bad ? bad + ' Fehler' : `✓ alles in Ordnung (${Object.keys(de).length} Texte, ${app.length} Dateien)`); process.exit(bad ? 1 : 0);
