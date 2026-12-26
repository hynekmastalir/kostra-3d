import * as THREE from 'three';
import { buildRig } from './dance.js';
import { bones } from './data.js';

/* Pohyb kostry a svalů při dřepu, benchi a mrtvém tahu.
   Kosti se hýbou po segmentech (jako u tanců). Končetiny se dopočítávají: ruce k čince, chodidla na zem.
   Svaly se ohýbají s kostrou: každý vrchol patří až dvěma segmentům podle toho, ke které kosti má blíž. */

const R = Math.PI / 180;
const cl = (x, a, b) => Math.max(a, Math.min(b, x));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const BAR_HALF = 110;
const DISCS = [[25, '#c62d2a', 22.5, 2.7], [20, '#1f4f9c', 22.5, 2.2], [15, '#e3b81e', 22.5, 1.8], [10, '#2f8a46', 16, 1.9], [5, '#e8e8e8', 11.4, 1.6], [2.5, '#33383e', 9.5, 1.2], [1.25, '#9aa1a8', 8, 1]];

// ke kterým segmentům se smí vázat který sval
const ARM = ['torso', 'uarm', 'farm'];
const BY_KEY = {
  'pect-major': ['torso', 'uarm'], 'lat-dorsi': ['torso', 'pelvis', 'uarm'], trapezius: ['torso', 'head'], deltoid: ['torso', 'uarm'],
  supraspin: ['torso', 'uarm'], infraspin: ['torso', 'uarm'], 'teres-min': ['torso', 'uarm'], 'teres-maj': ['torso', 'uarm'], subscap: ['torso', 'uarm'], coracobr: ['torso', 'uarm'],
  biceps: ARM, triceps: ARM, brachialis: ['uarm', 'farm'], anconeus: ['uarm', 'farm'], psoas: ['torso', 'pelvis', 'thigh'],
  achilles: ['shank', 'foot'], 'it-tract': ['pelvis', 'thigh', 'shank'], inguinal: ['pelvis'], 'linea-alba': ['torso', 'pelvis'], 'flex-ret': ['farm', 'hand'],
};
const BY_REGION = {
  hlava: ['head'], krk: ['head', 'torso'], hrudnik: ['torso'], bricho: ['torso', 'pelvis'], zada: ['torso', 'pelvis', 'head'], rameno: ARM,
  predlokti: ['uarm', 'farm', 'hand'], hyzde: ['pelvis', 'thigh'], stehno: ['pelvis', 'thigh', 'shank'], lytko: ['thigh', 'shank', 'foot'], slachy: ['torso'],
};
const RADIUS = { pelvis: 10, torso: 11, head: 7, uarm: 3, farm: 2.5, hand: 2, thigh: 5, shank: 3.5, foot: 3 };

function segDist(p, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const t = cl(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / (abx * abx + aby * aby + abz * abz || 1), 0, 1);
  return Math.hypot(p.x - a.x - abx * t, p.y - a.y - aby * t, p.z - a.z - abz * t);
}

export function createAnim(viewer, muscleList) {
  let rig = null, skin = null, on = false, props = null, plates = null, platesKg = -1;
  const SEGS = ['pelvis', 'torso', 'head', 'uarmR', 'farmR', 'handR', 'uarmL', 'farmL', 'handL', 'thighR', 'shankR', 'footR', 'thighL', 'shankL', 'footL', 'fingR', 'fingL'];
  const M = Object.fromEntries(SEGS.map(s => [s, new THREE.Matrix4()]));

  function init() {
    if (rig) return;
    rig = buildRig(viewer.meshes);
    const P = rig.P;
    // prsty (bez palce) jako vlastní segment, aby se mohly ohnout kolem osy činky
    for (const [sd, name] of [['R', 'right'], ['L', 'left']]) {
      const ids = new Set(bones.filter(b => /phalanx/.test(b.en) && b.en.includes(`${name} `) && /finger/.test(b.en)).map(b => b.id));
      const all = rig.segMeshes['hand' + sd];
      rig.segMeshes['fing' + sd] = all.filter(m => ids.has(m.userData.id));
      rig.segMeshes['hand' + sd] = all.filter(m => !ids.has(m.userData.id));
      const prox = viewer.meshes.get(bones.find(b => b.en === `proximal phalanx of ${name} middle finger`).id).geometry.boundingBox;
      P['knuckle' + sd] = V((prox.min.x + prox.max.x) / 2, prox.max.y, (prox.min.z + prox.max.z) / 2);
    }
    // osy segmentů v klidové pozici (pro vázání svalů)
    const lines = { pelvis: [[P.hipR, P.hipL], [P.center, P.waist]], torso: [[P.waist, P.neck], [P.neck, P.shoulderR], [P.neck, P.shoulderL], [P.waist, P.shoulderR], [P.waist, P.shoulderL]], head: [[P.neck, P.neck.clone().add(V(0, 16, 1))]] };
    for (const s of ['R', 'L']) {
      lines['uarm' + s] = [[P['shoulder' + s], P['elbow' + s]]]; lines['farm' + s] = [[P['elbow' + s], P['wrist' + s]]];
      lines['hand' + s] = [[P['wrist' + s], P['wrist' + s].clone().add(V(0, -16, 0))]];
      lines['thigh' + s] = [[P['hip' + s], P['knee' + s]]]; lines['shank' + s] = [[P['knee' + s], P['ankle' + s]]];
      lines['foot' + s] = [[P['ankle' + s], P['ankle' + s].clone().add(V(0, -4, 16))]];
    }
    skin = [];
    const p = V();
    for (const m of muscleList) {
      const mesh = viewer.muscles.get(m.id); if (!mesh) continue;
      // GLTFLoader vrací prokládaná data; pro deformaci je rozdělíme do samostatných polí
      const geo = mesh.geometry, n = geo.attributes.position.count;
      for (const name of ['position', 'normal']) {
        const src = geo.attributes[name], arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { arr[i * 3] = src.getX(i); arr[i * 3 + 1] = src.getY(i); arr[i * 3 + 2] = src.getZ(i); }
        geo.setAttribute(name, new THREE.BufferAttribute(arr, 3));
      }
      const rest = geo.attributes.position.array.slice(), nrm = geo.attributes.normal.array.slice();
      const sd = m.side === 'pravá' ? ['R'] : m.side === 'levá' ? ['L'] : ['R', 'L'];
      const allowed = (BY_KEY[m.key] || BY_REGION[m.group]).flatMap(s => ['pelvis', 'torso', 'head'].includes(s) ? [s] : sd.map(x => s + x));
      const ia = new Uint8Array(n), ib = new Uint8Array(n), w = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        p.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
        let a = 0, b = 0, wa = 0, wb = 0;
        for (const s of allowed) {
          let d = 1e9; for (const [u, v] of lines[s]) d = Math.min(d, segDist(p, u, v));
          const k = 1 / Math.pow(Math.max(d - (RADIUS[s] ?? RADIUS[s.slice(0, -1)]), .6), 3), j = SEGS.indexOf(s);
          if (k > wa) { b = a; wb = wa; a = j; wa = k; } else if (k > wb) { b = j; wb = k; }
        }
        ia[i] = a; ib[i] = b; w[i] = wa / (wa + wb || 1);
      }
      skin.push({ mesh, geo, rest, nrm, ia, ib, w, box: geo.boundingBox, sphere: geo.boundingSphere });
    }
  }

  // ---------- matice segmentů ----------
  const tmp = new THREE.Matrix4(), tmp2 = new THREE.Matrix4(), X = V(1, 0, 0);
  // z klidové pozice: bod restPivot přesune do newPivot a otočí o rot
  const place = (out, rot, restPivot, newPivot) => out.makeTranslation(newPivot.x, newPivot.y, newPivot.z).multiply(rot).multiply(tmp2.makeTranslation(-restPivot.x, -restPivot.y, -restPivot.z));
  function basis(dir, normal) {
    const d = dir.clone().normalize(); const n = normal.clone().addScaledVector(d, -normal.dot(d)).normalize();
    return new THREE.Matrix4().makeBasis(d, n, d.clone().cross(n));
  }
  // otočení, které převede kost v klidu (dirR, normR) na novou polohu (dir, norm)
  const aim = (dirR, normR, dir, norm) => basis(dir, norm).multiply(basis(dirR, normR).transpose());
  function ik(S, H, l1, l2, hint) {
    const n = H.clone().sub(S); const d = cl(n.length(), Math.abs(l1 - l2) + .1, l1 + l2 - .02); n.normalize();
    const c = (l1 * l1 - l2 * l2 + d * d) / (2 * d), e = Math.sqrt(Math.max(0, l1 * l1 - c * c));
    const p = hint.clone().addScaledVector(n, -hint.dot(n)).normalize();
    return [S.clone().addScaledVector(n, c).addScaledVector(p, e), S.clone().addScaledVector(n, d)];
  }
  function arm(s, S, H, hint) {
    const P = rig.P, sr = P['shoulder' + s], er = P['elbow' + s], wr = P['wrist' + s];
    const [E, W] = ik(S, H, sr.distanceTo(er), er.distanceTo(wr), hint);
    const up = E.clone().sub(S), fo = W.clone().sub(E), n = up.clone().cross(fo); if (n.lengthSq() < 1) n.copy(hint).cross(up).negate();
    const nr = V(-1, 0, 0);
    place(M['uarm' + s], aim(er.clone().sub(sr), nr, up, n), sr, S);
    const rf = aim(wr.clone().sub(er), nr, fo, n);
    place(M['farm' + s], rf, er, E); place(M['hand' + s], rf, wr, W);
    M['fing' + s].copy(M['hand' + s]).multiply(place(tmp, new THREE.Matrix4().makeRotationX(-1.9), P['knuckle' + s], P['knuckle' + s]));
    return { E, W };
  }
  function leg(s, H, K, A, toeOut) {
    const P = rig.P, hr = P['hip' + s], kr = P['knee' + s], ar = P['ankle' + s];
    place(M['thigh' + s], aim(kr.clone().sub(hr), X, K.clone().sub(H), X), hr, H);
    place(M['shank' + s], aim(ar.clone().sub(kr), X, A.clone().sub(K), X), kr, K);
    place(M['foot' + s], new THREE.Matrix4().makeRotationY((s === 'R' ? -1 : 1) * toeOut * R), ar, A);
  }
  const legLen = () => { const P = rig.P; return [P.hipR.distanceTo(P.kneeR), P.kneeR.distanceTo(P.ankleR)]; };
  const sideX = s => s === 'R' ? -1 : 1;

  // pánev, trup a hlava: kyčle v bodě hip (y, z), sklon trupu q (rad)
  function trunk(hip, q, tilt) {
    const P = rig.P;
    place(M.pelvis, new THREE.Matrix4().makeRotationX(tilt), P.center, hip);
    M.torso.copy(M.pelvis).multiply(place(tmp, new THREE.Matrix4().makeRotationX(q - tilt), P.waist, P.waist));
    M.head.copy(M.torso).multiply(place(tmp, new THREE.Matrix4().makeRotationX(-q * .55), P.neck, P.neck));
  }

  // ---------- cviky; vrací polohu činky a kloubů ----------
  function squat(o, ph) {
    const P = rig.P, [t, s] = legLen(), g = rig.groundY, ankleY = P.ankleR.y, z0 = P.ankleR.z, mid = z0 + 7;
    const st = o.st, hx = Math.abs(P.hipR.x), lat = Math.max(0, st / 2 - hx), k = Math.sqrt(Math.max(.5, 1 - (lat / (s + t)) ** 2));
    const a = 34 * ph * R, b = o.dp * ph * R;
    const kny = ankleY + s * k * Math.cos(a), knz = z0 + s * k * Math.sin(a);
    const hip = V(0, kny + t * k * Math.cos(b), knz - t * k * Math.sin(b));
    const barRest = V(0, P.shoulderR.y + 1 - o.bar, P.shoulderR.z - 9);
    const lb = barRest.y - P.center.y;
    const q = Math.asin(cl((mid - hip.z) / lb, -.2, .95));
    trunk(hip, q, q * .75);
    const bar = barRest.clone().applyMatrix4(M.torso);
    const out = { bar, joints: {} };
    for (const sd of ['R', 'L']) {
      const x = sideX(sd), A = V(x * st / 2, ankleY, z0), H = P['hip' + sd].clone().applyMatrix4(M.pelvis);
      const K = V(x * (hx + (st / 2 - hx) * .62 + 4 * ph), kny, knz);
      leg(sd, H, K, A, cl(st / 3, 8, 32));
      const S = P['shoulder' + sd].clone().applyMatrix4(M.torso), hand = bar.clone().add(V(x * (Math.abs(S.x) + 15), -7, 3));
      arm(sd, S, hand, V(x * .5, -1, -.6));
      (out.joints['Koleno'] ??= []).push(K); (out.joints['Kyčel'] ??= []).push(H);
    }
    out.joints['Spodní záda'] = [V(0, P.waist.y + 4, P.waist.z).applyMatrix4(M.torso)];
    out.floor = g;
    return out;
  }
  function deadlift(o, ph) {
    const P = rig.P, [t, s] = legLen(), g = rig.groundY, ankleY = P.ankleR.y, z0 = P.ankleR.z, mid = z0 + 7;
    const st = o.st, hx = Math.abs(P.hipR.x), lat = Math.max(0, st / 2 - hx), k = Math.sqrt(Math.max(.5, 1 - (lat / (s + t)) ** 2));
    const sp = s * k, tp = t * k, sho = P.shoulderR, T = sho.y - P.center.y;
    const La = sho.distanceTo(P.elbowR) + P.elbowR.distanceTo(P.wristR) - .3, grip = 8.5;
    const gx = o.g / 2, dx = Math.max(0, gx - Math.abs(sho.x)), Ap = Math.sqrt(Math.max(100, La * La - dx * dx));
    const barLow = g + 22.5, y0 = barLow + grip + Ap, y1 = ankleY + (sp + tp + T) * .999;
    const want = { y: y0 + (y1 - y0) * ph, z: mid + 5 - 7 * ph };
    const a = (st > 50 ? 8 : 14) * R * Math.max(0, 1 - ph * 1.6);
    const kny = ankleY + sp * Math.cos(a), knz = z0 + sp * Math.sin(a);
    // kyčel z kolene a ramene; dvě upřesnění, protože se trup ohýbá i v pase
    let ty = want.y, tz = want.z, hip, q;
    for (let i = 0; i < 4; i++) {
      const vz = tz - knz, vy = ty - kny, r = Math.hypot(vz, vy), d = cl(r, Math.abs(T - tp) + .1, tp + T - .02);
      const c = (tp * tp - T * T + d * d) / (2 * d), h = Math.sqrt(Math.max(0, tp * tp - c * c)), uz = vz / r, uy = vy / r;
      hip = V(0, kny + c * uy + h * uz, knz + c * uz - h * uy);
      q = Math.atan2(tz - hip.z, ty - hip.y);
      trunk(hip, q, q * .75);
      const S = P.shoulderR.clone().applyMatrix4(M.torso);
      ty += want.y - S.y; tz += want.z - S.z;
    }
    const bar = V(0, barLow, mid);
    const out = { bar, joints: {} };
    for (const sd of ['R', 'L']) {
      const x = sideX(sd), A = V(x * st / 2, ankleY, z0), H = P['hip' + sd].clone().applyMatrix4(M.pelvis);
      const K = V(x * (hx + (st / 2 - hx) * .62), kny, knz);
      leg(sd, H, K, A, cl(st / 3, 8, 32));
      const S = P['shoulder' + sd].clone().applyMatrix4(M.torso);
      const hz = mid - S.z, hxs = x * gx - S.x, drop = Math.sqrt(Math.max(100, La * La - hz * hz - hxs * hxs));
      const hand = V(x * gx, Math.max(barLow + grip, S.y - drop), mid);
      arm(sd, S, hand, V(x, 0, -.4));
      bar.y = hand.y - grip;
      (out.joints['Koleno'] ??= []).push(K); (out.joints['Kyčel'] ??= []).push(H);
    }
    out.joints['Spodní záda'] = [V(0, P.waist.y + 4, P.waist.z).applyMatrix4(M.torso)];
    out.floor = g;
    return out;
  }
  const BENCH_Y = 45;
  function bench(o, ph) {
    const P = rig.P, g = rig.groundY, top = g + BENCH_Y;
    const lie = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    const back = 12;                                              // vzdálenost zad od osy těla
    const hip = V(0, top + back, P.center.z);
    place(M.pelvis, lie, P.center, hip); M.torso.copy(M.pelvis); M.head.copy(M.pelvis);
    const sho = P.shoulderR.clone().applyMatrix4(M.torso);
    const La = P.shoulderR.distanceTo(P.elbowR) + P.elbowR.distanceTo(P.wristR);
    const gx = o.g / 2, z = sho.z + 1 + 11 * (1 - ph);
    const lockY = sho.y + Math.sqrt(Math.max(100, La * La - (gx - Math.abs(sho.x)) ** 2 - (z - sho.z) ** 2)) + 8;
    const lowY = sho.y + 14;
    const bar = V(0, lowY + (lockY - lowY) * ph, z);
    const out = { bar, joints: {}, floor: g };
    const fl = o.fl * R;
    for (const sd of ['R', 'L']) {
      const x = sideX(sd), [t, s] = legLen();
      const H = P['hip' + sd].clone().applyMatrix4(M.pelvis), A = V(x * 26, g + (P.ankleR.y - g), hip.z + 30);
      const [K] = ik(H, A, t, s, V(x * .25, 1, .3));
      leg(sd, H, K, A, 14);
      const S = P['shoulder' + sd].clone().applyMatrix4(M.torso);
      const { E } = arm(sd, S, V(x * gx, bar.y - 8, bar.z), V(x * Math.sin(fl), -.8, Math.cos(fl)));
      (out.joints['Rameno'] ??= []).push(S); (out.joints['Loket'] ??= []).push(E);
    }
    return out;
  }

  // ---------- přenos na model ----------
  function deform() {
    const E = SEGS.map(s => M[s].elements);
    for (const sk of skin) {
      if (!sk.mesh.visible) continue;
      const { rest, nrm, ia, ib, w } = sk, pos = sk.geo.attributes.position.array, out = sk.geo.attributes.normal.array;
      for (let i = 0, j = 0; j < w.length; i += 3, j++) {
        const a = E[ia[j]], b = E[ib[j]], u = w[j], v = 1 - u;
        const x = rest[i], y = rest[i + 1], z = rest[i + 2], nx = nrm[i], ny = nrm[i + 1], nz = nrm[i + 2];
        pos[i] = u * (a[0] * x + a[4] * y + a[8] * z + a[12]) + v * (b[0] * x + b[4] * y + b[8] * z + b[12]);
        pos[i + 1] = u * (a[1] * x + a[5] * y + a[9] * z + a[13]) + v * (b[1] * x + b[5] * y + b[9] * z + b[13]);
        pos[i + 2] = u * (a[2] * x + a[6] * y + a[10] * z + a[14]) + v * (b[2] * x + b[6] * y + b[10] * z + b[14]);
        out[i] = u * (a[0] * nx + a[4] * ny + a[8] * nz) + v * (b[0] * nx + b[4] * ny + b[8] * nz);
        out[i + 1] = u * (a[1] * nx + a[5] * ny + a[9] * nz) + v * (b[1] * nx + b[5] * ny + b[9] * nz);
        out[i + 2] = u * (a[2] * nx + a[6] * ny + a[10] * nz) + v * (b[2] * nx + b[6] * ny + b[10] * nz);
      }
      sk.geo.attributes.position.needsUpdate = true; sk.geo.attributes.normal.needsUpdate = true;
    }
  }

  // ---------- rekvizity ----------
  const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .45, metalness: .35, ...extra });
  const cyl = (r, len, m, x, parent, seg = 28) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m); c.rotation.z = Math.PI / 2; c.position.x = x; parent.add(c); return c; };
  const box = (w, h, d, m, x, y, z, parent) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };
  function label(kg, color) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#0005'; g.lineWidth = 8;
    for (const r of [118, 44, 20]) { g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); }
    g.fillStyle = kg === 5 ? '#222' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 40px system-ui,sans-serif';
    g.fillText(kg, 58, 128); g.fillText(kg, 198, 128); g.font = 'bold 26px system-ui,sans-serif'; g.fillText('KG', 128, 58); g.fillText('KG', 128, 198);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const labels = new Map();
  function buildProps() {
    const root = new THREE.Group(), bar = new THREE.Group(), bench = new THREE.Group();
    const steel = mat('#b8c0c8', { metalness: .7, roughness: .3 });
    cyl(1.4, 132, steel, 0, bar);
    for (const q of [-1, 1]) { cyl(3.9, 3, steel, q * 67.5, bar); cyl(2.5, BAR_HALF - 69, steel, q * (69 + BAR_HALF) / 2, bar); }
    plates = new THREE.Group(); bar.add(plates);
    const g = rig.groundY, pad = mat('#2f3a47', { metalness: 0, roughness: .8 }), iron = mat('#4a545e');
    const headZ = rig.P.center.z - (rig.P.neck.y - rig.P.center.y) - 18, z1 = rig.P.center.z + 8;
    box(30, 7, z1 - headZ, pad, 0, g + BENCH_Y - 3.5, (z1 + headZ) / 2, bench);
    for (const z of [headZ + 8, z1 - 8]) box(8, BENCH_Y - 7, 6, iron, 0, g + (BENCH_Y - 7) / 2, z, bench);
    for (const x of [-62, 62]) box(5, BENCH_Y + 38, 5, iron, x, g + (BENCH_Y + 38) / 2, headZ + 16, bench);
    const floor = new THREE.GridHelper(280, 14, 0x8899aa, 0x8899aa); floor.position.y = g - .2; floor.material.transparent = true; floor.material.opacity = .3;
    root.add(bar, bench, floor); root.userData = { bar, bench };
    return root;
  }
  function loadBar(kg) {
    if (kg === platesKg) return; platesKg = kg;
    plates.traverse(o => o.geometry?.dispose()); plates.clear();
    for (const q of [-1, 1]) {
      let rest = (kg - 25) / 2, x = 69.2;
      for (const [w, color, r, th] of DISCS) while (rest >= w - .001 && x + th < 104) {
        if (!labels.has(w)) labels.set(w, [mat(color), mat('#fff', { map: label(w, color), metalness: .1 }), mat('#fff', { map: label(w, color), metalness: .1 })]);
        const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, th, 48), labels.get(w)); d.rotation.z = Math.PI / 2; d.position.x = q * (x + th / 2); plates.add(d);
        x += th + .15; rest -= w;
      }
      cyl(4, 5, mat('#c9ced4', { metalness: .7 }), q * (x + 2.5), plates);
    }
  }

  return {
    get active() { return on; },
    pose(ex, o, ph, kg) {
      init();
      if (!props) { props = buildProps(); viewer.scene.add(props); }
      if (!on) {
        on = true; props.visible = true;
        const huge = new THREE.Box3(V(-500, -500, -500), V(500, 500, 500));
        for (const sk of skin) { sk.geo.boundingBox = huge; sk.geo.boundingSphere = huge.getBoundingSphere(new THREE.Sphere()); sk.mesh.frustumCulled = false; }
        for (const list of Object.values(rig.segMeshes)) for (const m of list) { m.matrixAutoUpdate = false; m.frustumCulled = false; }
      }
      const out = (ex === 'bp' ? bench : ex === 'sq' ? squat : deadlift)(o, ph);
      for (const [name, list] of Object.entries(rig.segMeshes)) for (const m of list) { m.matrix.copy(M[name]); m.matrixWorldNeedsUpdate = true; }
      deform();
      loadBar(kg);
      props.userData.bar.position.copy(out.bar); props.userData.bench.visible = ex === 'bp';
      viewer.requestRender();
      return out;
    },
    reset() {
      if (!on) return; on = false; props.visible = false;
      for (const sk of skin) {
        sk.geo.attributes.position.array.set(sk.rest); sk.geo.attributes.normal.array.set(sk.nrm);
        sk.geo.attributes.position.needsUpdate = true; sk.geo.attributes.normal.needsUpdate = true;
        sk.geo.boundingBox = sk.box; sk.geo.boundingSphere = sk.sphere; sk.mesh.frustumCulled = true;
      }
      for (const list of Object.values(rig.segMeshes)) for (const m of list) { m.matrixAutoUpdate = true; m.frustumCulled = true; m.position.set(0, 0, 0); m.quaternion.identity(); m.updateMatrix(); m.matrixWorldNeedsUpdate = true; }
      viewer.requestRender();
    },
  };
}
