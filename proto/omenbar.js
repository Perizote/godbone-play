// Throwaway prototype: five themed looks for the omen bar, shown in a mock of the fight's middle band at real size.
// Not part of the game.
import { SPR, ICON } from '../src/sprites.js';
import { HEROES, SYMBOLS, parseFace } from '../src/data.js';

const app = document.getElementById('app');
const icon = name => (name ? `<img class="icon" src="${ICON[name]}" alt="">` : '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const party = ['warden', 'saint', 'oracle'].map(id => HEROES.find(h => h.id === id));

const VARIANTS = [
  { id: 'reli', name: 'Relicario', note: 'Repisa de altar: huecos tallados y el premio en su pedestal.' },
  { id: 'void', name: 'Vacío dorado', note: 'Franja del vacío estrellado con marco dorado, como las cartas.' },
  { id: 'lint', name: 'Dintel de hueso', note: 'Hueso tallado: el icor dorado corre por el canal al llenarse.' },
  { id: 'star', name: 'Constelación', note: 'Cada hueco es una estrella; se unen con hilos de oro.' },
  { id: 'ribs', name: 'Costillar', note: 'Costillas que respiran; el premio late donde se abren.' },
];

const KINDS = {
  three: { name: 'Tres 2', hint: 'Saca tres 2 → uno de tus dados ×3', prize: 'gold', need: 3, test: f => f.v === 2, want: () => '2' },
  sym: { name: 'Tres escudos', hint: 'Saca tres escudos → uno de tus dados ×3', prize: 'gold', need: 3, test: f => f.t === 'def', want: () => icon('shield'), wantT: 'def' },
  run: { name: 'Escalera', hint: 'Saca 1, 2, 3 y 4 → roba 2 cartas', prize: 'cards' },
  total: { name: 'Suma 15', hint: 'Suma 15 o más → todos bloquean 4', prize: 'shields', total: 15 },
};

const STATES = { empty: 'Vacío', partial: 'Parcial', near: 'A uno', met: 'Cumplido' };

// Dice are Warden, Warden, Saint, Saint, Oracle, Oracle. `to` is what the next roll changes, die by die.
const SCEN = {
  three: {
    empty: { from: ['a3', 'd3', 'p1', 'p3', 'm1', 'm3'] },
    partial: { from: ['a3', 'd3', 'p1', 'p3', 'm1', 'm3'], to: [[2, 'p2']] },
    near: { from: ['a2', 'd3', 'p2', 'p3', 'm1', 'm3'] },
    met: { from: ['a2', 'd3', 'p2', 'p3', 'm1', 'm3'], to: [[4, 'm2']] },
  },
  sym: {
    empty: { from: ['a3', 'a2', 'p1', 'p3', 'm1', 'm3'] },
    partial: { from: ['a3', 'a2', 'p1', 'p3', 'm1', 'm3'], to: [[1, 'd3']] },
    near: { from: ['a3', 'd3', 'p1', 'd2', 'm1', 'm3'] },
    met: { from: ['a3', 'd3', 'p1', 'd2', 'm1', 'm3'], to: [[4, 'd1']] },
  },
  run: {
    empty: { from: ['-', 'a5', '-', '-', '-', 'm5'] },
    partial: { from: ['a2', '-', '-', '-', '-', 'm5'], to: [[3, 'p3']] },
    near: { from: ['a2', '-', '-', 'p3', 'm1', 'm5'] },
    met: { from: ['a2', '-', '-', 'p3', 'm1', 'm5'], to: [[1, 'a4']] },
  },
  total: {
    empty: { from: ['-', '-', '-', '-', '-', '-'] },
    partial: { from: ['a2', '-', 'p1', '-', '-', 'm1'], to: [[1, 'd3'], [3, 'd2']] },
    near: { from: ['a3', 'd3', 'p1', 'd2', 'm3', 'm1'] },
    met: { from: ['a3', 'd3', 'p1', 'd2', 'm3', 'm1'], to: [[2, 'p3']] },
  },
};

const HAND = [['Golpe', 'atk', 'Daño X'], ['Guardia', 'def', 'Bloquea X'], ['Plaga', 'psn', 'Veneno X'], ['Rayo', 'arc', 'Daño 2X'],
  ['Sanar', 'psn', 'Cura X'], ['Tajo', 'atk', 'Daño X+2'], ['Escudo', 'def', 'Bloquea 2X']];
const HAND_OWNER = { atk: 0, def: 0, psn: 1, arc: 2 };

const S = { v: 0, kind: 'three', state: 'near', tok: 0, faces: [], hide: new Set(), sumHide: new Set(), pour: -1, done: false, burstAt: 0,
  bless: false, spent: false, gold: -1, hand: 3, arrive: 0, blk: [0, 0, 0], blkArrive: false, fill: null, lit: new Set() };

const faceInner = (f, m = 1) => (f.t === 'blank' ? '' : `<span class="sym">${icon(SYMBOLS[f.t].icon)}</span><span class="dv">${f.v * m}</span>`);
const faces = () => S.faces.map(parseFace);

function slotList() {
  const k = KINDS[S.kind];
  const fs = faces();
  if (S.kind === 'run') return [1, 2, 3, 4].map(v => ({ want: v, die: fs.findIndex(f => f.t !== 'blank' && f.v === v) }));
  const m = fs.map((f, i) => (f.t !== 'blank' && k.test(f) ? i : -1)).filter(i => i >= 0);
  return Array.from({ length: k.need }, (_, j) => ({ want: k.want(), wantT: k.wantT, die: m[j] ?? -1 }));
}

const sumShown = () => faces().reduce((a, f, i) => a + (S.sumHide.has(i) ? 0 : f.v), 0);
const isMet = () => (S.kind === 'total' ? sumShown() >= KINDS.total.total : slotList().every(s => s.die >= 0));

function fillFrac() {
  if (S.done) return 1;
  if (S.kind === 'total') return Math.min(1, sumShown() / KINDS.total.total);
  const sl = slotList();
  return sl.filter((s, j) => s.die >= 0 && !S.hide.has(j)).length / sl.length;
}

function isNear() {
  if (S.done) return false;
  if (S.kind === 'total') { const left = KINDS.total.total - sumShown(); return left > 0 && left <= 3; }
  return slotList().filter((s, j) => s.die < 0 || S.hide.has(j)).length === 1;
}

// ---------- the bar ----------

function goalHtml() {
  if (S.kind === 'total') {
    const tot = KINDS.total.total;
    let left = tot;
    const segs = S.done ? '<i style="width:100%"></i>' : faces().map((f, i) => {
      if (S.sumHide.has(i)) return '';
      const w = Math.min(f.v, left);
      left -= w;
      return w > 0 ? `<i class="${S.pour === i ? 'pour' : ''}" style="width:${(w / tot) * 100}%"></i>` : '';
    }).join('');
    return `<div class="ob-meter"><div class="ob-mtop"><small>suma de dados</small><b>${S.done ? Math.max(tot, sumShown()) : sumShown()}/${tot}</b></div>
      <div class="ob-track"><span class="ob-fill">${segs}</span><span class="ob-surf"></span></div></div>`;
  }
  const fs = faces();
  const sl = slotList();
  const dy = j => (S.v === 3 ? (j % 2 ? -6 : 6) : 0);
  return sl.map((s, j) => {
    const f = s.die >= 0 && !S.hide.has(j) ? fs[s.die] : null;
    return f ? `<span class="ob-slot on die t-${f.t}" data-s="${j}" style="--dy:${dy(j)}px">${faceInner(f)}</span>`
      : `<span class="ob-slot want ${s.wantT ? `t-${s.wantT}` : ''}" data-s="${j}" style="--dy:${dy(j)}px">${s.want}</span>`;
  }).join('');
}

function prizeHtml() {
  const p = KINDS[S.kind].prize;
  const wait = S.bless ? 'wait' : '';
  const spent = S.spent ? 'spent' : '';
  if (p === 'gold') return `<div class="ob-prize gold ${wait} ${spent}"><span class="golddie ${spent}">×3</span></div>`;
  if (p === 'cards') return `<div class="ob-prize cards ${spent}"><span class="ob-cards"><i></i><i></i></span><span class="ob-ptxt">+2<br>cartas</span></div>`;
  return `<div class="ob-prize shields ${spent}"><span class="ob-shield">${icon('shield')}</span><span class="ob-ptxt">todos<br>bloquean 4</span></div>`;
}

const DECO = {
  reli: () => '<span class="ob-ledge"></span><span class="ob-niche"></span>',
  void: () => '<span class="ob-stars"></span><span class="ob-stars b"></span><span class="ob-orn"><i></i><i></i><i></i><i></i></span>',
  lint: () => '<span class="ob-chan"><i></i></span>',
  star: () => '<span class="ob-stars"></span><span class="ob-stars b"></span><span class="ob-links"></span>',
  ribs: () => '<span class="ob-spine"></span><span class="ob-ribs"><i class="r1"></i><i class="r2"></i><i class="r3"></i><i class="r4"></i></span><span class="ob-heart"></span>',
};

function barHtml() {
  const v = VARIANTS[S.v];
  const burst = S.done && Date.now() - S.burstAt < 500;
  const sparks = Array.from({ length: 10 }, (_, k) => `<i style="--a:${k * 36 + 8}deg"></i>`).join('');
  return `<div class="ob v-${v.id} k-${S.kind} ${S.done ? 'done' : ''} ${isNear() ? 'near' : ''} ${burst ? 'burst' : ''}" style="--fill:${S.fill ?? fillFrac()}">
    <span class="ob-glow"></span><span class="ob-gold"></span>${DECO[v.id]()}
    <b class="ob-label">PRESAGIO</b>
    <div class="ob-goal">${goalHtml()}${burst ? `<span class="ob-burst"><span class="ring"></span>${sparks}</span>` : ''}</div>
    <span class="ob-sep">${S.done ? '<span class="ob-check">✓</span>' : ''}</span>
    ${prizeHtml()}
    ${burst ? '<span class="ob-flash"></span>' : ''}
  </div>`;
}

// ---------- the mock fight around it ----------

function heroHtml(h, n) {
  const hp = [26, 19, 15][n];
  const blk = S.blk[n];
  return `<div class="mk-hero" id="mk-h${n}" style="--hc:${h.color}">
    <img class="mk-spr" src="${SPR[h.sprite]}" alt="">
    <div class="mk-name">${h.name}</div>
    <div class="hp"><i style="width:${(100 * hp) / h.maxHp}%"></i><span>${hp}/${h.maxHp}</span></div>
    <div class="blkbar ${blk ? (S.blkArrive ? 'arrive' : '') : 'empty'}"><i style="width:${(blk / 12) * 100}%"></i></div>
  </div>`;
}

function dieHtml(f, i) {
  const gold = S.gold === i;
  const cls = ['die', `t-${f.t}`, gold && 'gold', S.bless && f.t !== 'blank' && 'blessable'].filter(Boolean).join(' ');
  return `<div class="dslot"><button class="${cls}" data-die="${i}">${faceInner(f, gold ? 3 : 1)}</button></div>`;
}

function trayHtml() {
  const fs = faces();
  return party.map((h, n) => `<div class="dpair" style="--hc:${h.color}"><div class="dpair-dice">${dieHtml(fs[n * 2], n * 2)}${dieHtml(fs[n * 2 + 1], n * 2 + 1)}</div>
    <div class="dpair-who"><img src="${SPR[h.sprite]}" alt="">${h.name}</div></div>`).join('');
}

function cardHtml([name, t, text], k) {
  const h = party[HAND_OWNER[t]];
  const arrive = k >= S.hand - S.arrive ? 'arrive' : '';
  return `<div class="card rar-c ${arrive}" style="--hc:${h.color}"><i class="stars"></i><div class="cn">${name}</div>
    <div class="slots n1"><span class="slot t-${t}">${icon(SYMBOLS[t].icon)}</span></div>
    <div class="ct"><span>${text.replace(/(\d*X(?:\+\d+)?)/, '<b class="n">$1</b>')}</span></div>
    <div class="co"><span style="--oc:${h.color}"><i class="orb"></i>${h.name}</span></div></div>`;
}

function msg() {
  const k = KINDS[S.kind];
  if (!S.done) return k.hint;
  if (k.prize === 'gold') return S.bless ? 'Toca un dado: se vuelve dorado ×3' : '¡Bendecido! Ese dado vale ×3';
  return k.prize === 'cards' ? '¡Presagio! Robas 2 cartas' : '¡Presagio! Todos bloquean 4';
}

function render() {
  const v = VARIANTS[S.v];
  app.innerHTML = `<div class="pb">
    <div class="pb-tabs">${VARIANTS.map((x, i) => `<button data-v="${i}" class="${i === S.v ? 'on' : ''}">${i + 1}. ${x.name}</button>`).join('')}</div>
    <div class="pb-note">${v.note}</div>
    <div class="pb-seg">${Object.entries(KINDS).map(([id, k]) => `<button data-k="${id}" class="${id === S.kind ? 'on' : ''}">${k.name}</button>`).join('')}</div>
    <div class="pb-seg">${Object.entries(STATES).map(([id, n]) => `<button data-s="${id}" class="${id === S.state ? 'on' : ''}">${n}</button>`).join('')}<button data-replay class="rp">↻</button></div>
    <div class="mk">
      <div class="mk-field">
        <div class="mk-foe"><div class="intent">${icon('sword')}7</div><img src="${SPR.priest}" alt=""><div class="hp"><i style="width:70%"></i><span>28/40</span></div></div>
        <div class="mk-heroes">${party.map(heroHtml).join('')}</div>
      </div>
      <div class="mk-band">${barHtml()}</div>
      <div class="msg">${msg()}</div>
      <div class="tray">${trayHtml()}</div>
      <div class="hand-wrap"><div class="hand">${HAND.slice(0, S.hand).map(cardHtml).join('')}</div></div>
    </div>
  </div>`;
  const bar = app.querySelector('.ob');
  const fill = fillFrac();
  if (S.fill != null && S.fill !== fill) { bar.getBoundingClientRect(); requestAnimationFrame(() => bar.style.setProperty('--fill', fill)); }
  S.fill = fill;
  if (v.id === 'star') layoutLinks(bar);
  app.querySelector('.pb-tabs button.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// Constellation: a gold thread joins each pair of neighbouring filled stars, and the last star to the prize when met.
function layoutLinks(bar) {
  const layer = bar.querySelector('.ob-links');
  if (S.kind === 'total') return;
  const base = bar.getBoundingClientRect();
  const pts = [...bar.querySelectorAll('.ob-slot')].map(el => ({ el, r: el.getBoundingClientRect() }));
  const pz = bar.querySelector('.ob-prize .golddie, .ob-prize .ob-cards, .ob-prize .ob-shield')?.getBoundingClientRect();
  const c = r => ({ x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top });
  const pairs = pts.slice(0, -1).map((p, k) => [p.r, pts[k + 1].r, p.el.classList.contains('on') && pts[k + 1].el.classList.contains('on')]);
  if (pz) pairs.push([pts.at(-1).r, pz, S.done]);
  const lit = new Set();
  layer.innerHTML = pairs.map(([a, b, on], k) => {
    const p = c(a), q = c(b);
    const len = Math.hypot(q.x - p.x, q.y - p.y), ang = Math.atan2(q.y - p.y, q.x - p.x);
    if (on) lit.add(k);
    const fresh = on && !S.lit.has(k);
    return `<span class="ob-link ${on ? 'on' : ''} ${fresh ? 'new' : ''} ${k === pairs.length - 1 && pz ? 'to-prize' : ''}" style="left:${p.x}px;top:${p.y}px;width:${len}px;transform:rotate(${ang}rad)"><i></i></span>`;
  }).join('');
  S.lit = lit;
}

// ---------- motion ----------

async function toss(i) {
  const el = app.querySelector(`[data-die="${i}"]`)?.parentElement;
  await el?.animate([{ transform: 'translateY(-34px) rotate(-14deg) scale(1.1)', opacity: 0 }, { opacity: 1, offset: 0.25 },
    { transform: 'translateY(2px) scale(1.04, .94)', offset: 0.75 }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.4,0,.6,1)' }).finished;
}

async function fly(fromEl, to, html, cls, dur = 360, endScale = 1) {
  const from = fromEl.getBoundingClientRect();
  const g = document.createElement('div');
  g.className = cls;
  g.innerHTML = html;
  Object.assign(g.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.append(g);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
  await g.animate([{ transform: 'none', opacity: 0.85 },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 30}px) scale(1.1)`, opacity: 0.6, offset: 0.5 },
    { transform: `translate(${dx}px, ${dy}px) scale(${endScale})`, opacity: 0.35 }], { duration: dur, easing: 'cubic-bezier(.3,.7,.3,1)' }).finished;
  g.remove();
}

async function ghostTo(i, j, tok) {
  const src = app.querySelector(`[data-die="${i}"]`);
  const slot = app.querySelector(`.ob-slot[data-s="${j}"]`);
  if (src && slot) {
    const to = slot.getBoundingClientRect();
    await fly(src, to, faceInner(faces()[i]), `die t-${faces()[i].t} ghost`, 380, to.width / src.getBoundingClientRect().width);
  }
  if (tok !== S.tok) return;
  S.hide.delete(j);
  render();
  app.querySelector(`.ob-slot[data-s="${j}"]`)?.classList.add('pop');
}

async function pourGhost(i) {
  const src = app.querySelector(`[data-die="${i}"]`);
  const track = app.querySelector('.ob-track')?.getBoundingClientRect();
  if (!src || !track) return;
  const x = track.left + Math.min(track.width - 8, track.width * (sumShown() / KINDS.total.total));
  await fly(src, { left: x - 4, top: track.top, width: 8, height: track.height }, faceInner(faces()[i]), `die t-${faces()[i].t} ghost`, 320, 0.3);
}

// The prize leaves the bar and lands where it acts.
function prizeFlight(targets, html) {
  const from = app.querySelector('.ob-prize')?.getBoundingClientRect();
  if (!from) return Promise.resolve();
  return Promise.all(targets.map((el, k) => {
    const to = el.getBoundingClientRect();
    const g = document.createElement('div');
    g.className = 'prize-flight';
    g.innerHTML = html;
    Object.assign(g.style, { left: `${from.left + from.width / 2}px`, top: `${from.top + from.height / 2}px` });
    document.body.append(g);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
    return g.animate([{ transform: 'translate(-50%, -50%) scale(.6)' }, { transform: `translate(calc(${dx * 0.5}px - 50%), calc(${dy * 0.5 - 40}px - 50%)) scale(1.1)`, offset: 0.5 },
      { transform: `translate(calc(${dx}px - 50%), calc(${dy}px - 50%)) scale(.9)` }], { duration: 520, delay: k * 90, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'backwards' })
      .finished.then(() => g.remove());
  }));
}

async function complete(tok) {
  S.done = true;
  S.burstAt = Date.now();
  const p = KINDS[S.kind].prize;
  if (p === 'gold') S.bless = true;
  render();
  navigator.vibrate?.(30);
  if (p === 'gold') return;
  await sleep(500);
  if (tok !== S.tok) return;
  if (p === 'cards') {
    S.spent = true;
    render();
    const last = app.querySelector('.hand .card:last-child');
    await prizeFlight([last, last], '<div class="card back"></div>');
    if (tok !== S.tok) return;
    S.hand = 5;
    S.arrive = 2;
  } else {
    S.spent = true;
    render();
    await prizeFlight([0, 1, 2].map(n => app.querySelector(`#mk-h${n} .blkbar`)), `<span class="prize-shield">${icon('shield')}</span>`);
    if (tok !== S.tok) return;
    S.blk = [4, 4, 4];
    S.blkArrive = true;
  }
  render();
}

async function blessDie(i) {
  if (!S.bless || faces()[i].t === 'blank') return;
  const tok = S.tok;
  S.bless = false;
  const gd = app.querySelector('.ob-prize .golddie');
  const die = app.querySelector(`[data-die="${i}"]`);
  S.spent = true;
  render();
  if (gd && die) await fly(app.querySelector('.ob-prize .golddie'), die.getBoundingClientRect(), '×3', 'golddie flying', 420, 1.6);
  if (tok !== S.tok) return;
  S.gold = i;
  render();
  app.querySelector(`[data-die="${i}"]`)?.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
}

async function play() {
  const tok = ++S.tok;
  const sc = SCEN[S.kind][S.state];
  Object.assign(S, { faces: sc.from.slice(), hide: new Set(), sumHide: new Set(), pour: -1, done: false, burstAt: 0, bless: false, spent: false,
    gold: -1, hand: 3, arrive: 0, blk: [0, 0, 0], blkArrive: false, fill: null, lit: new Set() });
  render();
  if (!sc.to) return;
  await sleep(650);
  if (tok !== S.tok) return;
  if (S.kind === 'total') {
    sc.to.forEach(([i, f]) => { S.faces[i] = f; S.sumHide.add(i); });
    render();
    await Promise.all(sc.to.map(([i]) => toss(i)));
    for (const [i] of sc.to) {
      if (tok !== S.tok) return;
      await pourGhost(i);
      S.sumHide.delete(i);
      S.pour = i;
      render();
      S.pour = -1;
      await sleep(140);
    }
  } else {
    const before = slotList().map(s => s.die >= 0);
    sc.to.forEach(([i, f]) => { S.faces[i] = f; });
    const fresh = slotList().map((s, j) => (s.die >= 0 && !before[j] ? j : -1)).filter(j => j >= 0);
    fresh.forEach(j => S.hide.add(j));
    render();
    await Promise.all(sc.to.map(([i]) => toss(i)));
    if (tok !== S.tok) return;
    const sl = slotList();
    await Promise.all(fresh.map((j, n) => sleep(n * 70).then(() => ghostTo(sl[j].die, j, tok))));
  }
  if (tok !== S.tok) return;
  if (isMet()) { await sleep(120); if (tok === S.tok) await complete(tok); }
}

app.addEventListener('click', e => {
  const b = e.target.closest('button, .die');
  if (!b) return;
  if (b.dataset.v != null) { S.v = +b.dataset.v; play(); }
  else if (b.dataset.k) { S.kind = b.dataset.k; play(); }
  else if (b.dataset.s) { S.state = b.dataset.s; play(); }
  else if (b.hasAttribute('data-replay')) play();
  else if (b.dataset.die != null) blessDie(+b.dataset.die);
});

play();
