// STL (BodyParts3D) -> GLB se svaly a šlachami: jeden mesh na sval a stranu, pojmenovaný „klíč_strana“ (např. biceps_pravá).
// Použití: node tools/build-muscles.mjs <parts_list_e.txt> <složka_se_STL_svalů> [poměr_zjednodušení]
// Souřadnice a střed jsou stejné jako u kostry (tools/build-model.mjs ukládá střed do tools/center.json).
import fs from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';
import { CATALOG } from './muscle-catalog.mjs';

const [list, dir, ratioArg] = process.argv.slice(2);
if (!list || !dir) { console.error('Použití: node tools/build-muscles.mjs <parts_list_e.txt> <složka> [poměr]'); process.exit(1); }
const RATIO = parseFloat(ratioArg ?? '0.04');
const MIN_TRI = 400;
await MeshoptSimplifier.ready;
const center = JSON.parse(fs.readFileSync(new URL('./center.json', import.meta.url)));
const SCALE = 0.1;
const tf = (x, y, z) => [x * SCALE - center[0], z * SCALE - center[1], -y * SCALE - center[2]];

const rows = fs.readFileSync(list, 'utf8').split('\n').slice(1).filter(Boolean).map(l => l.split('\t'));
const byName = new Map(rows.map(r => [r[1].replace(/^"|"$/g, '').toLowerCase(), r[0].replace(/^"|"$/g, '')]));

function readStl(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(80);
  const map = new Map(); const pos = []; const idx = [];
  for (let t = 0; t < n; t++) {
    const o = 84 + t * 50 + 12; const tri = [];
    for (let v = 0; v < 3; v++) {
      const x = b.readFloatLE(o + v * 12), y = b.readFloatLE(o + v * 12 + 4), z = b.readFloatLE(o + v * 12 + 8);
      const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
      let i = map.get(key); if (i === undefined) { i = pos.length / 3; map.set(key, i); pos.push(x, y, z); }
      tri.push(i);
    }
    if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) idx.push(...tri);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}
function compact(pos, idx) {
  const remap = new Int32Array(pos.length / 3).fill(-1); const out = []; let n = 0; const ni = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) { const v = idx[i]; if (remap[v] < 0) { remap[v] = n++; out.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } ni[i] = remap[v]; }
  return { pos: new Float32Array(out), idx: ni };
}
function normals(pos, idx) {
  const nrm = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { nrm[k] += nx; nrm[k + 1] += ny; nrm[k + 2] += nz; }
  }
  for (let i = 0; i < nrm.length; i += 3) { const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1; nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l; }
  return nrm;
}

const doc = new Document(); const buffer = doc.createBuffer();
const scene = doc.createScene('svaly'); doc.getRoot().setDefaultScene(scene);
const meta = []; let triIn = 0, triOut = 0;
const SIDES = { right: 'pravá', left: 'levá' };
for (const [group, key, cs, la, desc, tpls] of CATALOG) {
  const variants = tpls.some(t => t[0].includes('{s}')) ? ['right', 'left'] : [null];
  for (const s of variants) {
    const pos = [], idx = []; let off = 0;
    for (const [t] of tpls) {
      const name = (s ? t.replace('{s}', s) : t).toLowerCase();
      const id = byName.get(name); if (!id) { console.warn('Chybí v seznamu:', name); continue; }
      const f = `${dir}/${id}.stl`; if (!fs.existsSync(f)) { console.warn('Chybí STL:', id, name); continue; }
      const r = readStl(f); triIn += r.idx.length / 3;
      for (const v of r.pos) pos.push(v);
      for (const v of r.idx) idx.push(v + off);
      off += r.pos.length / 3;
    }
    if (!idx.length) { console.warn('Prázdné:', key, s); continue; }
    let P = new Float32Array(pos), I = new Uint32Array(idx);
    const target = Math.max(MIN_TRI * 3, Math.floor(I.length * RATIO / 3) * 3);
    if (I.length > target) { const [simp] = MeshoptSimplifier.simplify(I, P, 3, target, 0.03, []); ({ pos: P, idx: I } = compact(P, simp)); }
    else ({ pos: P, idx: I } = compact(P, I));
    const q = new Float32Array(P.length);
    for (let i = 0; i < P.length; i += 3) { const [x, y, z] = tf(P[i], P[i + 1], P[i + 2]); q[i] = x; q[i + 1] = y; q[i + 2] = z; }
    triOut += I.length / 3;
    const id = `${key}_${s ? SIDES[s] : "střední"}`;
    const A = doc.createAccessor().setType('VEC3').setArray(q).setBuffer(buffer);
    const N = doc.createAccessor().setType('VEC3').setArray(normals(q, I)).setBuffer(buffer);
    const X = doc.createAccessor().setType('SCALAR').setArray(q.length / 3 < 65536 ? new Uint16Array(I) : I).setBuffer(buffer);
    const prim = doc.createPrimitive().setAttribute('POSITION', A).setAttribute('NORMAL', N).setIndices(X);
    scene.addChild(doc.createNode(id).setMesh(doc.createMesh(id).addPrimitive(prim)));
    meta.push({ id, key, group, side: s ? SIDES[s] : 'střední', cs, la, desc, parts: tpls.map(t => t[1]).filter(Boolean) });
  }
}
const out = new URL('../public/models/svaly.glb', import.meta.url).pathname;
await new NodeIO().write(out, doc);
fs.writeFileSync(new URL('../src/data/muscles.json', import.meta.url), JSON.stringify(meta));
console.log(`svalů (meshů): ${meta.length}, trojúhelníků ${triIn} -> ${triOut}, soubor ${(fs.statSync(out).size / 1048576).toFixed(2)} MB`);
