// Throwaway prototype: five ways to show the Pyre's burn so it reads as "they burn when they come at us", with the
// same rules as the game (each enemy has its own amount, it hurts only when that enemy attacks, then drops by 1).
// Built from the game's sprites and CSS. Not part of the game.
import { SPR, ICON, PALETTE } from '../src/sprites.js';
import { CARDS, HERO_BY_ID, ENEMIES, SYMBOLS, parseFace } from '../src/data.js';
import { localize, MOVES } from '../src/es.js';
import { mountBackdrop } from '../src/backdrops.js';

localize();

const VARIANTS = [
  { id: 'a', name: 'A · Muro por enemigo', term: 'Muro', note: 'Un muro de fuego en el suelo delante de cada enemigo. Más alto cuanto más quema.' },
  { id: 'b', name: 'B · Muro común', term: 'Muro', note: 'Un solo muro delante de tus héroes, más alto frente a cada enemigo según lo que le quemará.' },
  { id: 'c', name: 'C · Aura', term: 'Llamas', note: 'Tus héroes arden. Cada ataque enseña lo que le costará al enemigo.' },
  { id: 'd', name: 'D · Suelo en llamas', term: 'Llamas', note: 'El enemigo está sobre brasas: prenden cuando se lanza a atacar.' },
  { id: 'e', name: 'E · Solo animación', term: 'Quema', note: 'Igual que hoy, pero al atacar se ve cómo cruza una cortina de fuego.' },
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
};

// ---------- pixel art ----------

const PAL = PALETTE;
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
  const feet = v === 'd' && e.burn ? `<canvas class="fw-flame fw-feet" data-e="${i}"></canvas><span class="fw-badge fw-feetn ${attacks(e) ? '' : 'fw-idle'}">${icon('fire')}<b>${e.burn}</b></span>` : '';
  return `<div class="unit enemy ${S.lunge === i ? 'fw-lunge' : ''}" data-i="${i}">
    <div class="ilbl">${move(e.move)}</div>
    ${intentHtml(e, v)}
    <div class="spr-wrap">${feet}<img class="sprite" src="${SPR[def.sprite]}" alt="">${chipsHtml(e, v)}</div>
    <div class="name">${def.name}</div>
    <div class="hpline"><div class="hpstack"><div class="hp"><i style="width:${pct(e.hp, e.max)}"></i><span>${e.hp}/${e.max}</span></div></div></div>
  </div>`;
}

// ---------- heroes ----------

function heroHtml(sc, h, v) {
  const def = HERO_BY_ID[h.id];
  const lost = hitsOn(sc, h).reduce((s, e) => s + e.dmg, 0);
  const aura = v === 'c' ? '<canvas class="fw-flame fw-aura"></canvas>' : '';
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
  if (v === 'b') return `<div class="fw-lane"><canvas class="fw-flame fw-common"></canvas>${sc.enemies.map((e, i) => (e.burn ? `<span class="fw-badge fw-at ${attacks(e) ? '' : 'fw-idle'}" data-e="${i}">${icon('fire')}<b>${e.burn}</b></span>` : '')).join('')}</div>`;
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

let tick = 0;

function px(ctx, x, y, c) {
  ctx.fillStyle = PAL[c];
  ctx.fillRect(x, y, 1, 1);
}

// Draws filled pixels with the dark outline round them, like the game's sprites.
function paint(ctx, cells) {
  const on = new Set(cells.map(([x, y]) => `${x},${y}`));
  cells.forEach(([x, y]) => [[1, 0], [-1, 0], [0, -1]].forEach(([dx, dy]) => {
    if (!on.has(`${x + dx},${y + dy}`)) px(ctx, x + dx, y + dy, 'k');
  }));
  cells.forEach(([x, y, c]) => px(ctx, x, y, c));
}

// Flames along the bottom of a canvas. heightAt(x) gives each column's height in pixels before flicker.
function flames(cv, heightAt, seed = 0) {
  const W = Math.max(4, Math.round(cv.clientWidth / 3)), H = Math.max(4, Math.round(cv.clientHeight / 3));
  if (cv.width !== W || cv.height !== H) Object.assign(cv, { width: W, height: H });
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const cells = [];
  for (let x = 1; x < W - 1; x++) {
    const base = heightAt(x, W, H);
    if (base <= 0) continue;
    const n1 = (Math.sin(x * 1.3 + tick * 0.9 + seed) + 1) / 2, n2 = (Math.sin(x * 0.45 - tick * 0.55 + seed * 2) + 1) / 2;
    const edge = Math.min(1, (x + 1) / 3, (W - x) / 3);
    const h = Math.min(H - 1, Math.round(base * (0.5 + 0.32 * n1 + 0.18 * n2) * edge));
    for (let y = 0; y < h; y++) {
      const f = y / h;
      cells.push([x, H - 1 - y, f < 0.3 ? 'y' : f < 0.6 ? 'o' : f < 0.88 ? 'R' : 'r']);
    }
    if ((x * 7 + tick) % 11 === 0 && h + 2 < H) cells.push([x, H - 2 - h - ((tick + x) % 3), 'o']);
  }
  paint(ctx, cells);
}

// How tall the fire stands for an amount of burn, as a share of the canvas.
const tall = (n, H, flare) => (n ? H * Math.min(1, 0.32 + n * 0.12) * (flare ? 1.35 : 1) : 0);

function drawFire() {
  const sc = S.sc;
  document.querySelectorAll('canvas.fw-wall, canvas.fw-feet').forEach(cv => {
    const i = +cv.dataset.e, e = sc.enemies[i];
    flames(cv, (x, W, H) => tall(e.burn, H, S.flare === i), i * 5);
  });
  const common = document.querySelector('canvas.fw-common');
  if (common) {
    const box = common.getBoundingClientRect();
    const cols = [...document.querySelectorAll('.row.enemies .unit')].map(u => {
      const r = u.getBoundingClientRect();
      return (r.left + r.width / 2 - box.left) / 3;
    });
    flames(common, (x, W, H) => {
      let h = H * 0.3;
      sc.enemies.forEach((e, i) => {
        const bump = tall(e.burn, H, S.flare === i) * Math.exp(-(((x - cols[i]) / (W * 0.11)) ** 2));
        h = Math.max(h, bump);
      });
      return h;
    });
  }
  document.querySelectorAll('canvas.fw-aura').forEach((cv, i) => flames(cv, (x, W, H) => {
    const u = Math.abs(x - W / 2) / (W / 2);
    return H * (0.45 + 0.4 * u);
  }, i * 3));
  const curtain = document.querySelector('canvas.fw-curtain');
  if (curtain) flames(curtain, (x, W, H) => H * 0.9);
}

// Lines the lane up with the gap between the enemies and the heroes, and each column with its enemy.
function placeLane() {
  const lane = document.querySelector('.fw-lane');
  if (!lane) return;
  const field = document.querySelector('.field').getBoundingClientRect();
  const en = document.querySelector('.row.enemies').getBoundingClientRect();
  const below = Math.min(...[...document.querySelectorAll('.row.heroes .threat, .row.heroes .sprite')].map(x => x.getBoundingClientRect().top));
  const top = en.bottom - field.top + 2;
  Object.assign(lane.style, { top: `${top}px`, height: `${Math.min(36, below - field.top - top - 4)}px` });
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
  if (v === 'e') { S.curtain = true; draw(); await sleep(350); }
  for (const [i, e] of sc.enemies.entries()) {
    if (!attacks(e)) continue;
    S.lunge = i;
    draw();
    await sleep(260);
    S.flare = i;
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
  timer = setInterval(() => { tick++; drawFire(); }, 140);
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
