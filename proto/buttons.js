// Throwaway prototype: five looks for the one primary button every screen has, each shown on real screens with its
// secondary and disabled buttons. The fight uses hierarchy variant 5 ("Dados a mano"). Not part of the game.
import { SPR, ICON } from '../src/sprites.js';
import { CARDS, HERO_BY_ID, ENEMIES, SYMBOLS, parseFace } from '../src/data.js';
import { localize, MOVES } from '../src/es.js';
import { mountBackdrop, unmountBackdrop } from '../src/backdrops.js';

const LANG = localStorage.getItem('bt-lang') === 'en' ? 'en' : 'es';
const L = (en, es) => (LANG === 'es' ? es : en);
if (LANG === 'es') localize();
document.documentElement.lang = LANG;

const STYLES = [
  { id: 'gold', name: L('Gold ring', 'Anillo de oro'),
    desc: L('Today\'s gold, refined: a thin double gold ring on the void glass, a glint crossing it now and then.',
      'El oro de hoy, afinado: un anillo de oro fino y doble sobre el cristal del vacío, con un destello que lo cruza de vez en cuando.'),
    calm: L('Mid-turn the ring turns to dull brass and the glint stops.', 'A mitad de turno el anillo pasa a latón apagado y el destello se detiene.') },
  { id: 'bone', name: L('Bone', 'Hueso'),
    desc: L('The only filled button: an ivory face with ink text, outlined and shaded like the dice. Like a checkout Pay button.',
      'El único botón relleno: cara de marfil con letra de tinta, perfilada y sombreada como los dados. Como el botón de Pagar.'),
    calm: L('Mid-turn the bone is aged and shadowed; when nothing is left it turns ivory and two pips light up.',
      'A mitad de turno el hueso está viejo y en sombra; cuando no queda nada se vuelve marfil y se encienden dos puntos de dado.') },
  { id: 'ember', name: L('Ember', 'Brasa'),
    desc: L('Void glass with a fire low in it: an ember ring and a glow from below, with sparks climbing like the ichor.',
      'Cristal del vacío con fuego dentro: anillo de brasa y un resplandor desde abajo, con chispas que suben como el icor.'),
    calm: L('Mid-turn the fire is banked: a low red line, no sparks.', 'A mitad de turno el fuego está tapado: una línea roja baja, sin chispas.') },
  { id: 'sigil', name: L('Sigil', 'Sigilo'),
    desc: L('No new colour: the glass is framed by bone corners and two sigils, like a seal on the void. Shape tells it apart.',
      'Sin color nuevo: el cristal lleva esquinas de hueso y dos sigilos, como un sello sobre el vacío. Lo distingue la forma.'),
    calm: L('Mid-turn the sigils are hollow and the corners dim; when nothing is left they fill with gold.',
      'A mitad de turno los sigilos están huecos y las esquinas apagadas; cuando no queda nada se llenan de oro.') },
  { id: 'star', name: L('Starlight', 'Luz astral'),
    desc: L('A filled face of pale violet starlight with ink text: the void glass turned to light. Cool, not gold.',
      'Una cara rellena de luz de estrella violeta pálida con letra de tinta: el cristal del vacío hecho luz. Fría, no dorada.'),
    calm: L('Mid-turn the light is dusk lilac and still; when nothing is left it brightens and its stars twinkle.',
      'A mitad de turno la luz es lila de anochecer y quieta; cuando no queda nada se aclara y sus estrellas titilan.') },
];

const SCREENS = [
  { id: 'title', name: L('Title', 'Inicio') },
  { id: 'pick', name: L('Heroes', 'Héroes') },
  { id: 'fight', name: L('Fight', 'Combate') },
  { id: 'rest', name: L('Rest', 'Descanso') },
  { id: 'set', name: L('Buttons', 'Botones') },
  { id: 'all', name: L('All 5', 'Los 5') },
];

const S = {
  s: Math.min(STYLES.length - 1, +localStorage.getItem('bt-s') || 0),
  sc: Math.min(SCREENS.length - 1, +localStorage.getItem('bt-sc') || 0),
  done: localStorage.getItem('bt-done') === '1',
  note: true,
};

const icon = (n, cls = '') => (n ? `<img class="icon ${cls}" src="${ICON[n]}" alt="">` : '');
const symIcon = t => icon(SYMBOLS[t]?.icon);
const nums = text => text.replace(/\b(X\+Y(?:\+\d+)?|\d*[XY](?:\+\d+)?|\d+)\b/g, '<b class="n">$1</b>');
const pct = (n, max) => `${(100 * n) / max}%`;
const move = label => L(label, MOVES[label] ?? label);

// The buttons. Primary: `calm` is the mid-turn look; `press` shows the pressed face for the set sheet.
const pb = (label, cls = '', attrs = '') => `<button class="btn pb ${cls}" ${attrs}><span class="pb-l">${label}</span></button>`;
const sb = (label, cls = '', attrs = '') => `<button class="btn sb ${cls}" ${attrs}>${label}</button>`;

const DIE_PIX = [
  '.....kkkkkkk.', '....kwwwwwwwk', '..yykwkwwwkwk', '....kwwwwwwwk', 'yyy.kwwwkwwwk',
  '....kwwwwwwwk', '..yykwkwwwkwk', '....kbbbbbbbk', '.....kkkkkkk.',
];
const PAL = { k: '#1a1420', w: '#efe6d0', b: '#b9ad94', y: '#c9bfa8' };
const DIE_SVG = `<svg class="hz-dieicon" viewBox="0 0 13 9" shape-rendering="crispEdges">${DIE_PIX.flatMap((row, y) => [...row].map((c, x) => (PAL[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${PAL[c]}"/>` : ''))).join('')}</svg>`;
const rerollBtn = (n, cls = '') => `<button class="btn sb rr2 ${cls}" ${n ? '' : 'disabled'}>${DIE_SVG}<span>${L('Reroll', 'Relanzar')}</span><b class="rr2-n">${n}</b></button>`;

// ---------- cards, dice, units (as in proto/hierarchy.js) ----------

function faceHtml(s) {
  const f = parseFace(s);
  return f.t === 'blank' ? '' : `<span class="sym">${symIcon(f.t)}</span><span class="dv">${f.v}</span>`;
}
const miniFace = s => { const f = parseFace(s); return `<span class="die mini t-${f.t}">${faceHtml(s)}</span>`; };

function cardHtml(id, cls = '') {
  const def = CARDS[id];
  const h = HERO_BY_ID[def.hero];
  const slots = def.slots.map(t => `<span class="slot t-${t}">${symIcon(t)}</span>`).join('');
  return `<div class="card rar-c ${cls}" style="--hc:${h.color}"><i class="stars"></i>
    <div class="cn ${def.name.length > 10 ? 'tight' : ''}">${def.name}</div>
    <div class="slots n${def.slots.length}">${slots}</div>
    <div class="ct"><span>${nums(def.desc(null, 1))}</span></div>
    <div class="co"><span style="--oc:${h.color}"><i class="orb"></i>${h.name}</span></div></div>`;
}

function fightScene(done) {
  return {
    enemies: [
      { id: 'priest', hp: 21, max: 28, block: done ? 1 : 5, poison: 0, chill: 0, move: 'Bile', dmg: 8, target: 'saint' },
      { id: 'knight', hp: 23, max: 40, block: 0, poison: 4, chill: 2, move: 'Slash', dmg: 10, target: 'warden' },
    ],
    heroes: [{ id: 'warden', hp: 28, block: done ? 9 : 6 }, { id: 'saint', hp: 15, block: 0 }, { id: 'rime', hp: 19, block: 0 }],
    dice: [
      { o: 'warden', f: 'a4', used: done }, { o: 'warden', f: 'd3', used: done },
      { o: 'saint', f: 'p2', used: done }, { o: 'saint', f: 'p3', used: done },
      { o: 'rime', f: 'f2', used: done }, { o: 'rime', f: 'a2', used: done },
    ],
    hand: done ? ['strike', 'blight'] : ['strike', 'guard', 'blight', 'frostbite', 'shatter'],
    rerolls: done ? 0 : 2, draw: done ? 4 : 7, discard: done ? 6 : 3, done,
  };
}

const dmgOf = e => Math.max(1, e.dmg - e.chill);
const incoming = (sc, h) => sc.enemies.filter(e => e.target === h.id).reduce((s, e) => s + dmgOf(e), 0);

function chips(e) {
  const c = (cls, ic, n) => `<span class="hz-chip ${cls}">${icon(ic)}<b>${n}</b></span>`;
  const left = e.block ? c('blk', 'shield', e.block) : '';
  const right = [e.poison && c('psn', 'drop', e.poison), e.chill && c('frost', 'snow', e.chill)].filter(Boolean).join('');
  return `<div class="hz-chips l">${left}</div><div class="hz-chips r">${right}</div>`;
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

function heroHtml(sc, h) {
  const def = HERO_BY_ID[h.id];
  const max = def.maxHp;
  const hit = incoming(sc, h);
  const soaked = Math.min(h.block, hit);
  const lost = Math.min(h.hp, hit - soaked);
  return `<div class="unit hero ${hit ? 'targeted' : ''}" style="--hc:${def.color}">
    ${hit ? `<div class="hz-threat">${icon('claw')}<b>-${lost}</b>${h.block ? `<small>${icon('shield')}${soaked}</small>` : ''}</div>` : ''}
    <img class="sprite" src="${SPR[def.sprite]}" alt="">
    <div class="name">${def.name}</div>
    <div class="hpline"><div class="hpstack">
      <div class="blkbar ${h.block ? '' : 'empty'}">${h.block ? `<i style="width:${pct(h.block, max)}"></i>${soaked ? `<i class="lose" style="left:${pct(h.block - soaked, max)};width:${pct(soaked, max)}"></i>` : ''}` : ''}</div>
      <div class="hp"><i style="width:${pct(h.hp - lost, max)}"></i>${lost ? `<i class="lose" style="left:${pct(h.hp - lost, max)};width:${pct(lost, max)}"></i>` : ''}<span>${h.hp}/${max}</span></div>
    </div>${lost ? `<b class="hpminus">-${lost}</b>` : ''}</div>
    ${h.block ? `<div class="hblock">${icon('shield')}${h.block}</div>` : ''}
  </div>`;
}

function omenHtml(done) {
  const slot = (j, inner) => `${j ? '<i class="og-th"><i></i></i>' : ''}${inner}`;
  return `<div class="omen k-three ${done ? '' : 'near'}"><span class="og-stars"></span><span class="og-stars b"></span><span class="og-glow"></span><span class="og-gold"></span>
    <b>${L('OMEN', 'PRESAGIO')}</b>
    <span class="og-goal"><span class="og-slots" style="--ogs:34px;--ogg:10px;--ogz:6px">
      <span class="og on die t-def">${slot(0, faceHtml('d3'))}</span>
      <span class="og on die t-psn">${slot(1, faceHtml('p3'))}</span>
      <span class="og want">${slot(2, '3')}</span>
    </span><i class="og-tail"><i></i></i></span>
    <span class="og-arrow"></span>
    <span class="og-prize"><span class="golddie">×3</span></span></div>`;
}

const trayHtml = sc => ['warden', 'saint', 'rime'].map(o => `<div class="dpair" style="--hc:${HERO_BY_ID[o].color}">
    <div class="dpair-dice">${sc.dice.filter(d => d.o === o).map(d => `<div class="dslot"><span class="die t-${parseFace(d.f).t} ${d.used ? 'used' : ''}">${faceHtml(d.f)}</span></div>`).join('')}</div>
    <div class="dpair-who"><img src="${SPR[HERO_BY_ID[o].sprite]}" alt="">${HERO_BY_ID[o].name}</div></div>`).join('');

// ---------- screens ----------

function titleScreen() {
  return `<div class="screen title">
    <div class="ttl-top" data-zone="top"><h1>GODBONE</h1>
      <p class="ver">${L('prototype', 'prototipo')} 0.42 · ${L('working title', 'título provisional')}</p>
      <p class="tag">${L('The gods are dead. Their bones are dice.<br>Climb down into the body and roll.', 'Los dioses han muerto. Sus huesos son dados.<br>Desciende al cuerpo y tira.')}</p></div>
    <div class="ttl-menu" data-zone="menu">
      ${pb(L('Continue run', 'Continuar partida'))}
      ${sb(L('New run', 'Nueva partida'))}
      ${sb(`${L('Ossuary', 'Osario')} <span class="cnt">${icon('bone')}37</span>`)}
    </div>
    <div class="ttl-foot">
      <div class="langs"><button class="${LANG === 'es' ? 'on' : ''}">ES</button><button class="${LANG === 'en' ? 'on' : ''}">EN</button></div>
      <button class="gear">${icon('gear')}</button>
    </div>
  </div>`;
}

function pickScreen() {
  const picked = ['warden', 'saint', 'rime'];
  const h = HERO_BY_ID.rime;
  return `<div class="screen pick-screen">
    ${sb(`‹ ${L('Back', 'Volver')}`, 'small back')}
    <h2>${L('Choose 3 heroes', 'Elige 3 héroes')}</h2>
    <div class="party-slots">${picked.map(id => { const x = HERO_BY_ID[id]; return `<span class="pslot full" style="--hc:${x.color}"><img class="sprite" src="${SPR[x.sprite]}" alt="">${x.name}</span>`; }).join('')}</div>
    <div class="pick-row">${['warden', 'saint', 'rime', 'oracle'].map((id, k) => {
      const x = HERO_BY_ID[id];
      const on = k < 3;
      return `<button class="pick-face ${id === h.id ? 'focus' : ''} ${on ? 'on' : ''}" style="--hc:${x.color}">
        ${on ? `<span class="pick-mark">${k + 1}</span>` : ''}<img class="sprite" src="${SPR[x.sprite]}" alt=""><span class="pick-name">${x.name}</span></button>`;
    }).join('')}</div>
    <div class="hero-detail" style="--hc:${h.color}">
      <div class="pname">${h.name} <span class="stars">★☆☆</span> <small>${h.maxHp} ${L('HP', 'PV')}</small></div><div class="prole">${h.role}</div>
      <small>${L('Rolls 2 of these dice every turn', 'Tira 2 de estos dados cada turno')}</small>
      <div class="faces">${h.dice[0].map(miniFace).join('')}</div>
      <small>${L('Starting cards: your dice power them', 'Cartas iniciales: tus dados les dan fuerza')}</small>
      <div class="deck-grid">${h.deck.map(id => cardHtml(id)).join('')}</div>
    </div>
    <div class="pick-actions">
      ${sb(L(`Remove ${h.name}`, `Quitar a ${h.name}`))}
      ${pb(L('Descend', 'Descender'))}
    </div>
  </div>`;
}

function fightScreen() {
  const sc = fightScene(S.done);
  const msg = sc.done ? `<div class="hz-msg">${L('Nothing left to play. End your turn.', 'No queda nada que jugar. Termina tu turno.')}</div>` : '';
  return `
    <div class="hz-battle">
      <div class="row enemies">${sc.enemies.map(enemyHtml).join('')}</div>
      <div class="hz-msgslot">${msg}</div>
      <div class="row heroes">${sc.heroes.map(h => heroHtml(sc, h)).join('')}</div>
      <i class="hz-ground"></i>
    </div>
    <div class="hz-play">
      <div class="hand-wrap"><div class="hand">${sc.hand.map(id => cardHtml(id, sc.done ? 'dim' : '')).join('')}</div></div>
      <div class="hz-dock">
        <div class="partyline">${omenHtml(sc.done)}</div>
        <div class="tray">${trayHtml(sc)}</div>
        <div class="hz-bottom bt-dock">${rerollBtn(sc.rerolls)}${pb(L('End turn', 'Fin del turno'), `wide ${sc.done ? '' : 'calm'}`)}</div>
      </div>
      <div class="hz-pilecorner"><span class="pile">${sc.draw} | ${sc.discard}</span></div>
    </div>`;
}

function restScreen() {
  const party = [['warden', 31], ['saint', 22], ['rime', 18]];
  return `<div class="screen center">${icon('heart', 'huge')}<h2>${L('The marrow mends', 'La médula sana')}</h2>
    <div class="reward-party">${party.map(([id, hp]) => { const x = HERO_BY_ID[id]; return `<div class="pm" style="--hc:${x.color}"><img class="sprite" src="${SPR[x.sprite]}" alt=""><div class="hp"><i style="width:${pct(hp, x.maxHp)}"></i><span>${hp}/${x.maxHp}</span></div></div>`; }).join('')}</div>
    <p>${L('Every hero heals 35%. Fallen heroes rise.', 'Cada héroe se cura un 35%. Los caídos se levantan.')}</p>
    ${pb(L('Continue', 'Continuar'), 'bt-solo')}
  </div>`;
}

const row = (lbl, html) => `<div class="bt-row"><span class="bt-lbl">${lbl}</span><div class="bt-cell">${html}</div></div>`;

function setScreen() {
  const st = STYLES[S.s];
  return `<div class="screen bt-set">
    <h2>${st.name}</h2>
    <p class="bt-desc">${st.desc}</p>
    <p class="bt-desc calm">${st.calm}</p>
    ${row(L('Primary', 'Principal'), pb(L('Continue', 'Continuar')))}
    ${row(L('Pressed', 'Pulsado'), pb(L('Continue', 'Continuar'), 'press'))}
    ${row(L('Mid-turn', 'A medias'), pb(L('End turn', 'Fin del turno'), 'calm'))}
    ${row(L('Turn done', 'Sin jugadas'), pb(L('End turn', 'Fin del turno')))}
    ${row(L('Waiting', 'Esperando'), pb(L('Enemy turn', 'Turno enemigo'), '', 'disabled'))}
    ${row(L('Secondary', 'Secundario'), sb(L('New run', 'Nueva partida')))}
    ${row(L('With count', 'Con cuenta'), rerollBtn(2))}
    ${row(L('Small', 'Pequeño'), `${sb(L('Skip', 'Saltar'), 'small')} ${sb(`‹ ${L('Back', 'Volver')}`, 'small')}`)}
    ${row(L('Disabled', 'Inactivo'), `${rerollBtn(0)} ${sb(L('New doors', 'Otras puertas'), 'small', 'disabled')}`)}
  </div>`;
}

function allScreen() {
  return `<div class="screen bt-all">
    <p class="bt-desc">${L('Each style\'s End turn: mid-turn (left) and with nothing left (right). Tap a name to see its whole set.', 'El Fin del turno de cada estilo: a mitad de turno (izquierda) y sin nada que jugar (derecha). Toca un nombre para ver su juego completo.')}</p>
    ${STYLES.map((st, i) => `<div class="bt-one s-${st.id}">
      <button class="bt-oname" data-go="${i}">${i + 1} · ${st.name} ›</button>
      <div class="bt-pair">${pb(L('End turn', 'Fin del turno'), 'calm')}${pb(L('End turn', 'Fin del turno'))}</div>
    </div>`).join('')}
  </div>`;
}

const SCREEN_HTML = { title: titleScreen, pick: pickScreen, fight: fightScreen, rest: restScreen, set: setScreen, all: allScreen };

// ---------- page ----------

const top = document.getElementById('bt-top');
const app = document.getElementById('app');

function render() {
  const st = STYLES[S.s];
  const scr = SCREENS[S.sc].id;
  top.innerHTML = `
    <div class="hz-tabs">${STYLES.map((x, i) => `<button class="${i === S.s ? 'on' : ''}" data-s="${i}">${i + 1}</button>`).join('')}
      <button class="hz-name" data-note>${st.name} <i>?</i></button>
      ${scr === 'fight' ? `<button class="hz-flip ${S.done ? 's-after' : ''}" data-flip>${S.done ? L('Turn done', 'Sin jugadas') : L('Mid-turn', 'A medias')}</button>` : ''}
      <button class="hz-lang" data-lang>${LANG === 'es' ? 'EN' : 'ES'}</button></div>
    <div class="bt-screens">${SCREENS.map((x, i) => `<button class="${i === S.sc ? 'on' : ''}" data-sc="${i}">${x.name}</button>`).join('')}</div>`;
  app.className = `${scr === 'fight' ? 'hz v-dock' : ''} bt-${scr} ${scr === 'all' ? '' : `s-${st.id}`}`;
  const note = S.note && scr !== 'set' && scr !== 'all' ? `<p class="hz-note"><b>${st.name}.</b> ${st.desc} ${st.calm}</p>` : '';
  app.innerHTML = SCREEN_HTML[scr]() + note;
  requestAnimationFrame(() => {
    if (scr === 'title') mountBackdrop('title', 'title');
    else if (scr === 'fight') mountBackdrop('ribcage', 'fight');
    else unmountBackdrop();
  });
}

top.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.hasAttribute('data-lang')) { localStorage.setItem('bt-lang', LANG === 'es' ? 'en' : 'es'); location.reload(); return; }
  if (b.dataset.s != null) { S.s = +b.dataset.s; localStorage.setItem('bt-s', S.s); }
  if (b.dataset.sc != null) { S.sc = +b.dataset.sc; localStorage.setItem('bt-sc', S.sc); }
  if (b.hasAttribute('data-flip')) { S.done = !S.done; localStorage.setItem('bt-done', S.done ? '1' : '0'); }
  S.note = b.dataset.s != null || (b.hasAttribute('data-note') && !S.note);
  render();
});
app.addEventListener('click', e => {
  if (e.target.closest('.hz-note')) { S.note = false; render(); return; }
  const go = e.target.closest('[data-go]');
  if (go) { S.s = +go.dataset.go; S.sc = SCREENS.findIndex(x => x.id === 'set'); S.note = false; localStorage.setItem('bt-s', S.s); localStorage.setItem('bt-sc', S.sc); render(); }
});
addEventListener('resize', render);

render();
