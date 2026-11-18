import { bones, byId } from './data.js';
import { store } from './storage.js';
import { $, esc } from './ui.js';

/* Záložka Učení: osnova látky o kostře podle poznámek ze školy. U každého tématu se v 3D modelu ukážou jen příslušné kosti
   a vedle je stručný text. U párových kostí lze přepnout pravou, levou nebo obě strany. */

const la = re => b => re.test(b.la);
const grp = g => b => b.group === g;
const any = (...fs) => b => fs.some(f => f(b));
const and = (...fs) => b => fs.every(f => f(b));
const rib = (from, to) => b => { const m = /^costa ([IVX]+)$/.exec(b.la); if (!m) return false; const n = ROMAN.indexOf(m[1]); return n >= from && n <= to; };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const sternum = la(/sterni$/);

const CARPUS = la(/^os (scaphoideum|lunatum|triquetrum|pisiforme|trapezium|trapezoideum|capitatum|hamatum)$/);
const TARSUS = la(/^(calcaneus|talus|os naviculare|os cuboideum|os cuneiforme .*)$/);

export const OUTLINE = [
  { sec: 'Osová kostra', items: [
    { id: 'osova', title: 'Osová kostra: lebka, páteř, hrudník', sets: [{ label: 'Celá osová kostra', test: any(grp('lebka'), grp('pater'), grp('hrudnik')) }],
      text: ['Osová kostra tvoří osu těla: lebka, páteř a hrudník.',
        'Lebka (cranium): kosti mozkovny a obličeje, v modelu i jazylka.',
        'Páteř (columna vertebralis): 33 až 34 obratlů, esovitě prohnutá (krční a bederní lordóza, hrudní a křížová kyfóza).',
        'Hrudník (thorax): hrudní kost, 12 párů žeber a 12 hrudních obratlů.'] },
    { id: 'obratle', title: 'Obratle: krční, hrudní, bederní, křížová, kostrč', paired: false, sets: [
      { label: 'Celá páteř', test: grp('pater') },
      { label: 'Krční (7)', test: la(/^(atlas|axis|vertebra cervicalis .*)$/) },
      { label: 'Hrudní (12)', test: la(/^vertebra thoracica/) },
      { label: 'Bederní (5)', test: la(/^vertebra lumbalis/) },
      { label: 'Křížová kost', test: la(/^os sacrum$/) }],
      text: ['Krční obratle: 7. První je nosič (atlas, C1), druhý čepovec (axis, C2).',
        'Hrudní obratle: 12, nesou žebra.',
        'Bederní obratle: 5, největší a nejmohutnější.',
        'Kost křížová (os sacrum): 5 obratlů srostlých v jednu kost.',
        'Kostrč (os coccygis): 3 až 5 zakrnělých obratlů srostlých dohromady. V 3D modelu kostrč chybí.'] },
    { id: 'stavba', title: 'Stavba obratle', sets: [
      { label: 'Hrudní (Th6)', test: la(/^vertebra thoracica VI$/) }, { label: 'Bederní (L3)', test: la(/^vertebra lumbalis III$/) },
      { label: 'Krční (C5)', test: la(/^vertebra cervicalis V$/) }, { label: 'Nosič', test: la(/^atlas$/) }, { label: 'Čepovec', test: la(/^axis$/) }],
      text: ['Tělo (corpus vertebrae): válcovitá část vpředu, nese váhu. Mezi těly jsou meziobratlové ploténky.',
        'Oblouk (arcus vertebrae) uzavírá obratlový otvor (foramen vertebrale). Otvory všech obratlů tvoří páteřní kanál, ve kterém je mícha.',
        'Trnový výběžek (processus spinosus): jeden, míří dozadu a je hmatný pod kůží.',
        'Příčné výběžky (processus transversi): dva, míří do stran. U hrudních obratlů se k nim připojují žebra.',
        'Kloubní výběžky (4) spojují sousední obratle.'] },
    { id: 'zebra', title: 'Žebra: pravá, nepravá, volná', paired: true, sets: [
      { label: 'Všechna', test: any(la(/^costa/), sternum) },
      { label: 'Pravá (1.–7.)', test: any(rib(1, 7), sternum) },
      { label: 'Nepravá (8.–10.)', test: any(rib(8, 10), sternum) },
      { label: 'Volná (11.–12.)', test: any(rib(11, 12), sternum) }],
      text: ['Žeber je 12 párů. Vzadu se všechna kloubí s hrudními obratli.',
        'Pravá žebra (1. až 7.): vlastní chrupavkou přímo na hrudní kost.',
        'Nepravá žebra (8. až 10.): chrupavkou na chrupavku žebra nad sebou, společně tvoří žeberní oblouk.',
        'Volná žebra (11. a 12.): končí volně ve svalech a s hrudní kostí se nespojují.'] },
    { id: 'svy', title: 'Lebka: švy', sets: [{ label: 'Kosti klenby lebeční', test: la(/^os (frontale|parietale|occipitale|temporale)$/) }, { label: 'Celá lebka', test: grp('lebka') }],
      text: ['Kosti lebky jsou pevně spojeny vazivovými švy (suturae), které se téměř nehýbou.',
        'Šev věncový (sutura coronalis): mezi kostí čelní a oběma kostmi temenními.',
        'Šev šípový (sutura sagittalis): uprostřed mezi oběma kostmi temenními.',
        'Šev lambdový (sutura lambdoidea): mezi kostmi temenními a kostí týlní.',
        'Šev šupinový (sutura squamosa): mezi kostí temenní a spánkovou.'] },
    { id: 'sedlo', title: 'Turecké sedlo a hypofýza (kost klínová)', sets: [{ label: 'Kost klínová', test: la(/^os sphenoidale$/) }, { label: 'Celá lebka', test: grp('lebka') }], focus: /^os sphenoidale$/,
      text: ['Turecké sedlo (sella turcica) je prohlubeň na horní ploše kosti klínové (os sphenoidale) uprostřed lebeční spodiny.',
        'V sedle leží hypofýza (podvěsek mozkový), žláza, která řídí tvorbu hormonů.',
        'Kost klínová se dotýká téměř všech ostatních kostí lebky a drží je pohromadě.'] },
    { id: 'fontanely', title: 'Fontanely', sets: [{ label: 'Kosti klenby (dospělá lebka)', test: la(/^os (frontale|parietale|occipitale)$/) }, { label: 'Celá lebka', test: grp('lebka') }],
      text: ['Fontanely jsou vazivová místa mezi kostmi lebky novorozence, kde se kost ještě nevytvořila. Umožňují průchod porodními cestami a růst mozku.',
        'Velká fontanela (čelní, kosočtverečná): mezi kostí čelní a oběma temenními, zarůstá kolem 1,5 roku.',
        'Malá fontanela (týlní, trojúhelníková): mezi kostmi temenními a týlní, zarůstá do 2.–3. měsíce.',
        'Dále párové fontanely klínové a bradavkové po stranách lebky.',
        'Dospělá lebka je zkostnatělá, fontanely v modelu nejsou vidět.'] },
  ] },
  { sec: 'Kostra končetin: horní končetina', items: [
    { id: 'pletenec', title: 'Pletenec horní končetiny', paired: true, sets: [{ label: 'Pletenec', test: any(la(/^(clavicula|scapula)$/), la(/^manubrium sterni$/)) }],
      text: ['Pletenec spojuje horní končetinu s trupem. Tvoří ho lopatka (scapula) a klíční kost (clavicula).',
        'Klíční kost se kloubí s hrudní kostí a s lopatkou.',
        'Lopatka není s trupem spojena kloubem, drží ji svaly. Proto je velmi pohyblivá.',
        'Na lopatce je jamka ramenního kloubu (cavitas glenoidalis).'] },
    { id: 'paze', title: 'Kost paže', paired: true, sets: [{ label: 'Kost pažní', test: la(/^humerus$/) }],
      text: ['V paži je jediná kost: kost pažní (humerus).',
        'Nahoře má hlavici (caput humeri), která tvoří ramenní kloub.',
        'Dole má kladku a hlavičku, kterými se kloubí s kostmi předloktí v loketním kloubu.'] },
    { id: 'ramenni', title: 'Kloub ramenní', paired: true, sets: [{ label: 'Ramenní kloub', test: la(/^(scapula|humerus|clavicula)$/) }],
      text: ['Ramenní kloub (articulatio humeri): hlavice kosti pažní a jamka lopatky.',
        'Je kulový, nejpohyblivější kloub těla.',
        'Jamka je mělká a pouzdro volné, proto je kloub málo zajištěný a snadno se vykloubí.'] },
    { id: 'loketni', title: 'Loketní kloub', paired: true, sets: [{ label: 'Loketní kloub', test: la(/^(humerus|radius|ulna)$/) }],
      text: ['Loketní kloub (articulatio cubiti) je složený kloub tří kostí: kosti pažní, loketní (ulna) a vřetenní (radius).',
        'Umožňuje ohnutí a natažení předloktí.',
        'Otáčení předloktí (pronace a supinace) umožňuje vřetenní kost, která se otáčí kolem kosti loketní.'] },
    { id: 'ruka', title: 'Zápěstí, záprstí a články prstů', paired: true, sets: [
      { label: 'Celá ruka', test: and(grp('horni'), any(CARPUS, la(/^os metacarpale/), la(/^phalanx/))) },
      { label: 'Zápěstí (8)', test: CARPUS }, { label: 'Záprstí (5)', test: la(/^os metacarpale/) }, { label: 'Články prstů (14)', test: and(grp('horni'), la(/^phalanx/)) }],
      text: ['Zápěstí (carpus): 8 kůstek ve dvou řadách. Proximální řada: kost člunková, poloměsíčitá, trojhranná a hrášková. Distální řada: čtyřhranná větší, čtyřhranná menší, hlavatá a háková.',
        'Záprstí (metacarpus): 5 kostí záprstních (I až V), počítají se od palce.',
        'Prsty: palec má 2 články (proximální a distální), ostatní prsty po 3 (proximální, střední, distální). Celkem 14 článků.'] },
  ] },
  { sec: 'Pánev', items: [
    { id: 'panev', title: 'Pánev: ze tří kostí, muž a žena', sets: [{ label: 'Pánev', test: any(la(/^os coxae$/), la(/^os sacrum$/)) }, { label: 'Jedna kost pánevní', test: and(la(/^os coxae$/), b => b.side === 'pravá') }],
      text: ['Pánev tvoří dvě kosti pánevní (os coxae) a kost křížová (s kostrčí).',
        'Každá kost pánevní vzniká srůstem tří kostí: kost kyčelní (os ilium), kost stydká (os pubis) a kost sedací (os ischii).',
        'Všechny tři se setkávají v jamce kyčelní (acetabulum), kde je kyčelní kloub. Vpředu se kosti stydké spojují stydkou sponou.',
        'Rozdíl mezi mužskou a ženskou pánví je hlavně v šířce: ženská pánev je širší a nižší, podpubický úhel je tupý (nad 90°), vstup do malé pánve je oválný. Mužská pánev je užší a vyšší, úhel ostrý (kolem 70°). Rozdíl souvisí s porodem.'] },
  ] },
  { sec: 'Dolní končetina', items: [
    { id: 'stehno', title: 'Kost stehenní a kyčelní kloub', paired: true, sets: [{ label: 'Kyčelní kloub', test: la(/^(femur|os coxae)$/) }, { label: 'Jen stehenní kost', test: la(/^femur$/) }],
      text: ['Kost stehenní (femur) je nejdelší a nejsilnější kost těla.',
        'Nahoře má hlavici (caput femoris), krček (collum) a dva velké hrboly (trochanter major a minor).',
        'Kyčelní kloub (articulatio coxae): hlavice kosti stehenní v jamce kyčelní. Je kulový (oříškový), hluboký a pevný.'] },
    { id: 'koleno', title: 'Kolenní kloub', paired: true, sets: [{ label: 'Kolenní kloub', test: la(/^(femur|tibia|patella|fibula)$/) }],
      text: ['Kolenní kloub (articulatio genus) je největší kloub těla. Tvoří ho kost stehenní, kost holenní a čéška (patella).',
        'Uvnitř jsou dva menisky a zkřížené vazy (v modelu nejsou, jsou z chrupavky a vaziva).',
        'Kost lýtková se kolenního kloubu neúčastní, kloubí se jen těsně pod ním s kostí holenní.'] },
    { id: 'berec', title: 'Kostra bérce a kotníky', paired: true, sets: [{ label: 'Bérec a hlezno', test: la(/^(tibia|fibula|talus)$/) }],
      text: ['Bérec (crus) má dvě kosti: holenní (tibia) a lýtkovou (fibula).',
        'Kost holenní je silnější a leží uvnitř (mediálně). Nese váhu těla.',
        'Kost lýtková je štíhlá a leží vně (laterálně). Váhu nenese, slouží k úponu svalů a tvoří vnější kotník.',
        'Vnitřní kotník (malleolus medialis) je konec kosti holenní, vnější kotník (malleolus lateralis) je konec kosti lýtkové. Společně tvoří vidlici, do které zapadá kost hlezenní.'] },
    { id: 'noha', title: 'Patní kost, loďkovitá kost, nártní kosti a články prstů', paired: true, sets: [
      { label: 'Celá noha', test: and(grp('dolni'), any(TARSUS, la(/^os metatarsale/), la(/^phalanx/), la(/^os sesamoideum pedis$/))) },
      { label: 'Zánártí (7)', test: TARSUS }, { label: 'Nártní kosti (5)', test: la(/^os metatarsale/) }, { label: 'Články prstů (14)', test: and(grp('dolni'), la(/^phalanx/)) }],
      text: ['Zánártí (tarsus): 7 kostí. Kost patní (calcaneus, největší), hlezenní (talus), loďkovitá (os naviculare), krychlová (os cuboideum) a tři klínové (mediální, střední, laterální).',
        'Nártí (metatarsus): 5 kostí nártních (I až V), počítají se od palce.',
        'Prsty: palec má 2 články, ostatní prsty po 3. Celkem 14 článků.',
        'Kost hlezenní nese váhu těla z bérce, kost patní tvoří pata.'] },
  ] },
];
const ALL = OUTLINE.flatMap(s => s.items);

export function createLearn(ctx) {
  const { viewer } = ctx;
  const root = $('#view-learn'), banner = $('#banner');
  let done = new Set(store.get('learnDone', [])), side = store.get('learnSide', 'pravá');
  let cur = null, setIdx = 0, active = false;

  const matchBones = (t, set) => bones.filter(b => set.test(b) && (!t.paired || b.side === 'střední' || side === 'obě' || b.side === side));
  const save = () => store.set('learnDone', [...done]);

  function show(t, idx = 0) {
    cur = t; setIdx = idx; const set = t.sets[idx], list = matchBones(t, set);
    const keep = new Set(list.map(b => b.id));
    viewer.setMany(bones.filter(b => !keep.has(b.id)).map(b => b.id), false); viewer.setMany([...keep], true);
    viewer.setFocus(null); viewer.setMark(null); viewer.fitAll(true);
    if (t.focus && t.sets[idx].label === 'Celá lebka') { const b = bones.find(x => t.focus.test(x.la)); if (b) viewer.setFocus(b.id); }
    banner.hidden = true;
  }

  function renderList() {
    cur = null; banner.hidden = true; viewer.setFocus(null); viewer.showAll(); viewer.fitAll(true);
    const n = ALL.filter(t => done.has(t.id)).length;
    root.parentElement.scrollTop = 0;
    root.innerHTML = `<p class="muted small">Osnova podle tvých poznámek. Klepni na téma a v modelu se ukážou jen potřebné kosti. Zaškrtni, co už umíš.</p>
      <div class="learn-prog"><div class="bar"><i style="width:${Math.round(100 * n / ALL.length)}%"></i></div><span>Umím ${n} z ${ALL.length}</span></div>
      ${OUTLINE.map(s => `<h3 class="dgroup">${esc(s.sec)}</h3><ul class="learn-list">${s.items.map(t => `<li><button type="button" class="learn-item" data-t="${t.id}"><span class="chk" aria-hidden="true">${done.has(t.id) ? '✓' : ''}</span><span>${esc(t.title)}</span></button></li>`).join('')}</ul>`).join('')}
      <p class="muted small">Pozn.: pár řádků v rukou psaných poznámkách bylo špatně čitelných, proto je text u švů lebky a u kosti paže moje doplnění.</p>`;
  }

  function renderTopic() {
    const t = cur, i = ALL.indexOf(t), set = t.sets[setIdx], list = matchBones(t, set);
    root.innerHTML = `<div class="row"><button class="btn small" data-a="back" type="button">← Osnova</button><span class="grow"></span><button class="btn small" data-a="prev" type="button" ${i <= 0 ? 'disabled' : ''} aria-label="Předchozí téma">◀</button><button class="btn small" data-a="next" type="button" ${i >= ALL.length - 1 ? 'disabled' : ''} aria-label="Další téma">▶</button></div>
      <h2 class="learn-title">${esc(t.title)}</h2>
      ${t.paired ? `<div class="seg" id="lside" aria-label="Strana">${['pravá', 'levá', 'obě'].map(s => `<button type="button" data-side="${s}" aria-pressed="${side === s}">${s === 'obě' ? 'Obě strany' : s[0].toUpperCase() + s.slice(1) + ' strana'}</button>`).join('')}</div>` : ''}
      ${t.sets.length > 1 ? `<div class="row learn-sets">${t.sets.map((s, k) => `<button type="button" class="chip" data-set="${k}" aria-pressed="${k === setIdx}">${esc(s.label)}</button>`).join('')}</div>` : ''}
      <ul class="learn-text">${t.text.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <details class="learn-bones"><summary>Kosti na obrázku (${list.length})</summary><div class="row">${list.map(b => `<button type="button" class="chip" data-bone="${b.id}">${esc(b.label)}</button>`).join('')}</div></details>
      <label class="check"><input type="checkbox" id="ldone" ${done.has(t.id) ? 'checked' : ''}><span>Tohle už umím</span></label>`;
  }

  function open(id, idx = 0) { const t = ALL.find(x => x.id === id); if (!t) return; show(t, idx); renderTopic(); root.parentElement.scrollTop = 0; }

  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.t) open(d.t);
    else if (d.a === 'back') renderList();
    else if (d.a === 'prev' || d.a === 'next') { const n = ALL[ALL.indexOf(cur) + (d.a === 'next' ? 1 : -1)]; if (n) open(n.id); }
    else if (d.set !== undefined) { show(cur, +d.set); renderTopic(); }
    else if (d.side) { side = d.side; store.set('learnSide', side); show(cur, setIdx); renderTopic(); }
    else if (d.bone) { const x = byId.get(d.bone); viewer.setFocus(x.id); viewer.focusBone(x.id); banner.hidden = false; banner.className = ''; banner.textContent = x.label; }
  });
  root.addEventListener('change', e => { if (e.target.id === 'ldone') { e.target.checked ? done.add(cur.id) : done.delete(cur.id); save(); } });
  viewer.onTap(id => {
    if (ctx.mode !== 'learn') return;
    if (id && cur) { const x = byId.get(id); viewer.setFocus(id); banner.hidden = false; banner.className = ''; banner.textContent = x.label; } else { banner.hidden = true; viewer.setFocus(null); }
  });

  return {
    enter() { active = true; root.hidden = false; viewer.setGhost(false); viewer.setExplode(0); if (cur) { show(cur, setIdx); renderTopic(); } else renderList(); },
    leave() { active = false; root.hidden = true; banner.hidden = true; viewer.setFocus(null); },
  };
}
