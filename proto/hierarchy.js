// Throwaway prototype: five visual hierarchies for one mid-fight moment, built from the game's sprites and CSS.
// Not part of the game.
import { SPR, ICON } from '../src/sprites.js';
import { CARDS, HERO_BY_ID, ENEMIES, SYMBOLS, parseFace } from '../src/data.js';
import { localize, MOVES } from '../src/es.js';
import { mountBackdrop } from '../src/backdrops.js';

localize();

const VARIANTS = [
  { id: 'stage', name: 'Escenario y mesa',
    note: 'La batalla es un escenario con suelo de hueso; tu jugada, una mesa oscura debajo. Botones pequeños abajo.' },
  { id: 'spot', name: 'Foco y penumbra',
    note: 'La batalla, enmarcada e iluminada. Tu jugada en penumbra. Los botones, fichas junto al presagio.' },
  { id: 'intent', name: 'Intención y estado',
    note: 'Cada intención es una placa grande con su objetivo. Bloqueo, veneno y frío, sellos grandes sobre el enemigo.' },
  { id: 'hand', name: 'La mano manda',
    note: 'Cartas grandes en abanico. Dados encima, en la misma mesa. Relanzar y Fin en los bordes.' },
  { id: 'lanes', name: 'Frente a frente',
    note: 'Héroes a la izquierda, enemigos a la derecha. Cada ataque es una flecha hasta el héroe que recibe.' },
];

const icon = (n, cls = '') => (n ? `<img class="icon ${cls}" src="${ICON[n]}" alt="">` : '');
const symIcon = t => icon(SYMBOLS[t]?.icon);
const nums = text => text.replace(/\b(X\+Y(?:\+\d+)?|\d*[XY](?:\+\d+)?|\d+)\b/g, '<b class="n">$1</b>');
const pct = (n, max) => `${(100 * n) / max}%`;

const S = { v: Math.min(4, +localStorage.getItem('hz-v') || 0), after: localStorage.getItem('hz-after') === '1', note: true };

// One moment: the Priest braced last turn (block 5), the Knight is poisoned and chilled. "after" is the same moment
// once the Warden's 4 has gone into Shatter against the Priest: the block eats all of it.
function scene() {
  const a = S.after;
  return {
    enemies: [
      { id: 'priest', hp: 21, max: 28, block: a ? 1 : 5, was: a ? 5 : 0, poison: 0, chill: 0, move: 'Bile', dmg: 8, target: 'saint', hit: a },
      { id: 'knight', hp: 23, max: 40, block: 0, poison: 4, chill: 2, move: 'Slash', dmg: 10, target: 'warden' },
    ],
    heroes: [
      { id: 'warden', hp: 28, block: 6 },
      { id: 'saint', hp: 15, block: 0 },
      { id: 'rime', hp: 19, block: 0 },
    ],
    dice: [
      { o: 'warden', f: 'a4', held: !a, used: a }, { o: 'warden', f: 'd3' },
      { o: 'saint', f: 'p2', held: true }, { o: 'saint', f: 'p3' },
      { o: 'rime', f: 'f2' }, { o: 'rime', f: 'a2' },
    ],
    hand: a ? ['strike', 'guard', 'blight', 'frostbite'] : ['strike', 'guard', 'blight', 'frostbite', 'shatter'],
    rerolls: 2, draw: 7, discard: a ? 4 : 3,
  };
}

const dmgOf = e => Math.max(1, e.dmg - e.chill);
const incoming = (sc, h) => sc.enemies.filter(e => e.target === h.id).reduce((s, e) => s + dmgOf(e), 0);
const hname = id => HERO_BY_ID[id].name;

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

function trayHtml(sc, who = true) {
  return ['warden', 'saint', 'rime'].map(o => `<div class="dpair" style="--hc:${HERO_BY_ID[o].color}">
    <div class="dpair-dice">${sc.dice.filter(d => d.o === o).map(dieHtml).join('')}</div>
    ${who ? `<div class="dpair-who"><img src="${SPR[HERO_BY_ID[o].sprite]}" alt="">${hname(o)}</div>` : ''}</div>`).join('');
}

function omenHtml() {
  const slot = (j, inner) => `${j ? '<i class="og-th"><i></i></i>' : ''}${inner}`;
  return `<div class="omen k-three near"><span class="og-stars"></span><span class="og-stars b"></span><span class="og-glow"></span><span class="og-gold"></span>
    <b>PRESAGIO</b>
    <span class="og-goal"><span class="og-slots" style="--ogs:36px;--ogg:12px;--ogz:6px">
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

function intentHtml(e, { target = true } = {}) {
  const t = target ? `<img class="mini-hero" src="${SPR[HERO_BY_ID[e.target].sprite]}" alt="">` : '';
  return `${icon('claw')}${e.chill ? `<s class="was">${e.dmg}</s>` : ''}<b class="${e.chill ? 'chilled' : ''}">${dmgOf(e)}</b>${e.chill ? icon('snow') : ''}${t}`;
}

const blockNum = e => (e.was ? `<s class="hz-was">${e.was}</s>${e.block}` : e.block);

function statusLine(e) {
  const p = [];
  if (e.block) p.push(`<span class="s-blk ${e.hit ? 'hz-hitpop' : ''}">${icon('shield')}${blockNum(e)}</span>`);
  if (e.poison) p.push(`<span class="s-psn">${icon('drop')}${e.poison}</span>`);
  if (e.chill) p.push(`<span class="s-frost">${icon('snow')}${e.chill}</span>`);
  return `<div class="status">${p.join('')}</div>`;
}

// Big, labelled seals; `lbl` adds the word under the number.
function badges(e, lbl = true, split = false) {
  const b = (cls, ic, n, word) => `<span class="hz-badge ${cls}">${icon(ic)}<b>${n}</b>${lbl ? `<small>${word}</small>` : ''}</span>`;
  const guard = e.block ? b(`blk ${e.hit ? 'hz-hitpop' : ''}`, 'shield', blockNum(e), 'bloqueo') : '';
  const ills = [e.poison && b('psn', 'drop', e.poison, 'veneno'), e.chill && b('frost', 'snow', e.chill, 'frío')].filter(Boolean).join('');
  return split ? `<div class="hz-badges l">${guard}</div><div class="hz-badges r">${ills}</div>` : `<div class="hz-badges">${guard}${ills}</div>`;
}

// Enemy health, with the poison it will take at the end of the turn blinking in green.
function enemyHp(e, preview) {
  const lost = preview ? Math.min(e.hp, e.poison) : 0;
  return `<div class="hpline"><div class="hp"><i style="width:${pct(e.hp - lost, e.max)}"></i>${lost ? `<i class="lose psn" style="left:${pct(e.hp - lost, e.max)};width:${pct(lost, e.max)}"></i>` : ''}<span>${e.hp}/${e.max}</span></div>${lost ? `<b class="hz-psnminus">-${lost}</b>` : ''}</div>`;
}

function hitFloat(e) {
  return e.hit ? `<span class="hz-float">${icon('shield')}−4 <small>al bloqueo</small></span>` : '';
}

function enemyHtml(e, o = {}) {
  const def = ENEMIES[e.id];
  return `<div class="unit enemy" data-e="${e.id}">
    ${o.intent ?? `<div class="ilbl">${MOVES[e.move]}</div><div class="intent">${intentHtml(e)}</div>`}
    <div class="spr-wrap"><img class="sprite" src="${SPR[def.sprite]}" alt="">${o.onSprite ?? ''}</div>
    <div class="name">${def.name}</div>
    ${enemyHp(e, o.preview)}
    ${o.status ?? statusLine(e)}
    ${hitFloat(e)}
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
  return `<div class="unit hero" data-h="${h.id}" style="--hc:${def.color}">
    ${o.above ?? ''}
    <img class="sprite" src="${SPR[def.sprite]}" alt="">
    <div class="name">${def.name}</div>
    ${heroHp(sc, h)}
    ${h.block && !o.noChip ? `<div class="hblock">${icon('shield')}${h.block}</div>` : ''}
  </div>`;
}

// What the hero is about to lose, block first.
function threat(sc, h) {
  const hit = incoming(sc, h);
  if (!hit) return '<div class="hz-threat none"></div>';
  const soaked = Math.min(h.block, hit);
  const lost = hit - soaked;
  return `<div class="hz-threat">${icon('claw')}<b>-${lost}</b>${soaked ? `<small>${icon('shield')}${soaked}</small>` : ''}</div>`;
}

const rrDie = '<span class="rr-die">↻</span>';
const pile = sc => `<span class="pile">${sc.draw} | ${sc.discard}</span>`;
const rerollBtn = (sc, cls = '') => `<button class="btn rr ${cls}">${rrDie}Relanzar <b>${sc.rerolls}</b></button>`;
const endBtn = (cls = '') => `<button class="btn ${cls}">Fin del turno</button>`;
const msg = () => (S.after ? '<div class="hz-msg">Quebrar: 4 contra bloqueo 5. Sin daño.</div>' : '');
const msgSlot = () => `<div class="hz-msgslot">${msg()}</div>`;

// ---------- the five layouts ----------

const LAYOUT = {
  stage: sc => `
    <div class="hz-battle">
      <div class="row enemies">${sc.enemies.map(e => enemyHtml(e)).join('')}</div>
      ${msgSlot()}
      <div class="row heroes">${sc.heroes.map(h => heroHtml(sc, h)).join('')}</div>
      <i class="hz-ground"></i>
    </div>
    <div class="hz-play">
      <div class="partyline">${omenHtml()}</div>
      <div class="tray">${trayHtml(sc)}</div>
      ${handHtml(sc)}
      <div class="bottom">${rerollBtn(sc, 'small')}${pile(sc)}${endBtn('small')}</div>
    </div>`,

  spot: sc => `
    <div class="hz-battle"><i class="hz-corner a"></i><i class="hz-corner b"></i><i class="hz-corner c"></i><i class="hz-corner d"></i>
      <div class="row enemies">${sc.enemies.map(e => enemyHtml(e)).join('')}</div>
      ${msgSlot()}
      <div class="row heroes">${sc.heroes.map(h => heroHtml(sc, h)).join('')}</div>
    </div>
    <div class="hz-play">
      <div class="hz-omenrow">${omenHtml()}
        <div class="hz-chips">
          <button class="btn tiny rr">${rrDie}<span>Relanzar</span><b>${sc.rerolls}</b></button>
          <button class="btn tiny end">Fin <span class="ok">✓</span></button>
          ${pile(sc)}
        </div>
      </div>
      <div class="tray">${trayHtml(sc)}</div>
      ${handHtml(sc)}
    </div>`,

  intent: sc => `
    <div class="hz-battle">
      <div class="row enemies">${sc.enemies.map(e => enemyHtml(e, {
        intent: `<div class="hz-plaque"><span class="hz-move">${MOVES[e.move]}</span><span class="hz-pl">${icon('claw')}<b>${dmgOf(e)}</b><span class="hz-arr">›</span><img src="${SPR[HERO_BY_ID[e.target].sprite]}" alt=""></span>${e.chill ? `<span class="hz-cut">${icon('snow')}<s>${e.dmg}</s> −${e.chill} frío</span>` : ''}</div>`,
        onSprite: badges(e, true, true), status: '', preview: true,
      })).join('')}</div>
      <div class="row heroes">${sc.heroes.map(h => heroHtml(sc, h, { above: threat(sc, h) })).join('')}</div>
    </div>
    <div class="hz-play">
      <div class="partyline">${omenHtml()}</div>
      <div class="tray">${trayHtml(sc)}</div>
      ${handHtml(sc)}
      <div class="bottom">${rerollBtn(sc, 'tiny')}${pile(sc)}${endBtn('tiny')}</div>
    </div>`,

  hand: sc => `
    <div class="hz-battle">
      <div class="row enemies">${sc.enemies.map(e => enemyHtml(e, { onSprite: badges(e, false), status: '', preview: true })).join('')}</div>
      ${msgSlot()}
      <div class="row heroes">${sc.heroes.map(h => heroHtml(sc, h)).join('')}</div>
    </div>
    <div class="hz-play">
      <div class="partyline">${omenHtml()}</div>
      <div class="hz-table">
        <div class="hz-dicerow">
          <button class="hz-edge rr"><span class="rr-die">↻</span><small>Relanzar</small><b class="hz-n">${sc.rerolls}</b></button>
          <div class="tray">${trayHtml(sc, false)}</div>
          <button class="hz-edge end"><span class="ok">✓</span><small>Fin</small></button>
        </div>
        ${handHtml(sc)}
        <div class="hz-pilerow">${pile(sc)}</div>
      </div>
    </div>`,

  lanes: sc => `
    <div class="hz-battle">
      <svg class="hz-arrows"></svg>
      <div class="hz-col heroes">${sc.heroes.map(h => `<div class="hz-lane" data-h="${h.id}" style="--hc:${HERO_BY_ID[h.id].color}">
        <img class="sprite" src="${SPR[HERO_BY_ID[h.id].sprite]}" alt="">
        <div class="hz-info"><div class="name">${hname(h.id)}${h.block ? `<span class="hz-blk">${icon('shield')}${h.block}</span>` : ''}</div>${heroHp(sc, h)}</div>
      </div>`).join('')}</div>
      <div class="hz-col enemies">${sc.enemies.map(e => `<div class="hz-lane foe" data-e="${e.id}">
        <div class="hz-tag ${e.chill ? 'cold' : ''}">${icon('claw')}${e.chill ? `<s>${e.dmg}</s>` : ''}<b>${dmgOf(e)}</b></div>
        <div class="unit enemy"><img class="sprite" src="${SPR[ENEMIES[e.id].sprite]}" alt=""></div>
        <div class="hz-info"><div class="name">${ENEMIES[e.id].name}</div>${enemyHp(e, true)}${badges(e, false)}</div>
        ${hitFloat(e)}
      </div>`).join('')}</div>${msg()}
    </div>
    <div class="hz-play">
      <div class="partyline">${omenHtml()}</div>
      <div class="tray">${trayHtml(sc)}</div>
      ${handHtml(sc)}
      <div class="bottom">${rerollBtn(sc, 'tiny')}${pile(sc)}${endBtn('tiny')}</div>
    </div>`,
};

// Arrows from each enemy's attack to the hero it will hit, with the chill cut shown on the arrow.
function drawArrows() {
  const box = app.querySelector('.hz-battle');
  const svg = app.querySelector('.hz-arrows');
  if (!svg) return;
  const b = box.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`);
  svg.innerHTML = `<defs><marker id="hz-head" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#ff6a5a"/></marker>
    <marker id="hz-head-c" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#7fd0e0"/></marker></defs>`
    + scene().enemies.map(e => {
      const from = app.querySelector(`.hz-lane[data-e="${e.id}"] .hz-tag`).getBoundingClientRect();
      const to = app.querySelector(`.hz-lane[data-h="${e.target}"]`).getBoundingClientRect();
      const x1 = from.left - b.left - 2, y1 = from.top - b.top + from.height / 2;
      const x2 = to.right - b.left + 4, y2 = to.top - b.top + to.height / 2 - 6;
      const mx = (x1 + x2) / 2;
      return `<path class="hz-arrow ${e.chill ? 'cold' : ''}" d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" marker-end="url(#hz-head${e.chill ? '-c' : ''})"/>`;
    }).join('');
}

// ---------- page ----------

const top = document.getElementById('hz-top');
const app = document.getElementById('app');

function render() {
  const v = VARIANTS[S.v];
  top.innerHTML = `
    <div class="hz-tabs">${VARIANTS.map((x, i) => `<button class="${i === S.v ? 'on' : ''}" data-v="${i}">${i + 1}</button>`).join('')}
      <button class="hz-name" data-note>${v.name} <i>?</i></button>
      <button class="hz-flip ${S.after ? 'on' : ''}" data-flip>${S.after ? 'Tras Quebrar' : 'Inicio turno'}</button></div>`;
  app.className = `hz v-${v.id}`;
  app.innerHTML = LAYOUT[v.id](scene()) + (S.note ? `<p class="hz-note">${v.note}</p>` : '');
  requestAnimationFrame(() => { drawArrows(); mountBackdrop('ribcage', 'fight'); });
}

top.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.v != null) { S.v = +b.dataset.v; localStorage.setItem('hz-v', S.v); }
  if (b.hasAttribute('data-flip')) { S.after = !S.after; localStorage.setItem('hz-after', S.after ? '1' : '0'); }
  S.note = b.dataset.v != null || (b.hasAttribute('data-note') && !S.note);
  render();
});
addEventListener('resize', () => drawArrows());

render();
app.addEventListener('click', e => { if (e.target.closest('.hz-note')) { S.note = false; render(); } });
