// Throwaway prototype: ways to show the Pyre's burn so it reads as "they burn when they come at us", with the same
// rules as the game (each enemy has its own amount, it hurts only when that enemy attacks, then drops by 1).
// Built from the game's sprites and CSS. Not part of the game.
import { SPR, ICON, PALETTE } from '../src/sprites.js';
import { CARDS, HERO_BY_ID, ENEMIES, SYMBOLS, parseFace } from '../src/data.js';
import { localize, MOVES } from '../src/es.js';
import { mountBackdrop } from '../src/backdrops.js';

localize();

const VARIANTS = [
  { id: 'a', name: 'A · Muro por enemigo', term: 'Muro', note: 'Un muro de fuego delante de cada enemigo, más alto cuanto más quema. Solo lo cruza quien ataca.' },
  { id: 'c', name: 'B · Cúpula de fuego', term: 'Llamas', note: 'Una cúpula de fuego cubre a tus héroes y apunta a los enemigos. Cada ataque enseña lo que le costará al enemigo.' },
  { id: 'e', name: 'C · Cortina al atacar', term: 'Quema', note: 'El número sigue en el enemigo. Al atacar se alza una cortina de fuego que tiene que cruzar.' },
];

const Q = new URLSearchParams(location.search);
const S = {
  v: Math.max(0, VARIANTS.findIndex(x => x.id === (Q.get('v') || localStorage.getItem('fw-v')))),
  note: true,
  sc: null,
  lunge: -1,
  flare: -1,
  curtain: false,
  busy: false,
  hot: [],
};

// ---------- pixel art ----------

const PAL = { ...PALETTE, W: '#fff6d8', z: '#3a1016', q: '#5c1a1e' };
const img = (src, cls) => `<img class="${cls}" src="${src}" alt="">`;
const icon = (n, cls = 'icon') => (n ? img(ICON[n], cls) : '');
const head = id => img(SPR[HERO_BY_ID[id].sprite], 'mini-hero');
const symIcon = t => icon(SYMBOLS[t]?.icon);
const pct = (n, max) => `${(100 * n) / max}%`;
const move = label => MOVES[label] ?? label;

// ---------- the moment ----------

// The Bile Priest spits at the Pyre and the Rib Knight cleaves everyone: both cross the fire. The Bone Grub only
// hardens its shell this turn, so its flames do nothing.
function freshScene() {
  return {
    enemies: [
      { id: 'priest', hp: 21, max: 28, move: 'Bile', kind: 'atk', dmg: 7, target: 'pyre', burn: 4 },
      { id: 'knight', hp: 33, max: 40, move: 'Cleave', kind: 'atk', dmg: 5, target: 'all', burn: 2 },
      { id: 'gnawling', hp: 18, max: 26, move: 'Brace', kind: 'def', dmg: 6, target: null, burn: 3 },
    ],
    heroes: [
      { id: 'warden', hp: 30 },
      { id: 'pyre', hp: 22 },
      { id: 'rime', hp: 20 },
    ],
    dice: [
      { o: 'warden', f: 'a4' }, { o: 'warden', f: 'd3', used: true },
      { o: 'pyre', f: 'a3', used: true }, { o: 'pyre', f: 'a2' },
      { o: 'rime', f: 'f2' }, { o: 'rime', f: 'f1' },
    ],
    hand: ['ember', 'flashpoint', 'smolder', 'strike', 'frostbite'],
  };
}

const attacks = e => e.kind === 'atk' && e.hp > 0;
const hitsOn = (sc, h) => sc.enemies.filter(e => attacks(e) && (e.target === 'all' || e.target === h.id));

// ---------- enemies ----------

function intentHtml(e, v) {
  if (e.kind === 'def') return `<div class="intent">${icon('shield')}<b>${e.dmg}</b></div>`;
  const to = e.target === 'all' ? '<small>todos</small>' : `<span class="to">›</span>${head(e.target)}`;
  const cost = v === 'c' && e.burn ? `<span class="fw-cost">${icon('fire')}<b>-${e.burn}</b></span>` : '';
  return `<div class="intent">${icon('claw')}<b>${e.dmg}</b>${to}${cost}</div>`;
}

// The flank chip: only C and E still show the burn on the enemy itself.
function chipsHtml(e, v) {
  if (!e.burn || !['c', 'e'].includes(v)) return '';
  return `<div class="chips r"><span class="chip burn ${v === 'c' && !attacks(e) ? 'fw-idle' : ''}">${icon('fire')}<b>${e.burn}</b></span></div>`;
}

function enemyHtml(e, i, v) {
  const def = ENEMIES[e.id];
  return `<div class="unit enemy ${S.lunge === i ? 'fw-lunge' : ''}" data-i="${i}">
    <div class="ilbl">${move(e.move)}</div>
    ${intentHtml(e, v)}
    <div class="spr-wrap"><img class="sprite" src="${SPR[def.sprite]}" alt="">${chipsHtml(e, v)}</div>
    <div class="name">${def.name}</div>
    <div class="hpline"><div class="hpstack"><div class="hp"><i style="width:${pct(e.hp, e.max)}"></i><span>${e.hp}/${e.max}</span></div></div></div>
  </div>`;
}

// ---------- heroes ----------

function heroHtml(sc, h, v) {
  const def = HERO_BY_ID[h.id];
  const lost = hitsOn(sc, h).reduce((s, e) => s + e.dmg, 0);
  const aura = v === 'c' ? '<canvas class="fw-flame fw-bubble"></canvas>' : '';
  return `<div class="unit hero" data-h="${h.id}" style="--hc:${def.color}">
    ${lost ? `<div class="threat">${icon('claw')}<b>-${lost}</b></div>` : ''}
    <span class="ah-feet">${aura}<img class="sprite" src="${SPR[def.sprite]}" alt=""></span>
    <div class="name">${def.name}</div>
    <div class="hpline"><div class="hpstack"><div class="blkbar empty"></div>
      <div class="hp"><i style="width:${pct(h.hp - lost, def.maxHp)}"></i>${lost ? `<i class="lose" style="left:${pct(h.hp - lost, def.maxHp)};width:${pct(lost, def.maxHp)}"></i>` : ''}<span>${h.hp}/${def.maxHp}</span></div>
    </div>${lost ? `<b class="hpminus">-${lost}</b>` : ''}</div>
  </div>`;
}

// The strip between the two rows, where A, B and E draw their fire. Its canvases are placed after render().
function laneHtml(sc, v) {
  if (v === 'a') return `<div class="fw-lane">${sc.enemies.map((e, i) => (e.burn ? `<div class="fw-col" data-e="${i}"><canvas class="fw-flame fw-wall" data-e="${i}"></canvas><span class="fw-badge ${attacks(e) ? '' : 'fw-idle'}">${icon('fire')}<b>${e.burn}</b></span></div>` : '')).join('')}</div>`;
  if (v === 'e') return `<div class="fw-lane">${S.curtain ? '<canvas class="fw-flame fw-curtain"></canvas>' : ''}</div>`;
  return '';
}

// ---------- the play area (a still copy of the real one) ----------

function faceHtml(s) {
  const f = parseFace(s);
  return f.t === 'blank' ? '' : `<span class="sym">${symIcon(f.t)}</span><span class="dv">${f.v}</span>`;
}

const dieHtml = d => `<div class="dslot"><span class="die t-${parseFace(d.f).t} ${d.used ? 'used' : ''}">${faceHtml(d.f)}</span></div>`;

const trayHtml = sc => ['warden', 'pyre', 'rime'].map(o => `<div class="dpair" style="--hc:${HERO_BY_ID[o].color}">
    <div class="dpair-dice">${sc.dice.filter(d => d.o === o).map(dieHtml).join('')}</div>
    <div class="dpair-who"><img src="${SPR[HERO_BY_ID[o].sprite]}" alt="">${HERO_BY_ID[o].name}</div></div>`).join('');

const nums = text => text.replace(/\b(X\+Y(?:\+\d+)?|\d*[XY](?:\+\d+)?|\d+)\b/g, '<b class="n">$1</b>');

function cardHtml(id, v) {
  const def = CARDS[id];
  const h = HERO_BY_ID[def.hero];
  const slots = def.slots.map(t => `<span class="slot t-${t}">${symIcon(t)}</span>`).join('');
  const text = def.desc(null, 1).replace(/^Quema/, VARIANTS[S.v].term);
  return `<div class="card rar-c" style="--hc:${h.color}"><i class="stars"></i>
    <i class="own o1" style="--oc:${h.color}"></i><img class="ownhead o1" src="${SPR[h.sprite]}" alt="">
    <div class="cn ${def.name.length > 10 ? 'tight' : ''}">${def.name}</div>
    <div class="slots n${def.slots.length}">${slots}</div>
    <div class="ct"><span>${nums(text)}</span></div></div>`;
}

const DIE_PIX = ['.....kkkkkkk.', '....kwwwwwwwk', '..yykwkwwwkwk', '....kwwwwwwwk', 'yyy.kwwwkwwwk', '....kwwwwwwwk', '..yykwkwwwkwk', '....kbbbbbbbk', '.....kkkkkkk.'];
const DIE_PAL = { k: '#1a1420', w: '#efe6d0', b: '#b9ad94', y: '#f2c14e' };
const DIE_SVG = `<svg class="rr-icon" viewBox="0 0 13 9" shape-rendering="crispEdges">${DIE_PIX.flatMap((row, y) => [...row].map((c, x) => (DIE_PAL[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${DIE_PAL[c]}"/>` : ''))).join('')}</svg>`;

function fightHtml(sc, v) {
  return `
    <div class="field">
      <div class="row enemies">${sc.enemies.map((e, i) => enemyHtml(e, i, v)).join('')}</div>
      <div class="msgslot"><div class="msg"></div></div>
      <div class="row heroes">${sc.heroes.map(h => heroHtml(sc, h, v)).join('')}</div>
      ${laneHtml(sc, v)}
      <i class="ground"></i>
    </div>
    <div class="play">
      <div class="hand-wrap"><div class="hand">${sc.hand.map(id => cardHtml(id, v)).join('')}</div></div>
      <div class="dock">
        <div class="tray">${trayHtml(sc)}</div>
        <div class="bottom">
          <button class="rr">${DIE_SVG}<span class="rr-l">Relanzar</span><b class="rr-n">1</b></button>
          <button class="btn primary end">Fin del turno</button>
        </div>
      </div>
    </div>`;
}

// ---------- fire ----------
// Hand-tuned pixel fire: tongues that taper and sway, a white-hot core at the root, a bed of coals, sparks that rise
// and cool, and an outline in dark ember instead of black so the fire glows against the cave.

let tick = 0;
const sparks = new WeakMap();

// Heat (0 cold … 1.2 white) to a colour. Back tongues run a step cooler so the wall has depth.
function heatColour(h) {
  return h > 1.08 ? 'W' : h > 0.86 ? 'y' : h > 0.62 ? 'o' : h > 0.38 ? 'R' : 'r';
}

function tongue(cells, cx, H, h, w, phase, cool) {
  const sway = t => (Math.sin(tick * 0.45 + phase) * 2.2 + Math.sin(tick * 0.9 + phase * 1.7) * 0.8) * t * t;
  for (let y = 0; y < h; y++) {
    const t = y / h;
    const half = w * (1 - t) ** 0.8;
    const c0 = cx + sway(t);
    for (let x = Math.round(c0 - half); x <= Math.round(c0 + half); x++) {
      const d = half > 0.5 ? Math.min(1, Math.abs(x - c0) / half) : 0;
      cells.set(`${x},${H - 1 - y}`, heatColour((1 - d) * 0.7 + (1 - t) * 0.6 - cool));
    }
  }
}

// A wall of tongues across a canvas: `level` (0..1+) sets how tall it stands. Returns the cells drawn.
function wallCells(W, H, level, seed) {
  const out = [new Map(), new Map(), new Map()];
  const top = Math.max(3, Math.min(H - 2, Math.round((H - 2) * level)));
  const rand = k => { const r = Math.sin(seed * 12.9 + k * 78.2) * 43758.5; return r - Math.floor(r); };
  // Shorter at the ends so the wall reads as one fire with its own shape, not a band.
  const shape = x => 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, x / (W - 1))));
  const layers = [[6, 0, 3.2, 0.82, 0.18, 0.3], [6, 3, 2.8, 0.6, 0.3, 0.05], [8, 5, 2, 0.36, 0.14, -0.05]];
  layers.forEach(([step, off, w, hi, spread, cool], L) => {
    for (let x = off + 1, k = 0; x < W - 1; x += step, k++) {
      const h = Math.round(top * shape(x) * (hi + spread * rand(k + L * 31)));
      tongue(out[L], x, H, h, w, seed + k * 1.9 + L * 0.7, cool);
    }
  });
  const bed = out[2];
  for (let x = 1; x < W - 1; x++) {
    bed.set(`${x},${H - 1}`, Math.sin(tick * 1.7 + x * 2.3 + seed) > 0.2 ? 'y' : 'o');
    if (!bed.has(`${x},${H - 2}`)) bed.set(`${x},${H - 2}`, 'o');
  }
  return out;
}

// Sparks: born in the fire, drift up and sideways, cool from yellow to dark red, then go out.
function stepSparks(cv, W, H, rate, top) {
  let list = sparks.get(cv);
  if (!list) { list = []; sparks.set(cv, list); }
  if (Math.random() < rate) list.push({ x: 1 + Math.random() * (W - 2), y: H - 2 - Math.random() * top * 0.6, vx: (Math.random() - 0.5) * 0.5, life: 1 });
  list.forEach(p => { p.y -= 0.9; p.x += p.vx + Math.sin(tick * 0.6 + p.y) * 0.2; p.life -= 0.07; });
  const live = list.filter(p => p.life > 0 && p.y > 0);
  sparks.set(cv, live);
  return live.map(p => [Math.round(p.x), Math.round(p.y), p.life > 0.66 ? 'y' : p.life > 0.33 ? 'o' : 'r']);
}

// Each layer gets its own dark-ember outline, drawn over the layers behind it, so every tongue keeps its silhouette.
function blit(cv, layers, extra = []) {
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  const put = (x, y, c) => { ctx.fillStyle = PAL[c]; ctx.fillRect(x, y, 1, 1); };
  (Array.isArray(layers) ? layers : [layers]).forEach(cells => {
    cells.forEach((c, k) => {
      const [x, y] = k.split(',').map(Number);
      [[1, 0], [-1, 0], [0, -1]].forEach(([dx, dy]) => { if (!cells.has(`${x + dx},${y + dy}`)) put(x + dx, y + dy, 'z'); });
    });
    cells.forEach((c, k) => { const [x, y] = k.split(',').map(Number); put(x, y, c); });
  });
  extra.forEach(([x, y, c]) => put(x, y, c));
}

function fit(cv, px = 3) {
  const W = Math.max(6, Math.round(cv.clientWidth / px)), H = Math.max(6, Math.round(cv.clientHeight / px));
  if (cv.width !== W || cv.height !== H) Object.assign(cv, { width: W, height: H });
  return [W, H];
}

// How tall a wall stands for an amount of burn.
const levelFor = (n, flare) => (n ? Math.min(1, 0.38 + n * 0.11) * (flare ? 1.3 : 1) : 0);

// The fire dome over a hero: half a bubble, open at the ground, its flames leaning out towards the enemies.
const DOME = { cy: 0.97, ry: 0.88 };
function bubbleCells(W, H, seed, hot) {
  const cells = new Map();
  const cx = (W - 1) / 2, cy = H * DOME.cy, rx = W / 2 - 4, ry = H * DOME.ry - 4;
  for (let a = 180; a <= 360; a += 2) {
    const rad = (a * Math.PI) / 180;
    const x = cx + rx * Math.cos(rad), y = cy + ry * Math.sin(rad);
    const nx = Math.cos(rad) / rx, ny = Math.sin(rad) / ry, nl = Math.hypot(nx, ny);
    const up = Math.max(0, -Math.sin(rad));
    const lick = (0.6 + Math.max(0, Math.sin(tick * 0.9 + a * 0.19 + seed)) * (1 + up * 2.2)) * (hot ? 2 : 1);
    cells.set(`${Math.round(x)},${Math.round(y)}`, Math.sin(tick * 1.3 + a * 0.5) > 0.2 ? 'y' : 'o');
    for (let k = 1; k <= Math.round(lick); k++) {
      const key = `${Math.round(x + (nx / nl) * k)},${Math.round(y + (ny / nl) * k)}`;
      if (!cells.has(key)) cells.set(key, k === 1 ? 'o' : k === 2 ? 'R' : 'r');
    }
  }
  return cells;
}

function drawFire() {
  const sc = S.sc;
  document.querySelectorAll('canvas.fw-wall').forEach(cv => {
    const i = +cv.dataset.e, e = sc.enemies[i];
    const [W, H] = fit(cv, 2);
    const lv = levelFor(e.burn, S.flare === i);
    blit(cv, wallCells(W, H, lv, i * 3.7 + 1), stepSparks(cv, W, H, S.flare === i ? 0.95 : 0.35, H * lv));
    cv.parentElement.classList.toggle('fw-hot', S.flare === i);
  });
  document.querySelectorAll('canvas.fw-bubble').forEach((cv, i) => {
    const [W, H] = fit(cv);
    const ctx = cv.getContext('2d');
    const hot = S.hot.includes(cv.closest('.unit.hero').dataset.h);
    blit(cv, bubbleCells(W, H, i * 2.1, hot), hot ? stepSparks(cv, W, H, 0.9, H * 0.5) : []);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, hot ? 'rgba(255, 170, 70, 0.4)' : 'rgba(224, 122, 46, 0.22)');
    g.addColorStop(1, 'rgba(224, 122, 46, 0.02)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse((W - 1) / 2, H * DOME.cy, W / 2 - 4, H * DOME.ry - 4, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  const curtain = document.querySelector('canvas.fw-curtain');
  if (curtain) {
    const [W, H] = fit(curtain, 2);
    const grow = Math.min(1, (Date.now() - S.curtainAt) / 260);
    blit(curtain, wallCells(W, H, 0.95 * grow, 5), stepSparks(curtain, W, H, 0.9, H));
  }
}

// Lines the lane up with the gap between the enemies and the heroes, and each column with its enemy.
function placeLane() {
  const lane = document.querySelector('.fw-lane');
  if (!lane) return;
  const field = document.querySelector('.field').getBoundingClientRect();
  const en = document.querySelector('.row.enemies').getBoundingClientRect();
  const below = Math.min(...[...document.querySelectorAll('.row.heroes .threat, .row.heroes .sprite')].map(x => x.getBoundingClientRect().top));
  const top = en.bottom - field.top + 2;
  Object.assign(lane.style, { top: `${top}px`, height: `${Math.min(44, below - field.top - top - 4)}px` });
  document.querySelectorAll('.fw-col, .fw-at').forEach(c => {
    const r = document.querySelector(`.row.enemies .unit[data-i="${c.dataset.e}"]`).getBoundingClientRect();
    if (c.classList.contains('fw-col')) Object.assign(c.style, { left: `${r.left - field.left + r.width * 0.12}px`, width: `${r.width * 0.76}px` });
    else c.style.left = `${r.left - field.left + r.width / 2}px`;
  });
}

// ---------- the attack ----------

const sleep = ms => new Promise(r => setTimeout(r, ms));

function pop(el, text, cls) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const p = document.createElement('span');
  p.className = `fw-pop ${cls}`;
  p.innerHTML = text;
  Object.assign(p.style, { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height * 0.35}px` });
  document.getElementById('fw-fx').append(p);
  setTimeout(() => p.remove(), 1200);
}

async function playAttack() {
  if (S.busy) return;
  S.busy = true;
  const sc = S.sc;
  const v = VARIANTS[S.v].id;
  if (v === 'e') { S.curtain = true; S.curtainAt = Date.now(); draw(); await sleep(400); }
  for (const [i, e] of sc.enemies.entries()) {
    if (!attacks(e)) continue;
    S.lunge = i;
    draw();
    await sleep(260);
    S.flare = i;
    S.hot = sc.heroes.filter(h => e.target === 'all' || e.target === h.id).map(h => h.id);
    const burnt = e.burn;
    e.hp = Math.max(0, e.hp - burnt);
    pop(document.querySelector(`.row.enemies .unit[data-i="${i}"] .sprite`), `-${burnt} ${icon('fire')}`, 'fw-burn');
    e.burn = Math.max(0, e.burn - 1);
    draw();
    await sleep(240);
    const hit = sc.heroes.filter(h => e.target === 'all' || e.target === h.id);
    hit.forEach(h => {
      h.hp -= e.dmg;
      pop(document.querySelector(`.unit.hero[data-h="${h.id}"] .sprite`), `-${e.dmg}`, 'fw-hit');
    });
    e.kind = 'done';
    S.lunge = -1;
    draw();
    await sleep(420);
    S.flare = -1;
    S.hot = [];
    draw();
    await sleep(300);
  }
  S.curtain = false;
  draw();
  await sleep(1600);
  S.sc = freshScene();
  S.busy = false;
  draw();
}

// ---------- page ----------

const top = document.getElementById('ah-top');
const app = document.getElementById('app');
let timer = 0;

function draw() {
  const v = VARIANTS[S.v];
  app.className = `ah fw v-${v.id}`;
  app.innerHTML = fightHtml(S.sc, v.id) + (S.note ? `<p class="ah-note">${v.note}</p>` : '');
  placeLane();
  drawFire();
}

function render() {
  top.innerHTML = `
    <div class="ah-bar">
      <div class="ah-tabs">${VARIANTS.map((x, i) => `<button class="${i === S.v ? 'on' : ''}" data-v="${i}">${x.name}</button>`).join('')}</div>
      <button class="ah-prov fw-play" data-play>▶ Atacar</button>
    </div>`;
  draw();
  top.querySelector('.ah-tabs .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  requestAnimationFrame(() => { mountBackdrop('ribcage', 'fight'); placeLane(); drawFire(); });
  clearInterval(timer);
  timer = setInterval(() => { tick++; drawFire(); }, 90);
}

top.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.hasAttribute('data-play')) { S.note = false; playAttack(); return; }
  if (S.busy) return;
  S.note = true;
  S.v = +b.dataset.v;
  localStorage.setItem('fw-v', VARIANTS[S.v].id);
  S.sc = freshScene();
  render();
});
addEventListener('resize', () => { S.note = false; draw(); });
app.addEventListener('click', e => { if (e.target.closest('.ah-note')) e.target.closest('.ah-note').remove(); });

S.sc = freshScene();
render();
