import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { store } from './storage.js';
import { $, $$ } from './ui.js';

const MODEL_BYTES = 8511528, MUSCLE_BYTES = 6165720;   // velikosti GLB (kvůli ukazateli načítání)
const ctx = { mode: 'muscles', viewer: null };
const root = document.documentElement;

// ---------- motiv ----------
const mq = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : mq.matches;
function paintTheme() {
  $('#theme').textContent = isDark() ? '☀️' : '🌙';
  document.querySelector('meta[name=color-scheme]');
  ctx.viewer?.setTheme(isDark());
}
$('#theme').onclick = () => { const next = isDark() ? 'light' : 'dark'; root.dataset.theme = next; store.set('theme', next); paintTheme(); };
mq.addEventListener('change', () => paintTheme());
paintTheme();

// ---------- instalace aplikace (PWA) ----------
// Prohlížeč nabídne instalaci událostí beforeinstallprompt; na iPhonu (Safari) se instaluje přes Sdílet > Přidat na plochu.
let installEvt = null;
const installBtn = $('#install');
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!standalone) installBtn.hidden = false; });
window.addEventListener('appinstalled', () => { installBtn.hidden = true; installEvt = null; });
if (!standalone && /iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone) {
  installBtn.hidden = false; installBtn.textContent = '⬇ Na plochu';
}
installBtn.onclick = async () => {
  if (installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; installBtn.hidden = true; }
  else alert('Na iPhonu (v Safari):\n1. Klepni na Sdílet (čtverec se šipkou).\n2. Vyber „Přidat na plochu“.\n3. Otevři aplikaci z nové ikony, dokud máš internet, a počkej na hlášku „Staženo“.\nPak funguje i bez internetu.');
};

// ---------- spodní panel (mobil) ----------
const panel = $('#panel'), handle = $('#sheet-handle');
function setSheet(open) { panel.dataset.sheet = open ? 'open' : 'closed'; handle.setAttribute('aria-expanded', String(open)); }
const saved = store.get('sheetH', null);
if (saved) panel.style.setProperty('--sheet-h', saved + 'px');
// Tažení úchytu mění výšku panelu (kosti nahoře se tím zvětší nebo zmenší); krátké klepnutí panel sbalí/rozbalí.
let drag = null;
handle.addEventListener('pointerdown', e => {
  drag = { y: e.clientY, h: panel.getBoundingClientRect().height, moved: false };
  handle.setPointerCapture(e.pointerId);
});
handle.addEventListener('pointermove', e => {
  if (!drag) return;
  const dy = drag.y - e.clientY;
  if (!drag.moved && Math.abs(dy) < 6) return;
  drag.moved = true;
  if (panel.dataset.sheet !== 'open') setSheet(true);
  const max = innerHeight * 0.85, min = 120;
  const h = Math.max(min, Math.min(max, drag.h + dy));
  panel.style.setProperty('--sheet-h', h + 'px'); drag.last = h;
});
const endDrag = () => {
  if (!drag) return;
  if (!drag.moved) setSheet(panel.dataset.sheet !== 'open');
  else if (drag.last) store.set('sheetH', Math.round(drag.last));
  drag = null;
};
handle.addEventListener('pointerup', endDrag);
handle.addEventListener('pointercancel', () => { drag = null; });

// ---------- start ----------
const bar = $('#loading-bar'), text = $('#loading-text');
async function init() {
  try {
    const { Viewer } = await import('./viewer.js');           // three.js se stahuje až po vykreslení rozhraní
    const viewer = ctx.viewer = new Viewer($('#gl'));
    viewer.setTheme(isDark());
    const progress = p => { bar.style.width = Math.round(p * 100) + '%'; text.textContent = `Načítám model kostry a svalů… ${Math.round(p * 100)} %`; };
    await viewer.load(import.meta.env.BASE_URL + 'models/kostra.glb', MODEL_BYTES, p => progress(p * .58));
    const [{ createMuscles }, { muscles }] = await Promise.all([import('./muscles.js'), import('./muscles-data.js')]);
    await viewer.loadMuscles(import.meta.env.BASE_URL + 'models/svaly.glb', MUSCLE_BYTES, p => progress(.58 + p * .42), muscles);
    const [{ createBrowse }, { createCards }, { createQuiz }, { createDance }, { createLearn }] = await Promise.all([import('./browse.js'), import('./cards.js'), import('./quiz.js'), import('./dance.js'), import('./learn.js')]);
    const clean = viewer.snapshot();                         // výchozí stav: všechny kosti vidět
    const modes = { muscles: createMuscles(ctx), browse: createBrowse(ctx), cards: createCards(ctx), quiz: createQuiz(ctx), learn: createLearn(ctx), dance: createDance(ctx) };
    modes.browse.leave(); modes.cards.leave(); modes.quiz.leave(); modes.learn.leave(); modes.dance.leave();
    const snaps = { muscles: clean, browse: clean };         // Svaly i Prohlížeč si pamatují vlastní skryté kosti
    let boneMode = 'browse';

    function setMode(m) {
      if (m === ctx.mode) return;
      const prev = ctx.mode;
      if (prev in snaps) snaps[prev] = viewer.snapshot();
      modes[prev].leave();
      ctx.mode = m;
      if (m !== 'muscles') boneMode = m;
      $$('#subtabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
      $$('#tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.top === (m === 'muscles' ? 'muscles' : 'bones'))));
      $('#subtabs').hidden = m === 'muscles';
      if (m in snaps) { viewer.setMark(null); viewer.restore(snaps[m]); }
      modes[m].enter();
      if (m !== 'browse') setSheet(true);
      viewer.resize();
    }
    $('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-top]'); if (b) setMode(b.dataset.top === 'muscles' ? 'muscles' : boneMode); });
    $('#subtabs').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); });
    document.addEventListener('keydown', e => {
      if (e.target.matches?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      const m = { 0: 'muscles', 1: 'browse', 2: 'cards', 3: 'quiz', 4: 'learn', 5: 'dance' }[e.key]; if (m) setMode(m);
    });
    modes.muscles.enter();
    $('#loading').classList.add('done');
    setTimeout(() => $('#loading').remove(), 400);
    window.__kostra = { viewer, setMode, modes };   // pro ladění v konzoli
  } catch (err) {
    console.error(err);
    text.textContent = 'Nepodařilo se načíst model: ' + err.message + '. Zkus stránku obnovit.';
    $('.spinner').hidden = true;
  }
}
init();

// Aktualizace aplikace: nová verze se stáhne na pozadí a stránka se sama obnoví, jakmile je připravená.
// Kontrola probíhá při startu, po návratu do aplikace a každou hodinu.
if ('serviceWorker' in navigator) {
  // jednou po stažení všech souborů dej vědět, že aplikace funguje i bez internetu
  const offlineNote = () => {
    navigator.storage?.persist?.().catch(() => {});               // ať telefon stažená data zbytečně nemaže
    if (store.get('offlineNote', false)) return;
    store.set('offlineNote', true);
    const n = document.createElement('div'); n.className = 'toast'; n.setAttribute('role', 'status');
    n.textContent = '✓ Staženo. Aplikace teď funguje i bez internetu.';
    document.body.append(n); setTimeout(() => n.remove(), 6000);
  };
  const upd = registerSW({ immediate: true, onOfflineReady: offlineNote, onRegisteredSW(_url, reg) {
    if (!reg) return;
    setInterval(() => reg.update().catch(() => {}), 3600 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  } });
  void upd;
}
