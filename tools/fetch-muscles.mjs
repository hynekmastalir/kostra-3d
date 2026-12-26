// Stáhne STL modely svalů z katalogu (tools/muscle-catalog.mjs) z BodyParts3D.
// Použití: node tools/fetch-muscles.mjs <seznam_parts_list_e.txt> <cílová_složka>
// Seznam názvů: https://raw.githubusercontent.com/Kevin-Mattheus-Moerman/BodyParts3D/master/assets/BodyParts3D_data/parts_list_e.txt
import fs from 'node:fs';
import { CATALOG } from './muscle-catalog.mjs';
const [list, dir] = process.argv.slice(2);
if (!list || !dir) { console.error('Použití: node tools/fetch-muscles.mjs <parts_list_e.txt> <složka>'); process.exit(1); }
const rows = fs.readFileSync(list, 'utf8').split('\n').slice(1).filter(Boolean).map(l => l.split('\t'));
const byName = new Map(rows.map(r => [r[1].replace(/^"|"$/g, '').toLowerCase(), r[0].replace(/^"|"$/g, '')]));
const ids = new Set();
for (const [, , , , , tpls] of CATALOG) for (const [t] of tpls) for (const s of (t.includes('{s}') ? ['right', 'left'] : [null])) {
  const id = byName.get((s ? t.replace('{s}', s) : t).toLowerCase()); if (id) ids.add(id); else console.warn('Chybí v seznamu:', t, s || '');
}
fs.mkdirSync(dir, { recursive: true });
const B = 'https://raw.githubusercontent.com/Kevin-Mattheus-Moerman/BodyParts3D/master/assets/BodyParts3D_data/stl/';
const q = [...ids];
await Promise.all(Array.from({ length: 10 }, async () => {
  while (q.length) {
    const id = q.pop(), f = `${dir}/${id}.stl`;
    if (fs.existsSync(f) && fs.statSync(f).size > 200) continue;
    const r = await fetch(B + id + '.stl');
    if (!r.ok) { console.warn('Nelze stáhnout', id, r.status); continue; }
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
}));
console.log('Hotovo, modelů:', ids.size);
