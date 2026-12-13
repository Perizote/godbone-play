// Throwaway prototype: five ways a dice roll can feel, and three ways a blank face can read. The stage is the chosen
// fight layout ("Dados a mano"). Not part of the game.
import { SPR, ICON } from '../src/sprites.js';
import { CARDS, HERO_BY_ID, ENEMIES, SYMBOLS, parseFace } from '../src/data.js';
import { localize, MOVES } from '../src/es.js';
import { mountBackdrop } from '../src/backdrops.js';

const LANG = localStorage.getItem('hz-lang') === 'en' ? 'en' : 'es';
const L = (en, es) => (LANG === 'es' ? es : en);
if (LANG === 'es') localize();
document.documentElement.lang = LANG;

const VARIANTS = [
  { id: 'table', name: L('Dice table', 'Mesa de tirada'),
    note: L('Rubén\'s idea A: a table opens over the fight, the dice tumble, collide and stop, then the result flies to the tray.',
      'Idea A de Rubén: se abre una mesa sobre la batalla; los dados ruedan, chocan y se paran, y el resultado vuela a la bandeja.') },
  { id: 'reel', name: L('Tin, tin, tin', 'Tin, tin, tin'),
    note: L('Rubén\'s idea B: each die flips in place through its faces, slower and slower like a reel, until it stops.',
      'Idea B de Rubén: cada dado da vueltas en su sitio pasando caras, cada vez más despacio, como un rodillo, hasta pararse.') },
  { id: 'impact', name: L('Impact', 'Golpe'),
    note: L('Today\'s drop, with weight: the dice squash as they hit, kick up dust and the table above jolts.',
      'La caída de hoy, con peso: los dados se aplastan al tocar, levantan polvo y la mesa de arriba da un respingo.') },
  { id: 'throw', name: L('From the hand', 'Desde la mano'),
    note: L('Thrown out of Reroll across the dock: they bounce off each other and off the kept dice, then slide into place.',
      'Salen de Relanzar y cruzan el muelle: rebotan entre sí y contra los guardados, y luego se recolocan.') },
  { id: 'beat', name: L('One by one', 'Uno a uno'),
    note: L('All rattle at once, then stop one at a time with a beat each. Blanks land dull, with no flash.',
      'Todos traquetean a la vez y se paran de uno en uno, con un golpe por dado. Las vacías caen sordas, sin brillo.') },
];

const BLANKS = [
  { name: L('Carved socket', 'Hueco tallado') },
  { name: L('Worn cross', 'Aspa gastada') },
  { name: L('Dim dash', 'Guion apagado') },
];

const S = {
  v: Math.min(VARIANTS.length - 1, +localStorage.getItem('rl-v') || 0),
  blank: Math.min(2, +localStorage.getItem('rl-blank') || 0),
  fast: localStorage.getItem('rl-fast') === '1',
  sound: false, note: true, busy: false, rerolls: 2, hintsLeft: 2, ms: 0,
  dice: [],
};

const pick = a => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const icon = (n, cls = '') => (n ? `<img class="icon ${cls}" src="${ICON[n]}" alt="">` : '');
const symIcon = t => icon(SYMBOLS[t]?.icon);
const nums = text => text.replace(/\b(X\+Y(?:\+\d+)?|\d*[XY](?:\+\d+)?|\d+)\b/g, '<b class="n">$1</b>');
const pct = (n, max) => `${(100 * n) / max}%`;
const move = label => L(label, MOVES[label] ?? label);
const faceInner = x => (x.t === 'blank' ? '<i class="bl"></i>' : `<span class="sym">${symIcon(x.t)}</span><span class="dv">${x.v}</span>`);

// The six real hero dice, each with its own blank face.
const OWNERS = ['warden', 'warden', 'saint', 'saint', 'rime', 'rime'];
const jitter = () => ({ r: +rnd(-6, 6).toFixed(1) });
S.dice = OWNERS.map((o, i) => {
  const faces = HERO_BY_ID[o].dice[i % 2];
  return { i, o, faces, f: pick(faces.filter(s => s !== '-')), held: false, hint: false, rolling: false, j: jitter() };
});

// ---------- sound (off by default) ----------

let AC = null, noiseBuf = null;
const lastSnd = {};
function audio() {
  if (AC) return AC;
  AC = new (window.AudioContext || window.webkitAudioContext)();
  noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.2, AC.sampleRate);
  const ch = noiseBuf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  return AC;
}
function env(g, t, peak, dur) { g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
function noise(t, dur, type, freq, q, peak) {
  const s = AC.createBufferSource(); s.buffer = noiseBuf;
  const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = AC.createGain(); env(g, t, peak, dur);
  s.connect(f).connect(g).connect(AC.destination); s.start(t); s.stop(t + dur + 0.02);
}
function tone(t, f0, f1, dur, peak, type = 'sine') {
  const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = AC.createGain(); env(g, t, peak, dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
}
// A bone-on-wood kit: "tin" for a face ticking past, "clack" for dice hitting, "thud" for landing, a dull one for blanks.
function sfx(kind, k = 1) {
  if (!S.sound || !AC) return;
  const now = performance.now();
  if (now - (lastSnd[kind] || 0) < 22) return;
  lastSnd[kind] = now;
  const t = AC.currentTime;
  if (kind === 'tin') { tone(t, 2300 * k, 2100 * k, 0.05, 0.05, 'triangle'); noise(t, 0.012, 'highpass', 3000, 0.7, 0.12); }
  if (kind === 'clack') { noise(t, 0.025, 'bandpass', rnd(1300, 1900), 2.5, 0.35 * k); tone(t, 900, 700, 0.03, 0.05 * k, 'triangle'); }
  if (kind === 'thud') { tone(t, 150, 60, 0.09, 0.4 * k); noise(t, 0.03, 'lowpass', 700, 0.7, 0.25 * k); }
  if (kind === 'dull') { tone(t, 90, 45, 0.11, 0.35); noise(t, 0.04, 'lowpass', 300, 0.7, 0.2); }
  if (kind === 'lock') { tone(t, 1500, 1400, 0.08, 0.05, 'triangle'); tone(t, 140, 60, 0.08, 0.35); }
}

// ---------- the static fight (copied from proto/hierarchy, variant "Dados a mano") ----------

const SCENE = {
  enemies: [
    { id: 'priest', hp: 21, max: 28, block: 5, poison: 0, chill: 0, move: 'Bile', dmg: 8, target: 'saint' },
    { id: 'knight', hp: 23, max: 40, block: 0, poison: 4, chill: 2, move: 'Slash', dmg: 10, target: 'warden' },
  ],
  heroes: [{ id: 'warden', hp: 28, block: 6 }, { id: 'saint', hp: 15, block: 0 }, { id: 'rime', hp: 19, block: 0 }],
  hand: ['strike', 'guard', 'blight', 'frostbite', 'shatter'],
};
const dmgOf = e => Math.max(1, e.dmg - e.chill);
const incoming = h => SCENE.enemies.filter(e => e.target === h.id).reduce((s, e) => s + dmgOf(e), 0);
const lossOf = h => Math.min(h.hp, Math.max(0, incoming(h) - h.block));

function cardHtml(id) {
  const def = CARDS[id];
  const h = HERO_BY_ID[def.hero];
  const slots = def.slots.map(t => `<span class="slot t-${t}">${symIcon(t)}</span>`).join('');
  return `<div class="card rar-c" style="--hc:${h.color}"><i class="stars"></i>
    <div class="cn ${def.name.length > 10 ? 'tight' : ''}">${def.name}</div>
    <div class="slots n${def.slots.length}">${slots}</div>
    <div class="ct"><span>${nums(def.desc(null, 1))}</span></div>
    <div class="co"><span style="--oc:${h.color}"><i class="orb"></i>${h.name}</span></div></div>`;
}

function chips(e) {
  const c = (cls, ic, n) => `<span class="hz-chip ${cls}">${icon(ic)}<b>${n}</b></span>`;
  const right = [e.poison && c('psn', 'drop', e.poison), e.chill && c('frost', 'snow', e.chill)].filter(Boolean).join('');
  return `<div class="hz-chips l">${e.block ? c('blk', 'shield', e.block) : ''}</div><div class="hz-chips r">${right}</div>`;
}

function enemyHtml(e) {
  const def = ENEMIES[e.id];
  const lost = Math.min(e.hp, e.poison);
  return `<div class="unit enemy">
    <div class="ilbl">${move(e.move)}</div>
    <div class="intent hz-int">${icon('claw')}${e.chill ? `<s class="hz-cut">${e.dmg}</s>` : ''}<b class="${e.chill ? 'chilled' : ''}">${dmgOf(e)}</b>${e.chill ? icon('snow', 'hz-sn') : ''}<span class="hz-to">›</span><img class="mini-hero" src="${SPR[HERO_BY_ID[e.target].sprite]}" alt=""></div>
    <div class="spr-wrap"><img class="sprite" src="${SPR[def.sprite]}" alt="">${chips(e)}</div>
    <div class="name">${def.name}</div>
    <div class="hpline"><div class="hpstack"><div class="hp"><i style="width:${pct(e.hp - lost, e.max)}"></i>${lost ? `<i class="lose psn" style="left:${pct(e.hp - lost, e.max)};width:${pct(lost, e.max)}"></i>` : ''}<span>${e.hp}/${e.max}</span></div></div>${lost ? `<b class="hz-psnminus">-${lost}</b>` : ''}</div>
  </div>`;
}

function heroHtml(h) {
  const def = HERO_BY_ID[h.id];
  const max = def.maxHp, hit = incoming(h), soaked = Math.min(h.block, hit), lost = Math.min(h.hp, hit - soaked);
  return `<div class="unit hero ${hit ? 'targeted' : ''}" style="--hc:${def.color}">
    ${hit ? `<div class="hz-threat">${icon('claw')}<b>-${lossOf(h)}</b>${h.block ? `<small>${icon('shield')}${soaked}</small>` : ''}</div>` : ''}
    <img class="sprite" src="${SPR[def.sprite]}" alt="">
    <div class="name">${def.name}</div>
    <div class="hpline"><div class="hpstack">
      <div class="blkbar ${h.block ? '' : 'empty'}">${h.block ? `<i style="width:${pct(h.block, max)}"></i>${soaked ? `<i class="lose" style="left:${pct(h.block - soaked, max)};width:${pct(soaked, max)}"></i>` : ''}` : ''}</div>
      <div class="hp"><i style="width:${pct(h.hp - lost, max)}"></i>${lost ? `<i class="lose" style="left:${pct(h.hp - lost, max)};width:${pct(lost, max)}"></i>` : ''}<span>${h.hp}/${max}</span></div>
    </div>${lost ? `<b class="hpminus">-${lost}</b>` : ''}</div>
    ${h.block ? `<div class="hblock">${icon('shield')}${h.block}</div>` : ''}
  </div>`;
}

// ---------- the dock: omen, tray, Reroll and End turn ----------

// The omen asks for three 3s and lights a slot for each die showing a 3.
function omenHtml() {
  const got = S.dice.filter(d => !d.rolling && parseFace(d.f).v === 3).slice(0, 3);
  const slot = (j, inner) => `${j ? '<i class="og-th"><i></i></i>' : ''}${inner}`;
  const slots = [0, 1, 2].map(j => (got[j] ? `<span class="og on die t-${parseFace(got[j].f).t}">${slot(j, faceInner(parseFace(got[j].f)))}</span>` : `<span class="og want">${slot(j, '3')}</span>`)).join('');
  return `<div class="omen k-three near ${got.length === 3 ? 'done' : ''}"><span class="og-stars"></span><span class="og-stars b"></span><span class="og-glow"></span><span class="og-gold"></span>
    <b>${L('OMEN', 'PRESAGIO')}</b>
    <span class="og-goal"><span class="og-slots" style="--ogs:34px;--ogg:10px;--ogz:6px">${slots}</span><i class="og-tail"><i></i></i></span>
    <span class="og-arrow"></span><span class="og-prize"><span class="golddie">×3</span></span></div>`;
}

function dieHtml(d) {
  const x = parseFace(d.f);
  const cls = ['die', `t-${x.t}`, d.held && 'held'].filter(Boolean).join(' ');
  return `<div class="dslot ${d.rolling ? 'rl-wait' : ''}" data-slot="${d.i}" style="transform:rotate(${d.j.r}deg)">
    <button class="${cls}" data-die="${d.i}">${faceInner(x)}${d.held ? `<span class="lockmark">${icon('lock')}</span>` : ''}</button>
    ${d.hint && x.t === 'blank' && !d.rolling ? `<span class="rl-hint">${L('blank', 'vacía')}</span>` : ''}</div>`;
}

const trayHtml = () => ['warden', 'saint', 'rime'].map(o => `<div class="dpair" style="--hc:${HERO_BY_ID[o].color}">
    <div class="dpair-dice">${S.dice.filter(d => d.o === o).map(dieHtml).join('')}</div>
    <div class="dpair-who"><img src="${SPR[HERO_BY_ID[o].sprite]}" alt="">${HERO_BY_ID[o].name}</div></div>`).join('');

const DIE_PIX = [
  '.....kkkkkkk.', '....kwwwwwwwk', '..yykwkwwwkwk', '....kwwwwwwwk', 'yyy.kwwwkwwwk',
  '....kwwwwwwwk', '..yykwkwwwkwk', '....kbbbbbbbk', '.....kkkkkkk.',
];
const PAL = { k: '#1a1420', w: '#efe6d0', b: '#b9ad94', y: '#f2c14e' };
const DIE_SVG = `<svg class="hz-dieicon" viewBox="0 0 13 9" shape-rendering="crispEdges">${DIE_PIX.flatMap((row, y) => [...row].map((c, x) => (PAL[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${PAL[c]}"/>` : ''))).join('')}</svg>`;

function dockHtml() {
  const ms = S.ms ? `<span class="rl-ms">${L('ready in', 'listo en')} ${(S.ms / 1000).toFixed(2).replace('.', LANG === 'es' ? ',' : '.')} s</span>` : '';
  return `<div class="partyline">${omenHtml()}</div>
    <div class="tray">${trayHtml()}</div>
    <div class="hz-bottom">
      <button class="hz-rr row" data-reroll ${S.rerolls ? '' : 'disabled'}>${DIE_SVG}<span class="hz-rrl">${L('Reroll', 'Relanzar')}</span><b class="hz-rrn">${S.rerolls}</b></button>
      <button class="hz-end wide" data-end><span>${L('End turn', 'Fin del turno')}</span><i class="hz-chev">▸</i></button>
    </div>${ms}`;
}

// ---------- page ----------

const top = document.getElementById('hz-top');
const app = document.getElementById('app');
const fx = document.getElementById('rl-fx');

function chrome() {
  const v = VARIANTS[S.v];
  const sw = BLANKS.map((b, i) => `<button class="rl-sw bl-${i + 1} ${i === S.blank ? 'on' : ''}" data-blank="${i}" title="${b.name}"><span class="die t-blank"><i class="bl"></i></span></button>`).join('');
  top.innerHTML = `
    <div class="hz-tabs">${VARIANTS.map((x, i) => `<button class="${i === S.v ? 'on' : ''}" data-v="${i}">${i + 1}</button>`).join('')}
      <button class="hz-name" data-note>${v.name} <i>?</i></button>
      <button class="hz-lang" data-lang>${LANG === 'es' ? 'EN' : 'ES'}</button></div>
    <div class="rl-row">
      <button class="rl-roll" data-roll>${L('Roll', 'Tirar')}</button>
      <button class="rl-blanks" data-roll="blanks">${L('+blanks', '+vacías')}</button>
      <button class="rl-tg ${S.fast ? 'on' : ''}" data-fast>${L('Fast', 'Rápido')}</button>
      <button class="rl-tg ${S.sound ? 'on' : ''}" data-sound>${L('Sound', 'Sonido')}</button>
      <span class="rl-bsw"><span>${L('Blank', 'Vacía')}</span>${sw}</span>
    </div>`;
}

function render() {
  chrome();
  const v = VARIANTS[S.v];
  app.className = `hz v-dock rl v-${v.id} bl-${S.blank + 1}`;
  fx.className = `bl-${S.blank + 1}`;
  app.innerHTML = `
    <div class="hz-battle">
      <div class="row enemies">${SCENE.enemies.map(enemyHtml).join('')}</div>
      <div class="hz-msgslot"></div>
      <div class="row heroes">${SCENE.heroes.map(heroHtml).join('')}</div>
      <i class="hz-ground"></i>
    </div>
    <div class="hz-play">
      <div class="hand-wrap"><div class="hand">${SCENE.hand.map(cardHtml).join('')}</div></div>
      <div class="hz-dock">${dockHtml()}</div>
      <div class="hz-pilecorner"><span class="pile">7 | 3</span></div>
    </div>
    ${S.note ? `<p class="hz-note">${v.note}</p>` : ''}`;
  requestAnimationFrame(() => mountBackdrop('ribcage', 'fight'));
}

const renderDock = () => { const d = app.querySelector('.hz-dock'); if (d) d.innerHTML = dockHtml(); };

// ---------- rolling ----------

async function roll(all, blanks = false) {
  if (S.busy) return;
  if (!all && !S.rerolls) return;
  if (all) { S.dice.forEach(d => { d.held = false; }); S.rerolls = 2; } else S.rerolls--;
  const list = S.dice.filter(d => !d.held);
  if (!list.length) { renderDock(); return; }
  S.busy = true;
  S.dice.forEach(d => { d.hint = false; });
  list.forEach(d => { d.next = pick(d.faces); d.j = jitter(); });
  if (blanks) [...list].sort(() => Math.random() - 0.5).slice(0, Math.min(list.length, list.length > 3 ? 3 : 2)).forEach(d => { d.next = '-'; });
  const from = slotPoses(list);
  list.forEach(d => { d.rolling = true; });
  renderDock();
  const to = slotPoses(list);
  const t0 = performance.now();
  await ANIM[VARIANTS[S.v].id](list, from, to);
  S.ms = performance.now() - t0;
  list.forEach(d => { d.f = d.next; d.rolling = false; });
  if (S.hintsLeft > 0 && list.some(d => d.f === '-')) { S.hintsLeft--; list.forEach(d => { d.hint = d.f === '-'; }); }
  renderDock();
  fx.innerHTML = '';
  S.busy = false;
}

// Where each die sits in the tray: centre and resting tilt, in viewport pixels.
function slotPoses(list) {
  return list.map(d => {
    const r = app.querySelector(`[data-slot="${d.i}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: d.j.r };
  });
}

const speed = () => (S.fast ? 0.5 : 1);

// A die in flight: a rounded cube that rolls over its X axis. Only the front, top and bottom faces can be seen, so
// rolling forward a quarter turn shifts the faces down by one and brings a new face in on top.
function makeBody(d, pose) {
  const el = document.createElement('div');
  el.className = 'rl-p';
  el.innerHTML = `<div class="rl-cube"><i class="rl-f rl-front"></i><i class="rl-f rl-top"></i><i class="rl-f rl-bot"></i></div>`;
  const gs = document.createElement('i');
  gs.className = 'rl-gs';
  fx.append(gs, el);
  const [front, topF, bot] = el.querySelectorAll('.rl-f');
  const b = {
    d, el, gs, cube: el.firstChild, F: { front, top: topF, bot },
    faces: { front: d.f, top: other(d, d.f), bot: other(d, d.f) },
    x: pose.x, y: pose.y, z: 0, vx: 0, vy: 0, vz: 0, spin: pose.r, vspin: 0, phase: 0, s: 1, sx: 1, sy: 1, late: false, landed: false,
  };
  ['front', 'top', 'bot'].forEach(k => paint(b, k));
  draw(b);
  return b;
}
const other = (d, not) => { const o = d.faces.filter(s => s !== not); return pick(o.length ? o : d.faces); };
function paint(b, k) {
  const x = parseFace(b.faces[k]);
  b.F[k].className = `die rl-f rl-${k} t-${x.t}`;
  b.F[k].innerHTML = `${faceInner(x)}<b class="rl-sh"></b>`;
}
function roll90(b) {
  b.faces.bot = b.faces.front;
  b.faces.front = b.faces.top;
  b.faces.top = b.late ? b.d.next : other(b.d, b.faces.front);
  ['front', 'top', 'bot'].forEach(k => paint(b, k));
}
// From now on every face that comes in on top is the result.
function goLate(b) {
  if (b.late) return;
  b.late = true;
  b.faces.top = b.d.next;
  paint(b, 'top');
}
function rollBy(b, deg) {
  b.phase -= deg;
  while (b.phase <= -45) { b.phase += 90; roll90(b); }
}
const shade = a => Math.max(0, Math.min(0.6, -Math.sin(a * Math.PI / 180) * 0.6));
function draw(b) {
  const s = b.s * (1 + b.z / 260);
  b.el.style.transform = `translate3d(${b.x - 25}px, ${b.y - 25 - b.z * 0.55}px, 0) rotate(${b.spin}deg) scale(${s * b.sx}, ${s * b.sy})`;
  b.cube.style.transform = `translateZ(-25px) rotateX(${b.phase}deg)`;
  b.F.front.lastChild.style.opacity = shade(b.phase);
  b.F.top.lastChild.style.opacity = shade(b.phase + 90);
  b.F.bot.lastChild.style.opacity = shade(b.phase - 90);
  const gs = b.s * (1 - Math.min(0.5, b.z / 160));
  b.gs.style.transform = `translate3d(${b.x - 22}px, ${b.y + 18 * b.s}px, 0) scale(${gs})`;
  b.gs.style.opacity = 0.55 - Math.min(0.35, b.z / 200);
}
// At rest: roll on to the result if it is not showing yet, then fall back flat.
function settle(b, dt, rate = 700) {
  if (b.faces.front !== b.d.next) { goLate(b); rollBy(b, rate * dt); return false; }
  if (b.phase > 0) b.phase = Math.max(0, b.phase - rate * dt);
  else if (b.phase < 0) b.phase = Math.min(0, b.phase + rate * dt);
  return b.phase === 0;
}
function landed(b) {
  const blank = b.d.next === '-' && b.faces.front === '-';
  sfx(blank ? 'dull' : 'thud', 0.8);
}

function loop(step) {
  return new Promise(res => {
    const t0 = performance.now();
    let last = t0;
    const f = now => {
      const dt = Math.min(0.034, (now - last) / 1000);
      last = now;
      if (step((now - t0) / 1000, dt) === false) res(); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
}

const ease = p => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const out = p => 1 - (1 - p) ** 3;

function dust(x, y, n = 6, color = '#c9bfa8') {
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'rl-dust';
    p.style.background = color;
    fx.append(p);
    const a = (i / n) * Math.PI + rnd(-0.2, 0.2) + Math.PI, dist = rnd(14, 26);
    const dx = Math.cos(a) * dist * 1.6, dy = Math.sin(a) * dist * 0.5;
    p.animate([{ transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 0.9 }, { transform: `translate(${x + dx}px, ${y + dy - 6}px) scale(.4)`, opacity: 0 }],
      { duration: 340, easing: 'cubic-bezier(.2,.7,.4,1)' }).finished.then(() => p.remove());
  }
}

// The fight above the dock jolts: the dice and the dock stay where they are.
function jolt(px) {
  app.querySelectorAll('.hz-battle, .hand-wrap').forEach(el => el.animate(
    [{ translate: '0 0' }, { translate: `0 ${px}px` }, { translate: `${px * 0.6}px ${-px * 0.4}px` }, { translate: '0 0' }],
    { duration: 150, easing: 'ease-out' }));
}

// Glide every body from where it stopped into its tray slot.
function glide(bodies, to, ms, fade) {
  const st = bodies.map(b => ({ x: b.x, y: b.y, s: b.s, spin: b.spin, r: b.spin + ((((to[bodies.indexOf(b)].r - b.spin) % 360) + 540) % 360 - 180) }));
  return loop(t => {
    const p = Math.min(1, t * 1000 / ms), e = ease(p);
    bodies.forEach((b, i) => {
      b.x = st[i].x + (to[i].x - st[i].x) * e;
      b.y = st[i].y + (to[i].y - st[i].y) * e;
      b.spin = st[i].spin + (st[i].r - st[i].spin) * e;
      b.s = st[i].s + (1 - st[i].s) * e;
      b.z = Math.sin(p * Math.PI) * 18;
      draw(b);
    });
    if (fade) fade(p);
    return p < 1;
  });
}

// Bodies on a table: drag, walls, die-on-die hits, one or two small bounces. Everything has stopped by `stopBy`.
function physics(bodies, box, stopBy, obstacles = []) {
  const R = 24 * (bodies[0]?.s || 1);
  return loop((t, dt) => {
    let moving = 0;
    bodies.forEach(b => {
      if (t < b.delay) { b.el.style.visibility = b.gs.style.visibility = 'hidden'; return; }
      b.el.style.visibility = b.gs.style.visibility = '';
      const late = t > stopBy * 0.55, end = t > stopBy;
      if (t > stopBy * 0.4) goLate(b);
      if (b.z > 0 || b.vz > 0) {
        b.vz -= 2600 * dt; b.z += b.vz * dt;
        if (b.z <= 0) {
          b.z = 0;
          if (b.vz < -160) { b.vz = -b.vz * 0.32; b.sq = 1; dust(b.x, b.y + 22 * b.s, 4); sfx('thud', 0.6); } else b.vz = 0;
        }
      }
      const mu = (b.z > 0 ? 300 : 1700) * (late ? 3 : 1);
      const v = Math.hypot(b.vx, b.vy);
      if (end) { b.vx = b.vy = 0; } else if (v > 0) {
        const nv = Math.max(0, v - mu * dt);
        b.vx *= nv / v; b.vy *= nv / v;
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      const k = Math.hypot(b.vx, b.vy);
      if (b.x < box.l + R) { b.x = box.l + R; b.vx = Math.abs(b.vx) * 0.55; if (k > 140) sfx('clack', 0.7); b.vspin += rnd(-300, 300); }
      if (b.x > box.r - R) { b.x = box.r - R; b.vx = -Math.abs(b.vx) * 0.55; if (k > 140) sfx('clack', 0.7); b.vspin += rnd(-300, 300); }
      if (b.y < box.t + R) { b.y = box.t + R; b.vy = Math.abs(b.vy) * 0.55; if (k > 140) sfx('clack', 0.7); b.vspin += rnd(-300, 300); }
      if (b.y > box.b - R) { b.y = box.b - R; b.vy = -Math.abs(b.vy) * 0.55; if (k > 140) sfx('clack', 0.7); b.vspin += rnd(-300, 300); }
      b.vspin *= Math.exp(-(late ? 9 : 3) * dt);
      if (end) b.vspin = 0;
      b.spin += b.vspin * dt;
      if (k > 30 || b.z > 0) rollBy(b, (k / (50 * b.s)) * 90 * dt + (b.z > 0 ? 400 * dt : 0));
      else if (!settle(b, dt)) moving++;
      if (k > 30 || b.z > 0) moving++;
      if (b.sq) { b.sq = Math.max(0, b.sq - dt * 8); b.sx = 1 + 0.12 * b.sq; b.sy = 1 - 0.12 * b.sq; }
    });
    // Equal dice trade the push along the line between them; kept dice are walls that never move.
    const live = bodies.filter(b => t >= b.delay);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) hit(live[i], live[j], R, false);
      obstacles.forEach(o => hit(live[i], o, R, true));
    }
    bodies.forEach(draw);
    return moving > 0 || t < stopBy * 0.6;
  });
}
function hit(a, b, R, fixed) {
  const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1, min = R * 2 - 2;
  if (dist >= min) return;
  const nx = dx / dist, ny = dy / dist, over = min - dist;
  if (fixed) { a.x -= nx * over; a.y -= ny * over; } else { a.x -= nx * over / 2; a.y -= ny * over / 2; b.x += nx * over / 2; b.y += ny * over / 2; }
  const rv = ((fixed ? 0 : b.vx) - a.vx) * nx + ((fixed ? 0 : b.vy) - a.vy) * ny;
  if (rv >= 0) return;
  const j = fixed ? -(1.5) * rv : -(1.6) * rv / 2;
  a.vx -= j * nx; a.vy -= j * ny;
  if (!fixed) { b.vx += j * nx; b.vy += j * ny; b.vspin += rnd(-400, 400); }
  a.vspin += rnd(-400, 400);
  if (-rv > 120) sfx('clack', Math.min(1, -rv / 600));
}

const ANIM = {
  // Rubén's A: a table opens over the lower half of the fight; dice come up out of the dock, roll and collide;
  // a short beat to read them, then they fly down into their slots as the table fades.
  async table(list, from, to) {
    const k = speed();
    const bat = app.querySelector('.hz-battle').getBoundingClientRect();
    const dock = app.querySelector('.hz-dock').getBoundingClientRect();
    const box = { l: bat.left + 14, r: bat.right - 14, t: bat.top + bat.height * 0.3, b: dock.top - 6 };
    const mat = document.createElement('div');
    mat.className = 'rl-mat';
    Object.assign(mat.style, { left: `${box.l - 6}px`, top: `${box.t - 6}px`, width: `${box.r - box.l + 12}px`, height: `${box.b - box.t + 12}px` });
    fx.append(mat);
    mat.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 90 * k, easing: 'ease-out', fill: 'both' });
    const n = list.length, cx = (box.l + box.r) / 2;
    const bodies = list.map((d, i) => {
      const b = makeBody(d, from[i]);
      b.s = 1.1;
      b.x = cx + (i - (n - 1) / 2) * 34 + rnd(-6, 6);
      b.y = box.b - 4;
      const sp = rnd(900, 1250) * (S.fast ? 0.8 : 1);
      const a = -Math.PI / 2 + rnd(-0.5, 0.5);
      b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
      b.z = 26; b.vz = 120; b.vspin = rnd(-700, 700); b.delay = (i * 18) / 1000 * k;
      return b;
    });
    await physics(bodies, box, (S.fast ? 0.3 : 0.58));
    await sleep(70 * k);
    mat.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 * k, fill: 'both' });
    await glide(bodies, to, 200 * k);
    bodies.forEach(b => landed(b));
  },

  // Rubén's B: each die flips in place through its faces, the flips spread further and further apart, "tin, tin, tin".
  async reel(list, from) {
    const k = speed();
    const bodies = list.map((d, i) => {
      const b = makeBody(d, from[i]);
      const stop = (0.52 + i * 0.035) * k;
      const gaps = [0.17, 0.125, 0.095, 0.075, 0.06, 0.05].map(g => g * (S.fast ? 0.6 : 1));
      const ticks = [];
      let at = stop, gi = 0;
      while (at > 0.03) { const g = gaps[Math.min(gi++, gaps.length - 1)] * (gi > gaps.length ? 0.9 : 1); at -= g; ticks.unshift({ start: Math.max(0, at), dur: Math.min(g * 0.85, 0.07) }); }
      b.ticks = ticks; b.ti = 0; b.started = -1;
      return b;
    });
    await loop(t => {
      let busy = 0;
      bodies.forEach(b => {
        if (b.ti >= b.ticks.length) {
          b.post = (b.post ?? 0) + 1;
          b.s = 1 + 0.05 * Math.max(0, 1 - b.post / 8);
          draw(b);
          if (b.post < 8) busy++;
          return;
        }
        busy++;
        const tk = b.ticks[b.ti];
        if (t < tk.start) return;
        if (b.started !== b.ti) {
          b.started = b.ti;
          if (b.ti === b.ticks.length - 1) goLate(b);
          sfx('tin', 1 - b.ti / b.ticks.length * 0.2);
        }
        const p = Math.min(1, (t - tk.start) / tk.dur);
        b.phase = -90 * ease(p);
        b.z = Math.sin(p * Math.PI) * 4;
        if (p >= 1) {
          b.phase = 0; b.z = 0; roll90(b); b.ti++;
          if (b.ti === b.ticks.length) { landed(b); b.post = 0; }
        }
        draw(b);
      });
      return busy > 0;
    });
  },

  // The game's drop, heavier: each die falls tumbling, squashes on impact, bounces once and kicks up dust.
  async impact(list, from) {
    const k = speed();
    let jolted = false;
    const bodies = list.map((d, i) => {
      const b = makeBody(d, from[i]);
      b.home = from[i];
      b.z = rnd(70, 95) * (S.fast ? 0.7 : 1); b.vz = 0;
      b.side = rnd(-10, 10); b.x = b.home.x + b.side;
      b.spin = b.home.r + rnd(-25, 25); b.spin0 = b.spin;
      b.delay = i * 0.045 * k; b.bounces = 0; b.done = false;
      draw(b);
      b.el.style.visibility = b.gs.style.visibility = 'hidden';
      return b;
    });
    const g = S.fast ? 7000 : 3400;
    await loop((t, dt) => {
      let busy = 0;
      bodies.forEach(b => {
        if (b.done) return;
        busy++;
        if (t < b.delay) return;
        b.el.style.visibility = b.gs.style.visibility = '';
        if (b.bounces < 2) {
          b.vz -= g * dt; b.z += b.vz * dt;
          const h = Math.max(0, b.z);
          b.x = b.home.x + b.side * Math.min(1, h / 80);
          b.spin = b.home.r + (b.spin0 - b.home.r) * Math.min(1, h / 80);
          if (b.bounces === 0) { if (b.z < 40) goLate(b); rollBy(b, (S.fast ? 2000 : 1300) * dt); }
          if (b.z <= 0) {
            b.z = 0; b.bounces++;
            b.sq = 1;
            const blank = b.d.next === '-';
            if (b.bounces === 1) {
              b.vz = -b.vz * (blank ? 0.12 : 0.26);
              dust(b.x, b.y + 24, blank ? 5 : 7, blank ? '#8a8194' : '#c9bfa8');
              sfx(blank ? 'dull' : 'thud');
              if (!jolted) { jolted = true; jolt(S.fast ? 1.5 : 3); }
            } else b.vz = 0;
          }
        } else if (settle(b, dt, 900) && !b.sq) { b.done = true; }
        if (b.sq) { b.sq = Math.max(0, b.sq - dt * 7); const blank = b.d.next === '-'; b.sx = 1 + (blank ? 0.06 : 0.14) * b.sq; b.sy = 1 - (blank ? 0.06 : 0.14) * b.sq; }
        draw(b);
      });
      return busy > 0;
    });
  },

  // Out of the Reroll button: thrown low across the dock, bouncing off the walls, each other and the kept dice,
  // then each slides into its slot.
  async throw(list, from, to) {
    const k = speed();
    const dock = app.querySelector('.hz-dock').getBoundingClientRect();
    const rr = app.querySelector('[data-reroll]').getBoundingClientRect();
    const box = { l: dock.left + 4, r: dock.right - 4, t: dock.top + 2, b: rr.top - 2 };
    const obstacles = S.dice.filter(d => d.held).map(d => { const r = app.querySelector(`[data-slot="${d.i}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const bodies = list.map((d, i) => {
      const b = makeBody(d, from[i]);
      b.x = rr.left + rr.width / 2 + rnd(-8, 8); b.y = box.b - 26;
      const a = rnd(-1.15, -0.45), sp = rnd(950, 1250) * (S.fast ? 0.85 : 1);
      b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
      b.z = 30; b.vz = 160; b.vspin = rnd(-900, 900); b.delay = (i * 28) / 1000 * k;
      return b;
    });
    await physics(bodies, box, S.fast ? 0.28 : 0.52, obstacles);
    await glide(bodies, to, 170 * k);
    bodies.forEach(b => landed(b));
  },

  // All dice rattle in place at the same quick pace, then stop one after another, each with its own beat.
  async beat(list, from) {
    const k = speed();
    const gap = S.fast ? 0.04 : 0.055;
    const bodies = list.map((d, i) => {
      const b = makeBody(d, from[i]);
      b.home = from[i];
      b.lock = (S.fast ? 0.1 + i * 0.045 : 0.22 + i * 0.1);
      b.n = -1; b.done = false; b.post = -1;
      return b;
    });
    await loop(t => {
      let busy = 0;
      bodies.forEach(b => {
        if (b.done) return;
        busy++;
        if (b.post >= 0) {
          b.post = t - b.lockAt;
          const p = Math.min(1, b.post / (0.16 * k));
          const blank = b.d.next === '-';
          b.s = blank ? 0.93 + 0.07 * out(p) : 1 + 0.18 * (1 - out(p));
          draw(b);
          if (p >= 1) b.done = true;
          return;
        }
        const n = Math.floor(t / gap), p = (t % gap) / gap;
        const final = t >= b.lock;
        if (n !== b.n) {
          if (b.n >= 0) roll90(b);
          b.n = n;
          if (final) goLate(b);
          b.jx = rnd(-1.5, 1.5); b.jy = rnd(-1.5, 1);
          if (b.d === bodies[0].d) sfx('tin', 0.8);
        }
        if (final && b.faces.front === b.d.next) {
          b.phase = 0; b.x = b.home.x; b.y = b.home.y; b.z = 0;
          b.post = 0; b.lockAt = t;
          const blank = b.d.next === '-';
          sfx(blank ? 'dull' : 'lock');
          if (blank) dust(b.x, b.y + 22, 5, '#8a8194');
          else ring(b);
          draw(b);
          return;
        }
        b.phase = -90 * ease(Math.min(1, p / 0.8));
        b.x = b.home.x + b.jx; b.y = b.home.y + b.jy;
        b.z = Math.sin(p * Math.PI) * 3;
        draw(b);
      });
      return busy > 0;
    });
  },
};

function ring(b) {
  const r = document.createElement('i');
  r.className = 'rl-ring';
  r.style.setProperty('--rc', `var(--${parseFace(b.d.next).t === 'wild' ? 'gold' : parseFace(b.d.next).t})`);
  fx.append(r);
  r.animate([{ transform: `translate(${b.x - 27}px, ${b.y - 27}px) rotate(${b.spin}deg) scale(1)`, opacity: 1 },
    { transform: `translate(${b.x - 27}px, ${b.y - 27}px) rotate(${b.spin}deg) scale(1.4)`, opacity: 0 }], { duration: 260, easing: 'ease-out' }).finished.then(() => r.remove());
}

// ---------- input ----------

top.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.hasAttribute('data-lang')) { localStorage.setItem('hz-lang', LANG === 'es' ? 'en' : 'es'); location.reload(); return; }
  if (b.dataset.roll != null) { roll(true, b.dataset.roll === 'blanks'); return; }
  if (b.hasAttribute('data-fast')) { S.fast = !S.fast; localStorage.setItem('rl-fast', S.fast ? '1' : '0'); chrome(); return; }
  if (b.hasAttribute('data-sound')) { S.sound = !S.sound; if (S.sound) { audio().resume(); sfx('thud'); } chrome(); return; }
  if (b.dataset.blank != null) { S.blank = +b.dataset.blank; localStorage.setItem('rl-blank', S.blank); app.classList.remove('bl-1', 'bl-2', 'bl-3'); app.classList.add(`bl-${S.blank + 1}`); fx.className = `bl-${S.blank + 1}`; chrome(); return; }
  if (S.busy) return;
  if (b.dataset.v != null) { S.v = +b.dataset.v; localStorage.setItem('rl-v', S.v); S.note = true; render(); setTimeout(() => roll(true), 350); return; }
  if (b.hasAttribute('data-note')) { S.note = !S.note; render(); }
});

app.addEventListener('click', e => {
  if (e.target.closest('.hz-note')) { e.target.closest('.hz-note').remove(); S.note = false; return; }
  const b = e.target.closest('button');
  if (!b || S.busy) return;
  if (b.dataset.die != null) { const d = S.dice[+b.dataset.die]; d.held = !d.held; renderDock(); return; }
  if (b.hasAttribute('data-reroll')) roll(false);
  if (b.hasAttribute('data-end')) roll(true);
});

render();
setTimeout(() => roll(true), 500);
window.__rl = { S, roll };
