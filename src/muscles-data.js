import raw from './data/muscles.json';
import { bones } from './data.js';
import { norm } from './text.js';

export const REGIONS = [
  { id: 'hlava', name: 'Hlava' }, { id: 'krk', name: 'Krk' }, { id: 'hrudnik', name: 'Hrudník' }, { id: 'bricho', name: 'Břicho' }, { id: 'zada', name: 'Záda' },
  { id: 'rameno', name: 'Ramena a paže' }, { id: 'predlokti', name: 'Předloktí' }, { id: 'hyzde', name: 'Hýždě a kyčel' }, { id: 'stehno', name: 'Stehno' },
  { id: 'lytko', name: 'Lýtko a bérec' }, { id: 'slachy', name: 'Šlachy a vazy' },
];
export const regionName = id => REGIONS.find(r => r.id === id)?.name ?? id;

const regionHue = Object.fromEntries(REGIONS.map((r, i) => [r.id, Math.round(i * 360 / REGIONS.length)]));
// realistická barva: svaly červenohnědé s jemnou variací, šlachy a vazy světlé
const realOf = (m, i) => m.group === 'slachy' ? '#e6dcc0' : `hsl(${4 + (i * 7) % 9},${48 + (i * 5) % 12}%,${36 + (i * 11) % 9}%)`;
const distinctOf = (m, i) => `hsl(${regionHue[m.group]},${60 + (i % 3) * 8}%,${m.side === 'levá' ? 44 : 52}%)`;

export const muscles = raw.map((m, i) => ({
  ...m, order: i, real: realOf(m, i), distinct: distinctOf(m, i), color: realOf(m, i),
  label: m.side === 'střední' ? m.cs : `${m.cs}, ${m.side} strana`,
  hay: norm(`${m.cs} ${m.la} ${m.side} ${regionName(m.group)}`),
}));
export const mById = new Map(muscles.map(m => [m.id, m]));
// Sval se dvěma stranami = jedna položka seznamu
export const entries = [...new Set(muscles.map(m => m.key))].map(k => {
  const list = muscles.filter(m => m.key === k); const f = list[0];
  return { key: k, cs: f.cs, la: f.la, group: f.group, ids: list.map(m => m.id) };
});
export const byKey = new Map(entries.map(e => [e.key, e]));

// Kosti, které se vypínají spolu se svaly dané oblasti.
const BONE_RULES = {
  hlava: b => b.group === 'lebka', krk: b => /cervical vertebra|atlas|axis|hyoid/.test(b.en), hrudnik: b => b.group === 'hrudnik',
  bricho: b => /lumbar vertebra/.test(b.en), zada: b => b.group === 'pater' && b.en !== 'sacrum',
  rameno: b => /clavicle|scapula|humerus/.test(b.en), predlokti: b => b.group === 'horni' && !/clavicle|scapula|humerus/.test(b.en),
  hyzde: b => b.group === 'panev' || b.en === 'sacrum', stehno: b => /femur|patella/.test(b.en),
  lytko: b => b.group === 'dolni' && !/femur|patella/.test(b.en), slachy: () => false,
};
export const boneIdsOfRegion = r => bones.filter(BONE_RULES[r]).map(b => b.id);

export function searchMuscles(query, limit = 8) {
  const q = norm(query); if (!q) return [];
  const toks = q.split(' '); const res = [];
  for (const e of entries) {
    const hay = norm(`${e.cs} ${e.la} ${regionName(e.group)}`);
    if (!toks.every(t => hay.includes(t))) continue;
    const name = norm(e.cs); let s = 0;
    if (name.startsWith(q)) s += 50; for (const t of toks) if (name.split(' ').some(w => w.startsWith(t))) s += 10;
    res.push({ e, s });
  }
  res.sort((a, b) => b.s - a.s); return res.slice(0, limit).map(r => r.e);
}
