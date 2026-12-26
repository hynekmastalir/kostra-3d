// Výpočet pák (vzdálenost kloubu od svislice činky, cm) pro dřep, bench press a mrtvý tah.
// Zjednodušený 2D model v bočním pohledu převzatý z figuríny: délky kostí se berou z „Mých měr“.
const R = Math.PI / 180;
const cl = (x, a, b) => Math.max(a, Math.min(b, x));

// Moje míry (cm). Klíče s mark „d“ vstupují do výpočtu pák, ostatní se jen ukládají a zobrazují.
export const MIRY = [
  ['s', 'Délka lýtka (pata – koleno)', 56, true], ['t', 'Délka stehna (koleno – konec hýždí)', 64, true], ['T', 'Délka trupu (kyčel – konec ramene)', 65, true],
  ['u', 'Nadloktí (rameno – loket)', 38, true], ['f', 'Předloktí (loket – zápěstí)', 29.5, true], ['h', 'Ruka (zápěstí – konec prsteníčku)', 22, true],
  ['W', 'Šířka ramen (od konce ke konci)', 53, true],
  ['chod', 'Chodidlo', 28], ['oLytko', 'Obvod lýtka', 40], ['oKotnik', 'Obvod kotníku', 27], ['oKoleno', 'Obvod kolene', 40], ['oStehno', 'Obvod stehna', 67],
  ['boky', 'Boky', 108], ['pas', 'Pas', 91], ['hrudnik', 'Obvod hrudníku', 108], ['oPaze', 'Obvod paže (biceps + triceps)', 43], ['rozpeti', 'Rozpětí paží', 186],
  ['oKrk', 'Obvod krku', 40], ['dKrk', 'Délka krku', 13],
];
export const defaultMiry = () => Object.fromEntries(MIRY.map(m => [m[0], m[2]]));

// Cviky: parametry (klíč: [výchozí, název, min, max]) a fáze pohybu.
export const CVIKY = {
  sq: { name: 'Dřep', max: 180, phase: 'Fáze pohybu: 0 = stoj, 100 = dole', phDefault: 1,
    c: { st: [40, 'Šířka postoje (cm)', 20, 90], dp: [100, 'Hloubka (sklon stehna °)', 60, 120], bar: [0, 'Osa níž na zádech (cm)', 0, 10] },
    joints: ['Koleno', 'Kyčel', 'Spodní záda'] },
  bp: { name: 'Bench press', max: 120, phase: 'Fáze pohybu: 0 = tyč na hrudi, 100 = vzpřim', phDefault: 0,
    c: { g: [65, 'Šířka úchopu (cm)', 35, 81], fl: [55, 'Lokty od těla (°)', 20, 90] },
    joints: ['Rameno', 'Loket'] },
  dl: { name: 'Mrtvý tah', max: 200, phase: 'Fáze pohybu: 0 = dole, 100 = lockout', phDefault: 0,
    c: { st: [25, 'Šířka postoje (cm)', 15, 100], g: [48, 'Šířka úchopu (cm)', 30, 81] },
    joints: ['Koleno', 'Kyčel', 'Spodní záda'] },
};

// Páky v cm pro daný cvik, míry D, hodnoty posuvníků o a fázi ph (0–1).
export function levers(ex, D, o, ph) {
  const mid = 8;
  if (ex === 'bp') {
    const u = D.u, f = D.f + D.h * .4, W = D.W / 2, g = o.g / 2, fl = o.fl * R, A = (u + f) * .999;
    const z = 2 + 10 * (1 - ph), top = Math.sqrt(Math.max(1, A * A - (g - W) ** 2 - z * z)), h = 14 + (top - 14) * ph;
    const d = [g - W, h, z], len = Math.hypot(...d), r = cl(len, Math.abs(u - f) + .1, A), n = d.map(q => q / len);
    const c = (u * u - f * f + r * r) / (2 * r), e = Math.sqrt(Math.max(0, u * u - c * c));
    let p = [Math.sin(fl), -.8, Math.cos(fl)]; const k = p[0] * n[0] + p[1] * n[1] + p[2] * n[2]; p = p.map((q, i) => q - k * n[i]);
    const pl = Math.hypot(...p), E = [W, 0, 0].map((q, i) => q + n[i] * c + p[i] / pl * e);
    return [Math.hypot(g - W, z), Math.hypot(E[0] - g, E[2] - z)];
  }
  const st = o.st, lat = Math.max(0, st / 2 - 10), s = D.s, t = D.t, T = D.T;
  const k = Math.sqrt(Math.max(.4, 1 - (lat / (s + t)) ** 2)), sp = s * k, tp = t * k;
  let kn, hip, sh;
  if (ex === 'sq') {
    const a = 34 * ph * R, b = o.dp * ph * R, Tb = T - o.bar;
    kn = [sp * Math.sin(a), sp * Math.cos(a)];
    hip = [kn[0] - tp * Math.sin(b), kn[1] + tp * Math.cos(b)];
    const q = Math.asin(cl((mid - hip[0]) / Tb, -.2, .97));
    sh = [hip[0] + T * Math.sin(q), hip[1] + T * Math.cos(q)];
  } else {
    const g = Math.max(0, o.g / 2 - D.W / 2), A = D.u + D.f + D.h / 2, Ap = Math.sqrt(A * A - g * g);
    const y0 = 14.5 + Ap, y1 = (sp + tp + T) * .999, x = 11 - 9 * ph;
    sh = [x, y0 + (y1 - y0) * ph];
    const a = (st > 50 ? 8 : 14) * R * Math.max(0, 1 - ph * 1.6);
    kn = [sp * Math.sin(a), sp * Math.cos(a)];
    const dx = sh[0] - kn[0], dy = sh[1] - kn[1], r = Math.hypot(dx, dy), d = cl(r, Math.abs(T - tp) + .1, tp + T - .01);
    const c = (tp * tp - T * T + d * d) / (2 * d), h = Math.sqrt(Math.max(0, tp * tp - c * c)), ux = dx / r, uy = dy / r;
    hip = [kn[0] + c * ux - h * uy, kn[1] + c * uy + h * ux];
  }
  const low = hip[0] + (sh[0] - hip[0]) * .2;
  return [Math.abs(kn[0] - mid), Math.abs(hip[0] - mid), Math.abs(low - mid)];
}

// Min a max páky přes celý pohyb (vzorkování fáze).
export function range(ex, D, o) {
  const n = levers(ex, D, o, 0).length, mn = Array(n).fill(1e9), mx = Array(n).fill(-1e9);
  for (let i = 0; i <= 50; i++) levers(ex, D, o, i / 50).forEach((v, j) => { mn[j] = Math.min(mn[j], v); mx[j] = Math.max(mx[j], v); });
  return { min: mn, max: mx };
}

// Zapojení svalů: 0 = nic, 1 = pomáhá, 2 = hodně, 3 = hlavní (podle skupin svalů).
export function activation(ex, o) {
  if (ex === 'sq') { const low = o.bar > 4; return { rc: 1, gm: 2, qu: 3, gl: 3, ad: o.st > 55 ? 3 : 2, er: low ? 3 : 2, ha: low ? 2 : 1, ca: 1, ab: 1, tr: 1, la: 1 }; }
  if (ex === 'dl') { const su = o.st > 50; return { rc: 1, gm: 1, gl: 3, ha: su ? 2 : 3, er: su ? 2 : 3, qu: su ? 3 : 2, ad: su ? 3 : 1, la: 2, tr: 2, fo: 2, ab: 1, ca: 1 }; }
  const g = o.g; return { sa: 1, rc: 1, pe: g < 50 ? 2 : 3, tc: g > 68 ? 2 : 3, de: 2, la: 1, fo: 1, bi: 1, tr: 1, gl: 1, qu: 1 };
}
export const ROLE = [0, .4, .7, 1];
export const load = (lvl, kg, max) => ROLE[lvl || 0] * cl(kg / max, 0, 1.1);

export const SKUPINY = {
  sa: ['Pilovitý sval', ['serr-ant']], rc: ['Rotátorová manžeta', ['supraspin', 'infraspin', 'teres-min', 'subscap']], gm: ['Střední hýždě', ['glut-med']],
  qu: ['Čtyřhlavý sval stehenní', ['rect-fem', 'vast-lat', 'vast-med', 'vast-int']], gl: ['Hýždě', ['glut-max', 'glut-min']],
  ha: ['Zadní stehno (hamstringy)', ['biceps-fem', 'semitend', 'semimemb']], ad: ['Přitahovače (vnitřní stehno)', ['add-long', 'add-brev', 'add-magn', 'gracilis', 'pectineus']],
  ca: ['Lýtka', ['gastroc', 'soleus']], er: ['Vzpřimovače páteře', ['iliocost', 'longissimus', 'spinalis', 'multifidus', 'semispinalis']],
  la: ['Široký zádový a velký oblý', ['lat-dorsi', 'teres-maj']], tr: ['Trapézy', ['trapezius']], ab: ['Břicho', ['rect-abd', 'obl-ext', 'obl-int', 'transv-abd']],
  pe: ['Prsní svaly', ['pect-major', 'pect-minor']], de: ['Ramena (deltový sval)', ['deltoid']], tc: ['Triceps', ['triceps']],
  bi: ['Biceps a hluboký sval pažní', ['biceps', 'brachialis', 'coracobr']], fo: ['Předloktí a úchop', ['fcr', 'fcu', 'fds', 'fdp', 'fpl', 'brachiorad', 'ecrl', 'ecrb', 'ed', 'ecu']],
};

// Barva od zelené (nejmenší) po červenou (největší).
export const leverColor = m => `hsl(${Math.round(120 * (1 - Math.min(m / 30, 1)))},75%,45%)`;
export const loadColor = x => `hsl(${Math.round(120 * (1 - cl(x, 0, 1)))},78%,${Math.round(46 - 4 * cl(x, 0, 1))}%)`;
