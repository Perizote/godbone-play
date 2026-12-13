// Throwaway prototype, round 3: every variant refines round 2's "Dos lados" (enemy effects on top, hero effects below,
// owner as a coloured corner). They vary the owner corner, how the two sides are split and how strong the coloured
// keywords are. Not part of the game. Cards and heroes come from ../src; the sentences are rewritten here as clauses.
import { ICON } from '../src/sprites.js';
import { CARDS, HEROES, HERO_BY_ID, SYMBOLS, X, plus, sum } from '../src/data.js';
import { localize } from '../src/es.js';

const HANDS = [
  ['strike', 'guard', 'provoke', 'mercy', 'mend'],
  ['frostbite', 'shatter', 'siphon', 'ward', 'ember'],
  ['cleave', 'shieldWall', 'absolve', 'frostArmor', 'epidemic'],
  ['coldMercy', 'rotPlate', 'glacierWall', 'feverDream', 'insight'],
];
const IDS = HANDS.flat();
const DICE = {
  strike: [4], guard: [3], provoke: [3], mercy: [3], mend: [3], frostbite: [2], shatter: [3], siphon: [3], ward: [2], ember: [3],
  cleave: [3], shieldWall: [2, 3], absolve: [3], frostArmor: [2], epidemic: [2, 2], coldMercy: [3], rotPlate: [2], glacierWall: [3, 2],
  feverDream: [3, 2], insight: [4],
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

const Y = (v, m) => (v?.[1] != null ? v[1] * m : 'Y');
const X1 = v => (v?.[0] != null ? Math.max(0, v[0] - 1) : 'X-1');

// Each card is a list of clauses, one per receiver. In the text, {k words} is a keyword (k picks its colour) and @ is
// where the receiver's words go: `r` says whether they are the subject ('s') or the object ('o', the default).
// Receivers: foe (the enemy you pick), foes (every enemy), ally (the hero you pick), allies (every hero), weak (the hero
// with the least HP), you (the party's mana and cards), or a hero id for that hero.
const FX = {
  strike: [{ t: 'foe', es: v => `{dmg inflige ${X(v)}} @`, en: v => `{dmg deal ${X(v)}} @` }],
  guard: [{ t: 'ally', r: 's', es: v => `@ {blk bloquea ${plus(v, 2)}}`, en: v => `@ {blk blocks ${plus(v, 2)}}` }],
  provoke: [
    { t: 'warden', r: 's', es: v => `@ {blk bloquea ${plus(v, 2)}}`, en: v => `@ {blk blocks ${plus(v, 2)}}` },
    { t: 'foes', r: 's', es: () => '@ le atacan', en: () => '@ attack him' },
  ],
  mercy: [
    { t: 'foe', es: v => `{psn envenena ${X(v)}} @`, en: v => `{psn poison ${X(v)}} @` },
    { t: 'weak', es: () => '{heal cura 2} @', en: () => '{heal heal} @ {heal 2}' },
  ],
  mend: [{ t: 'weak', es: v => `{heal cura ${plus(v, 2)}} @`, en: v => `{heal heal} @ {heal ${plus(v, 2)}}` }],
  frostbite: [{ t: 'foe', es: v => `{dmg inflige ${X(v)}}, {chill enfría ${X(v)}} @`, en: v => `{dmg deal ${X(v)}}, {chill chill ${X(v)}} @` }],
  shatter: [{ t: 'foe', es: v => `{dmg inflige ${X(v)}} @, {dmg ×3} si está {chill frío}`, en: v => `{dmg deal ${X(v)}} @, {dmg triple} if {chill chilled}` }],
  siphon: [
    { t: 'foe', es: v => `{dmg inflige ${X(v)}} @`, en: v => `{dmg deal ${X(v)}} @` },
    { t: 'you', es: () => '{mana gana 2 de maná}', en: () => '{mana gain 2 mana}' },
  ],
  ward: [{ t: 'oracle', r: 's', es: v => `@ {blk bloquea ${plus(v, 2)}}`, en: v => `@ {blk blocks ${plus(v, 2)}}` }],
  ember: [{ t: 'foe', es: v => `{burn quema ${plus(v, 1)}} @`, en: v => `{burn burn ${plus(v, 1)}} @` }],
  cleave: [{ t: 'foes', es: v => `{dmg inflige ${X(v)}} @`, en: v => `{dmg deal ${X(v)}} @` }],
  shieldWall: [{ t: 'allies', r: 's', es: (v, m) => `@ {blk bloquean ${sum(v, m)}}`, en: (v, m) => `@ {blk block ${sum(v, m)}}` }],
  absolve: [{ t: 'ally', r: 's', es: v => `@ {blk bloquea ${plus(v, 1)}} y se {heal cura 2}`, en: v => `@ {blk blocks ${plus(v, 1)}} and {heal heals 2}` }],
  frostArmor: [
    { t: 'rime', r: 's', es: v => `@ {blk bloquea ${plus(v, 2)}}`, en: v => `@ {blk blocks ${plus(v, 2)}}` },
    { t: 'foes', es: () => '{chill enfría 1} @', en: () => '{chill chill 1} @' },
  ],
  epidemic: [
    { t: 'foes', es: (v, m) => `{psn envenena ${sum(v, m)}} @`, en: (v, m) => `{psn poison ${sum(v, m)}} @` },
    { t: 'allies', es: () => '{heal cura 3} @', en: () => '{heal heal 3} @' },
  ],
  coldMercy: [
    { t: 'foe', es: v => `{chill enfría ${X(v)}} @`, en: v => `{chill chill ${X(v)}} @` },
    { t: 'weak', es: () => '{heal cura} @ {heal su frío}', en: () => '{heal heal} @ {heal its chill}' },
  ],
  rotPlate: [
    { t: 'foe', es: v => `{psn envenena ${X(v)}} @`, en: v => `{psn poison ${X(v)}} @` },
    { t: 'warden', r: 's', es: () => '@ {blk bloquea su veneno}', en: () => '@ {blk blocks its poison}' },
  ],
  glacierWall: [
    { t: 'warden', r: 's', es: (v, m) => `@ {blk bloquea ${sum(v, m)}}`, en: (v, m) => `@ {blk blocks ${sum(v, m)}}` },
    { t: 'foes', es: (v, m) => `{chill enfría ${Y(v, m)}} @`, en: (v, m) => `{chill chill ${Y(v, m)}} @` },
  ],
  feverDream: [{
    t: 'foe', es: (v, m) => `{psn envenena ${v?.[0] != null ? v[0] * m : 'X'}}, {burn quema ${Y(v, m)}} @`,
    en: (v, m) => `{psn poison ${v?.[0] != null ? v[0] * m : 'X'}}, {burn burn ${Y(v, m)}} @`,
  }],
  insight: [{ t: 'you', es: v => `{mana gana ${X1(v)} de maná}, {draw roba 1 carta}`, en: v => `{mana gain ${X1(v)} mana}, {draw draw a card}` }],
};

const FOE_SIDE = new Set(['foe', 'foes']);
const isHero = t => !!HERO_BY_ID[t];

// Receiver words. `short` leaves the enemy you pick unsaid, like today's cards; `hero` always names the hero side.
const WHO = {
  es: {
    foe: { o: ['', ''], s: ['un enemigo', 'un enemigo'] },
    foes: { o: ['a todos', 'a todos'], s: ['los enemigos', 'los enemigos'] },
    ally: { s: ['un héroe', 'un héroe'] },
    allies: { o: ['a todos', 'a todos los héroes'], s: ['todos', 'todos los héroes'] },
    weak: { o: ['al más débil', 'al héroe más débil'] },
    you: { o: ['', ''] },
  },
  en: {
    foe: { o: ['', ''], s: ['an enemy', 'an enemy'] },
    foes: { o: ['to all', 'to all'], s: ['enemies', 'enemies'] },
    ally: { s: ['a hero', 'a hero'] },
    allies: { o: ['to all', 'to all heroes'], s: ['all', 'all heroes'] },
    weak: { o: ['weakest', 'the weakest hero'] },
    you: { o: ['', ''] },
  },
};

const KEYS = {
  dmg: { es: 'daño', en: 'damage' }, blk: { es: 'bloqueo', en: 'block' }, psn: { es: 'veneno', en: 'poison' },
  chill: { es: 'frío', en: 'chill' }, heal: { es: 'curar', en: 'heal' }, mana: { es: 'maná', en: 'mana' },
  burn: { es: 'fuego', en: 'burn' }, draw: { es: 'robar cartas', en: 'draw' },
};
const COLOR_NAME = {
  dmg: { es: 'rojo', en: 'red' }, blk: { es: 'azul', en: 'blue' }, psn: { es: 'verde', en: 'green' }, chill: { es: 'celeste', en: 'ice blue' },
  heal: { es: 'rosa', en: 'pink' }, mana: { es: 'violeta', en: 'violet' }, burn: { es: 'naranja', en: 'orange' }, draw: { es: 'blanco', en: 'white' },
};

const nums = s => s.replace(/(×\d|\b(?:X\+Y(?:\+\d+)?|X-1|\d*[XY](?:\+\d+)?|\d+)\b)/g, '<b class="n">$1</b>');
const kwHtml = s => s.replace(/\{(\w+) ([^}]*)\}/g, (_, k, words) => {
  const html = nums(words);
  return `<b class="key k-${k}${html === words ? ' bare' : ''}">${html}</b>`;
});
// Capitalises the first letter that is not inside a tag.
const cap = html => html.replace(/^((?:<[^>]*>|\s)*)(\p{Ll})/u, (_, pre, ch) => pre + ch.toUpperCase());
const tidy = s => s.replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1').trim();
const heroChip = id => `<span class="hc" style="--oc:${HERO_BY_ID[id].color}"><i class="orb"></i>${T().heroes[id]}</span>`;

// One clause as html, with the receiver words written by `who(clause)`.
function clauseHtml(cl, c, who) {
  const raw = cl[LANG](c.vals, c.mult);
  const [a, b = ''] = raw.split('@');
  return tidy(`${kwHtml(a)}${raw.includes('@') ? who(cl) : ''}${kwHtml(b)}`);
}
const words = (cl, form) => {
  if (isHero(cl.t)) return T().heroes[cl.t];
  return WHO[LANG][cl.t][cl.r || 'o'][form];
};
const plainWho = form => cl => {
  const w = words(cl, form);
  return w ? ` <span class="tg">${w}</span> ` : ' ';
};
const sideOf = t => (FOE_SIDE.has(t) ? 'them' : 'us');
const withRes = (html, c) => (c.mult > 1 ? `${html} <b class="n">(×2)</b>` : html);
const sentence = (c, who) => withRes(c.clauses.map((cl, i) => (i ? clauseHtml(cl, c, who) : cap(clauseHtml(cl, c, who)))).join(', '), c);

// Enemy effects on top, hero and party effects below. Each variant's CSS draws or hides the separator before the hero side.
function twoSides(c) {
  const part = side => c.clauses.filter(cl => sideOf(cl.t) === side).map(cl => cap(clauseHtml(cl, c, plainWho(0))));
  const them = part('them');
  const us = part('us');
  const res = c.mult > 1 ? ' <b class="n">(×2)</b>' : '';
  return `<span class="sides">${them.length ? `<span class="sd them">${them.join('. ')}${us.length ? '' : res}</span>` : ''}${us.length ? '<i class="sep"></i>' : ''}${us.length ? `<span class="sd us">${us.join('. ')}${res}</span>` : ''}</span>`;
}

const VARIANTS = [
  {
    id: 'now', name: () => L('Today', 'Hoy'),
    about: () => L('The game\'s text today, to compare.', 'El texto del juego hoy, para comparar.'),
    text: c => `<span>${T().cards[c.id].desc(c.vals, c.mult).replace(/\b(X\+Y(?:\+\d+)?|\d*[XY](?:\+\d+)?|\d+)\b/g, '<b class="n">$1</b>')}</span>`,
  },
  ...[
    {
      id: 'hilo', name: () => L('Thread', 'Hilo'),
      about: () => L('A gold hairline over what goes to heroes; keyword and number in colour, light bold. Owner: small corner; two heroes: top and bottom right.',
        'Un hilo dorado sobre lo que va a héroes; palabra y número en color, negrita leve. Dueño: esquina pequeña; dos héroes: arriba y abajo a la derecha.'),
    },
    {
      id: 'muesca', name: () => L('Notches', 'Muescas'),
      about: () => L('Heroes on a borderless gold wash; only the number is coloured. Owner: notch on the right edge; two heroes: two stacked notches.',
        'Héroes sobre un velo dorado sin borde; solo el número va en color. Dueño: muesca en el borde derecho; dos héroes: dos muescas apiladas.'),
    },
    {
      id: 'cruce', name: () => L('Across', 'Cruce'),
      about: () => L('Only a gap between sides, hero lines in warm text; keywords in colour over a highlighter stroke. Owner: corner; two heroes: opposite corners.',
        'Solo un hueco entre lados, héroes en texto cálido; claves en color sobre un trazo de rotulador. Dueño: esquina; dos héroes: esquinas opuestas.'),
    },
    {
      id: 'marco', name: () => L('Frame', 'Marco'),
      about: () => L('Soft gold glow under the heroes; filler words dimmed so keywords stand out. Owner: thin corner frame; two heroes: right top and bottom.',
        'Brillo dorado suave bajo los héroes; el relleno se apaga y destacan las claves. Dueño: marco fino de esquina; dos héroes: arriba y abajo.'),
    },
    {
      id: 'cinta', name: () => L('Ribbon', 'Cinta'),
      about: () => L('A short gold dash between sides; strongest keywords, filler dimmed. Owner: a hanging ribbon; two heroes: two ribbons.',
        'Un trazo dorado corto entre lados; claves más marcadas, relleno apagado. Dueño: cinta colgante; dos héroes: dos cintas.'),
    },
  ].map(v => ({ ...v, text: twoSides })),
];

const app = document.getElementById('app');
const S = {
  v: localStorage.getItem('cardtext3-v') || 'hilo',
  die: localStorage.getItem('cardtext-die') === '1',
  view: localStorage.getItem('cardtext-view') || 'hand',
  info: null,
};
if (!VARIANTS.some(v => v.id === S.v)) S.v = 'hilo';
const V = () => VARIANTS.find(v => v.id === S.v);
const cardHeroes = id => CARDS[id].duo || [CARDS[id].hero];

function cardState(id) {
  const def = CARDS[id];
  const vals = S.die && def.slots.length ? DICE[id] : null;
  const mult = vals && vals.length >= 2 && !def.noReso && vals.every(x => x === vals[0]) ? 2 : 1;
  return { id, hero: def.hero, vals, mult, clauses: FX[id] };
}

function slotsHtml(def, vals) {
  const icon = name => (name ? `<img class="icon" src="${ICON[name]}" alt="">` : '');
  const slots = def.slots.map((t, s) => (vals?.[s] != null
    ? `<span class="slot filled t-${t}">${icon(SYMBOLS[t]?.icon)}<b>${vals[s]}</b></span>`
    : `<span class="slot t-${t}">${icon(SYMBOLS[t]?.icon)}</span>`)).join('');
  const mana = def.mana ? `<span class="slot cost">${icon('gem')}<b>${def.mana}</b></span>` : '';
  return `<div class="slots n${def.slots.length + (def.mana ? 1 : 0)}">${slots}${mana}</div>`;
}

function cardHtml(id, cls = '', v = V()) {
  const def = CARDS[id];
  const c = cardState(id);
  const r = def.rarity || 'c';
  const hs = cardHeroes(id);
  const col = hs.map(x => HERO_BY_ID[x].color);
  return `<button class="card rar-${r} ${def.duo ? 'duo' : ''} ${cls}" style="--hc:${col[0]};--hc2:${col[1] ?? col[0]}" data-id="${id}">
    <i class="stars"></i>${r === 'c' ? '' : `<i class="gem">${r === 'r' ? '◆◆' : '◆'}</i>`}
    ${hs.map((x, k) => `<i class="own o${k + 1}" style="--oc:${HERO_BY_ID[x].color}"></i>`).join('')}
    <div class="cn">${T().cards[id].name}</div>
    ${slotsHtml(def, c.vals)}
    <div class="ct ${c.vals ? 'live' : ''}">${v.text(c)}</div>
    ${c.mult > 1 ? `<div class="reso">${L('RESONANCE', 'RESONANCIA')}</div>` : ''}
    <div class="co">${hs.map(x => `<span style="--oc:${HERO_BY_ID[x].color}"><i class="orb"></i>${T().heroes[x]}</span>`).join('')}</div>
  </button>`;
}

function infoHtml() {
  if (!S.info) return '';
  const id = S.info;
  const def = CARDS[id];
  const c = cardState(id);
  const needs = def.slots.length
    ? `${L('Needs', 'Necesita')}: ${def.slots.map(t => T().syms[t]).join(' + ')}.`
    : L(`Costs ${def.mana} mana.`, `Cuesta ${def.mana} de maná.`);
  const owners = cardHeroes(id).map(heroChip).join(' + ');
  const keys = [...new Set(c.clauses.flatMap(cl => [...cl[LANG](null, 1).matchAll(/\{(\w+) /g)].map(m => m[1])))];
  const legend = S.v === 'now' ? '' : `<ul class="legend">${keys.map(k => `<li><b class="key k-${k}">${COLOR_NAME[k][LANG]}</b> = ${KEYS[k][LANG]}</li>`).join('')}</ul>`;
  return `<div class="sheet ctp-sheet" data-a="close">
    <div class="sh-grid"><div class="sh-card">${cardHtml(id, 'big')}</div>
      <div class="sh-text"><h3>${T().cards[id].name}</h3><p class="ct">${sentence({ ...c, vals: null, mult: 1 }, plainWho(1))}.</p>
      <p>${needs}<br>${L('Hero', 'Héroe')}: ${owners}</p>${legend}</div></div>
    <p class="sub">${L('Tap to close', 'Toca para cerrar')}</p></div>`;
}

function bodyHtml() {
  if (S.view === 'big') return `<div class="bigs">${IDS.map(id => cardHtml(id, 'big')).join('')}</div>`;
  return HANDS.map((ids, k) => `<div class="hrow"><small>${L('Hand', 'Mano')} ${k + 1}</small><div class="hand">${ids.map(id => cardHtml(id)).join('')}</div></div>`).join('');
}

function render() {
  document.documentElement.lang = LANG;
  const top = app.querySelector('.ctp-body')?.scrollTop || 0;
  app.className = `ctp v-${S.v}`;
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
  const fits = {};
  app.querySelectorAll('.card').forEach(c => {
    const n = c.querySelector('.cn');
    if (n && n.scrollWidth > n.clientWidth + 1) n.classList.add('tight');
    let step = 0;
    for (const cls of ['fit1', 'fit2', 'fit3']) {
      if (!spills(c)) break;
      c.classList.add(cls);
      step++;
    }
    if (c.closest('.ctp-body')) fits[c.dataset.id] = step;
    if (spills(c)) {
      c.classList.add('over');
      over.push(c.dataset.id);
    }
  });
  window.cardtextOverflow = over;
  window.cardtextFit = fits;
}

// Lets the browser check walk every variant, language and die setting without clicking.
window.cardtextSet = (o = {}) => {
  if (o.v) S.v = o.v;
  if (o.lang) LANG = o.lang;
  if (o.die != null) S.die = o.die;
  if (o.view) S.view = o.view;
  render();
  return { over: window.cardtextOverflow, fit: window.cardtextFit };
};

const save = () => {
  localStorage.setItem('cardtext3-v', S.v);
  localStorage.setItem('cardtext-die', S.die ? '1' : '0');
  localStorage.setItem('cardtext-view', S.view);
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
  else if (b.dataset.a === 'close' || b.closest('.sheet')) S.info = null;
  else if (b.dataset.id) S.info = b.dataset.id;
  save();
  render();
});

document.fonts.ready.then(render);
render();
