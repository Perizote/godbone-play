// Throwaway prototype: in the Eye a 1 or a 2 is worth 3. Ways to show that it counts as 3 when used on a card but as
// its real number for the omen, next to how the game shows it today. Built from the game's sprites and CSS.
import { SPR, ICON } from '../src/sprites.js';
import { CARDS, HERO_BY_ID, ENEMIES, SYMBOLS, parseFace } from '../src/data.js';
import { localize, MOVES } from '../src/es.js';
import { mountBackdrop } from '../src/backdrops.js';

localize();

const VARIANTS = [
  { id: 'now', name: 'Hoy', note: 'Hoy: el 1 y el 2 se ven como 3 (+2), también para el presagio, que se cumple solo.' },
  { id: 'a', name: 'A · Sello dorado', note: 'El dado muestra su número real. El sello dorado dice lo que vale en una carta.' },
  { id: 'b', name: 'B · Al usarlo', note: 'El dado muestra su número real. Al cogerlo se ve que en las cartas vale 3.' },
  { id: 'c', name: 'C · Dos números', note: 'Grande, lo que vale en cartas. Pequeño, el número real que cuenta para el presagio.' },
];

const Q = new URLSearchParams(location.search);
const S = { v: Math.max(0, VARIANTS.findIndex(x => x.id === (Q.get('v') || localStorage.getItem('ey-v')))), note: true, sel: null, dice: [], played: {} };

const img = (src, cls) => `<img class="${cls}" src="${src}" alt="">`;
const icon = (n, cls = 'icon') => (n ? img(ICON[n], cls) : '');
const symIcon = t => icon(SYMBOLS[t]?.icon);
const pct = (n, max) => `${(100 * n) / max}%`;
const head = id => img(SPR[HERO_BY_ID[id].sprite], 'mini-hero');

const freshDice = () => [
  { o: 'warden', f: 'a2' }, { o: 'warden', f: 'a3' },
  { o: 'saint', f: 'p1' }, { o: 'saint', f: 'd2' },
  { o: 'rime', f: 'f1' }, { o: 'rime', f: 'f3' },
].map((d, i) => ({ ...d, i, face: parseFace(d.f) }));
const HAND = ['strike', 'guard', 'blight', 'frostbite'];

const eye = v => (v === 1 || v === 2 ? 3 : v);
const vid = () => VARIANTS[S.v].id;
// What the omen sees: today the Eye's 3; in the proposals, the real number.
const omenValue = d => (vid() === 'now' ? eye(d.face.v) : d.face.v);

// ---------- dice ----------

function dieInner(d) {
  const real = d.face.v, card = eye(real), boosted = card !== real;
  const sym = `<span class="sym">${symIcon(d.face.t)}</span>`;
  const v = vid();
  if (v === 'now') return `${sym}<span class="dv">${card}</span>${boosted ? `<span class="bn">+${card - real}</span>` : ''}`;
  if (v === 'a') return `${sym}<span class="dv">${real}</span>${boosted ? `<span class="ey-seal">${card}</span>` : ''}`;
  if (v === 'b') return `${sym}<span class="dv">${real}</span>${boosted && S.sel === d.i ? `<span class="ey-pop">${real} → ${card}</span>` : ''}`;
  return `${sym}<span class="dv ${boosted ? 'ey-big' : ''}">${card}</span>${boosted ? `<span class="ey-real">${real}</span>` : ''}`;
}

const dieHtml = d => `<div class="dslot"><button class="die t-${d.face.t} ${S.sel === d.i ? 'selected' : ''} ${d.used ? 'used' : ''}" data-die="${d.i}">${dieInner(d)}</button></div>`;

const trayHtml = () => ['warden', 'saint', 'rime'].map(o => `<div class="dpair" style="--hc:${HERO_BY_ID[o].color}">
    <div class="dpair-dice">${S.dice.filter(d => d.o === o).map(dieHtml).join('')}</div>
    <div class="dpair-who"><img src="${SPR[HERO_BY_ID[o].sprite]}" alt="">${HERO_BY_ID[o].name}</div></div>`).join('');

// ---------- omen: three 3s ----------

function omenHtml() {
  const got = S.dice.filter(d => omenValue(d) === 3);
  const done = got.length >= 3;
  const slots = [0, 1, 2].map(j => {
    const th = j ? '<i class="og-th"><i></i></i>' : '';
    const d = got[j];
    return d ? `<span class="og on die t-${d.face.t}">${th}<span class="sym">${symIcon(d.face.t)}</span><span class="dv">3</span></span>` : `<span class="og want">${th}3</span>`;
  }).join('');
  return `<div class="omen k-three ${done ? 'done' : ''}"><span class="og-stars"></span><span class="og-stars b"></span><span class="og-glow"></span><span class="og-gold"></span>
    <b>PRESAGIO</b>
    <span class="og-goal"><span class="og-slots" style="--ogs:36px;--ogg:12px;--ogz:6px">${slots}</span><i class="og-tail"><i></i></i></span>
    <span class="og-arrow">${done ? '<span class="og-check">✓</span>' : ''}</span>
    <span class="og-prize"><span class="golddie">×3</span></span></div>`;
}

// ---------- cards ----------

const nums = text => text.replace(/\b(X\+Y(?:\+\d+)?|\d*[XY](?:\+\d+)?|\d+)\b/g, '<b class="n">$1</b>');

function cardHtml(id) {
  const def = CARDS[id];
  const h = HERO_BY_ID[def.hero];
  const sel = S.dice[S.sel];
  const used = S.played[id];
  const shown = used ?? (sel && sel.face.t === def.slots[0] ? sel : null);
  const v = shown ? [eye(shown.face.v)] : null;
  const slots = def.slots.map(t => `<span class="slot t-${t}">${shown ? `<span class="die t-${t} mini">${symIcon(t)}<span class="dv">${v[0]}</span></span>` : symIcon(t)}</span>`).join('');
  return `<div class="card rar-c ${used ? 'ey-played' : ''} ${!used && shown ? 'ey-fit' : ''}" data-card="${id}" style="--hc:${h.color}"><i class="stars"></i>
    <i class="own o1" style="--oc:${h.color}"></i><img class="ownhead o1" src="${SPR[h.sprite]}" alt="">
    <div class="cn ${def.name.length > 10 ? 'tight' : ''}">${def.name}</div>
    <div class="slots n${def.slots.length}">${slots}</div>
    <div class="ct"><span>${nums(def.desc(v, 1))}</span></div></div>`;
}

// ---------- the fight ----------

const ENEMY = { id: 'priest', hp: 24, max: 28 };

function fightHtml() {
  const def = ENEMIES[ENEMY.id];
  return `
    <div class="field">
      <div class="ey-rule">${icon('skull')}El Ojo: <b>1 y 2 valen 3</b></div>
      <div class="row enemies"><div class="unit enemy">
        <div class="ilbl">${MOVES.Bile ?? 'Bile'}</div>
        <div class="intent">${icon('claw')}<b>7</b><span class="to">›</span>${head('saint')}</div>
        <div class="spr-wrap"><img class="sprite" src="${SPR[def.sprite]}" alt=""></div>
        <div class="name">${def.name}</div>
        <div class="hpline"><div class="hpstack"><div class="hp"><i style="width:${pct(ENEMY.hp, ENEMY.max)}"></i><span>${ENEMY.hp}/${ENEMY.max}</span></div></div></div>
      </div></div>
      <div class="msgslot"><div class="msg"></div></div>
      <div class="row heroes">${['warden', 'saint', 'rime'].map(id => {
        const h = HERO_BY_ID[id];
        return `<div class="unit hero" style="--hc:${h.color}"><span class="ah-feet"><img class="sprite" src="${SPR[h.sprite]}" alt=""></span><div class="name">${h.name}</div>
          <div class="hpline"><div class="hpstack"><div class="blkbar empty"></div><div class="hp"><i style="width:80%"></i><span>${Math.round(h.maxHp * 0.8)}/${h.maxHp}</span></div></div></div></div>`;
      }).join('')}</div>
      <i class="ground"></i>
    </div>
    <div class="play">
      <div class="hand-wrap"><div class="hand">${HAND.map(cardHtml).join('')}</div></div>
      <div class="dock">
        <div class="partyline">${omenHtml()}</div>
        <div class="tray">${trayHtml()}</div>
      </div>
    </div>`;
}

// ---------- page ----------

const top = document.getElementById('ah-top');
const app = document.getElementById('app');

function draw() {
  const v = VARIANTS[S.v];
  app.className = `ah ey v-${v.id}`;
  app.innerHTML = fightHtml() + (S.note ? `<p class="ah-note">${v.note}</p>` : '');
}

function render() {
  top.innerHTML = `<div class="ah-bar">
      <div class="ah-tabs">${VARIANTS.map((x, i) => `<button class="${i === S.v ? 'on' : ''}" data-v="${i}">${x.name}</button>`).join('')}</div>
      <button class="ah-prov" data-reset>↺ Otra vez</button></div>`;
  draw();
  top.querySelector('.ah-tabs .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  requestAnimationFrame(() => mountBackdrop('eye', 'fight'));
}

function reset() { S.dice = freshDice(); S.sel = null; S.played = {}; }

top.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.hasAttribute('data-reset')) { S.note = false; reset(); draw(); return; }
  S.note = true;
  S.v = +b.dataset.v;
  localStorage.setItem('ey-v', VARIANTS[S.v].id);
  reset();
  render();
});

// Tap a die to pick it up, then a card it fits to use it there.
app.addEventListener('click', e => {
  if (e.target.closest('.ah-note')) { e.target.closest('.ah-note').remove(); return; }
  const die = e.target.closest('[data-die]');
  if (die) {
    const d = S.dice[+die.dataset.die];
    if (d.used) return;
    S.sel = S.sel === d.i ? null : d.i;
    S.note = false;
    draw();
    return;
  }
  const card = e.target.closest('[data-card]');
  const d = S.dice[S.sel];
  if (card && d && !S.played[card.dataset.card] && CARDS[card.dataset.card].slots[0] === d.face.t) {
    S.played[card.dataset.card] = d;
    d.used = true;
    S.sel = null;
    S.note = false;
    draw();
  }
});

reset();
render();
