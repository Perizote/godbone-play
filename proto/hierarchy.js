// Throwaway prototype, round 2: five fight-screen hierarchies that mix "stage and table", "frame and spotlight" and
// "intent and status", built from the game's sprites and CSS. Not part of the game.
import { SPR, ICON } from '../src/sprites.js';
import { CARDS, HERO_BY_ID, ENEMIES, SYMBOLS, parseFace } from '../src/data.js';
import { localize, MOVES } from '../src/es.js';
import { mountBackdrop } from '../src/backdrops.js';

const LANG = localStorage.getItem('hz-lang') === 'en' ? 'en' : 'es';
const L = (en, es) => (LANG === 'es' ? es : en);
if (LANG === 'es') localize();
document.documentElement.lang = LANG;

const VARIANTS = [
  { id: 'table', name: L('Stage and table', 'Escenario y mesa'),
    note: L('The fight stands on a bone floor; your play is a table below. Status as small seals on the enemy. Reroll sits in the dice well, End turn is the gold bar.',
      'La batalla pisa un suelo de hueso; tu jugada es una mesa debajo. Estados como sellos pequeños sobre el enemigo. Relanzar vive en el pozo de dados; Fin del turno es la barra de oro.') },
  { id: 'frame', name: L('Framed threat', 'Amenaza enmarcada'),
    note: L('The battle is framed and softly lit. Only what will hit you is red: the attack and the hero it lands on. Reroll is the side of the dice tray.',
      'La batalla, enmarcada y con luz suave. Solo lo que te va a golpear va en rojo: el ataque y el héroe que lo recibe. Relanzar es el costado de la bandeja.') },
  { id: 'bars', name: L('Status in the bar', 'Estado en la barra'),
    note: L('No extra labels: block is a blue bar over health, poison the green bite it will take, chill frosts the enemy and its attack. Reroll is a seventh die.',
      'Sin etiquetas nuevas: el bloqueo es una barra azul sobre la vida, el veneno el mordisco verde que se llevará, el frío escarcha al enemigo y su ataque. Relanzar es un séptimo dado.') },
  { id: 'toll', name: L('What it costs you', 'Lo que te cuesta'),
    note: L('Light falls on the enemies. Heroes that will not be hit fade back. End turn says what it costs, like a Pay button.',
      'La luz cae sobre los enemigos. Los héroes que no van a recibir se apagan. Fin del turno dice lo que te costará, como un botón de Pagar.') },
  { id: 'dock', name: L('Dice at hand', 'Dados a mano'),
    note: L('Cards right under the battle; the dice, the omen, Reroll and End turn in one dock at your thumb.',
      'Las cartas justo bajo la batalla; dados, presagio, Relanzar y Fin del turno en un mismo muelle, bajo el pulgar.') },
];

const STATES = [
  { id: 'start', name: L('Turn start', 'Inicio turno') },
  { id: 'after', name: L('After Shatter', 'Tras Quebrar') },
  { id: 'enemy', name: L('Enemy acts', 'Enemigo actúa') },
];

const icon = (n, cls = '') => (n ? `<img class="icon ${cls}" src="${ICON[n]}" alt="">` : '');
const symIcon = t => icon(SYMBOLS[t]?.icon);
const nums = text => text.replace(/\b(X\+Y(?:\+\d+)?|\d*[XY](?:\+\d+)?|\d+)\b/g, '<b class="n">$1</b>');
const pct = (n, max) => `${(100 * n) / max}%`;
const move = label => L(label, MOVES[label] ?? label);
const hname = id => HERO_BY_ID[id].name;
const ename = id => ENEMIES[id].name;

const S = {
  v: Math.min(VARIANTS.length - 1, +localStorage.getItem('hz2-v') || 0),
  st: Math.min(STATES.length - 1, +localStorage.getItem('hz2-st') || 0),
  step: 0, note: true,
};
const state = () => STATES[S.st].id;

// A pixel die tossed with motion lines, drawn like the game's icons: dark outline, lit face, shaded bottom edge.
const DIE_PIX = [
  '.....kkkkkkk.', '....kwwwwwwwk', '..yykwkwwwkwk', '....kwwwwwwwk', 'yyy.kwwwkwwwk',
  '....kwwwwwwwk', '..yykwkwwwkwk', '....kbbbbbbbk', '.....kkkkkkk.',
];
const PAL = { k: '#1a1420', w: '#efe6d0', b: '#b9ad94', y: '#f2c14e' };
const DIE_SVG = `<svg class="hz-dieicon" viewBox="0 0 13 9" shape-rendering="crispEdges">${DIE_PIX.flatMap((row, y) => [...row].map((c, x) => (PAL[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${PAL[c]}"/>` : ''))).join('')}</svg>`;

// One moment. "start": the Priest braced last turn (block 5), the Knight is poisoned and chilled. "after": the Warden's 4
// went into Shatter against the Priest and the block ate it. "enemy": the enemy turn, played as steps: the poison ticks,
// the Knight's chilled Slash lands on the Warden, the Priest's Bile lands on the Saint.
function scene() {
  const st = state();
  const after = st === 'after', enemy = st === 'enemy';
  const k = enemy ? S.step : -1;
  const sc = {
    enemies: [
      { id: 'priest', hp: 21, max: 28, block: after ? 1 : enemy ? 0 : 5, was: after ? 5 : 0, poison: 0, chill: 0, move: 'Bile', dmg: 8, target: 'saint', hit: after },
      { id: 'knight', hp: k >= 0 ? 19 : 23, max: 40, block: 0, poison: k >= 0 ? 3 : 4, chill: 2, move: 'Slash', dmg: 10, target: 'warden' },
    ],
    heroes: [
      { id: 'warden', hp: k >= 1 ? 26 : 28, block: k >= 1 ? 0 : 6 },
      { id: 'saint', hp: k >= 2 ? 7 : 15, block: 0 },
      { id: 'rime', hp: 19, block: 0 },
    ],
    dice: [
      { o: 'warden', f: 'a4', held: st === 'start', used: !!(after || enemy) }, { o: 'warden', f: 'd3', used: enemy },
      { o: 'saint', f: 'p2', held: st === 'start', used: enemy }, { o: 'saint', f: 'p3', used: enemy },
      { o: 'rime', f: 'f2', used: enemy }, { o: 'rime', f: 'a2', used: enemy },
    ],
    hand: st === 'start' ? ['strike', 'guard', 'blight', 'frostbite', 'shatter'] : ['strike', 'guard', 'blight', 'frostbite'],
    rerolls: enemy ? 0 : 2, draw: 7, discard: st === 'start' ? 3 : 4,
    enemy, after, step: k,
  };
  const [priest, knight] = sc.enemies;
  const [warden, saint] = sc.heroes;
  if (k === 0) knight.fx = [{ cls: 'psn', html: `${icon('drop')}−4` }];
  if (k === 1) {
    knight.acting = true; warden.struck = true;
    warden.fx = [{ cls: 'blk', html: `${icon('shield')}−6` }, { cls: 'hurt', html: '−2', d: 1 }];
  }
  if (k === 2) {
    priest.acting = true; saint.struck = true;
    saint.fx = [{ cls: 'hurt', html: '−8' }];
  }
  return sc;
}

const dmgOf = e => Math.max(1, e.dmg - e.chill);
const incoming = (sc, h) => (sc.enemy ? 0 : sc.enemies.filter(e => e.target === h.id).reduce((s, e) => s + dmgOf(e), 0));
const lossOf = (sc, h) => Math.min(h.hp, Math.max(0, incoming(sc, h) - h.block));
const fxHtml = u => (u.fx || []).map((f, i) => `<span class="hz-fx ${f.cls}" style="--d:${(f.d ?? i) * 0.35}s">${f.html}</span>`).join('');

function caption(sc) {
  if (sc.after) return `${CARDS.shatter.name} 4 → ${icon('shield')}5. ${L('No damage.', 'Sin daño.')}`;
  if (!sc.enemy) return '';
  return [
    `${icon('drop')} ${L('Poison', 'Veneno')} −4`,
    `${move('Slash')} ${icon('claw')}<s>10</s> ${icon('snow')}8 → ${hname('warden')}`,
    `${move('Bile')} ${icon('claw')}8 → ${hname('saint')}`,
    L('Your turn', 'Tu turno'),
  ][sc.step];
}

// ---------- pieces ----------

function faceHtml(s) {
  const f = parseFace(s);
  return f.t === 'blank' ? '' : `<span class="sym">${symIcon(f.t)}</span><span class="dv">${f.v}</span>`;
}

function dieHtml(d) {
  const t = parseFace(d.f).t;
  const cls = ['die', `t-${t}`, d.held && 'held', d.used && 'used'].filter(Boolean).join(' ');
  return `<div class="dslot"><span class="${cls}">${faceHtml(d.f)}${d.held ? `<span class="lockmark">${icon('lock')}</span>` : ''}</span></div>`;
}

const trayHtml = sc => ['warden', 'saint', 'rime'].map(o => `<div class="dpair" style="--hc:${HERO_BY_ID[o].color}">
    <div class="dpair-dice">${sc.dice.filter(d => d.o === o).map(dieHtml).join('')}</div>
    <div class="dpair-who"><img src="${SPR[HERO_BY_ID[o].sprite]}" alt="">${hname(o)}</div></div>`).join('');

function omenHtml() {
  const slot = (j, inner) => `${j ? '<i class="og-th"><i></i></i>' : ''}${inner}`;
  return `<div class="omen k-three near"><span class="og-stars"></span><span class="og-stars b"></span><span class="og-glow"></span><span class="og-gold"></span>
    <b>${L('OMEN', 'PRESAGIO')}</b>
    <span class="og-goal"><span class="og-slots" style="--ogs:34px;--ogg:10px;--ogz:6px">
      <span class="og on die t-def">${slot(0, faceHtml('d3'))}</span>
      <span class="og on die t-psn">${slot(1, faceHtml('p3'))}</span>
      <span class="og want">${slot(2, '3')}</span>
    </span><i class="og-tail"><i></i></i></span>
    <span class="og-arrow"></span>
    <span class="og-prize"><span class="golddie">×3</span></span></div>`;
}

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

const handHtml = sc => `<div class="hand-wrap"><div class="hand">${sc.hand.map(cardHtml).join('')}</div></div>`;
const pile = sc => `<span class="pile">${sc.draw} | ${sc.discard}</span>`;
const blockNum = e => (e.was ? `<s class="hz-was">${e.was}</s>${e.block}` : e.block);

// Small seals stuck to the enemy's flanks: guard on the left, what eats at it on the right. Icon and number, no words.
function chips(e) {
  const c = (cls, ic, n) => `<span class="hz-chip ${cls}">${icon(ic)}<b>${n}</b></span>`;
  const left = e.block ? c(`blk ${e.hit ? 'hz-hitpop' : ''}`, 'shield', blockNum(e)) : '';
  const right = [e.poison && c(`psn ${e.fx ? 'hz-tick' : ''}`, 'drop', e.poison), e.chill && c('frost', 'snow', e.chill)].filter(Boolean).join('');
  return `<div class="hz-chips l">${left}</div><div class="hz-chips r">${right}</div>`;
}

function statusLine(e) {
  const p = [];
  if (e.block) p.push(`<span class="s-blk ${e.hit ? 'hz-hitpop' : ''}">${icon('shield')}${blockNum(e)}</span>`);
  if (e.poison) p.push(`<span class="s-psn ${e.fx ? 'hz-tick' : ''}">${icon('drop')}${e.poison}</span>`);
  if (e.chill) p.push(`<span class="s-frost">${icon('snow')}${e.chill}</span>`);
  return `<div class="status">${p.join('')}</div>`;
}

// The attack: claw, the damage after chill (the cut struck through), and a small face of the hero it lands on.
function intentHtml(e, cls = '') {
  return `<div class="ilbl">${move(e.move)}</div>
    <div class="intent hz-int ${cls} ${e.acting ? 'hz-acting' : ''}">${icon('claw')}${e.chill ? `<s class="hz-cut">${e.dmg}</s>` : ''}<b class="${e.chill ? 'chilled' : ''}">${dmgOf(e)}</b>${e.chill ? icon('snow', 'hz-sn') : ''}<span class="hz-to">›</span><img class="mini-hero" src="${SPR[HERO_BY_ID[e.target].sprite]}" alt=""></div>`;
}

// Enemy health with the poison it will take at the end of the turn biting in green; `blockBar` puts block over it.
function enemyHp(sc, e, { blockBar = false, poisonTag = false } = {}) {
  const lost = sc.enemy ? 0 : Math.min(e.hp, e.poison);
  const bar = `<div class="hp"><i style="width:${pct(e.hp - lost, e.max)}"></i>${lost ? `<i class="lose psn" style="left:${pct(e.hp - lost, e.max)};width:${pct(lost, e.max)}"></i>` : ''}<span>${e.hp}/${e.max}</span></div>`;
  const blk = blockBar ? `<div class="blkbar hz-eblk ${e.block ? '' : 'empty'}">${e.block ? `<i style="width:${pct(e.block, e.max)}"></i>` : ''}</div>` : '';
  const left = blockBar && e.block ? `<b class="hz-bnum ${e.hit ? 'hz-hitpop' : ''}">${icon('shield')}${blockNum(e)}</b>` : '';
  const right = poisonTag && e.poison ? `<b class="hz-pnum ${e.fx ? 'hz-tick' : ''}">${icon('drop')}${e.poison}</b>` : lost ? `<b class="hz-psnminus">-${lost}</b>` : '';
  return `<div class="hpline">${left}<div class="hpstack">${blk}${bar}</div>${right}</div>`;
}

function enemyHtml(sc, e, o = {}) {
  const def = ENEMIES[e.id];
  const cls = ['unit', 'enemy', e.acting && 'acting', o.cold && e.chill && 'hz-cold'].filter(Boolean).join(' ');
  return `<div class="${cls}" data-e="${e.id}">
    ${intentHtml(e, o.intentCls)}
    <div class="spr-wrap"><img class="sprite" src="${SPR[def.sprite]}" alt="">${o.chips ? chips(e) : ''}</div>
    <div class="name">${def.name}</div>
    ${enemyHp(sc, e, o)}
    ${o.chips || o.blockBar ? '' : statusLine(e)}
    ${e.hit ? `<span class="hz-fx blk big" style="--d:.2s">${icon('shield')}−4</span>` : ''}${fxHtml(e)}
  </div>`;
}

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

function heroHtml(sc, h, o = {}) {
  const def = HERO_BY_ID[h.id];
  const hit = incoming(sc, h);
  const cls = ['unit', 'hero', h.struck && 'struck', hit && 'targeted', o.calm && !hit && !h.struck && 'calm'].filter(Boolean).join(' ');
  const threat = o.threat && hit ? `<div class="hz-threat">${icon('claw')}<b>-${lossOf(sc, h)}</b>${h.block ? `<small>${icon('shield')}${Math.min(h.block, hit)}</small>` : ''}</div>` : '';
  return `<div class="${cls}" data-h="${h.id}" style="--hc:${def.color}">
    ${threat}
    <img class="sprite" src="${SPR[def.sprite]}" alt="">
    <div class="name">${def.name}</div>
    ${heroHp(sc, h)}
    ${h.block ? `<div class="hblock">${icon('shield')}${h.block}</div>` : ''}
    ${fxHtml(h)}
  </div>`;
}

const msgSlot = sc => `<div class="hz-msgslot">${caption(sc) ? `<div class="hz-msg ${sc.enemy ? 'enemy' : ''}" ${sc.enemy ? `data-k="${sc.step}"` : ''}>${caption(sc)}</div>` : ''}</div>`;
const enemies = (sc, o) => `<div class="row enemies">${sc.enemies.map(e => enemyHtml(sc, e, o)).join('')}</div>`;
const heroes = (sc, o) => `<div class="row heroes">${sc.heroes.map(h => heroHtml(sc, h, o)).join('')}</div>`;

// ---------- the two buttons ----------

const endLabel = () => L('End turn', 'Fin del turno');
const rrLabel = () => L('Reroll', 'Relanzar');
const dis = sc => (sc.enemy ? 'disabled' : '');

// End turn: the one gold, solid thing on the screen. While the enemy acts it waits, dark.
const endBtn = (sc, cls = '', extra = '') => `<button class="hz-end ${cls}" ${dis(sc)}>${sc.enemy ? `<span class="hz-wait">${L('Enemy turn', 'Turno enemigo')}</span>` : `<span>${endLabel()}</span>${extra}<i class="hz-chev">▸</i>`}</button>`;

// Reroll: a dice-coloured button that lives with the dice; the gold number is how many rerolls are left.
const rrBtn = (sc, cls = '') => `<button class="hz-rr ${cls}" ${sc.rerolls ? '' : 'disabled'}>${DIE_SVG}<span class="hz-rrl">${rrLabel()}</span><b class="hz-rrn">${sc.rerolls}</b></button>`;

const wait = sc => (sc.enemy ? '<div class="hz-veil"></div>' : '');

// ---------- the five layouts ----------

const LAYOUT = {
  table: sc => `
    <div class="hz-battle">
      ${enemies(sc, { chips: true })}
      ${msgSlot(sc)}
      ${heroes(sc)}
      <i class="hz-ground"></i>
    </div>
    <div class="hz-play">
      <div class="hz-well">
        <div class="hz-omenrow">${omenHtml()}${rrBtn(sc, 'col')}</div>
        <div class="tray">${trayHtml(sc)}</div>
      </div>
      ${handHtml(sc)}
      <div class="hz-bottom">${pile(sc)}${endBtn(sc, 'wide')}</div>
      ${wait(sc)}
    </div>`,

  frame: sc => `
    <div class="hz-battle"><i class="hz-corner a"></i><i class="hz-corner b"></i><i class="hz-corner c"></i><i class="hz-corner d"></i>
      ${enemies(sc, { intentCls: 'red' })}
      ${msgSlot(sc)}
      ${heroes(sc, { threat: true })}
    </div>
    <div class="hz-play">
      <div class="partyline">${omenHtml()}</div>
      <div class="hz-trayrow">${rrBtn(sc, 'side')}<div class="tray">${trayHtml(sc)}</div></div>
      ${handHtml(sc)}
      <div class="hz-bottom">${pile(sc)}${endBtn(sc, 'ring')}</div>
      ${wait(sc)}
    </div>`,

  bars: sc => `
    <div class="hz-battle">
      ${enemies(sc, { blockBar: true, poisonTag: true, cold: true, intentCls: 'red' })}
      ${msgSlot(sc)}
      ${heroes(sc)}
      <i class="hz-ground"></i>
    </div>
    <div class="hz-play">
      <div class="partyline">${omenHtml()}</div>
      <div class="hz-trayrow"><div class="tray">${trayHtml(sc)}</div>${rrBtn(sc, 'die7')}</div>
      ${handHtml(sc)}
      <div class="hz-bottom">${pile(sc)}${endBtn(sc, 'mid')}<span class="pile hz-ghost">${sc.draw} | ${sc.discard}</span></div>
      ${wait(sc)}
    </div>`,

  toll: sc => {
    const loss = sc.heroes.reduce((s, h) => s + lossOf(sc, h), 0);
    const toll = loss ? `<span class="hz-toll">${icon('heart')}-${loss}</span>` : '';
    return `
    <div class="hz-battle">
      <i class="hz-spot"></i>
      ${enemies(sc, { chips: true, intentCls: 'red' })}
      ${msgSlot(sc)}
      ${heroes(sc, { calm: true })}
    </div>
    <div class="hz-play">
      <div class="hz-omenrow">${rrBtn(sc, 'col')}${omenHtml()}</div>
      <div class="tray">${trayHtml(sc)}</div>
      ${handHtml(sc)}
      <div class="hz-bottom">${pile(sc)}${endBtn(sc, 'wide', toll)}</div>
      ${wait(sc)}
    </div>`;
  },

  dock: sc => `
    <div class="hz-battle">
      ${enemies(sc, { chips: true })}
      ${msgSlot(sc)}
      ${heroes(sc, { threat: true })}
      <i class="hz-ground"></i>
    </div>
    <div class="hz-play">
      ${handHtml(sc)}
      <div class="hz-dock">
        <div class="partyline">${omenHtml()}</div>
        <div class="tray">${trayHtml(sc)}</div>
        <div class="hz-bottom">${rrBtn(sc, 'row')}${endBtn(sc, 'wide')}</div>
      </div>
      <div class="hz-pilecorner">${pile(sc)}</div>
      ${wait(sc)}
    </div>`,
};

// ---------- page ----------

const top = document.getElementById('hz-top');
const app = document.getElementById('app');
let timer = 0;

function render() {
  const v = VARIANTS[S.v];
  top.innerHTML = `
    <div class="hz-tabs">${VARIANTS.map((x, i) => `<button class="${i === S.v ? 'on' : ''}" data-v="${i}">${i + 1}</button>`).join('')}
      <button class="hz-name" data-note>${v.name} <i>?</i></button>
      <button class="hz-flip s-${state()}" data-flip>${STATES[S.st].name}</button>
      <button class="hz-lang" data-lang>${LANG === 'es' ? 'EN' : 'ES'}</button></div>`;
  app.className = `hz v-${v.id} st-${state()}`;
  app.innerHTML = LAYOUT[v.id](scene()) + (S.note ? `<p class="hz-note">${v.note}</p>` : '');
  requestAnimationFrame(() => mountBackdrop('ribcage', 'fight'));
}

// The enemy turn plays itself: one step every 1.5 s, then starts again.
function play() {
  clearInterval(timer);
  S.step = 0;
  if (state() === 'enemy') timer = setInterval(() => { S.step = (S.step + 1) % 4; S.note = false; render(); }, 1500);
}

top.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.hasAttribute('data-lang')) { localStorage.setItem('hz-lang', LANG === 'es' ? 'en' : 'es'); location.reload(); return; }
  if (b.dataset.v != null) { S.v = +b.dataset.v; localStorage.setItem('hz2-v', S.v); }
  if (b.hasAttribute('data-flip')) { S.st = (S.st + 1) % STATES.length; localStorage.setItem('hz2-st', S.st); play(); }
  S.note = b.dataset.v != null || (b.hasAttribute('data-note') && !S.note);
  render();
});
app.addEventListener('click', e => { if (e.target.closest('.hz-note')) { S.note = false; render(); } });

play();
render();
