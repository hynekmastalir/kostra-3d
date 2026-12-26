import { byId } from './data.js';
import { muscles, mById, entries, byKey, REGIONS, regionName, boneIdsOfRegion, searchMuscles } from './muscles-data.js';
import { MIRY, defaultMiry, CVIKY, levers, range, activation, load, SKUPINY, leverColor, loadColor, ROLE } from './cviceni.js';
import { store } from './storage.js';
import * as THREE from 'three';
import { createAnim } from './anim.js';
import { $, $$, esc } from './ui.js';

export function createMuscles(ctx) {
  const { viewer } = ctx;
  const root = $('#view-muscles'), info = $('#info');
  const cfg = Object.assign({ color: 'real', ghost: true, strength: 0.85, bones: 100, withBones: true, side: 'obě' }, store.get('muscles', {}));
  const D = Object.assign(defaultMiry(), store.get('miry', {}));
  const par = store.get('cvik', {});           // hodnoty posuvníků a vah pro každý cvik
  const P = ex => par[ex] ??= { kg: 150, max: CVIKY[ex].max, ...Object.fromEntries(Object.entries(CVIKY[ex].c).map(([k, v]) => [k, v[0]])) };
  const saveCfg = () => store.set('muscles', cfg), savePar = () => store.set('cvik', par);
  const off = new Set();                       // svaly skryté uživatelem (id)
  let selected = null, ex = null, ph = 0, anim = 0, loads = {}, camBack = null;
  const body = createAnim(viewer, muscles);

  root.innerHTML = `
    <div class="section search">
      <label class="field"><span>Hledat sval</span>
        <input id="mq" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="např. biceps, hýžďový, lýtko…" aria-controls="msug"></label>
      <ul id="msug" class="suggest" role="listbox" hidden></ul>
    </div>
    <div class="section">
      <h3>Cvičení: zátěž a páky</h3>
      <div class="seg" id="ex"><button data-v="">Vypnuto</button>${Object.entries(CVIKY).map(([k, c]) => `<button data-v="${k}">${c.name}</button>`).join('')}</div>
      <div id="ex-box" hidden>
        <div class="row ex-weights" style="margin-top:8px">
          <label class="field grow"><span>Váha na čince (kg)</span><input type="number" id="kg" min="20" max="400" step="2.5" inputmode="decimal"></label>
          <label class="field grow"><span>Tvoje maximum (kg)</span><input type="number" id="max" min="20" max="400" step="2.5" inputmode="decimal"></label>
        </div>
        <div id="sliders"></div>
        <div class="row"><button class="btn small" id="play">⏸ Zastavit pohyb</button></div>
        <div class="seg" id="views"><button data-a="1.5708">Z boku</button><button data-a="0">Zepředu</button><button data-a="3.1416">Zezadu</button><button data-a="0.8">Šikmo</button></div>
        <h3 style="margin-top:12px">Páky na klouby</h3>
        <div id="levers"></div>
        <p class="muted small">Páka = vodorovná vzdálenost kloubu od svislice činky. Zelená je krátká, červená dlouhá (30 cm a víc). Čísla se počítají z tvých měr; 3D kostra má vlastní proporce, takže úsečky na modelu jsou jen přibližné.</p>
        <h3>Zatížení svalů</h3>
        <div id="loads"></div>
        <p class="muted small">Orientační odhad (role svalu × váha vůči maximu), ne měření.</p>
      </div>
      <details class="miry"><summary>Moje míry (cm)</summary><div id="miry"></div><button class="btn small" id="miry-reset">Vrátit původní</button></details>
    </div>
    <div class="section">
      <h3>Barvy</h3>
      <div class="seg" id="mcolors"><button data-v="real">Realistické</button><button data-v="distinct">Podle částí</button></div>
      <label class="check"><input type="checkbox" id="mghost"> <span>Vybraný sval plný, ostatní vyblednou</span></label>
      <label class="field"><span>Síla vyblednutí: <b id="mghost-val"></b></span><input type="range" id="mstrength" min="0" max="95" step="1"></label>
    </div>
    <div class="section">
      <h3>Zobrazení částí</h3>
      <div class="chips" id="mgroups"></div>
      <label class="check"><input type="checkbox" id="withBones"> <span>Vypínat i s kostmi dané části</span></label>
      <div class="row"><button class="btn small" id="m-all">Zobrazit vše</button><button class="btn small" id="m-none">Skrýt svaly</button></div>
      <div class="seg" id="mside" style="margin-top:8px"><button data-v="obě">Obě strany</button><button data-v="pravá">Jen pravá</button><button data-v="levá">Jen levá</button></div>
      <label class="field" style="margin-top:8px"><span>Viditelnost kostí: <b id="bones-val"></b></span><input type="range" id="mbones" min="0" max="100" step="5"></label>
    </div>
    <div class="section tree"><h3>Seznam svalů</h3><div id="mtree"></div></div>`;

  // ---------- viditelnost ----------
  const shown = m => !off.has(m.id) && (cfg.side === 'obě' || m.side === cfg.side || m.side === 'střední');
  function applyVis() {
    for (const m of muscles) viewer.setMuscleVisible(m.id, shown(m));
    viewer.muscleVisChanged();
    if (ex) drawLevers();
    if (selected && !shown(mById.get(selected))) deselect();
    syncUI();
  }
  // šlachy a vazy se vypínají i se svou částí těla
  const TENDON_OF = { achilles: 'lytko', 'it-tract': 'stehno', inguinal: 'bricho', 'linea-alba': 'bricho', 'flex-ret': 'predlokti' };
  function setRegion(r, on) {
    muscles.filter(m => m.group === r || TENDON_OF[m.key] === r).forEach(m => on ? off.delete(m.id) : off.add(m.id));
    if (cfg.withBones) viewer.setMany(boneIdsOfRegion(r), on);
  }
  const regionState = r => { const l = muscles.filter(m => m.group === r); const n = l.filter(m => !off.has(m.id)).length; return n === l.length ? 'true' : n ? 'mixed' : 'false'; };
  const chips = $('#mgroups', root);
  chips.innerHTML = REGIONS.map(g => `<button class="chip" data-r="${g.id}">${g.name}</button>`).join('');
  chips.addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    setRegion(b.dataset.r, regionState(b.dataset.r) !== 'true'); applyVis();
  });
  const wb = $('#withBones', root); wb.checked = cfg.withBones;
  wb.onchange = () => { cfg.withBones = wb.checked; saveCfg(); };
  $('#m-all', root).onclick = () => { off.clear(); viewer.showAll(); applyVis(); };
  $('#m-none', root).onclick = () => { muscles.forEach(m => off.add(m.id)); applyVis(); };
  $('#mside', root).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; cfg.side = b.dataset.v; saveCfg(); applyVis(); });
  const bonesEl = $('#mbones', root);
  bonesEl.oninput = () => { cfg.bones = +bonesEl.value; saveCfg(); applyBones(); };
  function applyBones() { bonesEl.value = cfg.bones; $('#bones-val', root).textContent = cfg.bones + ' %'; viewer.setBoneOpacity(Math.max(cfg.bones, 3) / 100); }

  // ---------- strom ----------
  const tree = $('#mtree', root);
  tree.innerHTML = REGIONS.map(g => {
    const list = entries.filter(x => x.group === g.id);
    return `<details data-r="${g.id}"><summary><span class="arrow">▸</span><input type="checkbox" class="gcheck" aria-label="Zobrazit: ${g.name}" style="width:22px;height:22px;accent-color:var(--accent)"><span>${g.name}</span><span class="count"></span></summary>
      ${list.map(x => `<div class="bone" data-key="${x.key}"><input type="checkbox" aria-label="Zobrazit: ${esc(x.cs)}"><button>${esc(x.cs)}</button></div>`).join('')}</details>`;
  }).join('');
  tree.addEventListener('click', e => {
    if (e.target.closest('.gcheck')) { e.stopPropagation(); setRegion(e.target.closest('details').dataset.r, e.target.checked); applyVis(); return; }
    const row = e.target.closest('.bone'); if (!row) return;
    const x = byKey.get(row.dataset.key);
    if (e.target.matches('input')) { x.ids.forEach(id => e.target.checked ? off.delete(id) : off.add(id)); applyVis(); }
    else if (e.target.closest('button')) selectEntry(x);
  });

  function syncUI() {
    for (const g of REGIONS) {
      const st = regionState(g.id);
      $(`.chip[data-r="${g.id}"]`, chips).setAttribute('aria-pressed', st);
      const det = $(`details[data-r="${g.id}"]`, tree), gc = $('.gcheck', det);
      gc.checked = st === 'true'; gc.indeterminate = st === 'mixed';
      const l = entries.filter(x => x.group === g.id);
      $('.count', det).textContent = `${l.filter(x => x.ids.some(id => !off.has(id))).length}/${l.length}`;
    }
    for (const row of $$('.bone', tree)) {
      const x = byKey.get(row.dataset.key), on = x.ids.some(id => !off.has(id));
      $('input', row).checked = on; row.classList.toggle('off', !on);
      $('button', row).classList.toggle('sel', x.ids.includes(selected));
    }
    $$('#mside button', root).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === cfg.side)));
  }

  // ---------- výběr svalu ----------
  function select(id, { focus = false } = {}) {
    const m = mById.get(id); if (!m) return;
    selected = id; viewer.setFocus(id, 'focus'); if (focus && !ex) viewer.focusBone(id);
    const pct = loads[m.key];
    info.hidden = false;
    info.innerHTML = `<div class="info-head"><h2>${esc(m.cs)}</h2><button class="icon-sm" data-a="close" aria-label="Zavřít">✕</button></div>
      <div class="info-body"><p class="la">${esc(m.la)}</p>
      <div><span class="badge">${regionName(m.group)}</span>${m.side !== 'střední' ? `<span class="badge">${m.side} strana</span>` : ''}${ex ? `<span class="badge">zátěž ${Math.round((pct || 0) * 100)} %</span>` : ''}</div>
      <p class="desc">${esc(m.desc)}</p>${m.parts.length ? `<p class="muted small">Části: ${esc([...new Set(m.parts)].join(', '))}</p>` : ''}
      <div class="row"><button class="btn small" data-a="hide">Skrýt</button><button class="btn small" data-a="iso">Jen tento</button><button class="btn small" data-a="fly">Najet</button></div></div>`;
    syncUI();
  }
  function selectEntry(x) {
    x.ids.forEach(id => off.delete(id));
    const id = x.ids.find(i => shown(mById.get(i))) || x.ids[0];
    applyVis(); select(id, { focus: true });
    const det = $(`details[data-r="${x.group}"]`, tree); det.open = true;
  }
  function deselect() { selected = null; viewer.setFocus(null); info.hidden = true; info.innerHTML = ''; syncUI(); }
  info.addEventListener('click', e => {
    if (ctx.mode !== 'muscles') return;
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a || !selected) return;
    const m = mById.get(selected);
    if (a === 'hide') { byKey.get(m.key).ids.forEach(id => off.add(id)); deselect(); applyVis(); }
    else if (a === 'iso') { muscles.forEach(x => x.key === m.key ? off.delete(x.id) : off.add(x.id)); applyVis(); if (!ex) viewer.focusBone(selected); }
    else if (a === 'fly') { if (!ex) viewer.focusBone(selected); }
    else deselect();
  });
  viewer.onTap(id => {
    if (ctx.mode !== 'muscles') return;
    if (id && mById.has(id)) select(id);
    else if (id && byId.has(id)) { deselect(); const b = byId.get(id); info.hidden = false; info.innerHTML = `<div class="info-head"><h2>${esc(b.cs)}</h2></div><div class="info-body"><p class="la">${esc(b.la)}</p><p class="muted small">Podrobnosti o kostech jsou v záložce Kosti.</p></div>`; }
    else deselect();
  });

  // ---------- hledání ----------
  const q = $('#mq', root), sug = $('#msug', root); let items = [];
  const pick = i => { const x = items[i]; if (!x) return; sug.hidden = true; q.value = x.cs; q.blur(); selectEntry(x); };
  q.addEventListener('input', () => { items = searchMuscles(q.value); sug.hidden = !items.length; sug.innerHTML = items.map((x, i) => `<li role="option" data-i="${i}"><span>${esc(x.cs)}</span><span class="s-la">${esc(x.la)} · ${regionName(x.group)}</span></li>`).join(''); });
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { pick(0); e.preventDefault(); } else if (e.key === 'Escape') sug.hidden = true; });
  sug.addEventListener('pointerdown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pick(+li.dataset.i); } });
  q.addEventListener('blur', () => setTimeout(() => { sug.hidden = true; }, 120));

  // ---------- barvy ----------
  function applyColors() {
    loads = {};
    if (ex) {
      const p = P(ex), act = activation(ex, p);
      for (const [g, lvl] of Object.entries(act)) for (const k of SKUPINY[g][1]) loads[k] = load(lvl, p.kg, p.max);
    }
    for (const m of muscles) viewer.setMuscleColor(m.id, ex ? (loads[m.key] ? loadColor(loads[m.key]) : m.group === 'slachy' ? m.real : '#8d8f94') : (cfg.color === 'distinct' ? m.distinct : m.real));
    $$('#mcolors button', root).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === cfg.color)));
    viewer.refreshMaterials();
  }
  $('#mcolors', root).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; cfg.color = b.dataset.v; saveCfg(); if (ex) setExercise(null); else applyColors(); });
  const ghostEl = $('#mghost', root), strEl = $('#mstrength', root);
  function applyGhost() { ghostEl.checked = cfg.ghost; strEl.value = Math.round(cfg.strength * 100); strEl.disabled = !cfg.ghost; $('#mghost-val', root).textContent = Math.round(cfg.strength * 100) + ' %'; viewer.setGhost(cfg.ghost, cfg.strength); }
  ghostEl.onchange = () => { cfg.ghost = ghostEl.checked; saveCfg(); applyGhost(); };
  strEl.oninput = () => { cfg.strength = strEl.value / 100; saveCfg(); applyGhost(); };

  // ---------- cvičení: pohyb, činka a páky ----------
  function drawLevers() {
    if (!ex) { body.reset(); viewer.setOverlay([]); return; }
    const p = P(ex), c = CVIKY[ex], now = levers(ex, D, p, ph), rg = range(ex, D, p);
    const hi = Math.max(...now), lo = Math.min(...now);
    const pose = body.pose(ex, p, ph, p.kg);
    // úsečka od kloubu vodorovně ke svislici činky; u pohledu z boku je to přímo páka
    viewer.setOverlay(c.joints.flatMap((j, i) => pose.joints[j].map(from => ({ from, to: new THREE.Vector3(from.x, from.y, pose.bar.z), color: leverColor(now[i]), big: now[i] === hi }))));
    $('#levers', root).innerHTML = c.joints.map((j, i) => `<div class="lever" style="border-color:${leverColor(now[i])}">
      <b>${j}${now[i] === hi ? ' <span class="badge">největší</span>' : now[i] === lo ? ' <span class="badge">nejmenší</span>' : ''}</b>
      <span><b>${now[i].toFixed(1)} cm</b> · ${Math.round((ex === 'bp' ? p.kg / 2 : p.kg) * 9.81 * now[i] / 100)} Nm</span>
      <small>během pohybu ${rg.min[i].toFixed(1)}–${rg.max[i].toFixed(1)} cm</small></div>`).join('');
  }
  function view(azimuth) {
    const target = new THREE.Vector3(0, ex === 'bp' ? -22 : -8, ex === 'bp' ? -12 : 0);
    const dist = (ex === 'bp' ? 330 : 390) * Math.max(1, .8 / viewer.camera.aspect);
    viewer.controls.target.copy(target);
    viewer.camera.position.set(Math.sin(azimuth) * dist, target.y + dist * .16, Math.cos(azimuth) * dist);
    viewer.camera.lookAt(target); viewer.controls.update(); viewer.requestRender();
  }
  $('#views', root).addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) view(+b.dataset.a); });
  function drawLoads() {
    const p = P(ex), act = activation(ex, p);
    $('#loads', root).innerHTML = Object.entries(act).map(([g, lvl]) => [SKUPINY[g][0], load(lvl, p.kg, p.max)]).sort((a, b) => b[1] - a[1])
      .map(([n, x]) => `<div class="lever" style="border-color:${loadColor(x)}"><b>${n}</b><span>${Math.round(x * 100)} %</span></div>`).join('');
  }
  function refreshEx() { applyColors(); drawLoads(); drawLevers(); if (selected) select(selected); }
  function slider(box, label, min, max, val, set, step = 1) {
    const l = document.createElement('label'); l.className = 'field';
    l.innerHTML = `<span>${label}: <b>${val}</b></span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}">`;
    l.lastChild.oninput = e => { $('b', l).textContent = e.target.value; set(+e.target.value); };
    box.append(l); return l;
  }
  let phaseField;
  function buildSliders() {
    const box = $('#sliders', root), p = P(ex), c = CVIKY[ex]; box.innerHTML = '';
    for (const [k, [, label, min, max]] of Object.entries(c.c)) slider(box, label, min, max, p[k], v => { p[k] = v; savePar(); refreshEx(); });
    phaseField = slider(box, c.phase, 0, 100, Math.round(ph * 100), v => { ph = v / 100; drawLevers(); });
    $('#kg', root).value = p.kg; $('#max', root).value = p.max;
  }
  for (const id of ['kg', 'max']) $('#' + id, root).onchange = e => {
    const p = P(ex); p[id] = Math.min(400, Math.max(20, +e.target.value || p[id])); e.target.value = p[id]; savePar(); refreshEx();
  };
  function stopAnim() { if (anim) cancelAnimationFrame(anim); anim = 0; $('#play', root).textContent = '▶ Spustit pohyb'; }
  function playAnim() {
    stopAnim(); $('#play', root).textContent = '⏸ Zastavit pohyb';
    // fáze navazuje na současnou polohu
    const w0 = ex === 'bp' ? 1 - ph : ph, t0 = performance.now() - Math.acos(1 - 2 * w0) / (2 * Math.PI) * 3600;
    let last = 0;
    const step = t => {
      anim = requestAnimationFrame(step);
      if (t - last < 30) return; last = t;
      const w = (1 - Math.cos((t - t0) / 3600 * 2 * Math.PI)) / 2;
      ph = ex === 'bp' ? 1 - w : w;
      $('input', phaseField).value = Math.round(ph * 100); $('b', phaseField).textContent = Math.round(ph * 100); drawLevers();
    };
    anim = requestAnimationFrame(step);
  }
  function setExercise(v) {
    stopAnim(); const was = ex; ex = v || null; if (ex) ph = CVIKY[ex].phDefault;
    if (ex && !was) camBack = [viewer.camera.position.clone(), viewer.controls.target.clone()];
    $('#ex-box', root).hidden = !ex;
    $$('#ex button', root).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === (ex || ''))));
    if (ex) { buildSliders(); refreshEx(); view(ex === 'bp' ? 1.15 : .9); playAnim(); }
    else {
      loads = {}; applyColors(); drawLevers(); if (selected) select(selected);
      if (was && camBack) { viewer.camera.position.copy(camBack[0]); viewer.controls.target.copy(camBack[1]); viewer.controls.update(); viewer.requestRender(); }
    }
  }
  $('#ex', root).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setExercise(b.dataset.v); });
  $('#play', root).onclick = () => { if (anim) stopAnim(); else playAnim(); };
  // posun po fázi zastaví automatický pohyb
  $('#sliders', root).addEventListener('input', e => { if (e.target === $('input', phaseField)) stopAnim(); }, true);

  // ---------- moje míry ----------
  const miryEl = $('#miry', root);
  function buildMiry() {
    miryEl.innerHTML = MIRY.map(([k, label, , used]) => `<label class="mira"><span>${label}${used ? ' *' : ''}</span><input type="number" inputmode="decimal" step="0.5" min="1" max="300" data-k="${k}" value="${D[k]}"></label>`).join('') + '<p class="muted small">* vstupuje do výpočtu pák.</p>';
  }
  miryEl.addEventListener('change', e => {
    const k = e.target.dataset.k; if (!k) return;
    D[k] = Math.min(300, Math.max(1, +e.target.value || D[k])); e.target.value = D[k]; store.set('miry', D); if (ex) refreshEx();
  });
  $('#miry-reset', root).onclick = () => { Object.assign(D, defaultMiry()); store.set('miry', D); buildMiry(); if (ex) refreshEx(); };
  buildMiry(); setExercise(null);

  return {
    enter() {
      root.hidden = false; viewer.setMuscleMode(true); applyGhost(); applyBones(); applyColors(); applyVis();
      if (selected) select(selected);
    },
    leave() { if (ex) setExercise(null); stopAnim(); root.hidden = true; info.hidden = true; viewer.setOverlay([]); viewer.setMuscleMode(false); viewer.setFocus(null); },
  };
}
