// Throwaway prototype: five ways to write card effects with icons inside the text, on the game's real card. Not part of
// the game. Cards and heroes come from ../src; the target icons (one or all enemies, one or all heroes, the weakest) are
// pixel grids drawn here.
import { SPR, ICON, PALETTE } from '../src/sprites.js';
import { CARDS, HEROES, HERO_BY_ID, SYMBOLS, X, plus, sum } from '../src/data.js';
import { localize } from '../src/es.js';

const HANDS = [
  ['strike', 'guard', 'miasma', 'mercy', 'glacierWall'],
  ['cleave', 'crush', 'blight', 'frostbite', 'shatter'],
  ['iceWard', 'bolt', 'ward', 'starfall', 'ember'],
  ['smolder', 'shieldWall', 'mend', 'blizzard', 'sanctuary'],
];
const IDS = HANDS.flat();
const DICE = {
  strike: [4], guard: [3], miasma: [3], mercy: [3], glacierWall: [3, 2], cleave: [3], crush: [4, 4], blight: [2], frostbite: [2],
  shatter: [3], iceWard: [3], bolt: [2], ward: [2], ember: [3], smolder: [2], shieldWall: [2, 3], mend: [3], blizzard: [2], sanctuary: [3, 1],
};

// data.js holds English until localize() overwrites it, so both languages are copied out before and after.
const snap = () => ({
  cards: Object.fromEntries(IDS.map(id => [id, { name: CARDS[id].name, desc: CARDS[id].desc }])),
  heroes: Object.fromEntries(HEROES.map(h => [h.id, h.name])),
  syms: Object.fromEntries(Object.entries(SYMBOLS).map(([k, s]) => [k, s.name])),
});
const TXT = { en: snap() };
localize();
TXT.es = snap();
let LANG = localStorage.getItem('cardtext-lang') || 'es';
const L = (en, es) => (LANG === 'es' ? es : en);
const T = () => TXT[LANG];

const Yv = (v, m) => (v?.[1] != null ? v[1] * m : 'Y');
const FX = {
  strike: [['dmg', v => X(v), 'foe']],
  guard: [['blk', v => plus(v, 2), 'ally']],
  miasma: [['psn', v => X(v), 'foes']],
  mercy: [['psn', v => X(v), 'foe'], ['heal', () => 2, 'weak']],
  glacierWall: [['blk', (v, m) => sum(v, m), 'self'], ['chill', Yv, 'foes']],
  cleave: [['dmg', v => X(v), 'foes']],
  crush: [['dmg', (v, m) => sum(v, m), 'foe']],
  blight: [['psn', v => plus(v, 1), 'foe']],
  frostbite: [['dmg', v => X(v), 'foe'], ['chill', v => X(v), 'foe']],
  shatter: [['dmg', v => X(v), 'foe'], ['tri', () => 3, 'foe']],
  iceWard: [['blk', v => plus(v, 1), 'ally']],
  bolt: [['dmg', v => plus(v, 1), 'foe']],
  ward: [['blk', v => plus(v, 2), 'self']],
  starfall: [['dmg', () => 7, 'foes']],
  ember: [['burn', v => plus(v, 1), 'foe']],
  smolder: [['blk', v => plus(v, 2), 'self']],
  shieldWall: [['blk', (v, m) => sum(v, m), 'allies']],
  mend: [['heal', v => plus(v, 2), 'weak']],
  blizzard: [['chill', v => X(v), 'foes'], ['dmg', () => 1, 'foes']],
  sanctuary: [['heal', (v, m) => sum(v, m), 'allies']],
};
const KICON = { dmg: 'sword', blk: 'shield', psn: 'drop', chill: 'snow', burn: 'fire', heal: 'heart', tri: 'snow' };
const FOE_SIDE = new Set(['foe', 'foes']);

const PAL = { ...PALETTE, Y: '#a8782a', B: '#8f8270' };
function art(rows) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(...rows.map(r => r.length));
  cv.height = rows.length;
  const ctx = cv.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (!PAL[ch]) return;
    ctx.fillStyle = PAL[ch];
    ctx.fillRect(x, y, 1, 1);
  }));
  return { src: cv.toDataURL(), w: cv.width, h: cv.height };
}
// Paints each layer over the ones before it; '.' is see-through.
function layers(w, h, list) {
  const g = Array.from({ length: h }, () => Array(w).fill('.'));
  list.forEach(([rows, dx, dy]) => rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') g[y + dy][x + dx] = ch; })));
  return g.map(r => r.join(''));
}
const SKULL = ['R.....R', 'R.www.R', '.wwwww.', 'wkwwwkw', 'wwwkwww', '.wwwww.', '.w.w.w.'];
const SKULL_BACK = ['.BBB.', 'BBBBB', 'BkBkB', 'BBBBB', '.BBB.', '.B.B.'];
const BUST = ['..yyy..', '.yyyyy.', '..yyy..', '.......', '.yyyyy.', 'yyyyyyy', 'yyyyyyy'];
const BUST_BACK = ['.YYY.', '.YYY.', '.....', 'YYYYY', 'YYYYY', 'YYYYY'];
const DOWN = ['RRRRR', '.RRR.', '..R..'];
const TGT = {
  foe: art(SKULL),
  foes: art(layers(13, 7, [[SKULL_BACK, 0, 1], [SKULL_BACK, 8, 1], [SKULL, 3, 0]])),
  ally: art(BUST),
  allies: art(layers(13, 7, [[BUST_BACK, 0, 1], [BUST_BACK, 8, 1], [BUST, 3, 0]])),
  weak: art(layers(12, 7, [[BUST, 0, 0], [DOWN, 7, 4]])),
};

const icon = name => (name ? `<img class="icon" src="${ICON[name]}" alt="">` : '');
const symIcon = t => icon(SYMBOLS[t]?.icon);
const tgt = (t, hero) => (t === 'self'
  ? `<img class="ti spr" src="${SPR[hero]}" alt="">`
  : `<img class="ti" src="${TGT[t].src}" style="width:${TGT[t].w * 2}px;height:${TGT[t].h * 2}px" alt="">`);
const num = n => `<b class="n">${n}</b>`;
const dieNum = n => `<b class="n">${String(n).replace(/[XY]/g, '<i class="dx">$&</i>')}</b>`;
const kv = (k, n) => `<span class="nw">${icon(KICON[k])}${num(n)}</span>`;
const rarityOf = id => CARDS[id].rarity || 'c';
const cardHeroes = id => CARDS[id].duo || [CARDS[id].hero];

const WORD = {
  verb: {
    es: { dmg: 'Inflige', blk: 'bloquea', psn: 'Envenena', chill: 'Enfría', burn: 'Quema', heal: 'Cura' },
    en: { dmg: 'Deal', blk: 'blocks', psn: 'Poison', chill: 'Chill', burn: 'Burn', heal: 'Heal' },
  },
  noun: {
    es: { dmg: 'daño', blk: 'bloqueo', psn: 'veneno', chill: 'frío', burn: 'fuego', heal: 'cura', tri: 'si frío' },
    en: { dmg: 'damage', blk: 'block', psn: 'poison', chill: 'chill', burn: 'burn', heal: 'heal', tri: 'if chilled' },
  },
  to: {
    es: { foe: 'a uno', foes: 'a todos', weak: 'al más débil', allies: 'a cada héroe' },
    en: { foe: 'to one', foes: 'to all', weak: 'to weakest', allies: 'to each hero' },
  },
  who: { es: { ally: 'Un héroe', allies: 'Cada héroe' }, en: { ally: 'A hero', allies: 'Each hero' } },
  legend: {
    es: { foe: 'un enemigo, el que elijas', foes: 'todos los enemigos', ally: 'un héroe, el que elijas', allies: 'todos los héroes', weak: 'el héroe con menos vida' },
    en: { foe: 'one enemy, your pick', foes: 'every enemy', ally: 'one hero, your pick', allies: 'every hero', weak: 'the hero with the least HP' },
  },
};
const w = (table, key) => WORD[table][LANG][key];

// Consecutive effects on the same target share one target mark.
function runs(atoms) {
  const out = [];
  atoms.forEach(a => {
    const last = out[out.length - 1];
    if (last && last.t === a.t) last.atoms.push(a);
    else out.push({ t: a.t, atoms: [a] });
  });
  return out;
}

const VARIANTS = [
  {
    id: 'now', name: () => L('Today', 'Hoy'),
    about: () => L('The game\'s text today, to compare.', 'El texto del juego hoy, para comparar.'),
    text: (atoms, c) => `<span>${T().cards[c.id].desc(c.vals, c.mult).replace(/\b(X\+Y(?:\+\d+)?|\d*[XY](?:\+\d+)?|\d+)\b/g, '<b class="n">$1</b>')}</span>`,
  },
  {
    id: 'verb', name: () => L('Icon verb', 'Verbo icono'),
    about: () => L('The icon replaces the verb; numbers and target words stay.', 'El icono sustituye al verbo; los números y las palabras del objetivo se quedan.'),
    text: (atoms, c) => `<span>${runs(atoms).map(r => {
      if (r.atoms[0].k === 'blk') {
        const who = r.t === 'self' ? T().heroes[c.hero] : w('who', r.t);
        return `${who} ${kv('blk', r.atoms[0].n)}`;
      }
      const parts = r.atoms.map(a => (a.k === 'tri' ? `×3 ${L('if', 'si')} ${icon('snow')}` : kv(a.k, a.n)));
      return `${parts.join(', ')} ${w('to', r.t)}`;
    }).join(', ')}</span>`,
  },
  {
    id: 'sent', name: () => L('Icon sentence', 'Frase e iconos'),
    about: () => L('A full short sentence: icon next to each keyword, and the target drawn where its word was.', 'Frase corta completa: icono junto a cada palabra clave y el objetivo dibujado donde iba su palabra.'),
    text: (atoms, c) => `<span>${runs(atoms).map(r => {
      if (r.atoms[0].k === 'blk') return `${tgt(r.t, c.hero)} ${w('verb', 'blk')} ${kv('blk', r.atoms[0].n)}`;
      const parts = r.atoms.map((a, j) => (a.k === 'tri'
        ? `×3 ${L('if', 'si está')} ${icon('snow')}`
        : `${j === 0 ? w('verb', a.k) : w('verb', a.k).toLowerCase()} ${kv(a.k, a.n)}`));
      return r.atoms.at(-1).k === 'tri'
        ? `${parts.slice(0, -1).join(', ')} ${L('to', 'a')} ${tgt(r.t, c.hero)}, ${parts.at(-1)}`
        : `${parts.join(', ')} ${L('to', 'a')} ${tgt(r.t, c.hero)}`;
    }).join('. ')}</span>`,
  },
  {
    id: 'cap', name: () => L('Icons + caption', 'Iconos y rótulo'),
    about: () => L('Only icons, number and target on one line; a tiny keyword under each for new players.', 'Solo iconos, número y objetivo en una línea; debajo una palabra diminuta para quien empieza.'),
    text: (atoms, c) => `<span class="cbs">${atoms.map(a => (a.k === 'tri'
      ? `<span class="cb"><span class="cl">${icon('snow')}<b class="n">×3</b></span><small>${w('noun', 'tri')}</small></span>`
      : `<span class="cb"><span class="cl">${icon(KICON[a.k])}${num(a.n)}${tgt(a.t, c.hero)}</span><small>${w('noun', a.k)}</small></span>`)).join('')}</span>`,
  },
  {
    id: 'form', name: () => L('Formula', 'Fórmula'),
    about: () => L('Coloured tokens like a formula: effect and amount ▸ target. X is drawn as the die.', 'Fichas de color como una fórmula: efecto y cantidad ▸ objetivo. La X se dibuja como el dado.'),
    text: (atoms, c) => `<span class="fls">${runs(atoms).map(r => `<span class="fl">${r.atoms.map(a => (a.k === 'tri'
      ? `<span class="tok k-tri">${icon('snow')}<b class="n">×3</b></span>`
      : `<span class="tok k-${a.k}">${icon(KICON[a.k])}${dieNum(a.n)}</span>`)).join('')}<span class="to"><i class="arr"></i>${tgt(r.t, c.hero)}</span></span>`).join('')}</span>`,
  },
  {
    id: 'side', name: () => L('Sides', 'Bandos'),
    about: () => L('The text splits by who it hits: a red band for enemies, a gold one for heroes, each with its target.', 'El texto se parte según a quién toca: banda roja para enemigos, dorada para héroes, cada una con su objetivo.'),
    text: (atoms, c) => {
      const foe = runs(atoms.filter(a => FOE_SIDE.has(a.t)));
      const us = runs(atoms.filter(a => !FOE_SIDE.has(a.t)));
      const band = (r, cls) => `<span class="band ${cls}">${tgt(r.t, c.hero)}<span class="be">${r.atoms.map(a => (a.k === 'tri'
        ? `<span class="ef"><small>${icon('snow')}</small>×3</span>`
        : `<span class="ef">${icon(KICON[a.k])}${num(a.n)}</span>`)).join('')}</span></span>`;
      return `<span class="bands">${foe.map(r => band(r, 'them')).join('')}${us.map(r => band(r, 'us')).join('')}</span>`;
    },
  },
];

const app = document.getElementById('app');
const S = {
  v: localStorage.getItem('cardtext-v') || 'sent',
  die: localStorage.getItem('cardtext-die') === '1',
  view: localStorage.getItem('cardtext-view') || 'hand',
  own: localStorage.getItem('cardtext-own') || 'name',
  info: null,
};
if (!VARIANTS.some(v => v.id === S.v)) S.v = 'sent';
const V = () => VARIANTS.find(v => v.id === S.v);

function cardState(id) {
  const def = CARDS[id];
  const vals = S.die && def.slots.length ? DICE[id] : null;
  const mult = vals && vals.length >= 2 && !def.noReso && vals.every(x => x === vals[0]) ? 2 : 1;
  const atoms = FX[id].map(([k, f, t]) => ({ k, n: f(vals, mult), t }));
  return { id, hero: def.hero, vals, mult, atoms };
}

function slotsHtml(def, vals) {
  const slots = def.slots.map((t, s) => (vals?.[s] != null
    ? `<span class="slot filled t-${t}">${symIcon(t)}<b>${vals[s]}</b></span>`
    : `<span class="slot t-${t}">${symIcon(t)}</span>`)).join('');
  const mana = def.mana ? `<span class="slot cost">${icon('gem')}<b>${def.mana}</b></span>` : '';
  return `<div class="slots n${def.slots.length + (def.mana ? 1 : 0)}">${slots}${mana}</div>`;
}

function cardHtml(id, cls = '') {
  const def = CARDS[id];
  const c = cardState(id);
  const h = HERO_BY_ID[def.hero];
  const live = c.vals != null;
  const r = rarityOf(id);
  const hs = cardHeroes(id).map(x => HERO_BY_ID[x].color);
  return `<button class="card rar-${r} ${def.duo ? 'duo' : ''} ${cls}" style="--hc:${hs[0]};--hc2:${hs[1] ?? hs[0]}" data-id="${id}">
    <i class="stars"></i>${r === 'c' ? '' : `<i class="gem">${r === 'r' ? '◆◆' : '◆'}</i>`}
    <div class="cn">${T().cards[id].name}</div>
    ${slotsHtml(def, c.vals)}
    <div class="ct ${live ? 'live' : ''}">${V().text(c.atoms, c)}</div>
    ${c.mult > 1 ? `<div class="reso">${L('RESONANCE', 'RESONANCIA')}</div>` : ''}
    <div class="co">${cardHeroes(id).map(x => `<span style="--oc:${HERO_BY_ID[x].color}"><i class="orb"></i>${T().heroes[x]}</span>`).join('')}</div>
  </button>`;
}

function legendHtml(id) {
  const c = cardState(id);
  const kinds = [...new Set(c.atoms.map(a => (a.k === 'tri' ? null : a.k)).filter(Boolean))];
  const targets = [...new Set(c.atoms.map(a => a.t))];
  const rows = [
    ...kinds.map(k => `<li>${icon(KICON[k])} ${w('noun', k)}</li>`),
    ...targets.map(t => `<li>${tgt(t, c.hero)} ${t === 'self' ? T().heroes[c.hero] : w('legend', t)}</li>`),
  ];
  return `<ul class="legend">${rows.join('')}</ul>`;
}

function infoHtml() {
  if (!S.info) return '';
  const id = S.info;
  const def = CARDS[id];
  const needs = def.slots.length
    ? `${L('Needs', 'Necesita')}: ${def.slots.map(t => `${symIcon(t)} ${T().syms[t]}`).join(' + ')}.`
    : L(`Costs ${def.mana} mana.`, `Cuesta ${def.mana} de maná.`);
  const reso = def.slots.length > 1 && !def.noReso ? L('<br>Same number on both dice: RESONANCE, effect ×2.', '<br>Mismo número en los dos dados: RESONANCIA, efecto ×2.') : '';
  return `<div class="sheet ctp-sheet" data-a="close">
    <div class="sh-grid"><div class="sh-card">${cardHtml(id, 'big')}</div>
      <div class="sh-text"><h3>${T().cards[id].name}</h3><p>${T().cards[id].desc(null, 1)}.</p><p>${needs}${reso}</p>${S.v === 'now' ? '' : legendHtml(id)}</div></div>
    <p class="sub">${L('Tap to close', 'Toca para cerrar')}</p></div>`;
}

function bodyHtml() {
  if (S.view === 'big') return `<div class="bigs">${IDS.map(id => cardHtml(id, 'big')).join('')}</div>`;
  return HANDS.map((ids, k) => `<div class="hrow"><small>${L('Hand', 'Mano')} ${k + 1}</small><div class="hand">${ids.map(id => cardHtml(id)).join('')}</div></div>`).join('');
}

function render() {
  document.documentElement.lang = LANG;
  const top = app.querySelector('.ctp-body')?.scrollTop || 0;
  app.className = `ctp v-${S.v} own-${S.own}`;
  app.innerHTML = `
    <div class="ctp-top">
      <div class="pb-tabs">${VARIANTS.map((v, k) => `<button data-v="${v.id}" class="${v.id === S.v ? 'on' : ''}">${k ? 'ABCDE'[k - 1] : '0'} · ${v.name()}</button>`).join('')}</div>
      <button class="lang" data-a="lang">${LANG === 'es' ? 'EN' : 'ES'}</button>
    </div>
    <div class="pb-note">${V().about()}</div>
    <div class="pb-seg">
      <button data-a="die0" class="${S.die ? '' : 'on'}">${L('No die', 'Sin dado')}</button>
      <button data-a="die1" class="${S.die ? 'on' : ''}">${L('With die', 'Con dado')}</button>
      <i></i>
      <button data-a="hand" class="${S.view === 'hand' ? 'on' : ''}">${L('Hand', 'Mano')}</button>
      <button data-a="big" class="${S.view === 'big' ? 'on' : ''}">${L('Big', 'Grande')}</button>
    </div>
    <div class="pb-seg">
      <button data-a="ownname" class="${S.own === 'name' ? 'on' : ''}">${L('Hero: name', 'Héroe: nombre')}</button>
      <button data-a="owncolor" class="${S.own === 'color' ? 'on' : ''}">${L('Hero: border colour', 'Héroe: color del borde')}</button>
    </div>
    <div class="ctp-body">${bodyHtml()}</div>
    ${infoHtml()}`;
  app.querySelector('.ctp-body').scrollTop = top;
  app.querySelector('.pb-tabs button.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  fitCards();
}

// Same step-down as the game: long texts shrink until they fit; whatever still spills out gets a red outline.
function spills(c) {
  const box = c.getBoundingClientRect();
  if (c.scrollHeight > c.clientHeight + 1) return true;
  return [...c.querySelectorAll('.ct *')].some(el => {
    const r = el.getBoundingClientRect();
    return r.width && (r.left < box.left + 1 || r.right > box.right - 1);
  });
}

function fitCards() {
  const over = [];
  app.querySelectorAll('.card').forEach(c => {
    const n = c.querySelector('.cn');
    if (n && n.scrollWidth > c.clientWidth - 4) n.classList.add('tight');
    for (const cls of ['fit1', 'fit2', 'fit3']) {
      if (!spills(c)) return;
      c.classList.add(cls);
    }
    if (spills(c)) {
      c.classList.add('over');
      over.push(c.dataset.id);
    }
  });
  window.cardtextOverflow = over;
}

const save = () => {
  localStorage.setItem('cardtext-v', S.v);
  localStorage.setItem('cardtext-die', S.die ? '1' : '0');
  localStorage.setItem('cardtext-view', S.view);
  localStorage.setItem('cardtext-own', S.own);
  localStorage.setItem('cardtext-lang', LANG);
};

app.addEventListener('click', e => {
  const b = e.target.closest('[data-v], [data-a], .card[data-id]');
  if (!b) return;
  if (b.dataset.v) S.v = b.dataset.v;
  else if (b.dataset.a === 'lang') LANG = LANG === 'es' ? 'en' : 'es';
  else if (b.dataset.a === 'die0') S.die = false;
  else if (b.dataset.a === 'die1') S.die = true;
  else if (b.dataset.a === 'hand' || b.dataset.a === 'big') S.view = b.dataset.a;
  else if (b.dataset.a === 'ownname' || b.dataset.a === 'owncolor') S.own = b.dataset.a.slice(3);
  else if (b.dataset.a === 'close' || b.closest('.sheet')) S.info = null;
  else if (b.dataset.id) S.info = b.dataset.id;
  save();
  render();
});

document.fonts.ready.then(render);
render();
