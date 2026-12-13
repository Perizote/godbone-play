// Throwaway prototype: five ways to make an enemy's area attack ("hits every hero") read differently from a single hit,
// and to show that Provoke can't pull it onto the Warden. Built from the game's sprites and CSS. Not part of the game.
import { SPR, ICON, PALETTE } from '../src/sprites.js';
import { CARDS, HERO_BY_ID, ENEMIES, SYMBOLS, parseFace } from '../src/data.js';
import { localize, MOVES } from '../src/es.js';
import { mountBackdrop } from '../src/backdrops.js';

localize();

const VARIANTS = [
  { id: 'a', name: 'A · Icono', note: 'El área tiene su propio icono, un estallido, en vez de la garra.' },
  { id: 'b', name: 'B · Arco', note: 'El ataque en área se dibuja como un arco sobre los tres.' },
  { id: 'c', name: 'C · Banda', note: 'El área es una sola banda sobre los tres héroes.' },
  { id: 'd', name: 'D · Suelo', note: 'Ondas en el suelo bajo cada héroe que recibe el área.' },
  { id: 'e', name: 'E · Caras', note: 'Caras: a quién golpea cada enemigo y quién te golpea.' },
];

const Q = new URLSearchParams(location.search);
const S = {
  v: Math.max(0, VARIANTS.findIndex(x => x.id === (Q.get('v') || localStorage.getItem('ah-v')))),
  prov: (Q.get('prov') ?? localStorage.getItem('ah-prov')) === '1',
  note: true,
};

// ---------- pixel art in the game's palette ----------

const PAL = { ...PALETTE, x: '#ff8a7a', z: '#5a1a22' };

function toURL(rows) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = cv.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (!PAL[ch]) return;
    ctx.fillStyle = PAL[ch];
    ctx.fillRect(x, y, 1, 1);
  }));
  return cv.toDataURL();
}

// Fills a grid from fn(x, y) and rings every filled shape with the dark outline, like the game's icons.
function gen(w, h, fn) {
  const g = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => fn(x, y) || '.'));
  return g.map((row, y) => row.map((c, x) => {
    if (c !== '.') return c;
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy]?.[x + dx] && g[y + dy][x + dx] !== '.');
    return near ? 'k' : '.';
  }).join(''));
}

// A shockwave: a bright core on the ground and two rings spreading out from it.
const WAVE = gen(18, 11, (x, y) => {
  if (y > 9) return null;
  const d = Math.hypot(x + 0.5 - 9, (y + 0.5 - 10) * 1.15);
  if (d < 2.3) return y > 8 ? 'o' : 'y';
  if (d > 3.7 && d < 5.2) return d > 4.6 ? 'r' : 'R';
  if (d > 6.6 && d < 8.1) return d > 7.5 ? 'r' : 'R';
  return null;
});

// An impact burst: eight red rays round a hot core.
const BURST = [
  '.......k.......', '......kRk......', '.k....kRk....k.', 'kRk..kRRRk..kRk', '.kRk.kRoRk.kRk.', '..kRkRoyoRkRk..', 'kkkkRoyyyoRkkkk',
  'kRRRoyywyyoRRRk', 'kkkkRoyyyoRkkkk', '..kRkRoyoRkRk..', '.kRk.kRoRk.kRk.', 'kRk..kRRRk..kRk', '.k....kRk....k.', '......kRk......', '.......k.......',
];

const ART = { wave: toURL(WAVE), burst: toURL(BURST) };
const img = (src, cls) => `<img class="${cls}" src="${src}" alt="">`;
const icon = (n, cls = 'icon') => (n ? img(ART[n] || ICON[n], cls) : '');
const head = id => img(SPR[HERO_BY_ID[id].sprite], 'mini-hero');
const ehead = id => img(SPR[ENEMIES[id].sprite], 'mini-hero ah-ehead');
const symIcon = t => icon(SYMBOLS[t]?.icon);
const pct = (n, max) => `${(100 * n) / max}%`;
const move = label => MOVES[label] ?? label;

// ---------- the moment ----------

// The Bile Priest spits Bile at one hero (the Saint; with Provoke, the Warden). The Rib Knight's Cleave hits all three.
// Provoke was played with the Warden's 3: he blocks 5 and the card has left the hand.
function scene() {
  const p = S.prov;
  return {
    prov: p,
    enemies: [
      { id: 'priest', hp: 21, max: 28, move: 'Bile', dmg: 8, target: p ? 'warden' : 'saint' },
      { id: 'knight', hp: 33, max: 40, move: 'Cleave', dmg: 6, target: 'all' },
    ],
    heroes: [
      { id: 'warden', hp: 30, block: p ? 5 : 0 },
      { id: 'saint', hp: 18, block: 0 },
      { id: 'rime', hp: 20, block: 0 },
    ],
    dice: [
      { o: 'warden', f: 'a4' }, { o: 'warden', f: 'd3', used: p },
      { o: 'saint', f: 'p2' }, { o: 'saint', f: 'd1' },
      { o: 'rime', f: 'f2' }, { o: 'rime', f: 'f3' },
    ],
    hand: p ? ['strike', 'guard', 'blight', 'frostbite'] : ['strike', 'guard', 'provoke', 'blight', 'frostbite'],
  };
}

const hitsOn = (sc, h) => sc.enemies.filter(e => e.target === 'all' || e.target === h.id);
const incoming = (sc, h) => hitsOn(sc, h).reduce((s, e) => s + e.dmg, 0);
const lossOf = (sc, h) => Math.min(h.hp, Math.max(0, incoming(sc, h) - h.block));

// ---------- enemies ----------

// What sits after the number: who it lands on. Today an area hit only says "todos".
function targetHtml(e, v) {
  if (e.target !== 'all') return `<span class="to">›</span>${head(e.target)}`;
  if (v === 'c') return '<small class="ah-ribchip">todos</small>';
  if (v === 'e') return `<span class="to">›</span><span class="ah-heads">${['warden', 'saint', 'rime'].map(head).join('')}</span>`;
  if (v === 'b') return '';
  return '<small>todos</small>';
}

function intentIcon(e, v) {
  if (e.target !== 'all') return icon('claw');
  if (v === 'a' || v === 'd') return icon('burst', 'icon ah-big');
  if (v === 'b') return icon('wave', 'icon ah-wide');
  return icon('claw');
}

function enemyHtml(sc, e, v) {
  const def = ENEMIES[e.id];
  const area = e.target === 'all';
  return `<div class="unit enemy ${area ? 'ah-area' : ''}">
    <div class="ilbl">${move(e.move)}</div>
    <div class="intent ah-int ${area ? `area-${v}` : ''}">${intentIcon(e, v)}<b>${e.dmg}</b>${targetHtml(e, v)}</div>
    <div class="spr-wrap"><img class="sprite" src="${SPR[def.sprite]}" alt=""></div>
    <div class="name">${def.name}</div>
    <div class="hpline"><div class="hpstack"><div class="hp"><i style="width:${pct(e.hp, e.max)}"></i><span>${e.hp}/${e.max}</span></div></div></div>
  </div>`;
}

// ---------- heroes ----------

function heroHp(sc, h) {
  const max = HERO_BY_ID[h.id].maxHp;
  const hit = incoming(sc, h);
  const soaked = Math.min(h.block, hit);
  const lost = Math.min(h.hp, hit - soaked);
  return `<div class="hpline"><div class="hpstack">
    <div class="blkbar ${h.block ? '' : 'empty'}">${h.block ? `<i style="width:${pct(h.block, max)}"></i>${soaked ? `<i class="lose" style="left:${pct(h.block - soaked, max)};width:${pct(soaked, max)}"></i>` : ''}` : ''}</div>
    <div class="hp"><i style="width:${pct(h.hp - lost, max)}"></i>${lost ? `<i class="lose" style="left:${pct(h.hp - lost, max)};width:${pct(lost, max)}"></i>` : ''}<span>${h.hp}/${max}</span></div>
  </div>${lost ? `<b class="hpminus">-${lost}</b>` : ''}</div>`;
}

// The red tag over a hero's head. Today it is always the claw and what gets through block.
function threatHtml(sc, h, v) {
  const hits = hitsOn(sc, h);
  if (!hits.length) return '';
  const single = hits.find(e => e.target !== 'all');
  const area = hits.find(e => e.target === 'all');
  if (v === 'c') return single ? `<div class="threat ah-solo">${icon('claw')}<b>-${single.dmg}</b></div>` : '';
  let ic = icon('claw');
  if (v === 'a' || v === 'd') ic = `${single ? icon('claw') : ''}${area ? icon('burst', 'icon ah-big') : ''}`;
  if (v === 'e') ic = `<span class="ah-heads">${hits.map(e => ehead(e.id)).join('')}</span>`;
  return `<div class="threat ${v === 'e' ? 'ah-who' : ''}">${ic}<b>-${lossOf(sc, h)}</b></div>`;
}

const RING_W = 32, RING_H = 11;

function heroHtml(sc, h, v) {
  const def = HERO_BY_ID[h.id];
  const ring = v === 'd' && hitsOn(sc, h).some(e => e.target === 'all') ? `<canvas class="ah-ring" width="${RING_W}" height="${RING_H}"></canvas>` : '';
  return `<div class="unit hero" data-h="${h.id}" style="--hc:${def.color}">
    ${threatHtml(sc, h, v)}
    <span class="ah-feet">${ring}<img class="sprite" src="${SPR[def.sprite]}" alt=""></span>
    <div class="name">${def.name}</div>
    ${heroHp(sc, h)}
    ${h.block ? `<div class="hblock">${icon('shield')}${h.block}</div>` : ''}
  </div>`;
}

// C: one ribbon across the three heroes for the area hit, the number over each of them.
function bandHtml(sc) {
  const area = sc.enemies.find(e => e.target === 'all');
  return `<div class="ah-band">${icon('claw')}${sc.heroes.map(() => `<b>-${area.dmg}</b>`).join('')}</div>`;
}

// B: an arch of moving waves over the three heroes, drawn on a canvas sized to the row.
const archHtml = sc => `<div class="ah-arch"><canvas></canvas><span class="ah-apex">${icon('wave', 'icon ah-wide')}<b>${sc.enemies.find(e => e.target === 'all').dmg}</b>a todos</span></div>`;

// ---------- the play area (a still copy of the real one) ----------

function faceHtml(s) {
  const f = parseFace(s);
  return f.t === 'blank' ? '' : `<span class="sym">${symIcon(f.t)}</span><span class="dv">${f.v}</span>`;
}

const dieHtml = d => `<div class="dslot"><span class="die t-${parseFace(d.f).t} ${d.used ? 'used' : ''}">${faceHtml(d.f)}</span></div>`;

const trayHtml = sc => ['warden', 'saint', 'rime'].map(o => `<div class="dpair" style="--hc:${HERO_BY_ID[o].color}">
    <div class="dpair-dice">${sc.dice.filter(d => d.o === o).map(dieHtml).join('')}</div>
    <div class="dpair-who"><img src="${SPR[HERO_BY_ID[o].sprite]}" alt="">${HERO_BY_ID[o].name}</div></div>`).join('');

const nums = text => text.replace(/\b(X\+Y(?:\+\d+)?|\d*[XY](?:\+\d+)?|\d+)\b/g, '<b class="n">$1</b>');

function cardHtml(id) {
  const def = CARDS[id];
  const h = HERO_BY_ID[def.hero];
  const slots = def.slots.map(t => `<span class="slot t-${t}">${symIcon(t)}</span>`).join('');
  return `<div class="card rar-c" style="--hc:${h.color}"><i class="stars"></i>
    <i class="own o1" style="--oc:${h.color}"></i><img class="ownhead o1" src="${SPR[h.sprite]}" alt="">
    <div class="cn ${def.name.length > 10 ? 'tight' : ''}">${def.name}</div>
    <div class="slots n${def.slots.length}">${slots}</div>
    <div class="ct"><span>${nums(def.desc(null, 1))}</span></div></div>`;
}

function omenHtml() {
  const slot = (j, inner) => `${j ? '<i class="og-th"><i></i></i>' : ''}${inner}`;
  return `<div class="omen k-three"><span class="og-stars"></span><span class="og-stars b"></span><span class="og-glow"></span><span class="og-gold"></span>
    <b>PRESAGIO</b>
    <span class="og-goal"><span class="og-slots" style="--ogs:30px;--ogg:10px;--ogz:6px">
      <span class="og want">${slot(0, '2')}</span><span class="og want">${slot(1, '2')}</span><span class="og want">${slot(2, '2')}</span>
    </span><i class="og-tail"><i></i></i></span>
    <span class="og-arrow"></span>
    <span class="og-prize"><span class="golddie">×3</span></span></div>`;
}

const DIE_PIX = ['.....kkkkkkk.', '....kwwwwwwwk', '..yykwkwwwkwk', '....kwwwwwwwk', 'yyy.kwwwkwwwk', '....kwwwwwwwk', '..yykwkwwwkwk', '....kbbbbbbbk', '.....kkkkkkk.'];
const DIE_PAL = { k: '#1a1420', w: '#efe6d0', b: '#b9ad94', y: '#f2c14e' };
const DIE_SVG = `<svg class="rr-icon" viewBox="0 0 13 9" shape-rendering="crispEdges">${DIE_PIX.flatMap((row, y) => [...row].map((c, x) => (DIE_PAL[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${DIE_PAL[c]}"/>` : ''))).join('')}</svg>`;

function fightHtml(sc, v) {
  return `
    <div class="field">
      <div class="row enemies">${sc.enemies.map(e => enemyHtml(sc, e, v)).join('')}</div>
      <div class="msgslot"><div class="msg"></div></div>
      <div class="row heroes">${v === 'b' ? archHtml(sc) : ''}${v === 'c' ? bandHtml(sc) : ''}${sc.heroes.map(h => heroHtml(sc, h, v)).join('')}</div>
      <i class="ground"></i>
    </div>
    <div class="play">
      <div class="hand-wrap"><div class="hand">${sc.hand.map(cardHtml).join('')}</div></div>
      <div class="dock">
        <div class="partyline">${omenHtml()}</div>
        <div class="tray">${trayHtml(sc)}</div>
        <div class="bottom">
          <button class="rr">${DIE_SVG}<span class="rr-l">Relanzar</span><b class="rr-n">2</b></button>
          <button class="btn primary end calm">Fin del turno</button>
        </div>
      </div>
      <div class="pilecorner"><span class="pile">6 | 2</span></div>
    </div>`;
}

// ---------- moving pixel art ----------

let tick = 0;
let timer = 0;

function px(ctx, x, y, c) {
  ctx.fillStyle = PAL[c];
  ctx.fillRect(x, y, 1, 1);
}

// Draws a filled set of pixels with the dark outline round it.
function paint(ctx, cells) {
  const key = (x, y) => `${x},${y}`;
  const on = new Map(cells.map(([x, y, c]) => [key(x, y), c]));
  cells.forEach(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
    if (!on.has(key(x + dx, y + dy))) px(ctx, x + dx, y + dy, 'k');
  }));
  cells.forEach(([x, y, c]) => px(ctx, x, y, c));
}

// B: the arch rises from beside the outer heroes to a peak over the middle one; its waves roll outwards from the middle.
function drawArch() {
  const cv = document.querySelector('.ah-arch canvas');
  if (!cv) return;
  const box = cv.parentElement.getBoundingClientRect();
  const W = Math.round(box.width / 3), H = Math.round(box.height / 3);
  if (cv.width !== W || cv.height !== H) Object.assign(cv, { width: W, height: H });
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const cx = (W - 1) / 2, top = 2, drop = H - 7;
  const cells = [];
  for (let x = 2; x < W - 2; x++) {
    const u = Math.abs(x - cx) / (cx - 2);
    const y0 = Math.round(top + drop * u ** 3);
    const w = Math.round(Math.sin(((Math.abs(x - cx) - tick) * Math.PI) / 4));
    const y = y0 + w;
    cells.push([x, y, w < 0 ? 'y' : 'o'], [x, y + 1, 'R'], [x, y + 2, 'r']);
  }
  paint(ctx, cells);
}

// D: rings spread on the ground under each hero, in step, so the three read as one hit.
function ellipse(cells, cx, cy, rx, ry, c) {
  const seen = new Set();
  for (let a = 0; a < 360; a += 2) {
    const x = Math.round(cx + rx * Math.cos((a * Math.PI) / 180)), y = Math.round(cy + ry * Math.sin((a * Math.PI) / 180));
    if (!seen.has(`${x},${y}`)) { seen.add(`${x},${y}`); cells.push([x, y, c]); }
  }
}

function drawRings() {
  const f = tick % 5;
  document.querySelectorAll('.ah-ring').forEach(cv => {
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, RING_W, RING_H);
    const cx = (RING_W - 1) / 2, cy = (RING_H - 1) / 2;
    const cells = [];
    ellipse(cells, cx, cy, 6.5, 1.5, 'o');
    ellipse(cells, cx, cy, 8.5 + f * 1.5, 2 + f * 0.4, f < 3 ? 'R' : 'r');
    cells.forEach(([x, y, c]) => px(ctx, x, y, c));
  });
}

function animate() {
  tick++;
  drawArch();
  drawRings();
}

// ---------- page ----------

const top = document.getElementById('ah-top');
const app = document.getElementById('app');

function render() {
  const v = VARIANTS[S.v];
  top.innerHTML = `
    <div class="ah-bar">
      <div class="ah-tabs">${VARIANTS.map((x, i) => `<button class="${i === S.v ? 'on' : ''}" data-v="${i}">${x.name}</button>`).join('')}</div>
      <button class="ah-prov ${S.prov ? 'on' : ''}" data-prov><i></i>Provocar activo</button>
    </div>`;
  app.className = `ah v-${v.id} ${S.prov ? 'prov' : ''}`;
  app.innerHTML = fightHtml(scene(), v.id) + (S.note ? `<p class="ah-note">${v.note}</p>` : '');
  top.querySelector('.ah-tabs .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  requestAnimationFrame(() => {
    mountBackdrop('ribcage', 'fight');
    drawArch();
    drawRings();
  });
  clearInterval(timer);
  timer = setInterval(animate, 180);
}

top.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  S.note = b.dataset.v != null;
  if (b.dataset.v != null) { S.v = +b.dataset.v; localStorage.setItem('ah-v', VARIANTS[S.v].id); }
  if (b.hasAttribute('data-prov')) { S.prov = !S.prov; localStorage.setItem('ah-prov', S.prov ? '1' : '0'); }
  render();
});
addEventListener('resize', () => { S.note = false; render(); });
app.addEventListener('click', e => { if (e.target.closest('.ah-note')) e.target.closest('.ah-note').remove(); });

render();

