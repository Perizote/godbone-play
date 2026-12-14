import { SPR, ICON, RING } from './sprites.js';
import {
  HEROES, HERO_BY_ID, BRITTLE, ORACLE_MANA, GUT_HEAL, DROPS, START_DUOS, RARITY, CARDS, EVOLVE, ENEMIES, ENCOUNTERS, TRICKS, THIEF_FREE, OFFER_NEED, EVENTS, SYMBOLS, KEYWORDS, REGIONS, PRIZES, UNLOCKS,
  MASTERY, MAIN_SYMBOL, parseFace, faceString,
} from './data.js';
import { localize, MOVES } from './es.js';

const VERSION = 'v4.93';
// ?scene=<name> opens a staged moment for a prototype page: its own storage, nothing uploaded, the real save untouched.
const SCENE = globalThis.location?.search.match(/scene=(\w+)/)?.[1] ?? null;
const SAVE_KEY = SCENE ? 'godbone.scene.run' : 'godbone.run.v3b';
const PROFILE_KEY = SCENE ? 'godbone.scene.profile' : 'godbone.profile.v1';
const ROOMS_PER_REGION = 3;
const REGIONS_PER_RUN = 2;

const app = document.getElementById('app');
const fxLayer = document.getElementById('fx');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rnd = k => Math.floor(Math.random() * k);
const pick = a => a[rnd(a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const alive = u => u.hp > 0;

let S = null;
let uid = 1;
let info = null;
let evolvePick = null;
let rewardSel = null;
const F = () => S.fight;
const heroDef = h => HERO_BY_ID[h.id];
const heroById = id => S.heroes.find(h => h.id === id);
const maxHp = h => heroDef(h).maxHp + (S.hpBonus || 0);
const enemyDef = e => ENEMIES[e.id];
const intentOf = e => enemyDef(e).intents[e.intent];
const region = () => (S.route.heart ? null : S.route.regions[S.route.ri]);

// Pixel-art backdrops: a landscape behind the title, and the region's art behind its door screen and its fights.
// Loaded apart, so a failed load (or the headless sim, which has no canvas) just leaves the plain background.
let backdrops = null;
import('./backdrops.js').then(m => { backdrops = m; if (S) syncBackdrop(); }).catch(() => {});
function syncBackdrop() {
  if (!backdrops) return;
  const area = S.phase === 'title' ? 'title' : S.phase === 'region' ? 'fork' : S.route?.heart ? 'heart' : S.route?.ri >= 0 ? region() : null;
  const mode = { title: 'title', path: 'doors', fight: 'fight', region: 'pick' }[S.phase];
  if (area && mode) backdrops.mountBackdrop(area, mode);
  else backdrops.unmountBackdrop();
}

// ---------- profile: what carries over between runs ----------

function loadProfile() {
  const base = { marrow: 0, unlocked: [], mastery: {}, runs: [], logs: [] };
  try { return { ...base, ...JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}') }; } catch { return base; }
}
let P = loadProfile();
// Relics were removed in v4.16: give back the marrow paid to unlock them.
const RELIC_UNLOCK_COST = { 'r:loaded': 5, 'r:twinbone': 5, 'r:lodestone': 6, 'r:lens': 6 };
if (P.unlocked.some(id => RELIC_UNLOCK_COST[id])) {
  P.marrow += P.unlocked.reduce((a, id) => a + (RELIC_UNLOCK_COST[id] || 0), 0);
  P.unlocked = P.unlocked.filter(id => !RELIC_UNLOCK_COST[id]);
  saveProfile();
}
// Thick Bones II was removed in v4.86: give back its marrow.
if (P.unlocked.includes('hp2')) {
  P.marrow += 16;
  P.unlocked = P.unlocked.filter(id => id !== 'hp2');
  saveProfile();
}
if (!P.player) { P.player = { id: Math.random().toString(36).slice(2, 10), name: '' }; saveProfile(); }
if (!P.guide) { P.guide = P.runs.length ? { off: true } : {}; saveProfile(); }

// ---------- language: the phone's language until the player picks one ----------

const LANG = (SCENE && new URLSearchParams(location.search).get('lang')) || P.lang || (navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en');
const L = (en, es) => (LANG === 'es' ? es : en);
const REGION_EN = Object.fromEntries(Object.entries(REGIONS).map(([id, R]) => [id, R.name]));
if (LANG === 'es') localize();
document.documentElement.lang = LANG;
const move = label => L(label, MOVES[label] ?? label);
function saveProfile() {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(P)); } catch { P.logs = P.logs.slice(0, 3); }
}
const unlocked = id => P.unlocked.includes(id);
const masteryLevel = id => MASTERY.filter(n => (P.mastery[id] || 0) >= n).length;
const heroAvailable = h => !h.unlock || unlocked(h.unlock);

// ---------- run log ----------

let flushTimer = null;

// Where the run stands, so every event can be read on its own.
function where() {
  const fight = S.phase === 'fight' && S.fight;
  return {
    phase: S.phase, region: S.route?.heart ? 'heart' : region() ?? null, room: S.route?.step ?? null,
    ...(fight && { fight: fight.kind, turn: fight.turn }),
  };
}

// Events before a run exists (the hero pick, the guide's first steps) wait here and join the run's log when it starts.
const preRun = [];

function log(e, data = {}) {
  if (!S?.log) {
    if (S && preRun.length < 100) preRun.push({ at: Date.now(), e, phase: S.phase, ...data });
    return;
  }
  if (e === 'play') playCount++;
  if (e === 'roll') rollCount++;
  S.log.push({ t: (Date.now() - S.started) / 1000, e, ...where(), ...data });
  // One tap can log several events (a card play, its damage, a kill); they leave together right after it.
  flushTimer ??= setTimeout(upload, 0);
}

const recordOf = s => ({ id: s.id, version: s.version, player: s.player, started: new Date(s.started).toISOString(), heroes: s.heroes.map(h => h.id), log: s.log });
const runRecord = () => recordOf(S);

// The server replaces everything it holds for the run from event `from` on, so sending a batch twice is harmless.
// keepalive lets a send finish after the app is closed, but browsers refuse a keepalive body over 64 KB outright,
// so a backlog that big would fail on every retry and block everything after it: big bodies go without it.
const MAX_BATCH = 60;
const KEEPALIVE_MAX = 60000;
const LOG_URL = globalThis.location?.hostname.endsWith('github.io') ? 'https://godbone.godbone.workers.dev/api/log' : 'api/log';
const postEvents = (s, from, events) => {
  if (SCENE) return Promise.resolve(true);
  const { log: _, ...meta } = recordOf(s);
  const body = JSON.stringify({ ...meta, from, events });
  return fetch(LOG_URL, {
    method: 'POST', keepalive: body.length < KEEPALIVE_MAX, headers: { 'Content-Type': LOG_URL === 'api/log' ? 'application/json' : 'text/plain' },
    body,
  }).then(r => r.ok, () => false);
};

const sending = new Set();
async function flush(s) {
  if (!s?.log || sending.has(s.id)) return;
  sending.add(s.id);
  try {
    while ((s.sent || 0) < s.log.length) {
      const from = s.sent || 0;
      const batch = s.log.slice(from, from + MAX_BATCH);
      if (!(await postEvents(s, from, batch))) break;
      s.sent = from + batch.length;
    }
  } finally { sending.delete(s.id); }
}

function upload() {
  clearTimeout(flushTimer);
  flushTimer = null;
  flush(S).then(syncFinished);
}

// Sends fail silently while offline; events wait on the phone (in the save, and in P.logs for finished runs)
// and go out with the next send that works, at start, or when the phone comes back online.
function resendLogs() {
  const s = loadSave()?.S;
  if (s?.log && s.id !== S?.id) flush(s);
  syncFinished();
}
addEventListener('online', upload);

async function syncFinished() {
  for (const rec of P.logs.filter(r => !r.synced)) {
    if (rec.id === S?.id && S.sent === S.log.length) { rec.synced = true; saveProfile(); continue; }
    const run = { ...rec, started: Date.parse(rec.started), heroes: rec.heroes.map(id => ({ id })), sent: 0 };
    await flush(run);
    if (run.sent === rec.log.length) { rec.synced = true; saveProfile(); }
  }
}

const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

let loadMs = null;

function device() {
  return {
    ua: navigator.userAgent, lang: navigator.language, touch: navigator.maxTouchPoints,
    screen: [screen.width, screen.height], viewport: [innerWidth, innerHeight], dpr: devicePixelRatio,
    standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, loadMs,
  };
}

// Active time leaves out the minutes the app spends in the background or closed.
function activeMs() {
  return (S.activeMs || 0) + (S.activeSince ? Date.now() - S.activeSince : 0);
}
function pauseClock() {
  if (!S?.log || !S.activeSince) return;
  S.activeMs = activeMs();
  S.activeSince = null;
  log('hidden', { active: Math.round(S.activeMs / 1000) });
  save();
  upload();
}
function resumeClock(how) {
  if (!S?.log || S.activeSince) return;
  S.activeSince = Date.now();
  log(how, { active: Math.round((S.activeMs || 0) / 1000) });
}
document.addEventListener('visibilitychange', () => (document.hidden ? pauseClock() : resumeClock('visible')));
addEventListener('pagehide', pauseClock);

// A thrown error must never leave the busy lock on: that freezes every button.
function recover() {
  if (!S) return;
  S.busy = false;
  if (S.phase === 'fight' && S.fight && S.fight.sub !== 'play') S.fight.sub = 'play';
  S.note = L('Something broke. It was logged.', 'Algo se ha roto. Ha quedado registrado.');
  upload();
  save();
  try { render(); } catch { /* keep the error handler alive */ }
}
window.addEventListener('error', e => { log('error', { msg: e.message, at: `${e.filename}:${e.lineno}`, stack: String(e.error?.stack || '') }); recover(); });
window.addEventListener('unhandledrejection', e => { log('error', { msg: String(e.reason?.stack || e.reason) }); recover(); });

// ---------- save ----------

function save() {
  if (!S || S.busy || !S.log || S.phase === 'end') return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ S, uid })); } catch { /* storage unavailable */ }
}
// Runs saved before v4.16 can hold relic doors and relic fights; they become card prizes.
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY)?.replaceAll('"shatterpoint"', '"permafrost"'));
    s?.S.route.doors.forEach(d => { if (d.prize === 'relic') Object.assign(d, { prize: 'card', kind: 'normal' }); });
    if (s?.S.fight?.dealAt > Date.now()) s.S.fight.dealAt = 0;
    if (s?.S.fight?.prize === 'relic') Object.assign(s.S.fight, { prize: 'card', kind: 'normal' });
    if (s && ['forget', 'carve'].includes(s.S.phase)) s.S.phase = 'evolve';
    return s;
  } catch { return null; }
}
function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* storage unavailable */ }
}

// ---------- run setup and route ----------

function startingDice(id) {
  const def = HERO_BY_ID[id];
  const dice = def.dice.map(d => d.slice());
  if (masteryLevel(id) >= 3) { const j = dice[0].indexOf('-'); if (j >= 0) dice[0][j] = def.boons[0]; }
  return dice;
}

function newRun(heroIds) {
  const hpBonus = unlocked('hp1') ? 3 : 0;
  S = {
    id: `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${Math.random().toString(36).slice(2, 6)}`,
    version: VERSION, player: { ...P.player, ...(P.tester && { tester: true }) }, started: Date.now(), activeMs: 0, activeSince: Date.now(), phase: 'region', busy: false, note: '', hpBonus,
    heroes: heroIds.map(id => ({ id, hp: HERO_BY_ID[id].maxHp + hpBonus, block: 0, dice: startingDice(id) })),
    deck: [...heroIds.flatMap(id => HERO_BY_ID[id].deck), ...START_DUOS.filter(id => CARDS[id].duo.every(h => heroIds.includes(h)))].map(id => ({ uid: uid++, id })),
    fight: null, reward: null, event: null, engrave: null, seenEvents: [], marrow: 0, log: [],
    route: { regions: [], ri: -1, step: 0, heart: false, doors: [], torches: 2 + (unlocked('torch') ? 1 : 0) },
    offer: regionOffer([]),
  };
  log('run_start', { heroes: heroIds, mastery: heroIds.map(masteryLevel), unlocked: P.unlocked.slice(), lang: LANG, device: device() });
  preRun.splice(0).forEach(({ at, ...ev }) => S.log.push({ t: (at - S.started) / 1000, ...ev }));
}

function regionOffer(visited) {
  return shuffle(Object.keys(REGIONS).filter(r => !visited.includes(r))).slice(0, 2);
}

function chooseRegion(id) {
  if (S.phase !== 'region' || !S.offer.includes(id)) return;
  log('region', { chosen: id, offered: S.offer });
  S.route.regions.push(id);
  S.route.ri++;
  S.route.step = 0;
  S.offer = null;
  enterPath();
}

// Without this, a heal door showed up in about 4 rooms out of 5 and healing every room beat every other choice.
const HEAL_DOOR_CHANCE = 0.65;
const fixedDoors = () => S.route.heart || S.route.step >= ROOMS_PER_REGION;
// A new player's first fight runs to a script: one simple enemy, and an omen the first reroll is sure to complete.
const scripted = () => !P.guide?.off && !P.scriptDone;

function makeDoor(prize) {
  if (prize === 'quiet') return { prize };
  const kind = S.route.ri === 0 && S.route.step === 0 ? 'easy' : 'normal';
  if (kind === 'easy' && scripted()) return { prize, kind, enemies: ['grub'] };
  return { prize, kind, enemies: pick(ENCOUNTERS[kind]) };
}

// Three doors never offer the same prize twice; repeated faces on the path die still make a prize more common.
function distinctPrizes(faces, n) {
  const out = [];
  shuffle(faces.slice()).forEach(p => { if (!out.includes(p)) out.push(p); });
  return out.slice(0, n);
}

function rollDoors() {
  const r = S.route;
  if (r.heart) r.doors = [{ prize: 'boss', kind: 'boss', enemies: pick(ENCOUNTERS.boss) }];
  else if (r.step >= ROOMS_PER_REGION) {
    const R = REGIONS[region()];
    r.doors = [{ prize: 'guardian', kind: 'guardian', enemies: R.guardian, tricks: R.guardianTricks }];
  }
  else {
    // A first-ever run opens with a fight: that's where the game is learned.
    const firstRoom = !P.runs.length && r.ri === 0 && r.step === 0;
    r.doors = distinctPrizes(REGIONS[region()].faces.filter(f => (!firstRoom || f !== 'quiet') && (f !== 'heal' || Math.random() < HEAL_DOOR_CHANCE)), 3).map(makeDoor);
  }
  log('doors', { doors: r.doors.map(d => [d.prize, ...(d.enemies || [])]) });
}

function enterPath() {
  rollDoors();
  S.phase = 'path';
  if (fixedDoors()) return enterDoor(0);
  render();
}

async function burnTorch() {
  if (S.phase !== 'path' || fixedDoors() || S.route.torches <= 0) return;
  S.route.torches--;
  log('torch');
  S.busy = true;
  for (let t = 0; t < 6; t++) {
    S.route.doors = S.route.doors.map(() => makeDoor(pick(REGIONS[region()].faces)));
    render();
    await sleep(60);
  }
  S.busy = false;
  rollDoors();
  render();
}

function enterDoor(i) {
  if (S.phase !== 'path') return;
  const door = S.route.doors[i];
  if (!door) return;
  if (door.prize === 'quiet') {
    if (S.route.torches <= 0) { S.note = L('A quiet room costs a torch, and you have none.', 'Una sala en calma cuesta una antorcha, y no te queda ninguna.'); return render(); }
    S.route.torches--;
    log('door', { prize: 'quiet', region: region(), step: S.route.step });
    const unseen = Object.keys(EVENTS).filter(k => !S.seenEvents.includes(k));
    const id = pick(unseen.length ? unseen : Object.keys(EVENTS));
    S.seenEvents.push(id);
    S.event = { id, result: null };
    S.phase = 'event';
    return render();
  }
  log('door', { prize: door.prize, enemies: door.enemies, region: region(), step: S.route.step });
  startFight(door.kind, door.enemies, door.prize, door.tricks);
}

// Called exactly once when a room is finished.
function advance() {
  const r = S.route;
  S.event = null; S.engrave = null; S.reward = null;
  r.step++;
  if (!r.heart && r.step > ROOMS_PER_REGION) {
    S.marrow += 2;
    log('region_cleared', { region: region() });
    if (r.ri < REGIONS_PER_RUN - 1) { S.offer = regionOffer(r.regions); S.phase = 'region'; return render(); }
    r.heart = true;
    r.step = 0;
  }
  enterPath();
}

// English, because it goes into the log; whereShown() translates it for the screen.
function whereText() {
  const r = S.route;
  if (r.heart) return 'the Heart';
  if (r.ri < 0) return 'the entrance';
  return `${REGION_EN[region()]}, ${r.step >= ROOMS_PER_REGION ? 'guardian' : `room ${r.step + 1}`}`;
}

function whereShown(text) {
  if (LANG === 'en') return text;
  let out = text.replace('the Heart', 'el Corazón').replace('the entrance', 'la entrada')
    .replace('guardian', 'guardián').replace(/room (\d)/, 'sala $1');
  Object.entries(REGION_EN).forEach(([id, en]) => { out = out.replace(en, REGIONS[id].name.replace(/^(El|La|Los|Las) /, m => m.toLowerCase())); });
  return out;
}

// ---------- combat ----------

function makeEnemy(id, scale = 1, tricks = []) {
  const max = Math.round(ENEMIES[id].maxHp * scale);
  return {
    uid: uid++, id, hp: max, max, block: 0, poison: 0, chill: 0, frozen: false, step: 0, intent: 0, target: null,
    tricks: [...new Set([...(ENEMIES[id].tricks || []), ...tricks])], seal: null, offered: false, paid: 0, paidDice: [], held: null, taken: 0,
  };
}

const hasTrick = (e, t) => alive(e) && e.tricks?.includes(t);
const sealedSymbols = () => new Set(S.fight ? F().enemies.filter(e => hasTrick(e, 'seal')).map(e => e.seal) : []);
const offerOpen = e => hasTrick(e, 'offering') && !e.offered && !e.frozen && ['attack', 'drain'].includes(intentOf(e).kind);
const canOffer = (e, d) => offerOpen(e) && accepts('any', d) && valueOf(d) > 0;

function startFight(kind, ids, prize, tricks = []) {
  const reg = region();
  const scale = kind === 'boss' ? 1 : (1 + 0.3 * S.route.ri) * (reg === 'gut' ? 1.25 : 1);
  S.heroes.forEach(h => {
    h.block = 0;
    h.blockBy = {};
    h.keepBlock = false;
    h.phoenix = null;
    h.flames = 0;
    h.flamesBy = {};
    h.eternalFlames = false;
  });
  S.fight = {
    kind, prize, region: reg, turn: 0, sub: 'play', mana: (S.heroes.some(h => h.id === 'oracle' && alive(h)) ? ORACLE_MANA : 0),
    enemies: ids.map((id, j) => makeEnemy(id, scale, tricks[j] || [])),
    draw: shuffle(S.deck.map(c => ({ ...c }))), hand: [], discard: [], dice: [], rerolls: 0,
    targeting: null, targetKind: null, selected: null, omen: null, doubles: 0,
  };
  if (reg === 'ribcage') { F().enemies.forEach(e => { e.block = 5; }); S.heroes.filter(alive).forEach(h => { h.block = 5; }); }
  F().enemies.forEach(chooseIntent);
  if (ids.includes('grub')) { F().script = true; F().scripted = true; P.scriptDone = true; saveProfile(); }
  log('fight_start', { kind, region: reg, enemies: ids, tricks: F().enemies.map(e => e.tricks), hp: S.heroes.map(h => h.hp) });
  S.phase = 'fight';
  if (kind === 'guardian' || kind === 'boss') return arrive();
  startTurn(true);
}

// A guardian or the Heart drops in with a line on why it's here, then the turn starts.
const ARRIVE_MS = 2600;
function arrive() {
  F().arrive = true;
  S.busy = true;
  render();
  setTimeout(() => { F().arrive = false; S.busy = false; startTurn(true); }, ARRIVE_MS);
}

function arriveHtml() {
  const f = F();
  const why = f.kind === 'boss'
    ? L('Both regions are cleared. Only the Heart is left.', 'Las dos regiones están despejadas. Solo queda el Corazón.')
    : L(`${REGIONS[f.region].name}: all 3 rooms cleared. Its guardian blocks the way down.`, `${REGIONS[f.region].name}: las 3 salas despejadas. Su guardián corta el paso.`);
  return `<p class="arrive-why">${why}</p>`;
}

function chooseIntent(e) {
  const def = enemyDef(e);
  e.intent = def.pattern === 'cycle' ? e.step % def.intents.length : rnd(def.intents.length);
  e.step++;
  e.target = resolveTarget(intentOf(e).target);
  e.offered = false;
  e.paid = 0;
  e.paidDice = [];
  if (hasTrick(e, 'seal')) e.seal = pickSeal(e.seal);
}

// A sealed symbol is one the party actually rolls, and never the same twice in a row.
function pickSeal(last) {
  const syms = new Set(S.heroes.filter(alive).flatMap(h => h.dice.flat().map(s => parseFace(s).t)));
  const options = [...syms].filter(t => !['blank', 'wild'].includes(t));
  const fresh = options.filter(t => t !== last);
  return pick(fresh.length ? fresh : options) ?? null;
}

// The thief takes the best die each turn; dealing it THIEF_FREE damage this turn makes it drop the die.
function steal() {
  const f = F();
  f.enemies.filter(e => hasTrick(e, 'thief')).forEach(e => {
    const d = f.dice.filter(x => x.face.t !== 'blank' && x.stolen == null).sort((a, b) => valueOf(b) - valueOf(a))[0];
    if (!d) return;
    d.stolen = e.uid;
    d.held = false;
    e.held = d.i;
    e.taken = 0;
    fxq(`#e${e.uid}`, L(`took a ${valueOf(d)}`, `roba un ${valueOf(d)}`), 'dmg', true);
    banner(L(`${enemyDef(e).name.toUpperCase()} STEALS YOUR ${valueOf(d)}`, `${enemyDef(e).name.toUpperCase()} ROBA TU ${valueOf(d)}`));
    log('steal', { id: e.id, face: d.face.s });
  });
}

function dropStolen(e, how = 'hit') {
  if (e.held == null) return;
  const d = F().dice[e.held];
  log('freed', { id: e.id, face: d?.face.s, how });
  if (d) d.stolen = null;
  e.held = null;
  fxq(`#e${e.uid}`, L('dropped it!', '¡lo suelta!'), 'heal');
  banner(L(`YOU GET YOUR ${valueOf(d)} BACK`, `RECUPERAS TU ${valueOf(d)}`));
  log('steal_back', { id: e.id });
}

function resolveTarget(t) {
  const live = S.heroes.filter(alive);
  if (!live.length || !t || t === 'all') return null;
  if (t === 'weakest') return live.slice().sort((a, b) => a.hp - b.hp)[0].id;
  return pick(live).id;
}

function rollFace(d) {
  return parseFace(pick(d.faces));
}

const handSize = () => (F().region === 'lungs' ? 4 : 5);

async function startTurn(first = false) {
  const f = F();
  f.turn++;
  if (!first) S.heroes.forEach(h => { if (h.keepBlock) h.keepBlock = false; else h.block = 0; });
  f.riposte = 0;
  f.lastPlay = null;
  f.rerolls = 2 + (f.region === 'lungs' ? 1 : 0) + (first && unlocked('steady') ? 1 : 0);
  f.targeting = null;
  f.targetKind = null;
  f.selected = null;
  f.cardSel = null;
  f.offerTo = null;
  f.doubles = 0;
  f.bless = 0;
  f.nextOmen = null;
  f.chain = 0;
  f.dice = S.heroes.filter(alive).flatMap(h =>
    h.dice.map(faces => ({ owner: h.id, faces, face: parseFace(faces[0]), held: false, placed: null, used: false })));
  f.dice.forEach((d, i) => { d.i = i; });
  f.omen = newOmen();
  if (f.scripted) scriptTurn(f);
  draw(handSize() - f.hand.length);
  // Held back (invisible on the deck) while the dice are thrown over the hand; dealt once they land.
  f.dealAt = Date.now() + 1e9;
  log('turn', { n: f.turn, omen: omenText(f.omen), sealed: [...sealedSymbols()].filter(Boolean), mana: f.mana, heroes: S.heroes.map(h => h.hp), enemies: f.enemies.map(e => [e.id, e.hp, e.poison, e.chill]), flames: S.heroes.map(h => h.flames || 0) });
  f.enemies.forEach(e => { e.held = null; });
  await rollAnim(f.dice);
  steal();
  const seal = [...sealedSymbols()].find(Boolean);
  if (seal) banner(L(`SEALED: ${SYMBOLS[seal].name.toUpperCase()} SLOTS`, `SELLADO: HUECOS DE ${SYMBOLS[seal].name.toUpperCase()}`));
  render();
  showFallenDealt(f);
}

// A fallen hero's cards drawn this turn show up greyed over the hand for a moment, then fly to the discard pile.
const DEAL_MS = 380, DEAL_STAGGER = 90;
async function showFallenDealt(f) {
  const ids = f.fallenDealt || [];
  f.fallenDealt = null;
  if (!ids.length) return;
  // After the hand has been dealt, as the last cards off the deck.
  await sleep(Math.max(0, (f.dealAt || 0) + DEAL_MS + f.hand.length * DEAL_STAGGER - Date.now()));
  if (F() !== f) return;
  const cards = app.querySelectorAll('.hand .card');
  const slot = cards[0]?.getBoundingClientRect(), last = cards[cards.length - 1]?.getBoundingClientRect();
  if (!ids.length || !slot) return;
  const els = ids.map((id, k) => {
    const box = document.createElement('div');
    box.innerHTML = cardHtml(id, '', 'fit3');
    const el = box.firstElementChild;
    // A small stack right of the hand, in the gap they leave.
    const left = Math.min(last.right + 6, innerWidth - slot.width - 6 - (ids.length - 1) * 6) + k * 6;
    Object.assign(el.style, { position: 'fixed', left: `${left}px`, top: `${slot.top + k * 4}px`, width: `${slot.width}px`, height: `${slot.height}px`, margin: 0, zIndex: 30, pointerEvents: 'none', filter: 'grayscale(1) brightness(.6)', overflow: 'hidden' });
    fxLayer.append(el);
    return el;
  });
  await sleep(450);
  const flying = flyAway(els, $('.pile'), 380);
  els.forEach(el => el.remove());
  await flying;
}

function draw(k) {
  const f = F();
  for (let i = 0; i < k; i++) {
    if (!f.draw.length) {
      if (!f.discard.length) return;
      f.draw = shuffle(f.discard);
      f.discard = [];
    }
    const c = f.draw.pop();
    // A fallen hero's card still uses up the draw, but goes straight to the discard instead of cluttering the hand.
    if (!ownerAlive(c.id)) { f.discard.push(c); (f.fallenDealt ??= []).push(c.id); log('fallen_card', { card: c.id }); continue; }
    f.hand.push({ ...c, slots: CARDS[c.id].slots.map(() => null) });
  }
}

// Dice come to rest slightly crooked, like real dice on a table, and keep that tilt until they are rolled again.
const jitter = () => ({ r: +(Math.random() * 12 - 6).toFixed(1), x: +(Math.random() * 4 - 2).toFixed(1), y: +(Math.random() * 6 - 3).toFixed(1) });

function rigOmen(f) {
  const n = f.omen.n;
  const has = (d, v) => d.faces.filter(s => omenFace(parseFace(s), f.region).v === v);
  const can = f.dice.filter(d => has(d, n).length);
  can.slice(0, 2).forEach(d => { d.face = parseFace(has(d, n)[0]); });
  f.dice.filter(d => !can.slice(0, 2).includes(d) && omenFace(d.face, f.region).v === n).forEach(d => {
    const other = d.faces.filter(s => omenFace(parseFace(s), f.region).v !== n && parseFace(s).t !== 'blank');
    if (other.length) d.face = parseFace(pick(other));
  });
  delete f.omen.rig;
  P.omenRigged = true;
  saveProfile();
  log('omen_rigged', { n });
}

// The scripted first fight sets which cards come up and what the dice show on its first two turns, per party:
// turn 1 gives every hero a card its dice fit (the omen and golden die are taught on top of that); turn 2, when the
// party has a two-slot duo card, deals it with two dice showing the same number, to teach resonance. A party without
// one borrows a two-slot card of one of its heroes for this fight only.
const PRIMARY = { warden: 'atk', saint: 'psn', rime: 'frost', oracle: 'arc', pyre: 'atk' };
const FACE_CODE = { atk: 'a', def: 'd', psn: 'p', frost: 'f', arc: 'm' };
const RESO_DUOS = ['glacierWall'];
const RESO_LOANS = ['crush', 'sanctuary', 'deepFreeze'];

function scriptTurn(f) {
  const alive_ = S.heroes.filter(alive);
  const single = c => CARDS[c.id].slots.length === 1 && !CARDS[c.id].duo;
  const top = picks => {
    const chosen = [];
    picks.forEach(pred => { const c = f.draw.find(x => !chosen.includes(x) && pred(x)); if (c) chosen.push(c); });
    f.draw = [...f.draw.filter(c => !chosen.includes(c)), ...chosen.reverse()];
  };
  const face = (d, type, v) => d.faces.find(s => s[0] === FACE_CODE[type] && +s.slice(1) === v) || d.faces.find(s => s[0] === FACE_CODE[type]);
  const faces = {};
  if (f.turn === 1) {
    const prim = alive_.map(h => c => single(c) && CARDS[c.id].hero === h.id && CARDS[c.id].slots[0] === PRIMARY[h.id]);
    top([...prim, ...prim.slice(0, 2)]);
    f.dice.forEach(d => { faces[d.i] = face(d, PRIMARY[d.owner], 2 + (d.i % 2)); });
  } else if (f.turn === 2) {
    let duo = RESO_DUOS.find(id => f.draw.some(c => c.id === id));
    if (!duo) {
      duo = RESO_LOANS.find(id => alive_.some(h => h.id === CARDS[id].hero));
      if (!duo) return;
      f.draw.push({ uid: uid++, id: duo });
    }
    const [a, b] = CARDS[duo].duo || [CARDS[duo].hero, CARDS[duo].hero];
    const prim = alive_.map(h => c => single(c) && CARDS[c.id].hero === h.id && CARDS[c.id].slots[0] === PRIMARY[h.id]);
    top([c => c.id === duo, ...prim]);
    f.resoCard = duo;
    const filler = f.omen?.n === 3 ? 1 : 3;
    f.dice.forEach(d => { faces[d.i] = face(d, PRIMARY[d.owner], filler); });
    const taken = [];
    [a, b].forEach((hid, k) => {
      const d = f.dice.find(x => x.owner === hid && !taken.includes(x));
      if (d) { taken.push(d); faces[d.i] = face(d, CARDS[duo].slots[k], 2); }
    });
    log('script_reso', { card: duo });
  }
  Object.keys(faces).forEach(i => { if (!faces[i]) delete faces[i]; });
  f.scriptFaces = faces;
}

// The scripted fight's first reroll turns enough rerolled dice to the omen's number, so the player sees the omen pay out.
function completeOmen(f, list) {
  f.script = false;
  const n = f.omen.n;
  const shows = d => omenFace(d.face, f.region).v === n;
  const short = 3 - f.dice.filter(shows).length;
  if (short <= 0) return;
  list.filter(x => !shows(x) && x.faces.some(s => omenFace(parseFace(s), f.region).v === n)).slice(0, short)
    .forEach(d => { d.face = parseFace(d.faces.find(s => omenFace(parseFace(s), f.region).v === n)); });
  log('omen_scripted', { n });
}

async function rollAnim(list) {
  S.busy = true;
  const f = F();
  const before = omenLit(f.omen);
  const was = new Map(list.map(d => [d.i, d.face.s]));
  list.forEach(d => { d.face = rollFace(d); d.j = jitter(); });
  if (f.scriptFaces) { list.forEach(d => { const s = f.scriptFaces[d.i]; if (s) d.face = parseFace(s); }); f.scriptFaces = null; }
  // A new player's first roll shows no blanks, so every die has somewhere to go.
  if (f.omen?.rig) list.forEach(d => { const ok = d.faces.filter(x => parseFace(x).t !== 'blank'); if (d.face.t === 'blank' && ok.length) d.face = parseFace(pick(ok)); });
  if (f.omen?.rig) rigOmen(f);
  else if (f.script && f.turn === 1 && f.omen?.kind === 'three' && !f.omen.done) completeOmen(f, list);
  const now = omenLit(f.omen);
  // Slots the new roll fills stay dark until a ghost of their die has flown into them.
  const fresh = now ? now.map((on, j) => (on && !before[j] ? j : -1)).filter(j => j >= 0) : [];
  f.ogHide = new Set(fresh);
  const pour = f.omen && !f.omen.done && f.omen.kind === 'total' ? list.filter(d => omenFace(d.face, f.region).v > 0) : [];
  f.sumHide = new Set(pour.map(d => d.i));
  list.forEach(d => rollingDice.add(d.i));
  render();
  await tableRoll(list, was);
  rollingDice.clear();
  if (f.dealAt > Date.now()) f.dealAt = Date.now(); // a held-back hand is dealt as soon as the dice land
  render();
  await Promise.all(fresh.map((j, n) => sleep(n * 70).then(() => ghostDie(omenSource(f.omen, j, list, fresh), j))));
  await Promise.all(pour.map((d, n) => sleep(n * 110).then(() => pourDie(d))));
  f.ogHide = null;
  f.sumHide = null;
  afterRoll(list);
  S.busy = false;
  render();
}

// Which slots of the omen the dice fill right now, or null for the dice-sum omen, which has no slots.
function omenLit(o) {
  if (!o || o.done || o.kind === 'total') return null;
  const fs = omenFaces();
  if (o.kind === 'run') return [1, 2, 3, 4].map(v => fs.some(x => x.v === v));
  const k = fs.filter(x => (o.kind === 'sym' ? symMatch(o, x) : x.v === o.n)).length;
  return Array.from({ length: o.need }, (_, j) => j < k);
}

// The die whose ghost flies into slot j: one of the dice just rolled that matches it.
function omenSource(o, j, list, fresh) {
  const fits = d => { const x = omenFace(d.face, F().region); return o.kind === 'run' ? x.v === j + 1 : o.kind === 'sym' ? symMatch(o, x) : x.v === o.n; };
  const pool = list.filter(fits);
  return o.kind === 'run' ? pool[0] : pool[fresh.indexOf(j)] ?? pool[0];
}

const BLANK = '<i class="bl"></i>';
const faceInner = x => (x.t === 'blank' ? BLANK : `<span class="sym">${symIcon(x.t)}</span><span class="dv">${x.v}</span>`);

// ---------- the dice table ----------
// Every roll opens a table with a bone rim over the lower part of the fight. The dice come up out of the dock as
// rounded cubes, tumble, bounce off the rim and each other, settle, rest a beat so the result can be read, then fly
// into their tray slots. Held and placed dice never move.

const rollLayer = document.createElement('div');
rollLayer.id = 'roll';
document.body.appendChild(rollLayer);
// Tray slots whose die is on the table. Kept out of S so a save taken mid-roll never hides a die.
const rollingDice = new Set();
// Looks-only randomness (how dice tumble and bounce) runs once per frame, so tools/check can keep it apart from the rolls.
const fxRandom = globalThis.__fxRandom || Math.random;
const between = (a, b) => a + fxRandom() * (b - a);
const READ_MS = 380;

// A face as the tray shows it: the Eye adds 1 and Heavy adds 2.
function bodyFace(s) {
  const x = parseFace(s);
  if (x.t === 'blank') return BLANK;
  const v = x.v + (F().region === 'eye' ? 1 : 0) + (x.k === 'h' ? 2 : 0);
  return `<span class="sym">${symIcon(x.t)}</span><span class="dv">${v}</span>${kwTag(x.k)}`;
}

// A die in flight rolls over its X axis. Only its front, top and bottom faces can be seen, so a quarter turn forward
// shifts the faces down by one and brings a new one in on top; once `late`, every face that comes in is the result.
function rollBody(d, from) {
  const el = document.createElement('div');
  el.className = 'rb';
  el.innerHTML = '<div class="rb-cube"><i class="rb-f rb-front"></i><i class="rb-f rb-top"></i><i class="rb-f rb-bot"></i></div>';
  const gs = document.createElement('i');
  gs.className = 'rb-shadow';
  rollLayer.append(gs, el);
  const [front, top, bot] = el.querySelectorAll('.rb-f');
  const b = { d, el, gs, cube: el.firstChild, F: { front, top, bot }, faces: { front: from, top: otherFace(d, from), bot: otherFace(d, from) },
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, vspin: 0, phase: 0, s: 1, sx: 1, sy: 1, late: false };
  ['front', 'top', 'bot'].forEach(k => paintFace(b, k));
  return b;
}
const otherFace = (d, not) => { const o = d.faces.filter(s => s !== not); return pick(o.length ? o : d.faces); };
function paintFace(b, k) {
  b.F[k].className = `die rb-f rb-${k} t-${parseFace(b.faces[k]).t}`;
  b.F[k].innerHTML = `${bodyFace(b.faces[k])}<b class="rb-sh"></b>`;
}
function quarterTurn(b) {
  b.faces.bot = b.faces.front;
  b.faces.front = b.faces.top;
  b.faces.top = b.late ? b.d.face.s : otherFace(b.d, b.faces.front);
  ['front', 'top', 'bot'].forEach(k => paintFace(b, k));
}
function goLate(b) {
  if (b.late) return;
  b.late = true;
  b.faces.top = b.d.face.s;
  paintFace(b, 'top');
}
function rollBy(b, deg) {
  b.phase -= deg;
  while (b.phase <= -45) { b.phase += 90; quarterTurn(b); }
}
const shadeAt = a => Math.max(0, Math.min(0.6, -Math.sin(a * Math.PI / 180) * 0.6));
function drawBody(b) {
  const s = b.s * (1 + b.z / 260);
  b.el.style.transform = `translate3d(${b.x - 25}px, ${b.y - 25 - b.z * 0.55}px, 0) rotate(${b.spin}deg) scale(${s * b.sx}, ${s * b.sy})`;
  b.cube.style.transform = `translateZ(-25px) rotateX(${b.phase}deg)`;
  b.F.front.lastChild.style.opacity = shadeAt(b.phase);
  b.F.top.lastChild.style.opacity = shadeAt(b.phase + 90);
  b.F.bot.lastChild.style.opacity = shadeAt(b.phase - 90);
  const g = b.s * (1 - Math.min(0.5, b.z / 160));
  b.gs.style.transform = `translate3d(${b.x - 22}px, ${b.y + 18 * b.s}px, 0) scale(${g})`;
  b.gs.style.opacity = 0.55 - Math.min(0.35, b.z / 200);
}
// At rest: roll on to the result if it is not showing yet, then fall back flat.
function settleBody(b, dt, rate = 700) {
  if (b.faces.front !== b.d.face.s) { goLate(b); rollBy(b, rate * dt); return false; }
  if (b.phase > 0) b.phase = Math.max(0, b.phase - rate * dt);
  else if (b.phase < 0) b.phase = Math.min(0, b.phase + rate * dt);
  return b.phase === 0;
}

function frameLoop(step) {
  return new Promise(res => {
    const t0 = performance.now();
    let last = t0;
    const tick = now => {
      const dt = Math.min(0.034, (now - last) / 1000);
      last = now;
      if (step((now - t0) / 1000, dt) === false) res(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function rollDust(x, y, n) {
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'rb-dust';
    rollLayer.append(p);
    const a = (i / n) * Math.PI + between(-0.2, 0.2) + Math.PI, dist = between(14, 26);
    const dx = Math.cos(a) * dist * 1.6, dy = Math.sin(a) * dist * 0.5;
    p.animate([{ transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 0.9 }, { transform: `translate(${x + dx}px, ${y + dy - 6}px) scale(.4)`, opacity: 0 }],
      { duration: 340, easing: 'cubic-bezier(.2,.7,.4,1)' }).finished.then(() => p.remove());
  }
}

// Bodies on the table: drag, walls, die-on-die hits, a small bounce. Everything has stopped by `stopBy` seconds.
function tablePhysics(bodies, box, stopBy) {
  const R = 24 * bodies[0].s;
  const wall = b => { b.vspin += between(-300, 300); };
  return frameLoop((t, dt) => {
    let moving = 0;
    bodies.forEach(b => {
      const show = t >= b.delay ? '' : 'hidden';
      b.el.style.visibility = b.gs.style.visibility = show;
      if (show) return;
      const late = t > stopBy * 0.55, end = t > stopBy;
      if (t > stopBy * 0.4) goLate(b);
      if (b.z > 0 || b.vz > 0) {
        b.vz -= 2600 * dt; b.z += b.vz * dt;
        if (b.z <= 0) {
          b.z = 0;
          if (b.vz < -160) { b.vz = -b.vz * 0.32; b.sq = 1; rollDust(b.x, b.y + 22 * b.s, 4); } else b.vz = 0;
        }
      }
      const mu = (b.z > 0 ? 300 : 1700) * (late ? 3 : 1);
      const v = Math.hypot(b.vx, b.vy);
      if (end) { b.vx = b.vy = 0; } else if (v > 0) {
        const nv = Math.max(0, v - mu * dt);
        b.vx *= nv / v; b.vy *= nv / v;
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < box.l + R) { b.x = box.l + R; b.vx = Math.abs(b.vx) * 0.55; wall(b); }
      if (b.x > box.r - R) { b.x = box.r - R; b.vx = -Math.abs(b.vx) * 0.55; wall(b); }
      if (b.y < box.t + R) { b.y = box.t + R; b.vy = Math.abs(b.vy) * 0.55; wall(b); }
      if (b.y > box.b - R) { b.y = box.b - R; b.vy = -Math.abs(b.vy) * 0.55; wall(b); }
      b.vspin *= Math.exp(-(late ? 9 : 3) * dt);
      if (end) b.vspin = 0;
      b.spin += b.vspin * dt;
      const k = Math.hypot(b.vx, b.vy);
      if (k > 30 || b.z > 0) { rollBy(b, (k / (50 * b.s)) * 90 * dt + (b.z > 0 ? 400 * dt : 0)); moving++; } else if (!settleBody(b, dt)) moving++;
      if (b.sq) { b.sq = Math.max(0, b.sq - dt * 8); b.sx = 1 + 0.12 * b.sq; b.sy = 1 - 0.12 * b.sq; }
    });
    const live = bodies.filter(b => t >= b.delay);
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) collide(live[i], live[j], R);
    bodies.forEach(drawBody);
    return moving > 0 || t < stopBy * 0.6;
  });
}
function collide(a, b, R) {
  const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1, min = R * 2 - 2;
  if (dist >= min) return;
  const nx = dx / dist, ny = dy / dist, over = min - dist;
  a.x -= nx * over / 2; a.y -= ny * over / 2; b.x += nx * over / 2; b.y += ny * over / 2;
  const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rv >= 0) return;
  const j = -1.6 * rv / 2;
  a.vx -= j * nx; a.vy -= j * ny; b.vx += j * nx; b.vy += j * ny;
  a.vspin += between(-400, 400); b.vspin += between(-400, 400);
}

const smooth = p => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
// Every body glides from where it stopped into its tray slot, turning to the slot's resting tilt.
function glideHome(bodies, to, ms) {
  const st = bodies.map((b, i) => ({ x: b.x, y: b.y, s: b.s, spin: b.spin, r: b.spin + ((((to[i].r - b.spin) % 360) + 540) % 360 - 180) }));
  return frameLoop(t => {
    const p = Math.min(1, (t * 1000) / ms), e = smooth(p);
    bodies.forEach((b, i) => {
      b.x = st[i].x + (to[i].x - st[i].x) * e;
      b.y = st[i].y + (to[i].y - st[i].y) * e;
      b.spin = st[i].spin + (st[i].r - st[i].spin) * e;
      b.s = st[i].s + (1 - st[i].s) * e;
      b.z = Math.sin(p * Math.PI) * 18;
      drawBody(b);
    });
    return p < 1;
  });
}

async function tableRoll(list, was) {
  const field = $('.field')?.getBoundingClientRect(), dock = $('.dock')?.getBoundingClientRect();
  if (!field || !dock || !list.length) return;
  const to = list.map(d => {
    const r = $(`.dslot[data-slot="${d.i}"]`)?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, r: d.j?.r || 0 } : { x: dock.left + dock.width / 2, y: dock.top + 60, r: 0 };
  });
  const box = { l: field.left + 14, r: field.right - 14, t: field.top + field.height * 0.3, b: dock.top - 6 };
  const mat = document.createElement('div');
  mat.className = 'roll-mat';
  Object.assign(mat.style, { left: `${box.l - 6}px`, top: `${box.t - 6}px`, width: `${box.r - box.l + 12}px`, height: `${box.b - box.t + 12}px` });
  rollLayer.append(mat);
  mat.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 90, easing: 'ease-out', fill: 'both' });
  const n = list.length, cx = (box.l + box.r) / 2;
  const bodies = list.map((d, i) => {
    const b = rollBody(d, was.get(d.i) ?? d.face.s);
    b.s = 1.1;
    b.x = cx + (i - (n - 1) / 2) * 34 + between(-6, 6);
    b.y = box.b - 4;
    const sp = between(900, 1250), a = -Math.PI / 2 + between(-0.5, 0.5);
    b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
    b.z = 26; b.vz = 120; b.vspin = between(-700, 700); b.delay = (i * 18) / 1000;
    drawBody(b);
    return b;
  });
  await tablePhysics(bodies, box, 0.58);
  await sleep(READ_MS);
  mat.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'both' });
  await glideHome(bodies, to, 220);
  rollLayer.innerHTML = '';
}

// For the dice-sum omen, a ghost of each die drops into the meter and its value pours in as a new band of colour.
async function pourDie(d) {
  const from = document.querySelector(`[data-die="${d.i}"]`)?.getBoundingClientRect();
  const to = document.querySelector('.og-bar')?.getBoundingClientRect();
  if (from && to) {
    const g = document.createElement('div');
    g.className = `die t-${d.face.t} ghost`;
    g.innerHTML = faceInner(omenFace(d.face, F().region));
    Object.assign(g.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    document.body.append(g);
    const end = to.left + Math.max(6, Math.min(to.width - 6, to.width * (sumShown() / F().omen.total)));
    const dx = end - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
    await g.animate([{ transform: 'none', opacity: 0.8 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 30}px) scale(.8)`, opacity: 0.6, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: 0.2 }],
    { duration: 300, easing: 'cubic-bezier(.3,.7,.3,1)' }).finished;
    g.remove();
  }
  F().sumHide?.delete(d.i);
  F().sumPour = d.i;
  render();
}

const sumShown = () => F().dice.filter(d => !F().sumHide?.has(d.i)).reduce((a, d) => a + omenFace(d.face, F().region).v, 0);

// A translucent copy of a die glides into the omen slot it fills; the slot lights up when it lands.
async function ghostDie(d, j) {
  const from = d && document.querySelector(`[data-die="${d.i}"]`)?.getBoundingClientRect();
  const slot = document.querySelector(`.og[data-og="${j}"]`);
  const to = slot?.getBoundingClientRect();
  if (from && to) {
    const g = document.createElement('div');
    g.className = `die t-${d.face.t} ghost`;
    g.innerHTML = faceInner(omenFace(d.face, F().region));
    Object.assign(g.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    document.body.append(g);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
    await g.animate([{ transform: 'none', opacity: 0.8 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 30}px) scale(1.1)`, opacity: 0.6, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(${to.width / from.width})`, opacity: 0.35 }],
    { duration: 360, easing: 'cubic-bezier(.3,.7,.3,1)' }).finished;
    g.remove();
  }
  F().ogHide?.delete(j);
  render();
  document.querySelector(`.og[data-og="${j}"]`)?.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
  [j, j + 1].forEach(k => document.querySelector(`.og.on + .og.on[data-og="${k}"] > .og-th i`)?.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 450, easing: 'ease-out' }));
}

function afterRoll(rolled) {
  const f = F();
  rolled.forEach(d => {
    if (d.face.k === 'l' && !d.lucky) { d.lucky = true; f.rerolls++; fxq(`[data-die="${d.i}"]`, '+1 reroll', 'mana'); }
  });
  const o = f.omen;
  const met = !o.done && omenMet(o);
  log('roll', { faces: f.dice.map(d => d.face.s), omen: met ? 'met' : null, rerolls: f.rerolls });
  const chased = f.chasing;
  f.chasing = false;
  if (!met) return;
  // A new player gets only easy omens until they have met three by keeping dice and rerolling for them.
  if (chased && (P.omenLearned || 0) < 3) { P.omenLearned = (P.omenLearned || 0) + 1; saveProfile(); log('omen_learned', { n: P.omenLearned }); }
  f.chain = (f.chain || 0) + 1;
  fulfillOmen(o);
  const next = f.rerolls > 0 && newOmen(true);
  // While its golden die waits to be placed, the met omen stays on screen; the next one shows once it is used.
  if (next && f.bless) f.nextOmen = next;
  else if (next) showNextOmen(next);
}

function showNextOmen(next) {
  const f = F();
  f.omen = next;
  f.nextOmen = null;
  log('omen_next', { chain: f.chain, omen: omenText(f.omen), rerolls: f.rerolls });
}

async function reroll() {
  const f = F();
  if (f.sub !== 'play' || f.rerolls <= 0) return;
  const list = f.dice.filter(d => !d.held && !d.gold && d.placed == null && !d.used && d.stolen == null && d.face.k !== 'h');
  f.selected = null;
  f.cardSel = null;
  f.offerTo = null;
  if (!list.length) { S.note = L('Every die is held or placed.', 'Todos los dados están guardados o colocados.'); return render(); }
  if (f.nextOmen) showNextOmen(f.nextOmen);
  f.rerolls--;
  f.chasing = f.dice.some(d => d.held && !d.gold);
  if (!f.rerolls) f.dice.forEach(d => { d.held = !!d.gold; });
  await rollAnim(list);
}

// ---------- omen: one announced dice pattern per turn ----------

const baseValue = d => d.face.v + (F().region === 'eye' && d.face.t !== 'blank' ? 1 : 0);

const OMEN_REWARD = {
  three: { text: L('one of your dice ×3', 'uno de tus dados ×3'), short: L('die ×3', 'dado ×3') },
  sym: { text: L('one of your dice ×3', 'uno de tus dados ×3'), short: L('die ×3', 'dado ×3') },
  four: { text: L('two of your dice ×3', 'dos de tus dados ×3'), short: L('2 dice ×3', '2 dados ×3') },
  run: { text: L('draw 2 cards', 'roba 2 cartas'), short: L('+2 cards', '+2 cartas') },
  total: { text: L('every hero blocks 4', 'cada héroe bloquea 4'), short: L('block 4 all', 'todos bloquean 4') },
};
const OMEN_SYMBOLS = ['atk', 'def', 'psn', 'frost', 'arc'];

const omenFace = (x, region) => ({ t: x.t, v: x.t === 'blank' ? 0 : region === 'eye' ? x.v + 1 : x.v });
const symMatch = (o, x) => x.t === o.sym || x.t === 'wild';

function omenTest(o, fs) {
  if (o.kind === 'three' || o.kind === 'four') return fs.filter(x => x.v === o.n).length >= o.need;
  if (o.kind === 'sym') return fs.filter(x => symMatch(o, x)).length >= o.need;
  if (o.kind === 'run') return [1, 2, 3, 4].every(n => fs.some(x => x.v === n));
  return fs.reduce((a, x) => a + x.v, 0) >= o.total;
}

function omenKeep(o, fs) {
  if (o.kind === 'three' || o.kind === 'four') return fs.map(x => x.v === o.n);
  if (o.kind === 'sym') return fs.map(x => symMatch(o, x));
  if (o.kind === 'run') { const seen = new Set(); return fs.map(x => (x.v >= 1 && x.v <= 4 && !seen.has(x.v) ? (seen.add(x.v), true) : false)); }
  return fs.map(x => x.v >= 3);
}

// Chance to make the omen this turn with simple holding, simulated on the party's actual dice.
function omenChance(o, dice, rerolls) {
  const roll = faces => faces[rnd(faces.length)];
  let hits = 0;
  for (let t = 0; t < 250; t++) {
    let fs = dice.map(roll);
    for (let r = 0; r < rerolls && !omenTest(o, fs); r++) {
      const keep = omenKeep(o, fs);
      fs = fs.map((x, j) => (keep[j] ? x : roll(dice[j])));
    }
    if (omenTest(o, fs)) hits++;
  }
  return hits / 250;
}

const omenKey = o => [o.kind, o.n, o.sym, o.need, o.total].join(':');

// Never the same omen twice in a row; the kind of pattern from last turn is skipped and the one before is rarer.
function weightedPick(items, weight) {
  let r = Math.random() * items.reduce((a, x) => a + weight(x), 0);
  return items.find(x => (r -= weight(x)) < 0) ?? items[items.length - 1];
}

const closest = cs => cs.sort((a, b) => Math.abs(a.p - 0.4) - Math.abs(b.p - 0.4))[0];

// Only omens the living heroes' dice can make. A chained omen is one the dice don't already show; when none is left, the chain ends.
function newOmen(chained = false) {
  const f = F();
  const dice = f.dice.map(d => d.faces.map(s => omenFace(parseFace(s), f.region)));
  const need = 3;
  const learning = (P.omenLearned || 0) < 3;
  // A new player's very first omen: three of a number at least three dice can roll, and the first roll shows two of them.
  if (!chained && !P.omenRigged) {
    const n = [1, 2, 3, 4, 5, 6].map(n => [n, dice.filter(fs => fs.some(x => x.v === n)).length]).filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (n) {
      S.lastOmen = `three:${n}`;
      S.omenKinds = ['three'];
      return { kind: 'three', n, need, done: false, rig: true };
    }
  }
  const all = [{ kind: 'run' }];
  for (let n = 1; n <= 6; n++) all.push({ kind: 'three', n, need }, { kind: 'four', n, need: need + 1 });
  for (const sym of OMEN_SYMBOLS) for (let k = 3; k <= dice.length; k++) all.push({ kind: 'sym', sym, need: k });
  for (let t = dice.length * 2; t <= dice.length * 4; t++) all.push({ kind: 'total', total: t });
  all.forEach(c => { c.p = omenChance(c, dice, f.rerolls); });
  const easy = all.filter(c => c.kind === 'three' && c.p > 0);
  const cands = learning && easy.length ? easy : all;
  const now = chained ? omenFaces() : null;
  const pool = cands.filter(c => c.p > 0 && !(now && omenTest(c, now)));
  if (chained && !pool.length) return null;
  const fresh = pool.filter(c => omenKey(c) !== S.lastOmen);
  const band = fresh.filter(c => c.p >= 0.25 && c.p <= 0.6);
  const kinds = [...new Set(band.map(c => c.kind))];
  const [last, before] = S.omenKinds || [];
  const weight = k => (k === last ? 0 : k === before ? 1 : 3);
  const kind = kinds.some(k => weight(k) > 0) ? weightedPick(kinds, weight) : pick(kinds);
  const o = kinds.length ? pick(band.filter(c => c.kind === kind))
    : closest(fresh) ?? closest(pool) ?? cands.find(c => c.kind === 'total');
  S.lastOmen = omenKey(o);
  S.omenKinds = [o.kind, last];
  return { ...o, done: false };
}

// English, because it goes into the log; omenShown() is what the screen shows.
function omenText(o) {
  const words = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };
  const sym = { atk: 'attack', def: 'defend', psn: 'poison', frost: 'frost', arc: 'arcane' };
  if (o.kind === 'three' || o.kind === 'four') return `${words[o.need]} ${o.n}s`;
  if (o.kind === 'sym') return `${words[o.need]} ${sym[o.sym]} faces`;
  if (o.kind === 'run') return 'a run 1-2-3-4';
  return `total ${o.total}+`;
}

function omenShown(o) {
  if (LANG === 'en') return omenText(o);
  const words = { 2: 'dos', 3: 'tres', 4: 'cuatro', 5: 'cinco', 6: 'seis' };
  if (o.kind === 'three' || o.kind === 'four') return `${words[o.need]} ${o.n}`;
  if (o.kind === 'sym') return `${words[o.need]} ${SYMBOLS[o.sym].name.toLowerCase()}s`;
  if (o.kind === 'run') return 'escalera 1-2-3-4';
  return `total ${o.total}+`;
}

const omenFaces = () => F().dice.filter(d => !d.rolling).map(d => omenFace(d.face, F().region));

function omenProgress(o) {
  const fs = omenFaces();
  if (o.kind === 'three' || o.kind === 'four') return `${fs.filter(x => x.v === o.n).length}/${o.need}`;
  if (o.kind === 'sym') return `${fs.filter(x => symMatch(o, x)).length}/${o.need}`;
  if (o.kind === 'run') return [1, 2, 3, 4].map(v => (fs.some(x => x.v === v) ? v : '_')).join(' ');
  return `${fs.reduce((a, x) => a + x.v, 0)}/${o.total}`;
}

function omenMet(o) {
  return omenTest(o, omenFaces());
}

function fulfillOmen(o) {
  const f = F();
  o.done = true;
  o.doneAt = Date.now();
  banner(`${f.chain > 1 ? L(`OMEN CHAIN ×${f.chain}`, `CADENA DE PRESAGIOS ×${f.chain}`) : L('OMEN', 'PRESAGIO')}: ${OMEN_REWARD[o.kind].text.toUpperCase()}`);
  if (o.kind === 'three' || o.kind === 'sym') f.bless++;
  if (o.kind === 'four') f.bless += 2;
  if (o.kind === 'run') {
    const n = f.hand.length;
    draw(2);
    f.landing = { at: Date.now(), cards: f.hand.slice(n).map(c => c.uid) };
    prizeFlight(f.landing.cards.map(uid => `[data-uid="${uid}"]`), '<div class="card back"></div>');
  }
  if (o.kind === 'total') {
    api.src = { hero: null, card: 'omen' };
    api.heroes().forEach(h => api.block(h, 4));
    f.landing = { at: Date.now(), heroes: api.heroes().map(h => h.id) };
    prizeFlight(f.landing.heroes.map(id => `#h${id} .blkbar`), `<span class="prize-shield">${icon('shield')}</span>`);
  }
}

// The omen's prize leaves the omen and travels to where it lands (the hand, each hero's block); what it brings shows on arrival.
function prizeFlight(targets, html) {
  setTimeout(() => {
    const from = document.querySelector('.omen .og-prize')?.getBoundingClientRect();
    if (!from) return;
    targets.forEach((sel, k) => {
      const to = document.querySelector(sel)?.getBoundingClientRect();
      if (!to) return;
      const g = document.createElement('div');
      g.className = 'prize-flight';
      g.innerHTML = html;
      Object.assign(g.style, { left: `${from.left + from.width / 2}px`, top: `${from.top + from.height / 2}px` });
      document.body.append(g);
      const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
      g.animate([{ transform: 'translate(-50%, -50%) scale(.6)' }, { transform: `translate(calc(${dx * 0.5}px - 50%), calc(${dy * 0.5 - 40}px - 50%)) scale(1.1)`, offset: 0.5 },
        { transform: `translate(calc(${dx}px - 50%), calc(${dy}px - 50%)) scale(.9)` }],
      { duration: 480, delay: k * 90, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'backwards' }).finished.then(() => g.remove());
    });
  }, 0);
}

const arriving = (kind, id) => F().landing?.[kind]?.includes(id) && Date.now() - F().landing.at < 800;

function valueOf(d) {
  if (d.face.t === 'blank') return 0;
  return (baseValue(d) + (d.face.k === 'h' ? 2 : 0)) * (d.gold ? 3 : 1);
}

const freeDie = d => !d.used && d.placed == null && d.stolen == null && !d.rolling && d.face.t !== 'blank' && !d.gold;
const usefulDie = d => F().hand.some(c => fits(c, d)) || F().enemies.some(e => canOffer(e, d));
// Only dice a card in hand can take get the golden die, unless none can.
const blessable = d => freeDie(d) && (usefulDie(d) || !F().dice.some(x => freeDie(x) && usefulDie(x)));

// The omen's golden die: it flies from the prize onto the die the player taps, which turns gold, triples and stays out of rerolls.
async function blessDie(i, dropped = false) {
  const f = F();
  const d = f.dice[i];
  if (!f.bless || !blessable(d)) return;
  f.bless--;
  goldPicked = false;
  S.busy = true;
  const from = document.querySelector('.omen .og-prize .golddie')?.getBoundingClientRect();
  const to = document.querySelector(`[data-die="${i}"]`)?.getBoundingClientRect();
  if (from && to && !dropped) {
    const g = document.createElement('div');
    g.className = 'golddie flying';
    g.textContent = '×3';
    Object.assign(g.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    document.body.append(g);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
    await g.animate([{ transform: 'none' }, { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 40}px) scale(1.2)`, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(${to.width / from.width})` }], { duration: 380, easing: 'cubic-bezier(.4,.1,.3,1)' }).finished;
    g.remove();
  }
  S.busy = false;
  const before = valueOf(d);
  d.gold = true;
  d.held = true;
  log('bless', { die: d.face.s, owner: d.owner, from: before, to: valueOf(d), left: f.bless });
  if (!f.bless && f.nextOmen) showNextOmen(f.nextOmen);
  fxq(`[data-die="${i}"]`, `${before} ×3 = ${valueOf(d)}`, 'gold', true);
  render();
}

// ---------- placing dice and playing cards ----------

function accepts(slotType, d) {
  if (!d || d.used || d.placed != null || d.rolling || d.stolen != null) return false;
  if (d.face.t === 'blank' || sealedSymbols().has(slotType)) return false;
  return d.face.t === 'wild' || slotType === 'any' || slotType === d.face.t;
}

const deckCard = c => ({ uid: c.uid, id: c.id, ...(c.plus ? { plus: c.plus } : {}) });
const cardHeroes = id => CARDS[id].duo || [CARDS[id].hero];
const ownerAlive = cardId => cardHeroes(cardId).every(id => { const h = heroById(id); return h && alive(h); });
const openSlot = (card, d) => CARDS[card.id].slots.findIndex((t, s) => card.slots[s] == null && accepts(t, d));
const fits = (card, d) => ownerAlive(card.id) && openSlot(card, d) >= 0;

function cardPlayable(card) {
  const def = CARDS[card.id];
  if (!ownerAlive(card.id)) return false;
  if (def.mana && F().mana < def.mana) return false;
  if (card.id === 'echo' && !F().lastPlay) return false;
  return def.slots.every((t, s) => card.slots[s] != null || F().dice.some(d => accepts(t, d)));
}

const dieIdle = d => !d.used && d.placed == null && !d.rolling && d.stolen == null && d.face.t !== 'blank' && !d.gold && !(F().bless && blessable(d))
  && !F().hand.some(c => fits(c, d)) && !F().enemies.some(e => canOffer(e, d));

function slotValues(card) {
  return card.slots.map(di => (di == null ? null : valueOf(F().dice[di]) + (card.plus || 0)));
}

function resonance(card) {
  const v = slotValues(card);
  return !CARDS[card.id].noReso && v.length >= 2 && v.every(x => x != null && x === v[0]) ? 2 : 1;
}

const canLock = d => F().rerolls > 0 && !d.gold && !d.used && d.placed == null && d.stolen == null && !d.rolling && d.face.t !== 'blank' && d.face.k !== 'h';

// Tap a die to lock it for rerolls. To use it, drag it onto a card, or tap the card (or an enemy's offering) first.
function tapDie(i) {
  const f = F();
  const d = f.dice[i];
  if (f.sub !== 'play' || d.used || d.placed != null || d.stolen != null || d.rolling || d.face.t === 'blank') return;
  if (f.cardSel != null) {
    const card = f.hand[f.cardSel];
    if (fits(card, d)) return placeDie(i, f.cardSel);
    S.note = L(`That die doesn't fit ${CARDS[card.id].name}.`, `Ese dado no encaja en ${CARDS[card.id].name}.`);
    return render();
  }
  if (f.bless && !d.gold) {
    if (blessable(d)) return blessDie(i);
    S.note = L('That die fits no card in your hand.', 'Ese dado no encaja en ninguna de tus cartas.');
    return render();
  }
  if (f.offerTo != null) {
    if (canOffer(f.enemies[f.offerTo], d)) return offer(i, f.offerTo);
    S.note = L('That die doesn\'t fit the offering.', 'Ese dado no encaja en la ofrenda.');
    return render();
  }
  if (!canLock(d)) {
    S.note = f.rerolls ? '' : L('Drag it onto a card, or tap a card first.', 'Arrástralo a una carta, o toca antes la carta.');
    return render();
  }
  lockDie(i);
}

function lockDie(i) {
  const d = F().dice[i];
  d.held = !d.held;
  render();
}

// The slot a die just landed in, so its snap plays once even if the hand re-renders mid-animation.
let justFilled = null;

function placeDie(di, ci) {
  const f = F();
  const card = f.hand[ci], d = f.dice[di];
  if (!ownerAlive(card.id)) return render();
  const s = openSlot(card, d);
  if (s < 0) return render();
  card.slots[s] = di;
  d.placed = card.uid;
  d.held = false;
  f.selected = null;
  justFilled = { uid: card.uid, slot: s, at: Date.now() };
  if (card.slots.every(x => x != null)) { f.cardSel = null; return readyCard(ci); }
  render();
}

function unplace(card) {
  card.slots.forEach(di => { if (di != null) F().dice[di].placed = null; });
  card.slots = card.slots.map(() => null);
}

function readyCard(ci) {
  const f = F();
  const def = CARDS[f.hand[ci].id];
  if (def.mana && f.mana < def.mana) { S.note = L(`Needs ${def.mana} mana.`, `Necesita ${def.mana} de maná.`); return render(); }
  if (def.target === 'enemy' || def.target === 'ally') {
    const options = def.target === 'enemy' ? f.enemies.filter(alive) : S.heroes.filter(alive);
    if (options.length === 1) return play(ci, options[0]);
    f.targeting = ci;
    f.targetKind = def.target;
    return render();
  }
  play(ci, null);
}

function cancelTargeting() {
  const f = F();
  if (f.targeting == null) return;
  unplace(f.hand[f.targeting]);
  f.targeting = null;
  f.targetKind = null;
}

function tapCard(ci) {
  const f = F();
  if (f.sub !== 'play') return;
  const card = f.hand[ci];
  const def = CARDS[card.id];
  if (f.targeting === ci) { cancelTargeting(); return render(); }
  cancelTargeting();
  f.offerTo = null;
  if (!ownerAlive(card.id)) { S.note = L(`${HERO_BY_ID[def.hero].name} has fallen.`, `${HERO_BY_ID[def.hero].name} ha caído.`); return render(); }
  const filled = card.slots.filter(x => x != null).length;
  if (filled === card.slots.length) return readyCard(ci);
  if (f.cardSel === ci) { unplace(card); f.cardSel = null; return render(); }
  if (f.cardSel != null) unplace(f.hand[f.cardSel]);
  if (!cardPlayable(card)) { S.note = def.mana && f.mana < def.mana ? L(`Needs ${def.mana} mana.`, `Necesita ${def.mana} de maná.`) : L('No die fits this card now.', 'Ahora no encaja ningún dado en esta carta.'); f.cardSel = null; return render(); }
  f.cardSel = ci;
  render();
}

function tapEnemy(i) {
  const f = F();
  const e = f.enemies[i];
  if (f.targeting == null && (offerOpen(e) || (e.paid && !e.offered))) {
    if (f.cardSel != null) { unplace(f.hand[f.cardSel]); f.cardSel = null; }
    if (f.offerTo === i) { if (e.paid && !e.offered) takeBack(i); f.offerTo = null; } else f.offerTo = i;
    return render();
  }
  if (f.targeting == null || f.targetKind !== 'enemy' || !alive(e)) return;
  play(f.targeting, e);
}

function offer(di, ei) {
  const f = F();
  const d = f.dice[di], e = f.enemies[ei];
  d.used = true;
  d.held = false;
  e.paid += valueOf(d);
  e.paidDice.push(di);
  e.offered = e.paid >= OFFER_NEED;
  f.selected = null;
  f.cardSel = null;
  if (e.offered) f.offerTo = null;
  fxq(`#e${e.uid}`, e.offered ? L('halved', 'a la mitad') : `+${valueOf(d)}`, 'heal');
  if (e.offered) banner(L(`${move(intentOf(e).label).toUpperCase()} HALVED`, `${move(intentOf(e).label).toUpperCase()} A LA MITAD`));
  log('offer', { id: e.id, face: d.face.s, paid: e.paid, move: intentOf(e).label });
  render();
}

// An unfinished offering can be taken back, so a slip doesn't waste the dice.
function takeBack(ei) {
  const f = F();
  const e = f.enemies[ei];
  e.paidDice.forEach(di => { f.dice[di].used = false; });
  log('offer', { id: e.id, back: e.paid, move: intentOf(e).label });
  e.paid = 0;
  e.paidDice = [];
  render();
}

function tapHero(id) {
  const f = F();
  const h = heroById(id);
  if (!f || f.targeting == null || f.targetKind !== 'ally' || !alive(h)) return;
  play(f.targeting, h);
}

const isEnemy = t => t && t.uid != null;

async function play(ci, target) {
  const f = F();
  const card = f.hand[ci];
  const def = CARDS[card.id];
  const ghost = cardGhost(card, ci);
  let vals = slotValues(card);
  const mult = resonance(card);
  const used = card.slots.map(di => f.dice[di]);
  const doubled = f.doubles > 0 && vals.length > 0;
  if (doubled) { vals = vals.map(v => v * 2); f.doubles--; banner(L('OMEN ×2', 'PRESAGIO ×2')); }
  used.forEach(d => { d.used = true; d.placed = null; });
  if (def.mana) f.mana -= def.mana;
  f.hand.splice(ci, 1);
  if (def.grows) {
    card.plus = (card.plus || 0) + def.grows;
    card.slots = card.slots.map(() => null);
    f.hand.push(card);
  } else f.discard.push(deckCard(card));
  f.targeting = null;
  f.targetKind = null;
  S.busy = true;
  f.selected = null;
  f.cardSel = null;
  f.offerTo = null;
  log('play', { card: card.id, plus: card.plus || 0, vals, mult, doubled, faces: used.map(d => d.face.s), target: target?.id ?? null });
  api.self = heroById(def.hero);
  api.src = { hero: def.hero, card: card.id };
  if (mult > 1) banner(L('RESONANCE ×2', 'RESONANCIA ×2'));
  api.keen = used.some(d => d.face.k === 's');
  api.spell = !!def.mana;
  api.justUsed = used;
  def.play(api, vals, target, mult);
  api.keen = false;
  api.spell = false;
  if (mult > 1) f.resoNew = true;
  if (def.slots.length && card.id !== 'echo') f.lastPlay = { id: card.id, vals, mult, target: isEnemy(target) ? { enemy: target.uid } : target ? { hero: target.id } : null };
  const impact = ghost ? launchCard(ghost, card.uid, target, def) : 0;
  used.forEach(d => keywordEffect(d, target));
  render();
  await sleep(Math.max(250, impact));
  if (f.enemies.every(e => !alive(e))) { await sleep(400); return winFight(); }
  S.busy = false;
  render();
}

function keywordEffect(d, target) {
  const k = d.face.k;
  if (k === 'g') {
    api.src = { hero: d.owner, card: 'guardFace' };
    api.block(heroById(d.owner), 3);
  }
  if (k === 'v') {
    const e = isEnemy(target) && alive(target) ? target : pick(api.enemies());
    api.src = { hero: d.owner, card: 'venom' };
    if (e) api.poison(e, 2);
  }
  if (k === 'e' && !d.echoed) { d.used = false; d.echoed = true; }
}

async function endTurn() {
  const f = F();
  if (f.sub !== 'play') return;
  S.busy = true;
  f.sub = 'enemy';
  f.cardSel = null;
  const spareIdx = f.dice.map((d, i) => (!d.used && d.face.t === 'arc' ? i : -1)).filter(i => i >= 0);
  const spare = spareIdx.length;
  render();
  await Promise.all([
    flyAway([...app.querySelectorAll('.hand .card')], $('.pile')),
    flyAway(spareIdx.map(i => $(`[data-die="${i}"]`)), $('#mana')),
  ]);
  if (spare) api.gainMana(spare * 2);
  f.hand.forEach(c => f.discard.push(deckCard(c)));
  f.hand = [];
  f.dice.forEach(d => { d.placed = null; });
  f.targeting = null;
  f.targetKind = null;
  f.enemies.forEach(e => { e.block = 0; });
  log('end_turn', { omens: f.chain, unusedDice: f.dice.filter(d => !d.used && d.face.t !== 'blank').map(d => d.face.s) });
  render();
  await sleep(350);

  for (const e of f.enemies.slice()) {
    if (!alive(e)) continue;
    if (e.poison > 0) {
      const dmg = e.poison;
      creditPool(e, 'poison', Math.min(e.hp, dmg), (src, n) => logDmg(src, e, n, 'poison'));
      e.hp = Math.max(0, e.hp - dmg);
      fxq(`#e${e.uid}`, `-${dmg}`, 'psn', true);
      e.poison--;
      if (!alive(e)) enemyDied(e);
      render();
      await sleep(320);
      if (!alive(e)) continue;
    }
    if (e.frozen) {
      logCancelled(e, keySrc(e.frozenBy), 'freeze');
      e.frozen = false;
      if (e.chill < 2) feedPool(e, 'chill', [[e.frozenBy, 2 - e.chill]]);
      e.chill = Math.max(e.chill, 2);
      fxq(`#e${e.uid}`, L('frozen', 'congelado'), 'blk');
      log('enemy', { id: e.id, move: 'frozen' });
      render();
      await sleep(450);
      continue;
    }
    enemyAct(e);
    render();
    await sleep(650);
    if (S.heroes.every(h => !alive(h))) return lose();
  }
  if (f.enemies.every(e => !alive(e))) { await sleep(300); return winFight(); }
  S.heroes.forEach(h => { if (h.flames > 0 && !h.eternalFlames) h.flames--; });
  f.enemies.filter(alive).forEach(chooseIntent);
  f.sub = 'play';
  S.busy = false;
  await startTurn();
}

// Chill never takes an attack below 1, so a chilled enemy is never harmless and no fight can stall.
const attackDamage = (e, it, chill = e.chill) => {
  const base = it.dmg + (F().region === 'eye' ? 1 : 0);
  return Math.max(Math.min(1, base), base - chill);
};

function attackTargets(e, it) {
  if (it.target === 'all') return S.heroes.filter(alive);
  const h = S.heroes.find(x => x.id === e.target && alive(x)) ?? heroById(resolveTarget(it.target));
  return h ? [h] : [];
}

// What an attack that never landed (skipped by a frozen enemy) would have dealt.
function logCancelled(e, src, kind) {
  const it = intentOf(e);
  if (!['attack', 'drain'].includes(it.kind)) return;
  attackTargets(e, it).forEach(h => logPrevent(src, e, h, attackDamage(e, it) * (it.hits || 1), kind));
}

function enemyAct(e) {
  const f = F();
  const it = intentOf(e);
  fxq(`#e${e.uid}`, move(it.label), 'say', false, 'lunge');
  const entry = { id: e.id, move: it.label };
  if (it.kind === 'attack' || it.kind === 'drain') {
    const dmg = attackDamage(e, it);
    const chilled = attackDamage(e, it, 0) - dmg;
    const targets = attackTargets(e, it);
    const halved = e.offered ? Math.floor(dmg / 2) : 0;
    entry.dmg = dmg;
    if (halved) entry.halved = halved;
    entry.hits = [];
    for (let k = 0; k < (it.hits || 1); k++) {
      targets.filter(alive).forEach(h => {
        if (chilled) creditPool(e, 'chill', chilled, (src, n) => logPrevent(src, e, h, n, 'chill'));
        if (halved) logPrevent({ hero: null, card: 'offering' }, e, h, halved, 'offering');
        const lost = api.hurtHero(h, dmg - halved, e);
        entry.hits.push([h.id, lost]);
        if (it.kind === 'drain' && lost) {
          e.hp = Math.min(e.max, e.hp + lost);
          fxq(`#e${e.uid}`, `+${lost}`, 'heal');
        }
      });
    }
    // Every hero in flames that the attack reached burns the attacker, through its block.
    for (const h of targets) {
      if (!(h.flames > 0) || !alive(e)) continue;
      const lost = Math.min(e.hp, h.flames);
      creditPool(h, 'flames', lost, (src, n) => logDmg(src, e, n, 'flames'));
      e.hp -= lost;
      entry.burned = (entry.burned || 0) + lost;
      fxq(`#e${e.uid}`, `-${lost} ${icon('flames')}`, 'burn', true);
      if (!alive(e)) enemyDied(e);
    }
    if (f.riposte && alive(e) && targets.some(h => h.id === 'warden' && alive(h))) withSrc({ hero: 'warden', card: 'challenge' }, () => api.hit(e, f.riposte));
  } else if (it.kind === 'block') {
    e.block += it.amount;
    fxq(`#e${e.uid}`, `+${it.amount} ${icon('shield')}`, 'blk');
  } else if (it.kind === 'blockAll') {
    f.enemies.filter(alive).forEach(o => { o.block += it.amount; fxq(`#e${o.uid}`, `+${it.amount} ${icon('shield')}`, 'blk'); });
  } else if (it.kind === 'summon') {
    e.block += it.block || 0;
    const slot = f.enemies.findIndex(o => !alive(o));
    const spawn = makeEnemy(it.what);
    chooseIntent(spawn);
    if (slot >= 0) f.enemies[slot] = spawn;
    else if (f.enemies.length < 4) f.enemies.push(spawn);
  }
  log('enemy', entry);
  fadeChill(e);
}

const fadeChill = e => { if (!e.permafrost) e.chill = Math.floor(e.chill / 2); };

// Effects that happen during the enemy turn, credited to the card that set them up.
function withSrc(src, fn) {
  const before = api.src;
  api.src = src;
  api.keen = false;
  api.spell = false;
  fn();
  api.src = before;
}

// Effect log, credited to the hero and card behind each point:
// - dmg: HP an enemy loses (hit, poison, flames);
// - prevent: damage an attack would have done to a hero but didn't (block, chill, freeze);
// - heal: HP a card actually restored.
// Poison, chill, hero block and hero flames are pools fed by several cards, so each point taken from a pool is split
// between them by their share. Pool keys are 'hero|card', or 'hero|card|spread' for poison that jumped.
const round2 = n => Math.round(n * 100) / 100;
const srcKey = src => `${src.hero}|${src.card}`;
const keySrc = key => { const [hero, card, via] = (key || 'null|?').split('|'); return { hero: hero === 'null' ? null : hero, card, via }; };

function logEffect(ev, src, amt, data) {
  if (amt <= 0 && !data.blocked) return;
  const f = F();
  amt = round2(amt);
  log(ev, { turn: f.turn, hero: src.hero, card: src.card, ...(src.via && { via: src.via }), amt, ...data });
  const byCard = ((f[ev] ??= {})[src.hero ?? 'none'] ??= {});
  const key = src.via ? `${src.card}|${src.via}` : src.card;
  byCard[key] = round2((byCard[key] || 0) + amt);
}

const logDmg = (src, e, amt, kind, extra = {}) => logEffect('dmg', src, amt, { kind, target: e.id, ...extra });
const logPrevent = (src, e, h, amt, kind) => logEffect('prevent', src, amt, { kind, enemy: e.id, target: h.id });

function poolShares(e, pool) {
  const by = Object.entries(e[`${pool}By`] || {});
  const total = by.reduce((a, [, w]) => a + w, 0);
  return total ? by.map(([k, w]) => [k, w / total]) : [];
}

// Call before adding the amounts to the pool itself. adds: [[key, amount], ...].
function feedPool(e, pool, adds) {
  const shares = e[pool] > 0 ? poolShares(e, pool) : [];
  const by = Object.fromEntries(shares.map(([k, s]) => [k, s * e[pool]]));
  adds.forEach(([key, amount]) => { by[key] = (by[key] || 0) + amount; });
  e[`${pool}By`] = by;
}

// Splits amt between the pool's sources; write(src, part) logs each part.
function creditPool(e, pool, amt, write) {
  const shares = poolShares(e, pool);
  if (!shares.length) return write({ hero: null, card: '?' }, amt);
  shares.forEach(([key, share]) => write(keySrc(key), amt * share));
}

// Poison from a dying enemy goes to the next living enemy to its right, wrapping around to the left.
function spreadTarget(e) {
  const list = F().enemies;
  const i = list.indexOf(e);
  return [...list.slice(i + 1), ...list.slice(0, i)].find(alive) ?? null;
}

function enemyDied(e) {
  dropStolen(e, 'kill');
  const to = spreadTarget(e);
  const half = e.blackDeath ? e.poison : Math.floor(e.poison / 3);
  log('kill', { id: e.id, poison: e.poison, spread: to && half ? [to.id, half] : null });
  if (to && half) {
    feedPool(to, 'poison', poolShares(e, 'poison').map(([key, share]) => [`${key.split('|').slice(0, 2).join('|')}|spread`, half * share]));
    to.poison += half;
    fxq(`#e${to.uid}`, `+${half} ${icon('drop')} ${L('spread', 'salta')}`, 'psn');
  }
  e.poison = 0;
}

const api = {
  self: null,
  src: null,
  keen: false,
  spell: false,
  me: () => api.self,
  hit(e, amount) {
    if (!e || !alive(e)) return;
    if (e.frozen && amount >= BRITTLE) { amount *= 2; fxq(`#e${e.uid}`, L('BRITTLE', 'QUEBRADIZO'), 'blk'); }
    const pierce = api.spell || e.frozen;
    if (!pierce && hasTrick(e, 'plate') && amount <= 3) {
      fxq(`#e${e.uid}`, `<s>${amount}</s> ${L('plated', 'acorazado')}`, 'blk', true, 'clang');
      if (!F().plateShown) { F().plateShown = true; banner(L('PLATED! HIT FOR 4 OR MORE', '¡CORAZA! GOLPEA POR 4 O MÁS')); }
      logDmg(api.src, e, 0, 'hit', { blocked: amount, plated: true });
      return;
    }
    const absorbed = api.keen || pierce ? 0 : Math.min(e.block, amount);
    const lost = Math.min(e.hp, amount - absorbed);
    logDmg(api.src, e, lost, 'hit', absorbed ? { blocked: absorbed } : {});
    e.block -= absorbed;
    e.hp -= lost;
    fxq(`#e${e.uid}`, lost ? `-${lost}` : L('blocked', 'bloqueado'), 'dmg', true);
    if (e.held != null && (e.taken += lost) >= THIEF_FREE) dropStolen(e);
    if (!alive(e)) enemyDied(e);
  },
  hitAll(amount) { F().enemies.filter(alive).forEach(e => api.hit(e, amount)); },
  pierce(e, amount) { const keen = api.keen; api.keen = true; api.hit(e, amount); api.keen = keen; },
  poison(e, amount) {
    if (!e || !alive(e) || amount <= 0) return;
    feedPool(e, 'poison', [[srcKey(api.src), amount]]);
    e.poison += amount;
    fxq(`#e${e.uid}`, `+${amount} ${icon('drop')}`, 'psn');
  },
  flames(h, amount) {
    if (!h || !alive(h) || amount <= 0) return;
    feedPool(h, 'flames', [[srcKey(api.src), amount]]);
    h.flames = (h.flames || 0) + amount;
    fxq(`#h${h.id}`, `+${amount} ${icon('flames')}`, 'burn');
  },
  // The heroes an enemy's shown attack will hit; none if it isn't attacking.
  targetOf: e => (api.attacking(e) ? attackTargets(e, intentOf(e)) : []),
  thaw(e) {
    if (!alive(e)) return;
    const dmg = e.chill;
    e.chill = 0;
    if (dmg) { fxq(`#e${e.uid}`, L('THAW', 'DESHIELO'), 'burn'); api.hit(e, dmg); }
  },
  attacking: e => alive(e) && !e.frozen && ['attack', 'drain'].includes(intentOf(e).kind),
  hero: id => heroById(id),
  draw: n => draw(n),
  double: () => { F().doubles++; banner(L('NEXT CARD ×2', 'SIGUIENTE CARTA ×2')); },
  spendMana: () => { const n = F().mana; F().mana = 0; return n; },
  chill(e, amount) {
    if (!alive(e)) return;
    feedPool(e, 'chill', [[srcKey(api.src), amount]]);
    e.chill += amount;
    fxq(`#e${e.uid}`, `+${amount} ${icon('snow')}`, 'blk');
    if (['attack', 'drain'].includes(intentOf(e).kind)) fxq(`#e${e.uid} .intent`, `-${amount}`, 'frost');
  },
  freeze(e) {
    if (!alive(e)) return;
    e.frozen = true;
    e.frozenBy = srcKey(api.src);
    fxq(`#e${e.uid}`, L('FROZEN', 'CONGELADO'), 'blk');
  },
  provoke() {
    F().enemies.filter(alive).forEach(e => {
      const it = intentOf(e);
      if ((it.kind === 'attack' || it.kind === 'drain') && it.target !== 'all') e.target = 'warden';
    });
  },
  block(h, amount) {
    if (!h || !alive(h) || amount <= 0) return;
    feedPool(h, 'block', [[srcKey(api.src), amount]]);
    h.block += amount;
    fxq(`#h${h.id}`, `+${amount} ${icon('shield')}`, 'blk');
  },
  heal(h, amount) {
    if (!h || !alive(h) || amount <= 0) return;
    const before = h.hp;
    h.hp = Math.min(maxHp(h), h.hp + amount);
    logEffect('heal', api.src, h.hp - before, { target: h.id });
    fxq(`#h${h.id}`, `+${h.hp - before}`, 'heal');
  },
  gainMana(amount) {
    F().mana += amount;
    fxq('#mana', `+${amount} ${icon('gem')}`, 'mana');
  },
  gainReroll() {
    F().rerolls++;
    banner(L('+1 REROLL', '+1 RELANZAMIENTO'));
  },
  hurtHero(h, amount, by = null) {
    if (!h || !alive(h)) return 0;
    const absorbed = Math.min(h.block, amount);
    if (by && absorbed) creditPool(h, 'block', absorbed, (src, n) => logPrevent(src, by, h, n, 'block'));
    h.block -= absorbed;
    const before = h.hp;
    h.hp = Math.max(0, h.hp - (amount - absorbed));
    const lost = before - h.hp;
    fxq(`#h${h.id}`, lost ? `-${lost}` : L('blocked', 'bloqueado'), 'dmg', true);
    if (!alive(h) && h.phoenix) {
      const p = h.phoenix;
      h.phoenix = null;
      h.hp = Math.min(maxHp(h), p.hp);
      fxq(`#h${h.id}`, L('REBORN', 'RENACE'), 'heal');
      withSrc({ hero: h.id, card: 'phoenix' }, () => {
        logEffect('heal', api.src, h.hp, { target: h.id });
        api.heroes().forEach(x => api.flames(x, p.flames));
      });
    }
    if (!alive(h)) { h.block = 0; log('hero_down', { id: h.id }); }
    return lost;
  },
  heroes: () => S.heroes.filter(alive),
  fallen: () => S.heroes.filter(h => !alive(h)),
  missingHp: h => maxHp(h) - h.hp,
  raise(h, amount) {
    h.hp = Math.min(maxHp(h), amount);
    h.block = 0;
    logEffect('heal', api.src, h.hp, { target: h.id });
    fxq(`#h${h.id}`, `+${h.hp}`, 'heal');
  },
  keepBlock: h => { h.keepBlock = true; },
  riposte: n => { F().riposte += n; banner(L(`WARDEN HITS BACK ${F().riposte}`, `EL GUARDIÁN DEVUELVE ${F().riposte}`)); },
  phoenix: (hp, flames) => { api.self.phoenix = { hp, flames }; },
  recall() {
    const d = F().dice.filter(x => x.used && !api.justUsed.includes(x)).sort((a, b) => valueOf(b) - valueOf(a))[0];
    if (!d) return;
    d.used = false;
    log('recall', { face: d.face.s });
  },
  echo() {
    const f = F();
    const lp = f.lastPlay;
    if (!lp) return;
    const def = CARDS[lp.id];
    let t = null;
    if (def.target === 'enemy') t = f.enemies.find(e => e.uid === lp.target?.enemy && alive(e)) ?? api.enemies()[0];
    if (def.target === 'ally') t = [heroById(lp.target?.hero)].find(h => h && alive(h)) ?? api.weakest();
    if (!t && def.target !== 'none') return;
    log('echo', { card: lp.id, vals: lp.vals, target: t?.id ?? null });
    const self = api.self;
    api.self = heroById(def.hero);
    def.play(api, lp.vals, t, lp.mult);
    api.self = self;
  },
  enemies: () => F().enemies.filter(alive),
  weakest: () => S.heroes.filter(alive).sort((a, b) => a.hp / maxHp(a) - b.hp / maxHp(b))[0],
};

// ---------- between fights ----------

function heroCardPool(h) {
  const def = heroDef(h);
  return [...def.pool, ...def.locked.slice(0, Math.min(2, masteryLevel(h.id)))];
}

const rarityOf = id => CARDS[id].rarity || 'c';

function duoPool() {
  const here = new Set(S.heroes.filter(alive).map(h => h.id));
  return Object.keys(CARDS).filter(id => CARDS[id].duo?.every(h => here.has(h)));
}

// Three cards, no repeats, weighted by rarity from the room's drop table. With the table's duo chance one of
// them is a duo card; a guaranteed rare is added first when one is available. Rares already in the deck never repeat.
function cardChoices(table = 'normal') {
  const t = DROPS[table];
  const fresh = id => rarityOf(id) !== 'r' || !S.deck.some(c => c.id === id);
  const duos = duoPool().filter(fresh);
  let pool = [...new Set(S.heroes.filter(alive).flatMap(heroCardPool))].filter(id => fresh(id) && t.odds[rarityOf(id)] > 0);
  const out = [];
  if (duos.length && Math.random() < t.duo) out.push(pick(duos));
  if (t.rare && !out.some(id => rarityOf(id) === 'r')) {
    const rares = pool.filter(id => rarityOf(id) === 'r');
    if (rares.length) out.push(pick(rares));
  }
  while (out.length < 3) {
    pool = pool.filter(id => !out.includes(id));
    if (!pool.length) break;
    out.push(weightedPick(pool, id => t.odds[rarityOf(id)]));
  }
  return shuffle(out);
}

function healAll() {
  S.heroes.forEach(h => { h.hp = Math.min(maxHp(h), h.hp + Math.ceil(maxHp(h) * 0.35)); });
}

function winFight() {
  const f = F();
  S.busy = false;
  S.marrow += f.kind === 'boss' ? 10 : f.kind === 'guardian' ? 3 : 1;
  log('fight_end', { kind: f.kind, prize: f.prize, turns: f.turn, heroes: S.heroes.map(h => h.hp), dmg: f.dmg ?? {}, prevented: f.prevent ?? {}, healed: f.heal ?? {} });
  if (f.region === 'gut') S.heroes.filter(alive).forEach(h => { h.hp = Math.min(maxHp(h), h.hp + GUT_HEAL); });
  S.heroes.forEach(h => { h.block = 0; });
  upload();
  if (f.kind === 'boss') return endRun(true);
  S.fight = null;
  const prize = f.prize;
  if (prize === 'engrave') { S.engrave = engraveOffers(); S.phase = 'engrave'; return render(); }
  if (prize === 'heal') healAll();
  S.reward = {
    from: prize === 'guardian' ? 'guardian' : 'normal',
    cards: prize === 'card' || prize === 'guardian' ? cardChoices(prize === 'guardian' ? 'guardian' : 'normal') : [],
    healed: prize === 'heal', mendOption: prize === 'guardian',
  };
  S.phase = 'reward';
  render();
}

function lose() {
  log('fight_end', { kind: F().kind, turns: F().turn, lost: true, dmg: F().dmg ?? {}, prevented: F().prevent ?? {}, healed: F().heal ?? {} });
  endRun(false);
}

function endRun(win) {
  S.busy = false;
  const r = S.route;
  const cleared = r.heart ? REGIONS_PER_RUN : Math.max(0, r.ri);
  const xp = 1 + cleared + (win ? 2 : 0);
  const ups = [];
  S.heroes.forEach(h => {
    const before = masteryLevel(h.id);
    P.mastery[h.id] = (P.mastery[h.id] || 0) + xp;
    if (masteryLevel(h.id) > before) ups.push({ hero: h.id, level: masteryLevel(h.id) });
  });
  P.marrow += S.marrow;
  const summary = {
    id: S.id, date: new Date(S.started).toISOString(), win, heroes: S.heroes.map(h => h.id), regions: r.regions.slice(),
    reached: whereText(), killer: win ? null : (S.fight?.enemies.map(e => e.id) ?? null), marrow: S.marrow,
    minutes: Math.round((Date.now() - S.started) / 60000), activeMinutes: Math.round(activeMs() / 60000), deck: S.deck.map(c => c.id),
  };
  log('run_end', summary);
  P.runs.unshift(summary);
  P.runs = P.runs.slice(0, 50);
  const rec = runRecord(), run = S;
  P.logs.unshift(rec);
  P.logs = P.logs.slice(0, 10);
  saveProfile();
  clearTimeout(flushTimer);
  flushTimer = null;
  flush(run).then(() => { if (run.sent === run.log.length) { rec.synced = true; saveProfile(); } });
  clearSave();
  S.end = { win, summary, ups };
  S.fight = null;
  S.phase = 'end';
  render();
}

function takeCard(id) {
  if (S.phase !== 'reward') return;
  rewardSel = null;
  log('card', { took: id || null, offered: S.reward.cards, from: S.reward.from });
  if (id === 'evolve') { S.phase = 'evolve'; S.evolveFrom = 'reward'; return render(); }
  if (id === 'mend') healAll();
  else if (id) S.deck.push({ uid: uid++, id });
  advance();
}

// ---------- engraving ----------

function engraveOffer(h, kind) {
  const di = rnd(h.dice.length);
  const faces = h.dice[di];
  const parsed = faces.map(parseFace);
  const idx = test => shuffle(parsed.map((f, j) => j).filter(j => test(parsed[j])))[0];
  let slot, to;
  if (kind === 'fill') {
    slot = idx(f => f.t === 'blank');
    if (slot == null) return null;
    to = faceString(MAIN_SYMBOL[h.id], 2);
  } else if (kind === 'sharpen') {
    slot = idx(f => f.t !== 'blank' && f.v < 6);
    if (slot == null) return null;
    const f = parsed[slot];
    to = faceString(f.t, f.v + 1, f.k);
  } else if (kind === 'graft') {
    const others = S.heroes.map(x => MAIN_SYMBOL[x.id]).filter(t => !parsed.some(f => f.t === t));
    slot = idx(f => f.t !== 'blank' && f.t !== 'wild');
    if (slot == null || !others.length) return null;
    to = faceString(pick(others), parsed[slot].v, parsed[slot].k);
  } else {
    slot = idx(f => f.t !== 'blank' && !f.k);
    if (slot == null) return null;
    const allowed = Object.keys(KEYWORDS).filter(k => k !== 's' || parsed[slot].t === 'atk');
    to = faceString(parsed[slot].t, parsed[slot].v, pick(allowed));
  }
  return { hero: h.id, die: di, slot, from: faces[slot], to, kind };
}

const evolvable = () => S.deck.some(c => EVOLVE[c.id]);

function engraveOffers() {
  const out = [];
  for (const kind of shuffle(['fill', 'sharpen', 'graft', 'mark', 'mark', 'mark'])) {
    if (out.length >= 3) break;
    for (const h of shuffle(S.heroes.slice())) {
      const o = engraveOffer(h, kind);
      if (o && !out.some(x => x.to === o.to || (x.kind === o.kind && x.kind !== 'mark'))) { out.push(o); break; }
    }
  }
  return out;
}

function applyEngrave(o) {
  heroById(o.hero).dice[o.die][o.slot] = o.to;
}

function takeEngrave(i) {
  if (S.phase !== 'engrave') return;
  const o = S.engrave[i];
  if (o) { applyEngrave(o); log('engrave', o); }
  advance();
}

function evolveCard(id) {
  if (S.phase !== 'evolve') return;
  const c = S.deck.find(x => x.id === id && EVOLVE[x.id]);
  if (!c) return;
  log('evolve', { from: c.id, to: EVOLVE[c.id] });
  c.id = EVOLVE[c.id];
  evolvePick = null;
  advance();
}

function eventChoice(act) {
  if (S.phase !== 'event' || S.event.result) return;
  const ev = S.event;
  log('event', { id: ev.id, act });
  if (act === 'leave') return advance();
  if (act === 'shrine') {
    S.heroes.filter(alive).forEach(h => { h.hp = Math.max(1, h.hp - 5); });
    const cards = cardChoices('shrine');
    if (cards.length) {
      S.event = null;
      S.reward = { from: 'shrine', cards, healed: false, mendOption: false };
      S.phase = 'reward';
      return render();
    }
    ev.result = L('The altar takes your blood and gives nothing back.', 'El altar se queda tu sangre y no da nada a cambio.');
  } else if (act === 'carver') {
    const h = S.heroes.filter(alive).sort((a, b) => b.hp - a.hp)[0];
    h.hp = Math.max(1, h.hp - 8);
    const o = engraveOffer(h, 'mark') || engraveOffer(h, 'sharpen');
    if (o) applyEngrave(o);
    ev.result = o
      ? L(`${heroDef(h).name} bleeds. The carver turns a ${faceLabel(o.from)} face into ${faceLabel(o.to)}.`, `${heroDef(h).name} sangra. La tallista convierte una cara de ${faceLabel(o.from)} en ${faceLabel(o.to)}.`)
      : L(`${heroDef(h).name} bleeds, but the carver finds nothing left to carve.`, `${heroDef(h).name} sangra, pero la tallista no encuentra nada que tallar.`);
  } else if (act === 'corpse') {
    if (Math.random() < 0.6) {
      S.event = null;
      S.reward = { from: 'normal', cards: cardChoices(), healed: false, mendOption: false };
      S.phase = 'reward';
      return render();
    }
    S.event = null;
    banner(L('AMBUSH', 'EMBOSCADA'));
    return startFight('ambush', pick(ENCOUNTERS.ambush), 'card');
  } else if (act === 'evolve') {
    if (evolvable()) {
      const h = S.heroes.filter(alive).sort((a, b) => b.hp - a.hp)[0];
      h.hp = Math.max(1, h.hp - 6);
      S.event = null;
      S.phase = 'evolve';
      S.evolveFrom = null;
      return render();
    }
    ev.result = L('The marrow finds nothing left in you to reshape.', 'La médula no encuentra nada en ti que remodelar.');
  } else if (act === 'embers-heal') {
    healAll();
    ev.result = L('The fire takes the cold out of your bones. Every hero heals 35%.', 'El fuego te saca el frío de los huesos. Cada héroe se cura un 35%.');
  } else if (act === 'embers-engrave') {
    S.engrave = engraveOffers();
    S.event = null;
    S.phase = 'engrave';
    return render();
  } else if (act === 'lantern') {
    S.route.torches++;
    ev.result = L('The flame leans toward the dark. You have one more torch.', 'La llama se inclina hacia la oscuridad. Tienes una antorcha más.');
  } else if (act === 'oil') {
    S.heroes.filter(alive).forEach(h => { h.hp = Math.min(maxHp(h), h.hp + 6); });
    ev.result = L('It tastes of smoke and old prayers. Every hero heals 6.', 'Sabe a humo y a viejas plegarias. Cada héroe se cura 6.');
  }
  render();
}


// ---------- ossuary: unlocks between runs ----------

function buy(id) {
  const u = UNLOCKS.find(x => x.id === id);
  if (!u || unlocked(id) || P.marrow < u.cost || (u.requires && !unlocked(u.requires))) return;
  P.marrow -= u.cost;
  P.unlocked.push(id);
  saveProfile();
  render();
}

let wipeArmed = false;

function refundUnlocks() {
  P.marrow += P.unlocked.reduce((a, id) => a + (UNLOCKS.find(u => u.id === id)?.cost || 0), 0);
  P.unlocked = [];
  saveProfile();
  render();
}

function wipeProgress() {
  if (!wipeArmed) { wipeArmed = true; return render(); }
  wipeArmed = false;
  P.marrow = 0;
  P.unlocked = [];
  P.mastery = {};
  saveProfile();
  render();
}

function exportLogs() {
  const data = { exported: new Date().toISOString(), version: VERSION, profile: { ...P, logs: undefined }, logs: P.logs };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `godbone-logs-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------- effects ----------

let fxQueue = [];
// Clones fly from where they are to a target and fade, e.g. unplayed cards to the discard pile.
async function flyAway(els, to, ms = 420, stagger = 50) {
  const t = to?.getBoundingClientRect();
  els = els.filter(Boolean);
  if (!t || !els.length) return;
  els.forEach((el, i) => {
    const r = el.getBoundingClientRect();
    const c = el.cloneNode(true);
    Object.assign(c.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: 0, zIndex: 30, pointerEvents: 'none', animation: 'none' });
    document.body.append(c);
    const dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height / 2);
    c.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: 0.3 }],
      { duration: ms, delay: i * stagger, easing: 'ease-in', fill: 'forwards' }).finished.then(() => c.remove());
  });
  await sleep(ms + stagger * (els.length - 1));
}

const SNAP_MS = 420;
const WINDUP_MS = 110, FLIGHT_MS = 230;
// While a played card is in the air the screen keeps its old state; the hit lands (numbers, hurt, floats) on impact.
let playHold = 0;

// A copy of the card as it looks right now, dice included, placed over the card in the hand.
function cardGhost(card, ci) {
  const from = app.querySelector(`.hand .card[data-uid="${card.uid}"]`);
  if (!from?.animate) return null;
  const r = from.getBoundingClientRect();
  const box = document.createElement('div');
  box.innerHTML = handCardHtml(card, ci);
  const g = box.firstElementChild;
  g.removeAttribute('data-a');
  g.classList.remove('dim', 'partial', 'drop-ok', 'drop-no', 'preview', 'deal', 'arrive', 'sel', 'ready', 'lean');
  ['fit1', 'fit2', 'fit3'].forEach(c => from.classList.contains(c) && g.classList.add(c));
  if (from.querySelector('.cn.tight')) g.querySelector('.cn').classList.add('tight');
  g.classList.add('flying');
  Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  from.classList.add('played');
  return g;
}

// Where a played card lands: its target, else whoever its effects touched, else its hero.
function landingSel(target, def) {
  if (isEnemy(target)) return `#e${target.uid}`;
  if (target) return `#h${target.id}`;
  const sels = [...new Set(fxQueue.map(q => q.sel))];
  const foes = sels.filter(x => x.startsWith('#e')), allies = sels.filter(x => x.startsWith('#h'));
  if (foes.length) return foes.length === 1 ? foes[0] : '.row.enemies';
  if (allies.length) return allies.length === 1 ? allies[0] : '.row.heroes';
  return `#h${def.hero}`;
}

// Wind-up, flight, impact; then the hand closes the gap and the card crumbles into bits that drift to the discard pile.
function launchCard(g, uid, target, def) {
  const sel = landingSel(target, def);
  const to = app.querySelector(sel)?.getBoundingClientRect();
  const cx = parseFloat(g.style.left) + parseFloat(g.style.width) / 2, cy = parseFloat(g.style.top) + parseFloat(g.style.height) / 2;
  const tx = to ? to.left + to.width / 2 : cx, ty = to ? to.top + to.height / 2 : cy - 160;
  fxLayer.appendChild(g);
  const ms = WINDUP_MS + FLIGHT_MS;
  g.animate([
    { transform: 'none', easing: 'ease-out' },
    { transform: 'translateY(10px) scale(1.08) rotate(-5deg)', offset: WINDUP_MS / ms, easing: 'cubic-bezier(.5,0,.9,.6)' },
    { transform: `translate(${tx - cx}px, ${ty - cy}px) scale(.5) rotate(10deg)` },
  ], { duration: ms, fill: 'forwards' });
  playHold++;
  setTimeout(() => {
    playHold--;
    const before = new Map([...app.querySelectorAll('.hand .card')].map(c => [c.dataset.uid, c.getBoundingClientRect().left]));
    render();
    if (S?.phase !== 'fight') return g.remove();
    app.querySelectorAll('.hand .card').forEach(c => {
      const dx = (before.get(c.dataset.uid) ?? NaN) - c.getBoundingClientRect().left;
      if (c.dataset.uid !== String(uid) && Math.abs(dx) > 1) c.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
    });
    const hit = app.querySelector(sel);
    if (hit) hit.animate(sel.startsWith('#e') || sel === '.row.enemies'
      ? [{ translate: '0 0' }, { translate: '-4px 0' }, { translate: '4px 0' }, { translate: '-2px 0' }, { translate: '0 0' }]
      : [{ scale: '1' }, { scale: '1.06' }, { scale: '1' }], { duration: 240, easing: 'ease-out' });
    const flash = document.createElement('div');
    flash.className = 'impact';
    Object.assign(flash.style, { left: `${tx}px`, top: `${ty}px` });
    fxLayer.appendChild(flash);
    flash.animate([{ transform: 'translate(-50%, -50%) scale(.3)', opacity: 1 }, { transform: 'translate(-50%, -50%) scale(1.6)', opacity: 0 }], { duration: 280, easing: 'ease-out', fill: 'forwards' });
    g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' });
    const dest = (app.querySelector(`.hand .card[data-uid="${uid}"]`) || app.querySelector('.pile'))?.getBoundingClientRect();
    const dx0 = dest ? dest.left + dest.width / 2 : tx, dy0 = dest ? dest.top + dest.height / 2 : ty;
    for (let k = 0; k < 10; k++) {
      const b = document.createElement('i');
      b.className = `card-bit ${k % 3 ? '' : 'gold'}`;
      Object.assign(b.style, { left: `${tx}px`, top: `${ty}px` });
      fxLayer.appendChild(b);
      const a = (k / 10) * Math.PI * 2, sx = Math.cos(a) * (14 + (k % 4) * 6), sy = Math.sin(a) * (12 + (k % 3) * 6);
      b.animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${sx}px, ${sy}px) scale(1)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${dx0 - tx}px, ${dy0 - ty}px) scale(.4)`, opacity: 0 },
      ], { duration: 560, delay: k * 22, easing: 'ease-in', fill: 'forwards' });
      setTimeout(() => b.remove(), 560 + k * 22 + 50);
    }
    setTimeout(() => { g.remove(); flash.remove(); }, 320);
  }, ms);
  return ms;
}

function fxq(sel, html, cls, shake = false, anim = null) { fxQueue.push({ sel, html, cls, shake, anim }); }

function flushFx() {
  const perTarget = {};
  const q = fxQueue;
  fxQueue = [];
  q.forEach(({ sel, html, cls, shake, anim }) => {
    const el = app.querySelector(sel);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const k = (perTarget[sel] = (perTarget[sel] || 0) + 1) - 1;
    const f = document.createElement('div');
    f.className = `float ${cls}`;
    f.innerHTML = html;
    f.style.top = `${r.top + r.height * 0.3 + k * 22}px`;
    fxLayer.appendChild(f);
    const half = f.offsetWidth / 2 + 4;
    f.style.left = `${Math.min(Math.max(r.left + r.width / 2, half), innerWidth - half)}px`;
    setTimeout(() => f.remove(), 1000);
    if (shake) el.classList.add('shake');
    if (anim) el.classList.add(anim);
  });
}

function banner(text) {
  const f = document.createElement('div');
  f.className = 'float banner';
  f.textContent = text;
  fxLayer.appendChild(f);
  document.body.classList.add('bannering');
  setTimeout(() => { f.remove(); if (!fxLayer.querySelector('.banner')) document.body.classList.remove('bannering'); }, 1300);
}

// ---------- rendering helpers ----------

const icon = name => (name ? `<img class="icon" src="${ICON[name]}" alt="">` : '');
const symIcon = t => icon(SYMBOLS[t]?.icon);
const heroName = id => HERO_BY_ID[id].name;
// The hero's face, so who a thing belongs to never rests on colour alone.
const heroHead = id => `<img class="hhead" src="${SPR[HERO_BY_ID[id].sprite]}" alt="">`;
const kwTag = k => (k ? `<span class="kw kw-${k}">${KEYWORDS[k].name[0]}</span>` : '');

const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

function faceLabel(s) {
  const f = parseFace(s);
  if (f.t === 'blank') return L('blank', 'vacía');
  return `${SYMBOLS[f.t].name} ${f.v}${f.k ? ` (${KEYWORDS[f.k].name})` : ''}`;
}

function miniFace(s, cls = '') {
  const f = parseFace(s);
  return `<span class="die mini t-${f.t} ${cls}">${f.t === 'blank' ? BLANK : `<span class="sym">${symIcon(f.t)}</span><span class="dv">${f.v}</span>${kwTag(f.k)}`}</span>`;
}

function hpBar(hp, max) {
  return `<div class="hp"><i style="width:${(100 * hp) / max}%"></i><span>${hp}/${max}</span></div>`;
}

function intentHtml(e) {
  const it = intentOf(e);
  const target = it.target === 'all' ? `<small>${L('all', 'todos')}</small>`
    : e.target ? `<span class="to">›</span><img class="mini-hero" src="${SPR[HERO_BY_ID[e.target].sprite]}" alt="">` : '';
  if (e.frozen) return `${icon('ice')}<small>${L('frozen', 'congelado')}</small>`;
  if (it.kind === 'attack' || it.kind === 'drain') {
    const dmg = e.offered ? Math.ceil(attackDamage(e, it) / 2) : attackDamage(e, it);
    const cls = e.chill || e.offered ? 'chilled' : '';
    const was = attackDamage(e, it, 0);
    const slot = offerOpen(e) ? `<span class="offer-slot">${OFFER_NEED - e.paid}+</span>` : e.offered ? '<span class="offer-slot done">✓</span>' : '';
    return `${icon(it.kind === 'drain' ? 'fang' : it.target === 'all' ? 'burst' : 'claw')}${was > dmg ? `<s class="was">${was}</s>` : ''}<b class="${cls}">${dmg}</b>${e.chill && !e.offered ? icon('snow') : ''}${it.hits > 1 ? `<small>×${it.hits}</small>` : ''}${target}${slot}`;
  }
  if (it.kind === 'block') return `${icon('shield')}<b>${it.amount}</b>`;
  if (it.kind === 'blockAll') return `${icon('shield')}<b>${it.amount}</b><small>${L('all', 'todos')}</small>`;
  if (it.kind === 'summon') return `${icon('egg')}<small>${L('summon', 'invoca')}</small>`;
  return stored;
}

// Tricks are drawn as badges on the enemy's sprite; the words live in a first-time tip and on long-press.
function tricksHtml(e) {
  if (!alive(e) || !e.tricks?.length) return '';
  const badge = t => {
    if (t === 'plate') return `<span class="tb tb-plate">${icon('shield')}<b>≤3</b></span>`;
    if (t === 'seal') return e.seal ? `<span class="tb tb-seal t-${e.seal}">${icon('seal')}<span class="sealsym">${symIcon(e.seal)}</span></span>` : '';
    if (t === 'thief') {
      if (e.held == null) return `<span class="tb tb-thief">${icon('up')}</span>`;
      const pct = Math.round((e.taken / THIEF_FREE) * 100);
      return `<span class="tb tb-thief held" style="--p:${pct}%">${miniFace(F().dice[e.held].face.s)}<b>${e.taken}/${THIEF_FREE}</b></span>`;
    }
    return '';
  };
  return `<div class="tricks">${e.tricks.map(badge).join('')}</div>`;
}

// Small seals on the enemy's flanks, icon and number only: its guard (and tricks) on the left, what eats at it on the right.
function enemyChips(e) {
  if (!alive(e)) return '';
  const c = (cls, ic, n) => `<span class="chip ${cls}">${icon(ic)}<b>${n}</b></span>`;
  const right = [e.poison && c('psn', 'drop', e.poison), e.chill && c('frost', 'snow', e.chill)].filter(Boolean).join('');
  return `<div class="chips l">${e.block ? c('blk', 'shield', e.block) : ''}${tricksHtml(e)}</div><div class="chips r">${right}</div>`;
}

// Flames on the heroes its shown attack will reach: what it burns for if nothing changes before the turn ends.
const flamesFacing = e => api.targetOf(e).reduce((a, h) => a + (h.flames || 0), 0);

// Enemy health, with the poison it takes when your turn ends biting into it in green, and the flames it
// will walk into when it attacks in orange.
function enemyHpHtml(e) {
  const f = F();
  const live = f.sub === 'play' && !f.arrive && alive(e);
  const psn = live ? Math.min(e.hp, e.poison) : 0;
  const fire = live ? Math.min(e.hp - psn, flamesFacing(e)) : 0;
  const pct = n => `${(100 * n) / e.max}%`;
  return `<div class="hpline"><div class="hpstack"><div class="hp"><i style="width:${pct(e.hp - psn - fire)}"></i>${fire ? `<i class="lose fire" style="left:${pct(e.hp - psn - fire)};width:${pct(fire)}"></i>` : ''}${psn ? `<i class="lose psn" style="left:${pct(e.hp - psn)};width:${pct(psn)}"></i>` : ''}<span>${e.hp}/${e.max}</span></div></div>${psn ? `<b class="psnminus">-${psn}</b>` : ''}${fire ? `<b class="fireminus">-${fire}</b>` : ''}</div>`;
}

function enemyHtml(e, i) {
  const f = F();
  const live = alive(e);
  const def = enemyDef(e);
  const lit = (f.selected != null && canOffer(e, f.dice[f.selected])) || f.offerTo === i;
  const cls = ['unit', 'enemy', !live && 'dead', f.targetKind === 'enemy' && live && 'targetable', lit && 'drop-ok', def.boss && 'boss', e.frozen && 'frozen'].filter(Boolean).join(' ');
  return `<button class="${cls}" id="e${e.uid}" data-a="enemy" data-i="${i}" data-info="enemy:${i}" ${offerOpen(e) ? `data-offer="${i}"` : ''}>
    <div class="ilbl">${live ? move(intentOf(e).label) : '&nbsp;'}</div>
    <div class="intent ${live ? '' : 'none'}">${live ? intentHtml(e) : ''}</div>
    <div class="spr-wrap"><img class="sprite" src="${SPR[def.sprite]}" alt="">${enemyChips(e)}</div>
    <div class="name">${def.name}</div>
    ${enemyHpHtml(e)}
  </button>`;
}

const oracleHere = () => S.heroes.some(h => h.id === 'oracle');

// Damage this hero takes from the enemies' shown moves, if nothing changes before the turn ends.
function incoming(h) {
  const f = F();
  if (f.sub !== 'play' || f.arrive || !alive(h)) return 0;
  return f.enemies.filter(e => alive(e) && !e.frozen).reduce((sum, e) => {
    const it = intentOf(e);
    if ((it.kind !== 'attack' && it.kind !== 'drain') || !attackTargets(e, it).includes(h)) return sum;
    const dmg = e.offered ? Math.ceil(attackDamage(e, it) / 2) : attackDamage(e, it);
    return sum + dmg * (it.hits || 1);
  }, 0);
}

// The hero's health with the coming hits previewed: what block soaks and what health is lost both blink.
function heroHpHtml(h) {
  const max = maxHp(h);
  const pct = n => `${(100 * n) / max}%`;
  const hit = incoming(h);
  const soaked = Math.min(h.block, hit);
  const lost = Math.min(h.hp, hit - soaked);
  const blk = Math.min(h.block, max);
  return `<div class="hpline"><div class="hpstack">
    <div class="blkbar ${h.block ? '' : 'empty'} ${arriving('heroes', h.id) ? 'arrive' : ''}">${h.block ? `<i style="width:${pct(blk)}"></i>${soaked ? `<i class="lose" style="left:${pct(Math.max(0, blk - soaked))};width:${pct(Math.min(soaked, blk))}"></i>` : ''}` : ''}</div>
    <div class="hp"><i style="width:${pct(h.hp - lost)}"></i>${lost ? `<i class="lose" style="left:${pct(h.hp - lost)};width:${pct(lost)}"></i>` : ''}<span>${h.hp}/${max}</span></div>
  </div>${lost ? `<b class="hpminus">-${lost}</b>` : ''}</div>`;
}

// A hero about to be hit wears a red tag with the health it will lose, and the block that soaks the rest.
// Area attacks reach every hero whatever Provoke says, so they wear their own icon.
function attackKinds(h) {
  const f = F();
  const out = { single: false, area: false };
  if (f.sub !== 'play' || f.arrive || !alive(h)) return out;
  f.enemies.filter(e => alive(e) && !e.frozen).forEach(e => {
    const it = intentOf(e);
    if ((it.kind !== 'attack' && it.kind !== 'drain') || !attackTargets(e, it).includes(h)) return;
    if (it.target === 'all') out.area = true; else out.single = true;
  });
  return out;
}

function threatHtml(h) {
  const hit = incoming(h);
  if (!hit) return '';
  const kinds = attackKinds(h);
  // The hero's own shield chip already shows the block, so the tag only says what gets through.
  return `<div class="threat">${kinds.single ? icon('claw') : ''}${kinds.area ? icon('burst') : ''}<b>-${Math.min(h.hp, hit - Math.min(h.block, hit))}</b></div>`;
}

function heroHtml(h) {
  const def = heroDef(h);
  const target = F().targetKind === 'ally' && alive(h);
  const flames = alive(h) && h.flames > 0;
  return `<button class="unit hero ${alive(h) ? '' : 'dead'} ${target ? 'targetable' : ''} ${flames ? 'aflame' : ''}" id="h${h.id}" style="--hc:${def.color}" data-a="hero" data-id="${h.id}" data-info="hero:${h.id}">
    ${threatHtml(h)}
    <span class="feet">${attackKinds(h).area ? `<i class="aring" style="background-image:url(${RING})"></i>` : ''}<img class="sprite" src="${SPR[def.sprite]}" alt=""></span>
    <div class="name">${def.name}</div>
    ${heroHpHtml(h)}
    ${h.block || flames ? `<div class="hchips">${h.block ? `<div class="hblock">${icon('shield')}${h.block}</div>` : ''}${flames ? `<div class="hflames">${icon('flames')}${h.flames}</div>` : ''}</div>` : ''}
    ${h.id === 'warden' && F().riposte && alive(h) ? `<div class="hriposte" data-info="riposte">${icon('sword')}↩${F().riposte}</div>` : ''}
    ${h.id === 'oracle' ? `<div id="mana" class="mana-chip hmana" data-info="mana">${icon('gem')}${F().mana}</div>` : ''}
  </button>`;
}

function trayHtml(f) {
  const groups = [];
  f.dice.forEach((d, i) => {
    if (groups.at(-1)?.owner !== d.owner) groups.push({ owner: d.owner, html: '' });
    groups.at(-1).html += dieHtml(d, i);
  });
  return groups.map(g => {
    const h = S.heroes.find(x => x.id === g.owner);
    return `<div class="dpair" style="--hc:${HERO_BY_ID[g.owner].color}"><div class="dpair-dice">${g.html}</div><div class="dpair-who"><img src="${SPR[heroDef(h).sprite]}" alt="">${HERO_BY_ID[g.owner].name}</div></div>`;
  }).join('');
}

function dieHtml(d, i) {
  const f = d.face;
  const fx = F();
  const sel = fx.selected === i;
  const fit = (fx.cardSel != null && fits(fx.hand[fx.cardSel], d)) || (fx.offerTo != null && canOffer(fx.enemies[fx.offerTo], d));
  const cls = ['die', `t-${f.t}`, d.gold && 'gold', fx.bless && blessable(d) && 'blessable', d.held && !d.gold && 'held', sel && 'selected', fit && 'fit', d.placed != null && 'placed', d.used && 'used', d.stolen != null && 'stolen', d.rolling && 'rolling', dieIdle(d) && 'idle']
    .filter(Boolean).join(' ');
  const v = f.t === 'blank' ? 0 : valueOf(d);
  const bonus = f.t === 'blank' || d.rolling || d.gold ? 0 : v - f.v;
  const j = d.j || { r: 0, x: 0, y: 0 };
  return `<div class="dslot ${rollingDice.has(i) ? 'wait' : ''}" data-slot="${i}" style="transform:translate(${j.x}px, ${j.y}px) rotate(${j.r}deg)">
    <button class="${cls}" style="--hc:${HERO_BY_ID[d.owner].color}" data-a="die" data-i="${i}" data-die="${i}" data-info="die:${i}">
      ${f.t === 'blank' ? BLANK : `<span class="sym">${symIcon(f.t)}</span><span class="dv">${v}</span>${kwTag(f.k)}`}
      ${bonus > 0 ? `<span class="bn">+${bonus}</span>` : ''}
      ${(d.held || d.gold) && !d.used && d.placed == null && F().rerolls > 0 ? `<span class="lockmark">${icon('lock')}</span>` : ''}
    </button>
  </div>`;
}

const OMEN_PRIZE_ICON = { three: 'card', sym: 'card', four: 'card', run: 'card', total: 'shield' };

// The goal as slots that light up as the dice match it.
// Each slot is shaped like a die: empty it shows what it asks for, filled it is a copy of the die that fills it.
function omenGoal(o) {
  const fs = omenFaces();
  const dice = F().dice.filter(d => !d.rolling);
  const got = test => dice.filter(d => test(omenFace(d.face, F().region)));
  let n = 0;
  const slot = (d, want, wantT = '') => {
    const j = n++;
    const x = d && !F().ogHide?.has(j) ? omenFace(d.face, F().region) : null;
    const th = j ? '<i class="og-th"><i></i></i>' : '';
    return x ? `<span class="og on die t-${x.t}" data-og="${j}">${th}${faceInner(x)}</span>`
      : `<span class="og want ${wantT ? `t-${wantT}` : ''}" data-og="${j}">${th}${want}</span>`;
  };
  const size = k => (k <= 4 ? '--ogs:36px;--ogg:12px;--ogz:6px' : k === 5 ? '--ogs:31px;--ogg:9px;--ogz:4px' : '--ogs:27px;--ogg:7px;--ogz:3px');
  const wrap = (k, html) => `<span class="og-slots" style="${size(k)}">${html}</span><i class="og-tail"><i></i></i>`;
  if (o.kind === 'three' || o.kind === 'four') {
    const m = got(x => x.v === o.n);
    return wrap(o.need, Array.from({ length: o.need }, (_, j) => slot(m[j], o.n)).join(''));
  }
  if (o.kind === 'sym') {
    const m = got(x => symMatch(o, x));
    return wrap(o.need, Array.from({ length: o.need }, (_, j) => slot(m[j], symIcon(o.sym), o.sym)).join(''));
  }
  if (o.kind === 'run') return wrap(4, [1, 2, 3, 4].map(v => slot(got(x => x.v === v)[0], v)).join(''));
  const shown = F().dice.filter(d => !F().sumHide?.has(d.i)).map(d => ({ i: d.i, v: omenFace(d.face, F().region).v }));
  const sum = shown.reduce((a, x) => a + x.v, 0);
  let left = o.total;
  const segs = o.done ? `<i style="width:100%"></i>` : shown.map(x => {
    const w = Math.min(x.v, left); left -= w;
    return w > 0 ? `<i class="${F().sumPour === x.i ? 'pour' : ''}" style="width:${(w / o.total) * 100}%"></i>` : '';
  }).join('');
  F().sumPour = null;
  return `<span class="og-sum ${o.done ? 'full' : ''}"><small>${L('dice sum', 'suma de dados')}<b>${o.done ? o.total : sum}/${o.total}</b></small><span class="og-bar">${segs}</span></span>`;
}

function omenMissing(o) {
  const fs = omenFaces();
  if (o.kind === 'three' || o.kind === 'four') return o.need - fs.filter(x => x.v === o.n).length;
  if (o.kind === 'sym') return o.need - fs.filter(x => symMatch(o, x)).length;
  if (o.kind === 'run') return [1, 2, 3, 4].filter(v => !fs.some(x => x.v === v)).length;
  return Math.max(0, Math.ceil((o.total - fs.reduce((a, x) => a + x.v, 0)) / 3));
}

const OMEN_SKY = '<span class="og-stars"></span><span class="og-stars b"></span><span class="og-glow"></span><span class="og-gold"></span>';
const OMEN_BURST = `<span class="og-burst"><span class="ring"></span>${Array.from({ length: 10 }, (_, k) => `<i style="--a:${k * 36 + 8}deg"></i>`).join('')}</span>`;

function omenHtml() {
  const f = F();
  const o = f.omen;
  if (!o) return f.doubles ? `<div class="omen done">${OMEN_SKY}<b>${L('OMEN', 'PRESAGIO')}</b><span class="og-prize">${icon('card')} ${L(`next ${f.doubles > 1 ? `${f.doubles} cards` : 'card'} ×2`, `${f.doubles > 1 ? `${f.doubles} cartas` : 'carta'} ×2`)}</span></div>` : '';
  const n = (f.chain || 0) + (o.done ? 0 : 1);
  const near = !o.done && omenMissing(o) === 1;
  const gold = ['three', 'sym', 'four'].includes(o.kind);
  const prize = gold ? (o.kind === 'four' ? '×2' : '') : OMEN_REWARD[o.kind].short;
  const burst = o.done && Date.now() - (o.doneAt || 0) < 400;
  const bd = burst ? `-${Date.now() - o.doneAt}ms` : '';
  // A re-render mid-burst rebuilds the bar; starting its animations where they had got to keeps them from stuttering.
  return `<div class="omen k-${o.kind} ${o.done ? 'done' : ''} ${burst ? 'burst' : ''} ${near ? 'near' : ''}" ${burst ? `style="animation-delay:${bd};--bd:${bd}"` : ''} data-info="omen">
    ${OMEN_SKY}<b>${L('OMEN', 'PRESAGIO')}${n > 1 ? ` ${n}` : ''}</b>
    <span class="og-goal">${omenGoal(o)}${burst ? OMEN_BURST : ''}</span>
    <span class="og-arrow">${o.done ? '<span class="og-check">✓</span>' : ''}</span>
    <span class="og-prize ${o.done && f.bless ? 'wait' : ''}">${gold ? `<span class="golddie ${o.done && !f.bless ? 'spent' : ''}${o.done && f.bless && goldPicked ? ' picked' : ''}"${o.done && f.bless ? ' data-a="gold"' : ''}>×3</span>` : icon(OMEN_PRIZE_ICON[o.kind])}${prize ? `<span class="og-ptxt">${prize.replace(' ', '<br>')}</span>` : ''}</span>
    ${burst ? '<span class="og-flash"></span>' : ''}
  </div>`;
}

// A filled slot is a small copy of the die in it (its face colour, symbol in the corner, number in the middle). `pv` is
// the slot a held die would fill: it shows faintly until the die is dropped.
function slotsHtml(def, values = null, { pv = -1, dice = null, snap = -1 } = {}) {
  const filled = values?.filter(x => x != null) ?? [];
  const match = def.slots.length >= 2 && !def.noReso && filled.length === def.slots.length - 1 ? filled[0] : null;
  const slots = def.slots.map((t, s) => {
    const v = values?.[s];
    const d = dice?.[s];
    return v != null
      ? `<span class="slot filled t-${d && d.face.t !== 'wild' ? d.face.t : t}${d?.gold ? ' gold' : ''}${s === pv ? ' pv' : ''}${s === snap ? ' snap' : ''}">${symIcon(t)}<b>${v}</b></span>`
      : sealedSymbols().has(t) ? `<span class="slot sealed t-${t}">${icon('seal')}</span>`
        : `<span class="slot t-${t}">${symIcon(t)}${match != null ? `<em class="match">=${match}</em>` : ''}</span>`;
  }).join('');
  const short = def.mana && S.fight && F().mana < def.mana;
  const mana = def.mana ? `<span class="slot cost ${short ? 'short' : ''}">${icon('gem')}<b>${def.mana}</b></span>` : '';
  const n = def.slots.length + (def.mana ? 1 : 0);
  return `<div class="slots n${n}">${slots}${mana}</div>`;
}

// Card text: what it does to enemies on top, what it does for the party below. Each effect's keyword and its numbers
// share one colour per concept; the words around them stay dim.
const KEY_WORDS = {
  en: {
    dmg: 'deals?|hits?|damage|takes?', blk: 'blocks?', psn: 'poison(?:ed|s)?', chill: 'chill(?:ed|s)?|freezes?|frozen|thaw',
    heal: 'heals?|revive|rises|HP', mana: 'mana', burn: 'flame cloaks?|burns?|burning|flames|ablaze', draw: 'draws?(?! attacks)|reroll',
  },
  es: {
    dmg: 'inflige|daña|golpea|daño|devuelve|reciben?', blk: 'bloquean?|bloqueo', psn: 'envenena|veneno',
    chill: 'enfría|fríos?|enfriados|congela|congélalo|deshiela', heal: 'cura|revive|PV', mana: 'maná',
    burn: 'capas? de llamas|quema|quemaduras?|arde|prenden|llamas', draw: 'roba|relanzamiento',
  },
};
const US_KEYS = new Set(['blk', 'heal', 'mana', 'draw', 'burn']);
// A keyword after one of these words, or right after a number, names an amount ("its poison", "3× chill"), not the effect.
const MENTION = /^(its|his|their|her|already|ignores|per|su|sus|del|ya|está|los|las|ignora|por)$/i;
const ADJECTIVE = /^(chilled|burning|poisoned|frozen|enfriados)$/i;
const MULT = LANG === 'es' ? 'el doble|el triple|doble|triple' : 'double|triple|twice';
const NUM = '×\\d+|\\d+×|X\\+Y(?:\\+\\d+)?|X-1|\\d*[XY](?:\\+\\d+)?|\\d+';
const TOKEN = new RegExp(`(?<![\\p{L}\\d])(?:(${Object.values(KEY_WORDS[LANG]).join('|')})|(${MULT})|(${NUM}))(?![\\p{L}\\d])`, 'giu');
const KEY_OF = Object.entries(KEY_WORDS[LANG]).map(([k, re]) => [k, new RegExp(`^(?:${re})$`, 'iu')]);
// Cards whose two halves only make sense read in order.
const ONE_SIDE = new Set(['phoenix']);
const GLUE = /^(then|or|and|luego|o|y|e)\b/i;

function clauseTokens(text) {
  const toks = [];
  const colon = text.indexOf(':');
  for (const m of text.matchAll(TOKEN)) {
    if (m[3] && /[xy]/.test(m[3])) continue;
    const at = m.index, before = text.slice(0, at).trim().split(/\s+/).pop() || '';
    if (m[1]) {
      const k = KEY_OF.find(([, re]) => re.test(m[1]))[0];
      const afterNum = new RegExp(`(?:${NUM})$`).test(before) && k !== 'mana';
      toks.push({ at, s: m[1], k, main: !MENTION.test(before) && !ADJECTIVE.test(m[1]) && !afterNum });
    } else toks.push({ at, s: m[2] || m[3], num: true, after: colon >= 0 && at > colon, mana: /^\s*(de\s+)?(mana|maná)\b/iu.test(text.slice(at + (m[2] || m[3]).length)) });
  }
  return toks;
}

function clauseHtml(text, toks, last) {
  let out = '', pos = 0;
  toks.forEach((t, i) => {
    let k = t.k;
    if (t.num) {
      const prev = toks.slice(0, i).reverse().find(x => x.main && (!t.after || x.at > text.indexOf(':')));
      const next = toks.slice(i + 1).find(x => x.main);
      k = t.mana ? 'mana' : prev?.k ?? next?.k ?? last;
    }
    const inner = t.num ? `<b class="n">${t.s}</b>` : t.s;
    out += esc(text.slice(pos, t.at)) + (k ? `<b class="key k-${k}">${inner}</b>` : inner);
    pos = t.at + t.s.length;
  });
  return out + esc(text.slice(pos));
}

const capFirst = html => html.replace(/^((?:<[^>]*>|\s)*)(\p{Ll})/u, (_, pre, ch) => pre + ch.toUpperCase());

// `split` false keeps the sentence as one line (the info sheet); true puts enemy effects above hero effects.
function cardTextHtml(id, values, mult, split = true) {
  let text = CARDS[id].desc(values, mult);
  const reso = / ?\(×2\)$/.test(text);
  text = text.replace(/ ?\(×2\)$/, '');
  const parts = [];
  for (const m of text.matchAll(/(^|, |\. |; )((?:(?!, |\. |; ).)+)/g)) {
    if (parts.length && m[1] !== '. ' && GLUE.test(m[2])) parts.at(-1).text += m[1] + m[2];
    else parts.push({ sep: m[1], text: m[2] });
  }
  let last = null;
  parts.forEach(p => {
    const act = p.text.includes(':') ? p.text.slice(p.text.indexOf(':')) : p.text;
    p.toks = clauseTokens(p.text);
    const main = clauseTokens(act).find(t => t.main);
    p.side = main ? (US_KEYS.has(main.k) ? 'us' : 'them') : null;
    p.html = clauseHtml(p.text, p.toks, last);
    last = [...p.toks].reverse().find(t => t.main)?.k ?? last;
  });
  parts.forEach((p, i) => { p.side ??= parts.slice(0, i).reverse().find(x => x.side)?.side ?? parts.slice(i + 1).find(x => x.side)?.side ?? 'them'; });
  const res = reso ? ' <b class="n">(×2)</b>' : '';
  const sides = ['them', 'us'].filter(s => parts.some(p => p.side === s));
  if (!split || sides.length < 2 || ONE_SIDE.has(id)) {
    const html = parts.map(p => p.sep + p.html).join('') + res;
    return split ? `<span class="sides"><span class="sd ${sides.length === 1 && sides[0] === 'us' ? 'us' : 'them'}">${html}</span></span>` : html;
  }
  const side = s => parts.map((p, i) => ({ p, i })).filter(x => x.p.side === s).map(({ p, i }, n, all) => {
    const joined = n && all[n - 1].i === i - 1;
    return joined ? p.sep + p.html : `${n ? '. ' : ''}${capFirst(p.html)}`;
  }).join('');
  return `<span class="sides"><span class="sd them">${side('them')}</span><span class="sd us">${side('us')}${res}</span></span>`;
}

function cardHtml(id, attrs, cls = '', values = null, mult = 1, omen = false, plus = 0, extra = {}) {
  const def = CARDS[id];
  const h = HERO_BY_ID[def.hero];
  const heroes = cardHeroes(id).map(x => HERO_BY_ID[x]);
  const live = values?.some(v => v != null);
  return `<button class="card rar-${rarityOf(id)} ${def.duo ? 'duo' : ''} ${cls}" style="--hc:${h.color}${extra.snapAge != null ? `;--snap:${-extra.snapAge}ms` : ''}" ${attrs}>
    <i class="stars"></i>${omen ? '<div class="omen-tag">×2</div>' : ''}${rarityOf(id) === 'c' ? '' : `<i class="gem">${rarityOf(id) === 'r' ? '◆◆' : '◆'}</i>`}
    ${heroes.map((x, k) => `<i class="own o${k + 1}" style="--oc:${x.color}"></i><img class="ownhead o${k + 1}" src="${SPR[x.sprite]}" alt="">`).join('')}
    <div class="cn">${def.name}${plus ? `<span class="plus">+${plus}</span>` : ''}</div>
    ${slotsHtml(def, values, extra)}
    <div class="ct ${live ? 'live' : ''}">${cardTextHtml(id, values, mult)}</div>
    ${mult > 1 ? `<div class="reso">${L('RESONANCE', 'RESONANCIA')}</div>` : ''}
  </button>`;
}

// Card text shows the numbers it would really use: the selected die is previewed in its slot, and a pending omen doubles them.
// `held` is a die being dragged; otherwise the selected die, if any, is the one previewed.
function handCardHtml(card, i, held = null) {
  const f = F();
  const d = held ?? (f.selected != null ? f.dice[f.selected] : null);
  const fitsSel = d && fits(card, d);
  const sel = d ? (fitsSel ? 'drop-ok preview' : 'drop-no') : '';
  const values = slotValues(card);
  const pv = fitsSel ? openSlot(card, d) : -1;
  if (fitsSel) values[pv] = valueOf(d) + (card.plus || 0);
  const mult = !CARDS[card.id].noReso && values.length >= 2 && values.every(x => x != null && x === values[0]) ? 2 : 1;
  const omen = f.doubles > 0 && values.length > 0 && cardPlayable(card);
  const shown = omen ? values.map(v => (v == null ? null : v * 2)) : values;
  const dice = card.slots.map((di, s) => (s === pv ? d : di == null ? null : f.dice[di]));
  const snapAge = justFilled?.uid === card.uid ? Date.now() - justFilled.at : Infinity;
  const snap = snapAge < SNAP_MS ? justFilled.slot : -1;
  const cls = [f.targeting === i && 'ready', f.cardSel === i && 'sel', !cardPlayable(card) && 'dim', card.slots.some(x => x != null) && 'partial', sel, omen && 'omen2', snap >= 0 && 'lean'].filter(Boolean).join(' ');
  // A negative delay keeps the deal-in going across the re-renders of the dice roll.
  const dealt = Date.now() - (f.dealAt || 0);
  // cardHtml writes its own style attribute, so the delay goes in data-deal and aimDeal applies it.
  const deal = dealt < DEAL_MS + i * DEAL_STAGGER ? ` data-deal="${i * DEAL_STAGGER - dealt}"` : '';
  return cardHtml(card.id, `data-a="card" data-i="${i}" data-drop="${i}" data-uid="${card.uid}" data-info="card:${i}"${deal}`, `${cls}${deal ? ' deal' : ''}${arriving('cards', card.uid) ? ' arrive' : ''}`, shown, mult, omen, card.plus, { pv, dice, snap, snapAge: snap >= 0 ? snapAge : null });
}

const nothingToPlay = () => !F().hand.some(cardPlayable) && !F().dice.some(d => F().enemies.some(e => canOffer(e, d)));
const canReroll = () => F().rerolls > 0 && F().hand.length > 0 && F().dice.some(d => !d.gold && d.placed == null && !d.used && d.stolen == null && d.face.k !== 'h');

// Only says something when the player is in the middle of an action, or stuck; otherwise the line stays empty.
function hint() {
  const f = F();
  if (f.sub === 'enemy') return L('The dead god\'s things move…', 'Las criaturas del dios muerto se mueven…');
  if (f.targeting != null) {
    return f.targetKind === 'ally' ? L('Tap a hero to shield. Tap the card to cancel.', 'Toca un héroe para protegerlo (carta: cancelar).')
      : L('Tap an enemy. Tap the card again to cancel.', 'Toca un enemigo (otra vez la carta: cancelar).');
  }
  if (f.bless && f.cardSel == null) return L('Drag the golden die onto a lit die.', 'Arrastra el dado dorado a un dado iluminado.');
  if (f.cardSel != null) return L('Tap a lit die to put it on the card.', 'Toca un dado iluminado para ponerlo en la carta.');
  if (f.offerTo != null) return L('Tap dice adding up to 4 (tap the enemy to cancel).', 'Toca dados que sumen 4 (enemigo: cancelar).');
  if (f.turn > 0 && nothingToPlay()) return canReroll() ? L('No die fits your cards. Reroll, or end your turn.', 'Ningún dado encaja. Relanza o termina tu turno.')
    : L('Nothing left to play. End your turn.', 'No queda nada que jugar. Termina tu turno.');
  return '';
}

// ---------- screens ----------

function titleScreen() {
  const saved = loadSave();
  return `<div class="screen title">
    <div class="ttl-top" data-zone="top"><h1>GODBONE</h1>
      <p class="ver">${L('prototype', 'prototipo')} <span data-a="ver">${VERSION}</span>${P.tester ? ' · tester' : ''} · ${L('working title', 'título provisional')}</p>
      <p class="tag">${L('The gods are dead. Their bones are dice.<br>Climb down into the body and roll.', 'Los dioses han muerto. Sus huesos son dados.<br>Desciende al cuerpo y tira.')}</p></div>
    <div class="ttl-menu" data-zone="menu">
      ${liveVersion ? `<div class="update"><span>${L('A new version is out', 'Hay una versión nueva')}</span><button class="btn primary small" data-a="update">${L('Update', 'Actualizar')}</button></div>` : ''}
      ${P.player.name ? `${saved ? `<button class="btn primary" data-a="continue">${L('Continue run', 'Continuar partida')}</button>` : ''}
      <button class="btn ${saved ? '' : 'primary'}" data-a="newrun">${L('New run', 'Nueva partida')}</button>`
      : `<label class="who">${L('Who\'s playing?', '¿Quién juega?')}<input id="player-name" maxlength="24" autocomplete="name" placeholder="${L('Your name', 'Tu nombre')}"></label>
      <button class="btn primary" data-a="setname">${L('Start', 'Empezar')}</button>
      <p class="sub">${L('Your name and how you play are recorded to improve the game.', 'Tu nombre y cómo juegas se registran para mejorar el juego.')}</p>`}
      <button class="btn" data-a="ossuary">${L('Ossuary', 'Osario')} <span class="cnt">${icon('bone')}${P.marrow}</span></button>
    </div>
    <div class="ttl-foot">
      <div class="langs">${[['es', 'ES'], ['en', 'EN']].map(([id, name]) => `<button class="${LANG === id ? 'on' : ''}" data-a="lang" data-id="${id}">${name}</button>`).join('')}</div>
      <button class="gear" data-a="cog" aria-label="${L('Test settings', 'Ajustes de prueba')}">${icon('gear')}</button>
    </div>
    ${S.cog ? `<div class="cog"><h3>${L('Test settings', 'Ajustes de prueba')}</h3>
      <button class="ln" data-a="runs">${L('Runs', 'Partidas')} <small>${L(`${P.runs.length} played`, `${P.runs.length} jugadas`)} ›</small></button>
      ${P.player.name ? `<button class="ln" data-a="rename">${L('Playing as', 'Jugando como')} ${esc(P.player.name)} <small>${L('change', 'cambiar')} ›</small></button>` : ''}
      ${P.tester && Object.keys(P.guide).length ? `<button class="ln" data-a="guide">${L('Guide me again', 'Guíame otra vez')} <small>›</small></button>` : ''}
      <button class="x" data-a="cog">${L('close', 'cerrar')} ✕</button></div>` : ''}
  </div>`;
}

const stars = n => `<span class="stars">${'★'.repeat(n)}${'☆'.repeat(MASTERY.length - n)}</span>`;

// One row of heroes; the one in focus shows its details below. Tap a hero to look, tap it again (or the button) to add it.
function pickScreen() {
  const list = HEROES.filter(heroAvailable);
  if (!list.some(h => h.id === S.heroView)) S.heroView = list[0].id;
  const h = HERO_BY_ID[S.heroView];
  const n = S.picked.length;
  const on = S.picked.includes(h.id);
  return `<div class="screen pick-screen">
    <button class="btn small back" data-a="title">‹ ${L('Back', 'Volver')}</button>
    <h2>${L('Choose 3 heroes', 'Elige 3 héroes')}</h2>
    <div class="party-slots">${[0, 1, 2].map(i => {
      const x = HERO_BY_ID[S.picked[i]];
      return x ? `<span class="pslot full" style="--hc:${x.color}"><img class="sprite" src="${SPR[x.sprite]}" alt="">${x.name}</span>`
        : `<span class="pslot">${i + 1}</span>`;
    }).join('')}</div>
    <div class="pick-row">${list.map(x => {
      const k = S.picked.indexOf(x.id);
      return `<button class="pick-face ${x.id === h.id ? 'focus' : ''} ${k >= 0 ? 'on' : ''}" style="--hc:${x.color}" data-a="heroview" data-id="${x.id}">
        ${k >= 0 ? `<span class="pick-mark">${k + 1}</span>` : ''}<img class="sprite" src="${SPR[x.sprite]}" alt=""><span class="pick-name">${x.name}</span></button>`;
    }).join('')}</div>
    <div class="hero-detail" style="--hc:${h.color}">${heroDetail(h)}</div>
    <div class="pick-actions">
      <button class="btn ${on || n >= 3 ? '' : 'primary'}" data-a="pick" data-id="${h.id}" ${!on && n >= 3 ? 'disabled' : ''}>${on ? L(`Remove ${h.name}`, `Quitar a ${h.name}`) : L(`Add ${h.name}`, `Añadir a ${h.name}`)}</button>
      ${n === 3 ? `<button class="btn primary" data-a="begin">${L('Descend', 'Descender')}</button>` : ''}
    </div>
  </div>`;
}

function heroDetail(h) {
  const mastered = Math.min(2, masteryLevel(h.id));
  const found = h.pool.length, locked = h.locked.length - mastered;
  const hidden = (k, cls, mark) => Array.from({ length: k }, () => `<span class="hidden-card ${cls}">${mark}</span>`).join('');
  return `<div class="pname">${h.name} ${stars(masteryLevel(h.id))} <small>${h.maxHp} ${L('HP', 'PV')}</small></div><div class="prole">${h.role}</div>
    <small>${L('Rolls 2 of these dice every turn', 'Tira 2 de estos dados cada turno')}</small>
    <div class="faces">${startingDice(h.id)[0].map(s => miniFace(s)).join('')}</div>
    <small>${L('Starting cards: your dice power them', 'Cartas iniciales: tus dados les dan fuerza')}</small>
    <div class="deck-grid">${h.deck.map(id => cardHtml(id, `data-info="rcard:${id}"`)).join('')}</div>
    <small>${L(`${found} more can turn up as rewards during your runs`, `Otras ${found} pueden salir como premio en tus partidas`)}</small>
    <div class="hidden-grid">${hidden(found, '', '?')}</div>
    ${mastered ? `<small>${L(`Unlocked by mastering ${h.name}: can turn up too`, `Desbloqueadas al dominar a ${h.name}: también pueden salir`)}</small>
    <div class="deck-grid">${h.locked.slice(0, mastered).map(id => cardHtml(id, `data-info="rcard:${id}"`)).join('')}</div>` : ''}
    ${locked > 0 ? `<small>${L(`${locked} more unlock as you master ${h.name}`, `Otras ${locked} se desbloquean al dominar a ${h.name}`)}</small>
    <div class="hidden-grid">${hidden(locked, 'locked', icon('lock'))}</div>` : ''}`;
}

// Swipe the details sideways to look at the next or previous hero.
function stepHero(dir) {
  const list = HEROES.filter(heroAvailable).map(x => x.id);
  const k = list.indexOf(S.heroView);
  S.heroView = list[(k + dir + list.length) % list.length];
  log('heroview', { hero: S.heroView, how: 'swipe' });
  render();
}
// Adding a hero moves the focus to the next hero not yet in the party.
function togglePick(id) {
  const had = S.picked.includes(id);
  if (!had && S.picked.length >= 3) return;
  S.picked = had ? S.picked.filter(x => x !== id) : [...S.picked, id];
  log('pick', { hero: id, picked: S.picked.slice() });
  if (!had && S.picked.length < 3) {
    const list = HEROES.filter(heroAvailable).map(x => x.id);
    const k = list.indexOf(id);
    S.heroView = [...list.slice(k + 1), ...list.slice(0, k)].find(x => !S.picked.includes(x)) ?? id;
  }
}
let swipeX = null, swipeY = null;
app.addEventListener('touchstart', e => {
  if (S?.phase !== 'pick' || !e.target.closest('.hero-detail')) { swipeX = null; return; }
  swipeX = e.touches[0].clientX; swipeY = e.touches[0].clientY;
}, { passive: true });
app.addEventListener('touchend', e => {
  if (swipeX == null) return;
  const dx = e.changedTouches[0].clientX - swipeX, dy = e.changedTouches[0].clientY - swipeY;
  swipeX = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) stepHero(dx < 0 ? 1 : -1);
}, { passive: true });

function partyBar() {
  return `<div class="party">${S.heroes.map(h => {
    const def = heroDef(h);
    return `<div class="pmini ${alive(h) ? '' : 'dead'}" data-info="hero:${h.id}"><img src="${SPR[def.sprite]}" alt=""><div>${hpBar(h.hp, maxHp(h))}</div></div>`;
  }).join('')}</div>`;
}

const regionShort = id => REGIONS[id].short ?? REGIONS[id].name.replace('The ', '');

function routeHtml() {
  const r = S.route;
  const seg = (name, i) => {
    const done = r.heart || i < r.ri;
    const now = !r.heart && i === r.ri;
    const dots = now ? [0, 1, 2].map(k => `<i class="${k < r.step ? 'done' : k === r.step ? 'now' : ''}"></i>`).join('')
      + `<span class="rg ${r.step === 3 ? 'now' : ''}">${icon('horns')}</span>` : '';
    return `<span class="seg ${done ? 'done' : now ? 'now' : ''}">${name}${dots ? `<span class="dots">${dots}</span>` : ''}</span>`;
  };
  const parts = [];
  for (let i = 0; i < REGIONS_PER_RUN; i++) parts.push(seg(r.regions[i] ? regionShort(r.regions[i]) : '?', i));
  parts.push(`<span class="seg ${r.heart ? 'now' : ''}">${icon('skull')}${L('Heart', 'Corazón')}</span>`);
  return `<div class="route">${parts.join('<span class="arrow">›</span>')}</div>`;
}

function regionScreen() {
  const first = S.route.ri < 0;
  const n = S.offer.length;
  return `<div class="screen region-screen">
    ${partyBar()}${routeHtml()}
    <h2>${first ? L('Where do you climb in?', '¿Por dónde entras?') : L('Deeper. Which way?', 'Más hondo. ¿Por dónde?')}</h2>
    <div class="fork">
      <div class="regions">${S.offer.map(id => {
        const R = REGIONS[id];
        return `<button class="region-card" data-a="region" data-id="${id}"><div class="rname">${R.name}</div><div class="rrule">${R.rule}</div></button>`;
      }).join('')}</div>
      <div class="road">
        ${S.offer.map((id, k) => `<button class="road-pick" data-a="region" data-id="${id}" style="left:${(k / n) * 100}%;width:${100 / n}%" aria-label="${REGIONS[id].name}"></button>`).join('')}
        <div class="road-party">${S.heroes.filter(alive).map(h => `<img src="${SPR[heroDef(h).sprite]}" alt="">`).join('')}</div>
      </div>
    </div>
  </div>`;
}

function prizeFace(t) {
  const p = PRIZES[t];
  return `<span class="door-face r-${t}">${icon(p.icon)}</span><small class="door-name">${p.name}${p.sub ? `<i>${p.sub}</i>` : ''}</small>`;
}

function doorHtml(d, i) {
  const quiet = d.prize === 'quiet';
  const known = d.kind === 'guardian' || d.kind === 'boss';
  const foes = quiet ? `<span class="door-cost">-1 ${icon('torch')}</span>`
    : known ? `<span class="foes">${d.enemies.map(e => `<img src="${SPR[ENEMIES[e].sprite]}" alt="">`).join('')}</span>`
        : '';
  return `<button class="door r-${d.prize}" data-a="door" data-i="${i}" data-info="door:${i}">
    ${foes}${prizeFace(d.prize)}</button>`;
}

function pathScreen() {
  const r = S.route;
  const fixed = fixedDoors();
  const title = r.heart ? L('The Heart', 'El Corazón') : `${REGIONS[region()].name}`;
  const text = r.heart ? L('It is still beating.', 'Todavía late.')
    : fixed ? L('The guardian of this region blocks the way down.', 'El guardián de esta región corta el paso.')
      : '';
  return `<div class="screen path-screen">
    ${partyBar()}${routeHtml()}
    <h2>${title}</h2>
    ${!r.heart ? `<p class="sub rule" data-info="region:${region()}">${REGIONS[region()].rule}</p>` : ''}
    ${text ? `<p class="center-text">${text}</p>` : ''}
    <div class="msg">${S.note || ''}</div>
    <div class="doors">${r.doors.map(doorHtml).join('')}</div>
    ${fixed ? '' : `<div class="torches"><span class="tcount" data-info="torches">${icon('torch')}<b>${r.torches}</b> ${r.torches === 1 ? L('torch', 'antorcha') : L('torches', 'antorchas')}</span><button class="btn small" data-a="torch" ${r.torches > 0 ? '' : 'disabled'}>${L('New doors', 'Otras puertas')} -1 ${icon('torch')}</button></div>`}
    <div class="map-foot"><span class="pile">${L('Deck', 'Mazo')} ${S.deck.length}</span><button class="btn small" data-a="deck">${L('Dice & deck', 'Dados y mazo')}</button></div>
  </div>`;
}

// A pixel die with toss lines, drawn like the game's icons: dark outline, lit face, shaded bottom edge.
const DIE_PIX = ['.....kkkkkkk.', '....kwwwwwwwk', '..yykwkwwwkwk', '....kwwwwwwwk', 'yyy.kwwwkwwwk', '....kwwwwwwwk', '..yykwkwwwkwk', '....kbbbbbbbk', '.....kkkkkkk.'];
const DIE_PAL = { k: '#1a1420', w: '#efe6d0', b: '#b9ad94', y: '#f2c14e' };
const DIE_SVG = `<svg class="rr-icon" viewBox="0 0 13 9" shape-rendering="crispEdges">${DIE_PIX.flatMap((row, y) => [...row].map((c, x) => (DIE_PAL[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${DIE_PAL[c]}"/>` : ''))).join('')}</svg>`;

// The battle on top, the hand right under it, and the omen, dice, Reroll and End turn in one dock under the thumb.
function fightScreen() {
  const f = F();
  const canEnd = !S.busy && f.sub === 'play';
  const showMana = f.mana > 0 || S.heroes.some(h => h.id === 'oracle');
  return `
    <div class="field">
      <div class="row enemies ${f.arrive ? 'arrive' : ''}">${f.enemies.map(enemyHtml).join('')}</div>
      <div class="msgslot"><div class="msg">${S.note || hint()}</div>${f.arrive ? arriveHtml() : ''}</div>
      <div class="row heroes">${S.heroes.map(heroHtml).join('')}</div>
      <i class="ground"></i>
    </div>
    <div class="play">
      <div class="hand-wrap"><div class="hand ${f.hand.length > 5 ? 'many' : ''}">${f.hand.map((c, i) => handCardHtml(c, i)).join('')}</div><span class="more left" hidden></span><span class="more right" hidden></span></div>
      <div class="dock">
        <div class="partyline">${omenHtml()}</div>
        <div class="tray${f.bless && goldPicked ? ' gold-picked' : ''}">${trayHtml(f)}</div>
        <div class="bottom">
          <button class="rr" data-a="reroll" ${f.rerolls && f.sub === 'play' && !S.busy ? '' : 'disabled'}>${DIE_SVG}<span class="rr-l">${L('Reroll', 'Relanzar')}</span><b class="rr-n">${f.rerolls}</b></button>
          <button class="btn primary end ${canEnd && nothingToPlay() && !canReroll() ? '' : 'calm'}" data-a="end" ${canEnd ? '' : 'disabled'}>${L('End turn', 'Fin del turno')}</button>
        </div>
      </div>
      <div class="pilecorner"><span class="pile">${showMana && !oracleHere() ? `<span id="mana" class="mana-chip" data-info="mana">${icon('gem')}${f.mana}</span> ` : ''}${f.draw.length} | ${f.discard.length}</span></div>
    </div>`;
}

// The party's health, so heal-or-card choices are made with it in view.
function partyHtml() {
  return `<div class="reward-party">${S.heroes.map(h => `<div class="pm ${alive(h) ? '' : 'dead'}" style="--hc:${heroDef(h).color}"><img class="sprite" src="${SPR[heroDef(h).sprite]}" alt="">${hpBar(h.hp, maxHp(h))}</div>`).join('')}</div>`;
}

function rewardScreen() {
  const r = S.reward;
  if (!r.cards.length) {
    return `<div class="screen center">${icon('heart').replace('class="icon"', 'class="icon huge"')}<h2>${L('The marrow mends', 'La médula sana')}</h2>${partyHtml()}
      <p>${L('Every hero heals 35%. Fallen heroes rise.', 'Cada héroe se cura un 35%. Los caídos se levantan.')}</p><button class="btn primary" data-a="card-reward" data-id="">${L('Continue', 'Continuar')}</button></div>`;
  }
  // One choice among cards, Heal and Evolve: every option is a card, tapping one marks it and the button takes it.
  const opts = [...r.cards, ...(r.mendOption ? ['mend'] : []), ...(evolvable() ? ['evolve'] : [])];
  if (!opts.includes(rewardSel)) rewardSel = null;
  const pick = id => `data-a="reward-pick" data-id="${id}"`;
  const optCard = (id, ic, hc, name, text) => `<button class="card big opt-card${rewardSel === id ? ' picked' : ''}" style="--hc:${hc}" ${pick(id)}>
    <span class="cn">${name}</span><div class="opt-art">${icon(ic)}</div><div class="ct">${text}</div></button>`;
  const takeLabel = !rewardSel ? L('Pick one', 'Elige una') : rewardSel === 'mend' ? L('Heal every hero', 'Curar a todos')
    : rewardSel === 'evolve' ? L('Evolve a card', 'Evolucionar una carta') : L(`Take ${CARDS[rewardSel].name}`, `Coger ${CARDS[rewardSel].name}`);
  return `<div class="screen center"><h2>${L('The bones yield', 'Los huesos ceden')}</h2>${partyHtml()}
    <p>${L(`Pick one of the ${opts.length}.`, `Elige una de las ${opts.length}.`)}</p>
    <div class="rewards${rewardSel ? ' has-pick' : ''}">${r.cards.map(id => cardHtml(id, `${pick(id)} data-info="rcard:${id}"`, `big${rewardSel === id ? ' picked' : ''}`)).join('')}
      ${r.mendOption ? optCard('mend', 'heart', '#e06c8a', L('Heal', 'Curar'), L('Every hero 35%', 'A cada héroe un 35%')) : ''}
      ${evolvable() ? optCard('evolve', 'sprout', '#f2c14e', L('Evolve', 'Evolucionar'), L('Upgrade a card you have', 'Mejora una carta tuya')) : ''}</div>
    <button class="btn primary take" data-a="card-reward" data-id="${rewardSel ?? ''}"${rewardSel ? '' : ' disabled'}>${takeLabel}</button>
    <button class="btn small" data-a="card-reward" data-id="">${L('Skip', 'Saltar')}</button></div>`;
}

const ENGRAVE_KIND = {
  fill: L('Fill a blank', 'Rellenar una vacía'), sharpen: L('Sharpen: +1', 'Afilar: +1'),
  graft: L('Graft another hero\'s symbol', 'Injertar el símbolo de otro héroe'), mark: L('Carve a keyword', 'Tallar una palabra clave'),
};

function engraveScreen() {
  const opts = S.engrave;
  if (!opts.length) return `<div class="screen center"><h2>${L('Nothing to engrave', 'Nada que grabar')}</h2><button class="btn primary" data-a="engrave" data-i="-1">${L('Back to the path', 'Volver al camino')}</button></div>`;
  return `<div class="screen center"><h2>${L('Engrave', 'Grabar')}</h2><p>${L('Pick one die face to change.', 'Elige una cara de dado que cambiar.')}</p>
    <div class="engraves">${opts.map((o, i) => {
      const h = HERO_BY_ID[o.hero];
      const faces = heroById(o.hero).dice[o.die];
      const k = parseFace(o.to).k;
      return `<button class="engrave" style="--hc:${h.color}" data-a="engrave" data-i="${i}">
        <div class="cn">${h.name} · ${ENGRAVE_KIND[o.kind]}</div>
        <div class="swap">${miniFace(o.from)}<span>›</span>${miniFace(o.to)}</div>
        <div class="faces">${faces.map((s, j) => miniFace(j === o.slot ? o.to : s, j === o.slot ? 'changed' : '')).join('')}</div>
        <div class="ct">${cap(faceLabel(o.from))} ${L('becomes', 'pasa a')} ${faceLabel(o.to)}${o.kind === 'mark' ? `. ${KEYWORDS[k].help}` : ''}${o.kind === 'graft' ? L(`. It now fits ${SYMBOLS[parseFace(o.to).t].name} cards.`, `. Ahora encaja en cartas de ${SYMBOLS[parseFace(o.to).t].name}.`) : ''}</div>
      </button>`;
    }).join('')}</div>
    <button class="btn small" data-a="engrave" data-i="-1">${L('Leave the dice as they are', 'Dejar los dados como están')}</button></div>`;
}

function eventScreen() {
  const ev = EVENTS[S.event.id];
  const body = S.event.result
    ? `<p>${S.event.result}</p><button class="btn primary" data-a="next">${L('Continue', 'Continuar')}</button>`
    : ev.choices.map(c => `<button class="btn choice" data-a="event" data-id="${c.act}">${c.label}</button>`).join('');
  return `<div class="screen center event"><h2>${ev.title}</h2><p class="story">${ev.text}</p>${body}</div>`;
}

function evolveScreen() {
  const ids = [...new Set(S.deck.filter(c => EVOLVE[c.id]).map(c => c.id))];
  const sel = ids.includes(evolvePick) ? evolvePick : null;
  const preview = sel
    ? `<div class="evolve-preview">${cardHtml(sel, `data-info="rcard:${sel}"`, 'big')}<span>›</span>${cardHtml(EVOLVE[sel], `data-info="rcard:${EVOLVE[sel]}"`, 'big')}</div>
      <button class="btn primary" data-a="evolve" data-id="${sel}">${L(`Evolve ${CARDS[sel].name}`, `Evolucionar ${CARDS[sel].name}`)}</button>`
    : `<p class="sub">${L('Tap a starting card to see what it becomes. One copy evolves, for the rest of the run.', 'Toca una carta inicial para ver en qué se convierte. Evoluciona una copia, el resto de la partida.')}</p>`;
  return `<div class="screen"><h2>${L('Evolve a card', 'Evolucionar una carta')}</h2>${preview}
    <div class="deck-grid">${ids.map(id => cardHtml(id, `data-a="evolve-pick" data-id="${id}"`, id === sel ? 'sel' : '')).join('')}</div>
    <div class="row-btns">${S.evolveFrom === 'reward' ? `<button class="btn small" data-a="evolve-back">${L('Back to rewards', 'Volver a las recompensas')}</button>` : ''}<button class="btn small" data-a="next">${L('Evolve nothing', 'No evolucionar nada')}</button></div></div>`;
}

// A hero's dice as they are now; identical dice show once, marked ×2.
function heroDiceHtml(h) {
  const seen = new Map();
  h.dice.forEach(d => { const k = d.join(','); seen.set(k, (seen.get(k) || 0) + 1); });
  return [...seen].map(([k, n]) => `<div class="faces">${k.split(',').map(s => miniFace(s)).join('')}${n > 1 ? `<b class="dx">×${n}</b>` : ''}</div>`).join('');
}

function deckScreen() {
  return `<div class="screen"><h2>${L('Dice & deck', 'Dados y mazo')}</h2>
    ${S.heroes.map(h => `<div class="deck-hero" style="--hc:${heroDef(h).color}"><b>${heroDef(h).name}</b>${heroDiceHtml(h)}</div>`).join('')}
    <div class="deck-grid">${S.deck.map(c => cardHtml(c.id, `data-info="rcard:${c.id}"`, '', null, 1, false, c.plus)).join('')}</div>
    <button class="btn small" data-a="back">${L('Back', 'Volver')}</button></div>`;
}

function endScreen() {
  const { win, summary, ups } = S.end;
  const unlocks = ups.map(u => {
    const def = HERO_BY_ID[u.hero];
    const what = u.level <= 2 ? L(`new card in their rewards: ${CARDS[def.locked[u.level - 1]]?.name ?? '—'}`, `carta nueva en sus recompensas: ${CARDS[def.locked[u.level - 1]]?.name ?? '—'}`)
      : L('starts runs with one blank face filled', 'empieza las partidas con una cara vacía rellena');
    return `<li>${def.name} ${L('reaches mastery', 'alcanza maestría')} ${stars(u.level)}: ${what}</li>`;
  }).join('');
  return `<div class="screen center">
    <h1>${win ? L('VICTORY', 'VICTORIA') : L('FALLEN', 'CAÍDOS')}</h1>
    <p>${win ? L('The Heartworm goes still. The god\'s heart stops beating, and its bone is yours.<br>More gods are waiting.', 'El Gusano del Corazón se queda quieto. El corazón del dios deja de latir, y su hueso es tuyo.<br>Otros dioses esperan.')
      : L(`The god keeps your bones.<br>Your party fell in ${summary.reached}.`, `El dios se queda con tus huesos.<br>Tu grupo cayó en ${whereShown(summary.reached)}.`)}</p>
    <p class="gain">+${summary.marrow} ${L('marrow', 'de médula')} ${icon('bone')} (${P.marrow} ${L('saved', 'guardada')})</p>
    ${unlocks ? `<ul class="ups">${unlocks}</ul>` : ''}
    <button class="btn primary" data-a="ossuary">${L('Ossuary', 'Osario')}</button>
    <button class="btn" data-a="newrun">${L('Descend again', 'Descender de nuevo')}</button></div>`;
}

function ossuaryScreen() {
  const list = UNLOCKS.map(u => {
    const own = unlocked(u.id);
    const blocked = u.requires && !unlocked(u.requires);
    const can = !own && !blocked && P.marrow >= u.cost;
    return `<button class="unlock ${own ? 'own' : ''}" data-a="buy" data-id="${u.id}" ${can ? '' : 'disabled'}>
      <b>${u.name}</b><span>${u.desc}</span><em>${own ? L('owned', 'comprado') : blocked ? `${L('needs', 'requiere')} ${UNLOCKS.find(x => x.id === u.requires).name}` : `${u.cost} ${icon('bone')}`}</em></button>`;
  }).join('');
  const mastery = HEROES.filter(heroAvailable).map(h => {
    const lvl = masteryLevel(h.id);
    const xp = P.mastery[h.id] || 0;
    const next = MASTERY[lvl];
    const reward = h.locked[lvl] ? `${L('new card', 'carta nueva')}: ${CARDS[h.locked[lvl]].name}` : L('a blank face filled at the start of runs', 'una cara vacía rellena al empezar las partidas');
    return `<div class="mastery" style="--hc:${h.color}"><img src="${SPR[h.sprite]}" alt=""><div><b>${h.name}</b> ${stars(lvl)}<br>
      <small>${next ? `${xp}/${next} · ${L('next', 'siguiente')}: ${reward}` : L('mastered', 'dominado')}</small></div></div>`;
  }).join('');
  return `<div class="screen">
    <h2>${L('The Ossuary', 'El Osario')}</h2>
    <p class="sub">${L('Marrow from your runs buys new things to find.', 'La médula de tus partidas compra cosas nuevas que encontrar.')} ${icon('bone')} ${P.marrow}</p>
    <div class="unlocks">${list}</div>
    <h3 class="h3">${L('Hero mastery', 'Maestría de héroes')}</h3>
    <p class="sub">${L('Each run with a hero counts. More for regions cleared and wins.', 'Cada partida con un héroe cuenta. Más por regiones superadas y victorias.')}</p>
    <div class="masteries">${mastery}</div>
    ${P.tester ? `<h3 class="h3">${L('Testing', 'Pruebas')}</h3>
    <div class="row-btns">
      <button class="btn small" data-a="refund" ${P.unlocked.length ? '' : 'disabled'}>${L('Refund unlocks', 'Devolver compras')}</button>
      <button class="btn small" data-a="wipe">${wipeArmed ? L('Tap again to erase', 'Toca otra vez para borrar') : L('Start fresh', 'Empezar de cero')}</button>
    </div>
    <p class="sub">${L('Start fresh erases marrow, unlocks and mastery. Run history and logs stay.', 'Empezar de cero borra la médula, las compras y la maestría. El historial y los registros se quedan.')}</p>` : ''}
    <button class="btn" data-a="title">${L('Back', 'Volver')}</button>
  </div>`;
}

function runsScreen() {
  const rows = P.runs.map(r => `<div class="run ${r.win ? 'win' : ''}">
    <div class="rh">${r.heroes.map(id => `<img src="${SPR[HERO_BY_ID[id].sprite]}" alt="">`).join('')}</div>
    <div><b>${r.win ? L('Victory', 'Victoria') : L('Fell', 'Caída')}</b> ${L('in', 'en')} ${whereShown(r.reached)}<br><small>${new Date(r.date).toLocaleDateString(LANG)} · ${r.activeMinutes ?? r.minutes} min · +${r.marrow} ${L('marrow', 'de médula')}${r.killer ? ` · ${[...new Set(r.killer)].map(e => ENEMIES[e].name).join(', ')}` : ''}</small></div>
  </div>`).join('');
  return `<div class="screen">
    <h2>${L('Runs', 'Partidas')}</h2>
    <div class="runs">${rows || `<p class="sub">${L('No runs yet.', 'Aún no hay partidas.')}</p>`}</div>
    ${P.tester ? `<button class="btn" data-a="export" ${P.logs.length ? '' : 'disabled'}>${L('Export logs', 'Exportar registros')}</button>` : ''}
    <button class="btn" data-a="title">${L('Back', 'Volver')}</button>
  </div>`;
}


// One fact per row: an icon, the term in bold, then what it does.
const irow = (ic, text) => {
  const m = text.match(/^([^:<]{1,28}): (.*)$/s);
  return `<div class="irow${ic ? '' : ' noic'}">${icon(ic)}<div>${m ? `<b>${m[1]}</b> ${m[2]}` : text}</div></div>`;
};

function infoFor(key) {
  const [kind, arg] = key.split(':');
  const f = S.fight;
  if (kind === 'die') {
    const d = f.dice[+arg];
    const sym = SYMBOLS[d.face.t];
    const parts = [L(`${heroName(d.owner)}'s die. ${sym.help}${d.face.t === 'blank' ? '' : ' Its color matches the slots it fits.'}`, `Dado de ${heroName(d.owner)}. ${sym.help}${d.face.t === 'blank' ? '' : ' Su color coincide con los huecos en los que encaja.'}`)];
    if (d.face.k) parts.push(`${KEYWORDS[d.face.k].name}: ${KEYWORDS[d.face.k].help}`);
    if (d.face.t !== 'blank' && valueOf(d) !== d.face.v) parts.push(L(`Rolled ${d.face.v}, counts as ${valueOf(d)} (Heavy or region).`, `Salió ${d.face.v}, cuenta como ${valueOf(d)} (Pesado o región).`));
    return [`${sym.name}${d.face.t === 'blank' ? '' : ` ${valueOf(d)}`}`, `${parts.join('<br>')}<div class="faces">${d.faces.map(s => miniFace(s)).join('')}</div>`];
  }
  if (kind === 'card' || kind === 'rcard') {
    const id = kind === 'card' ? f.hand[+arg].id : arg;
    const def = CARDS[id];
    const needs = def.slots.length
      ? `${L('Needs', 'Necesita')}: ${def.slots.map(t => `${symIcon(t)} ${SYMBOLS[t].name}`).join(' + ')}${L(` die${def.slots.length > 1 ? 's' : ''}`, '')}.`
      : L(`Costs ${def.mana} mana.`, `Cuesta ${def.mana} de maná.`);
    const reso = def.slots.length > 1 && !def.noReso ? L('<br>Same number on both dice: RESONANCE, effect ×2.', '<br>Mismo número en los dos dados: RESONANCIA, efecto ×2.') : '';
    const plus = kind === 'card' && f.hand[+arg].plus ? (def.grows ? L(`<br>Grown: deals ${f.hand[+arg].plus} more this fight.`, `<br>Crecida: inflige ${f.hand[+arg].plus} más este combate.`) : L(`<br>Carved: its dice count ${f.hand[+arg].plus} higher.`, `<br>Tallada: sus dados cuentan ${f.hand[+arg].plus} más.`)) : '';
    const who = def.duo ? L(`Duo card: needs ${def.duo.map(heroName).join(' and ')} alive`, `Carta dúo: necesita vivos a ${def.duo.map(heroName).join(' y ')}`) : L(`${heroName(def.hero)}'s card`, `Carta de ${heroName(def.hero)}`);
    const evolved = def.evolvedFrom ? L(`<br>Evolved from ${CARDS[def.evolvedFrom].name}.`, `<br>Evoluciona de ${CARDS[def.evolvedFrom].name}.`) : '';
    const owners = def.duo || [def.hero];
    const rows = [irow(def.slots.length ? null : 'gem', needs)];
    if (reso) rows.push(irow('any', reso.replace(/^<br>/, '')));
    if (plus) rows.push(irow('up', plus.replace(/^<br>/, '')));
    if (def.help) rows.push(irow(null, def.help));
    if (evolved) rows.push(irow('sprout', evolved.replace(/^<br>/, '')));
    return [def.name, `<p class="ctext big">${cardTextHtml(id, null, 1, false)}</p>${rows.join('')}<p class="foot owner">${owners.map(heroHead).join('')}${who} · ${RARITY[rarityOf(id)]}</p>`];
  }
  if (kind === 'enemy') {
    const e = f.enemies[+arg];
    const def = enemyDef(e);
    if (!alive(e)) return [def.name, L('Dead.', 'Muerto.')];
    const it = intentOf(e);
    const who = it.target === 'all' ? L('every hero', 'cada héroe') : e.target ? heroName(e.target) : L('a hero', 'un héroe');
    const dmg = attackDamage(e, it);
    const m = move(it.label);
    const next = e.frozen ? L('Frozen: skips its next turn.', 'Congelado: pierde su siguiente turno.')
      : it.kind === 'attack' ? L(`Next: ${m}, ${dmg} damage to ${who}${it.hits > 1 ? `, ${it.hits} times` : ''}.`, `Próximo: ${m}, ${dmg} de daño a ${who}${it.hits > 1 ? `, ${it.hits} veces` : ''}.`)
        : it.kind === 'drain' ? L(`Next: ${m}, drinks ${dmg} HP from ${who} and heals that much.`, `Próximo: ${m}, bebe ${dmg} PV de ${who} y se cura lo mismo.`)
          : it.kind === 'block' ? L(`Next: ${m}, gains ${it.amount} block.`, `Próximo: ${m}, gana ${it.amount} de bloqueo.`)
            : it.kind === 'blockAll' ? L(`Next: ${m}, every enemy gains ${it.amount} block.`, `Próximo: ${m}, cada enemigo gana ${it.amount} de bloqueo.`)
              : L(`Next: ${m}, calls another ${ENEMIES[it.what].name} and gains ${it.block} block.`, `Próximo: ${m}, llama a otro ${ENEMIES[it.what].name} y gana ${it.block} de bloqueo.`);
    const st = [];
    if (e.offered) st.push(['any', L('Halved: its attack this turn deals half.', 'A la mitad: su ataque de este turno hace la mitad.')]);
    if (e.paid && !e.offered) st.push(['any', L(`Offered ${e.paid} of ${OFFER_NEED}. Tap it to take the dice back.`, `Ofrecido ${e.paid} de ${OFFER_NEED}. Tócalo para recuperar los dados.`)]);
    if (e.block) st.push(['shield', L(`Block ${e.block}: absorbs damage until its next turn.`, `Bloqueo ${e.block}: absorbe daño hasta su siguiente turno.`)]);
    const to = spreadTarget(e);
    const half = e.blackDeath ? e.poison : Math.floor(e.poison / 3);
    if (e.poison) {
      st.push(['drop', L(`Poison ${e.poison}: loses that much HP at the start of its turn, then poison drops by 1.${to && e.poison > 1 ? ` If it dies, ${half} poison jumps to ${ENEMIES[to.id].name}.` : ''}`,
        `Veneno ${e.poison}: pierde esos PV al empezar su turno y luego el veneno baja 1.${to && e.poison > 1 ? ` Si muere, ${half} de veneno salta a ${ENEMIES[to.id].name}.` : ''}`)]);
    }
    if (e.chill) st.push(['snow', e.permafrost ? L(`Chill ${e.chill}: its attacks deal ${e.chill} less, never below 1. Permafrost: it never fades.`, `Frío ${e.chill}: sus ataques hacen ${e.chill} menos, nunca menos de 1. Permafrost: nunca baja.`)
      : L(`Chill ${e.chill}: its attacks deal ${e.chill} less, never below 1. Halves after each of its turns.`, `Frío ${e.chill}: sus ataques hacen ${e.chill} menos, nunca menos de 1. Se reduce a la mitad tras cada uno de sus turnos.`)]);
    if (e.frozen) st.push(['ice', L(`Frozen: skips its next turn. Brittle: hits ignore its block and Bone plate, and hits of ${BRITTLE} or more deal double.`, `Congelado: pierde su siguiente turno. Quebradizo: los golpes ignoran su bloqueo y su Coraza de hueso, y los de ${BRITTLE} o más hacen el doble.`)]);
    (e.tricks || []).forEach(t => st.push([TRICKS[t].icon, `${TRICKS[t].name}: ${TRICKS[t].help}${t === 'seal' && e.seal ? L(` Now: ${SYMBOLS[e.seal].name.toLowerCase()} slots.`, ` Ahora: huecos de ${SYMBOLS[e.seal].name.toLowerCase()}.`) : ''}`]));
    const pattern = def.pattern === 'cycle' ? L('Repeats its moves in the same order.', 'Repite sus movimientos en el mismo orden.') : L('Picks a move at random each turn.', 'Elige un movimiento al azar cada turno.');
    const nextIcon = e.frozen ? 'ice' : it.kind === 'attack' || it.kind === 'drain' ? 'claw' : it.kind === 'summon' ? 'egg' : 'shield';
    return [def.name, `${hpBar(e.hp, e.max)}<h4>${L('Next move', 'Próximo movimiento')}</h4>${irow(nextIcon, next.replace(/^(?:Next|Próximo): ([^,.]+)/, '<b>$1</b>'))}
      ${st.length ? `<h4>${L('On it now', 'Ahora tiene')}</h4>${st.map(([ic, t]) => irow(ic, t)).join('')}` : ''}<p class="foot">${pattern}</p>`];
  }
  if (kind === 'hero') {
    const h = heroById(arg);
    const def = heroDef(h);
    const rows = [];
    if (!alive(h)) rows.push(irow('skull', L('Fallen: no dice, and its cards can\'t be played until a Mend door raises it.', 'Caído: sin dados, y sus cartas no se pueden jugar hasta que una puerta de Sanar lo levante.')));
    if (h.block) rows.push(irow('shield', L(`Block ${h.block}: absorbs damage to ${def.name} only, until your next turn.`, `Bloqueo ${h.block}: absorbe daño solo de ${def.name}, hasta tu siguiente turno.`)));
    if (alive(h) && h.flames > 0) {
      rows.push(irow('flames', L(`Flame cloak ${h.flames}: every enemy whose attack hits ${def.name} takes ${h.flames} damage, through its block. ${h.eternalFlames ? 'Eternal Flame: it never drops.' : 'It drops by 1 after each enemy turn.'}`,
        `Capa de llamas ${h.flames}: cada enemigo cuyo ataque golpee a ${def.name} recibe ${h.flames} de daño, aunque tenga bloqueo. ${h.eternalFlames ? 'Llama eterna: nunca baja.' : 'Baja 1 tras cada turno enemigo.'}`)));
    }
    if (S.fight && incoming(h) > 0) rows.push(irow('claw', L(`Coming: ${incoming(h)} damage when your turn ends.`, `Recibirá: ${incoming(h)} de daño al terminar tu turno.`)));
    return [`${heroHead(h.id)}${def.name}`, `${hpBar(h.hp, maxHp(h))}${rows.join('')}<p class="role">${def.role}</p><h4>${L('Dice', 'Dados')}</h4>${heroDiceHtml(h)}`];
  }
  if (kind === 'door') {
    const d = S.route.doors[+arg];
    const known = d.kind === 'guardian' || d.kind === 'boss';
    const tricks = [...new Set((d.tricks || []).flat().concat(d.kind === 'boss' ? d.enemies.flatMap(e => ENEMIES[e].tricks || []) : []))];
    const foes = known ? `<br>${L('Enemies', 'Enemigos')}: ${d.enemies.map(e => ENEMIES[e].name).join(', ')}${tricks.length ? `<br>${tricks.map(t => `<b>${TRICKS[t].name}</b>: ${TRICKS[t].help}`).join('<br>')}` : ''}` : d.enemies ? L('<br>You find out what waits inside when you open it.', '<br>Descubres lo que espera dentro al abrirla.') : '';
    return [PRIZES[d.prize].name, `${PRIZES[d.prize].help}${foes}`];
  }
  if (kind === 'omen') {
    const o = F().omen;
    return [L('Omen', 'Presagio'), L(`Each turn the god asks for one pattern in your dice: ${omenShown(o)}. When your dice show it, you get: ${OMEN_REWARD[o.kind].text}.<br>If you still have rerolls, a new omen appears right away: chase it with your rerolls to chain rewards in the same turn. Rerolling can make it or break it. Blanks never count; wild faces count as any symbol.`,
      `Cada turno el dios pide un patrón en tus dados: ${omenShown(o)}. Cuando tus dados lo muestran, consigues: ${OMEN_REWARD[o.kind].text}.<br>Si aún te quedan relanzamientos, aparece otro presagio al momento: persíguelo con ellos para encadenar recompensas en el mismo turno. Relanzar puede conseguirlo o estropearlo. Las caras vacías nunca cuentan; los comodines cuentan como cualquier símbolo.`)];
  }
  if (kind === 'region') return [REGIONS[arg].name, REGIONS[arg].rule];
  if (kind === 'torches') {
    return [L('Torches', 'Antorchas'), L('Your torches last the whole run; you start with 2. Burn one to swap the doors in front of you for new ones, or to enter a Quiet room: no fight, something strange waits inside. Some events give you another.',
      'Tus antorchas duran toda la partida; empiezas con 2. Quema una para cambiar las puertas que tienes delante por otras, o para entrar en una sala en Calma: sin combate, con algo extraño dentro. Algunos sucesos te dan otra.')];
  }
  if (kind === 'riposte') {
    return [L('Challenge', 'Desafío'), L(`This turn every enemy attacks the Warden, and each one that hits him takes ${F().riposte} damage right after.`, `Este turno todos los enemigos atacan al Guardián, y cada uno que le golpee recibe ${F().riposte} de daño justo después.`)];
  }
  if (kind === 'mana') {
    return [L('Mana', 'Maná'), L(`Every ${icon('arc')} die you leave unused becomes 2 mana at the end of your turn. Spend it on cards with a mana cost: their damage ignores block and Bone plate. Oracle starts every fight with ${ORACLE_MANA} mana. Mana lasts the whole fight.`,
      `Cada dado ${icon('arc')} que dejas sin usar se convierte en 2 de maná al final de tu turno. Gástalo en cartas con coste de maná: su daño ignora el bloqueo y la Coraza de hueso. El Oráculo empieza cada combate con ${ORACLE_MANA} de maná. El maná dura todo el combate.`)];
  }
  return ['', ''];
}

function infoHtml() {
  if (!info) return '';
  const close = `<p class="sub">${L('Tap to close', 'Toca para cerrar')}</p>`;
  const [title, body] = infoFor(info);
  return `<div class="sheet" data-a="close"><h3>${title}</h3><div>${body}</div>${close}</div>`;
}

// Long card texts step down in size until they fit; most cards fit at the first check.
function fitCards() {
  app.querySelectorAll('.card').forEach(c => {
    const n = c.querySelector('.cn');
    if (n && n.scrollWidth > c.clientWidth - 4) n.classList.add('tight');
    for (const cls of ['fit1', 'fit2', 'fit3']) {
      if (c.scrollHeight <= c.clientHeight + 1) return;
      c.classList.add(cls);
    }
  });
}

function updateMore() {
  const hand = app.querySelector('.hand.many');
  if (!hand) return;
  const box = hand.getBoundingClientRect();
  const cards = [...hand.querySelectorAll('.card')];
  const off = side => cards.filter(c => {
    const r = c.getBoundingClientRect();
    return side === 'left' ? r.left + r.width * 0.4 < box.left : r.right - r.width * 0.4 > box.right;
  });
  for (const side of ['left', 'right']) {
    const el = app.querySelector(`.more.${side}`);
    const hidden = off(side);
    const nearestFirst = side === 'left' ? hidden.reverse() : hidden;
    const w = cards[0].offsetWidth;
    el.hidden = !hidden.length;
    el.innerHTML = nearestFirst.slice(0, 2).map((c, n) => {
      const d = 6 + n * 5;
      return `<i class="${c.classList.contains('drop-ok') ? 'fits' : ''}" style="${side}:${4 - d}px;width:${w}px;bottom:${d}px;z-index:${2 - n}"></i>`;
    }).join('');
  }
}

// An open app never reloads by itself, so ask the server which version is live and offer to load it.
// The live version is read from sw.js, which every deploy rewrites; nothing else has to be kept in sync.
let liveVersion = null, lastVersionCheck = 0;
function checkVersion() {
  if (Date.now() - lastVersionCheck < 60000) return;
  lastVersionCheck = Date.now();
  fetch('sw.js', { cache: 'no-store' }).then(r => r.text()).then(t => {
    const v = t.match(/godbone-(v[\d.]+)/)?.[1];
    if (v && v !== VERSION && v !== liveVersion) { liveVersion = v; if (S?.phase === 'title') render(); }
  }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });

function render() {
  if (!S) return;
  checkVersion();
  if (playHold) return;
  if (S.phase !== shownPhase) { shownPhase = S.phase; suppressUntil = Math.max(suppressUntil, Date.now() + 400); }
  const handScroll = app.querySelector('.hand.many')?.scrollLeft || 0;
  const screens = {
    title: titleScreen, pick: pickScreen, region: regionScreen, path: pathScreen, fight: fightScreen, reward: rewardScreen,
    engrave: engraveScreen, event: eventScreen, evolve: evolveScreen, deck: deckScreen, end: endScreen,
    ossuary: ossuaryScreen, runs: runsScreen,
  };
  app.innerHTML = screens[S.phase]() + infoHtml();
  syncBackdrop();
  const hand = app.querySelector('.hand.many');
  if (hand) { hand.scrollLeft = handScroll; hand.addEventListener('scroll', () => { updateMore(); placeCoach(); }, { passive: true }); }
  fitCards();
  aimDeal();
  updateMore();
  flushFx();
  save();
  coach();
}

// Cards being dealt start on the deck counter, so the hand visibly comes out of one shared deck.
function aimDeal() {
  const pile = app.querySelector('.pilecorner .pile')?.getBoundingClientRect();
  if (!pile) { app.querySelectorAll('.hand .card.deal').forEach(el => { el.style.animationDelay = `${el.dataset.deal}ms`; }); return; }
  app.querySelectorAll('.hand .card.deal').forEach(el => {
    el.style.animationDelay = `${el.dataset.deal}ms`;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--dx', `${pile.left + pile.width / 2 - (r.left + r.width / 2)}px`);
    el.style.setProperty('--dy', `${pile.top + pile.height / 2 - (r.top + r.height / 2)}px`);
  });
}

// ---------- guide ----------
// A first-run guide that teaches by doing: one step at a time, pointing at the thing to tap. Other taps wait until
// the step is done, except on `free` steps. Each step shows once per profile; "Skip guide" turns it off.

const coachEl = document.createElement('div');
coachEl.id = 'coach';
document.body.appendChild(coachEl);
let coachOn = null;
let guidePair = null;
// Besides dragging it, the golden die can be tapped to pick it up, then a lit die tapped to take it.
let goldPicked = false;

const $ = sel => app.querySelector(sel);
const inFight = () => S.phase === 'fight' && S.fight?.sub === 'play' && !S.busy && !S.fight.arrive;
// The first turn of a fight: where the guide teaches playing a die and the omen, if not learned yet.
const firstTurn = () => inFight() && F().turn === 1;
const usable = d => !d.used && d.placed == null && d.stolen == null && !d.rolling && d.face.t !== 'blank';

// A die and a one-slot card it fits, so the first play finishes with a single drop.
function firstPair() {
  const f = F();
  for (const [di, d] of f.dice.entries()) {
    if (!usable(d)) continue;
    const ci = f.hand.findIndex(c => CARDS[c.id].slots.length === 1 && fits(c, d) && cardPlayable(c));
    if (ci >= 0) return { di, ci };
  }
  return null;
}

// A usable die worth keeping for the omen, or else the first usable one.
function keepDice() {
  const f = F();
  const keep = f.omen && !f.omen.done ? omenKeep(f.omen, f.dice.map(d => omenFace(d.face, f.region))) : [];
  return f.dice.map((d, k) => k).filter(k => usable(f.dice[k]) && keep[k]);
}

function keepDie() {
  const unheld = keepDice().find(k => !F().dice[k].held);
  return unheld ?? keepDice()[0] ?? F().dice.findIndex(usable);
}

const omenOpen = () => firstTurn() && F().omen && !F().omen.done && F().rerolls > 0;

const GUIDE = [
  { id: 'doors', above: true, padB: 46, when: () => S.phase === 'path' && !fixedDoors(), at: () => $('.doors'),
    say: () => L('Pick a door: win its fight, take its prize. Torches, below, last the whole run: burn one for new doors.', 'Elige una puerta: gana su combate y llévate su premio. Las antorchas, abajo, duran toda la partida: quema una para cambiar de puertas.') },

  { id: 'intent', next: true, under: true, when: () => inFight() && F().selected == null && F().cardSel == null && S.heroes.some(h => incoming(h) > 0),
    at: () => $('.field'),
    say: () => {
      const hit = S.heroes.filter(x => incoming(x) > 0);
      const h = hit[0];
      if (hit.length > 1 && hit.length === S.heroes.filter(alive).length && hit.every(x => incoming(x) === incoming(h))) {
        return L(`Above each enemy: its next move (tap it for details). -${incoming(h)} on every hero is what each will lose when your turn ends, unless you block.`,
          `Encima de cada enemigo: su próximo movimiento (tócalo para ver más). -${incoming(h)} en cada héroe es lo que perderá cada uno al acabar tu turno, salvo que lo bloquees.`);
      }
      const name = HERO_BY_ID[h.id].name;
      return L(`Above each enemy: its next move (tap it for details). -${incoming(h)} on ${name} is what they'll lose when your turn ends, unless you block.`,
        `Encima de cada enemigo: su próximo movimiento (tócalo para ver más). -${incoming(h)} en ${name} es lo que perderá al acabar tu turno, salvo que lo bloquees.`);
    } },
  { id: 'play', free: true, top: true, when: () => firstTurn() && (playCount > 0 || (guidePair = firstPair())), until: () => seenAt.play != null && playCount > seenAt.play,
    at: () => $('.tray'), demo: () => guidePair && [{ el: `[data-die="${guidePair.di}"]`, press: true, carry: true }, { el: `[data-a=card][data-i="${guidePair.ci}"]`, drop: true }],
    say: () => L('Drag a die onto a card with its symbol.', 'Arrastra un dado a una carta con su símbolo.') },
  // The omen is taught in two acts, each waiting for its own gesture: keep the dice that already fit, then reroll the rest.
  { id: 'omen', above: true, allow: '.tray, [data-a=card], [data-a=reroll]', when: () => omenOpen() && keepDice().length > 0, until: () => rollCount > (seenAt.omen ?? rollCount) || keepDice().some(k => F().dice[k].held),
    at: () => $('.omen'), demo: () => [{ el: `[data-die="${keepDie()}"]`, press: true }],
    say: () => L('OMEN: get these dice to win the prize on its right. Tap the dice that already fit to keep them.', 'PRESAGIO: consigue estos dados y gana el premio de su derecha. Toca los dados que ya encajan para guardarlos.') },
  { id: 'bless', free: true, above: true, when: () => inFight() && F().bless && F().sub === 'play' && $('.die.blessable'), until: () => !F().bless,
    at: () => $('.og-prize'), demo: () => [{ el: '.og-prize.wait .golddie', press: true, carry: true }, { el: '.die.blessable', drop: true }],
    say: () => L('Omen won! Drag the golden die onto a lit die: it triples.', '¡Presagio cumplido! Arrastra el dado dorado a un dado iluminado: se triplica.') },
  { id: 'reroll', above: true, allow: '.tray, [data-a=card], [data-a=reroll]', when: () => omenOpen() && (P.guide.omen || !keepDice().length), until: () => seenAt.reroll != null && rollCount > seenAt.reroll,
    at: () => $('[data-a=reroll]'), tipAbove: () => $('.omen'), demo: () => [{ el: '[data-a=reroll]', press: true }],
    say: () => L('Now Reroll: kept dice stay, the rest roll again.', 'Ahora relanza: los dados guardados se quedan y el resto vuelve a rodar.') },

  { id: 'fallen', keep: true, next: true, under: true, when: () => inFight() && S.heroes.some(h => !alive(h)), at: () => $('.row.heroes .unit.dead'),
    say: () => L('A fallen hero has no dice or cards until a Mend door raises them.', 'Un héroe caído no tiene dados ni cartas hasta que una puerta de Sanar lo levante.') },
  { id: 'sealed', keep: true, next: true, when: inFight, at: () => $('.hand .slot.sealed'),
    say: () => L('Seal: this enemy blocks this symbol for the turn. Play your other dice.', 'Sello: este enemigo bloquea este símbolo durante el turno. Juega tus otros dados.') },
  { id: 'offering', keep: true, next: true, when: inFight, at: () => $('.offer-slot:not(.done)'),
    say: () => L('Offering: tap this enemy, then dice adding up to 4. Its hit is halved.', 'Ofrenda: toca este enemigo y luego dados que sumen 4. Su golpe se reduce a la mitad.') },
  { id: 'thief', keep: true, next: true, when: inFight, at: () => $('.tb-thief.held'),
    say: () => L(`Thief: it stole a die. Hit it for ${THIEF_FREE} this turn to get it back.`, `Ladrón: te ha robado un dado. Hazle ${THIEF_FREE} de daño este turno para recuperarlo.`) },
  { id: 'plate', keep: true, next: true, when: inFight, at: () => $('.tb-plate'),
    say: () => L('Bone plate: hits of 3 or less do nothing. Hit for 4+, or use poison, a flame cloak or freeze.', 'Coraza de hueso: los golpes de 3 o menos no hacen nada. Golpea por 4+, o usa veneno, capa de llamas o hielo.') },
  { id: 'resohint', next: true, when: () => inFight() && F().resoCard && F().turn === 2 && F().hand.some(c => c.id === F().resoCard && c.slots.every(x => x == null)),
    at: () => $(`[data-a=card][data-i="${F().hand.findIndex(c => c.id === F().resoCard)}"]`),
    say: () => L('RESONANCE: put dice showing the same number in both slots and this card counts double.', 'RESONANCIA: pon dados con el mismo número en los dos huecos y esta carta vale el doble.') },
  { id: 'reso', next: true, top: true, when: () => inFight() && F().resoNew && !P.guide.resohint, at: () => $('.hand'),
    say: () => L('RESONANCE: both dice showed the same number, so the card worked twice as hard.', 'RESONANCIA: los dos dados mostraban el mismo número, así que la carta valió el doble.') },
];

function guideDone(st, how) {
  P.guide[st.id] = true;
  saveProfile();
  log('guide', { step: st.id, how });
}

const coachShown = new Set();
let playCount = 0, rollCount = 0;
const seenAt = {};
function coach() {
  coachOn = null;
  if (S?.phase && !info && !S.busy) {
    for (const st of GUIDE) {
      if (P.guide[st.id] || (P.guide.off && !st.keep) || !st.when()) continue;
      if (st.until?.()) { guideDone(st, 'done'); continue; }
      const el = st.at();
      if (!el) continue;
      coachOn = { st, el };
      break;
    }
  }
  const id = coachOn?.st.id ?? null;
  if (id && !coachShown.has(id)) {
    coachShown.add(id);
    seenAt[id] = { play: playCount, omen: rollCount, reroll: rollCount }[id];
    log('guide', { step: id, how: 'shown' });
  }
  placeCoach();
}

const coachBox = document.createElement('div');
const ghostBox = document.createElement('div');
coachEl.append(coachBox, ghostBox);
let ghostKey = '';

function placeCoach() {
  document.body.classList.toggle('coaching', !!coachOn);
  if (!coachOn) { coachBox.innerHTML = ''; placeGhost(null); return; }
  const { st, el } = coachOn;
  // A tip on a card still being dealt is placed again once the card has landed.
  el.closest('.card.deal')?.getAnimations?.().forEach(a => a.finished.then(() => { if (coachOn?.el === el) placeCoach(); }, () => {}));
  const r = el.getBoundingClientRect();
  // In a fight the tip sits in the gap between enemies and heroes, so the enemies' next moves stay in sight.
  const gap = !st.under && S.phase === 'fight' && $('.row.enemies')?.getBoundingClientRect();
  const below = st.top || st.below || !st.above && (gap || r.top + r.height / 2 < innerHeight / 2);
  const pad = 4, padB = st.padB || 0;
  const top = st.top ? (gap ? gap.bottom + 4 : 4) : st.under ? r.bottom + 8 : gap ? gap.bottom + 6 : r.bottom + padB + 12;
  coachBox.innerHTML = `${st.top ? '' : `<div class="coach-ring ${st.free ? 'free' : ''}" style="left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + padB + pad * 2}px"></div>`}
    <div class="coach-tip ${below ? 'below' : 'above'} ${st.top ? 'compact' : ''}" style="${below ? `top:${top}px` : `bottom:${innerHeight - (st.tipAbove?.() ?? el).getBoundingClientRect().top + 12}px`}">
      <p>${st.say()}</p>
      <div class="coach-btns"><button data-coach="skip">${L('Skip guide', 'Saltar guía')}</button>${st.next ? `<button class="btn tiny" data-coach="next">${L('Got it', 'Entendido')}</button>` : ''}</div>
    </div>`;
  placeGhost(st.demo?.());
}

// A looping ghost hand that acts the move out on the real screen: press a die and carry it to a card, or tap then tap.
function placeGhost(steps) {
  // Dice mid-fall report moving boxes; drawing the hand then would leave its tap rings strewn along their path.
  if ($('.dslot.wait')) return;
  const pts = (steps || []).map(p => ({ ...p, r: $(p.el)?.getBoundingClientRect() })).filter(p => p.r);
  const key = pts.map(p => `${p.el}@${Math.round(p.r.left)},${Math.round(p.r.top)}`).join('|');
  if (key === ghostKey) return;
  ghostKey = key;
  ghostBox.innerHTML = '';
  if (!pts.length) return;
  const at = p => `translate(${Math.round(p.r.left + p.r.width / 2 - 9)}px, ${Math.round(p.r.top + p.r.height / 2 - 2)}px)`;
  const carried = pts[0].carry ? $(pts[0].el)?.outerHTML.replace(/ (data-[a-z]+|id)="[^"]*"/g, '') : '';
  ghostBox.innerHTML = `<div class="coach-hand">${carried ? `<div class="ghost-die">${carried}</div>` : ''}<img src="${SPR.hand}" alt=""></div>`;
  const g = ghostBox.firstChild;
  const [a, b = a] = pts;
  const press = (t, p, s) => ({ offset: t, transform: `${at(p)} scale(${s})` });
  const tapTap = !a.carry;
  g.animate(tapTap ? [
    { offset: 0, opacity: 0, transform: `${at(a)} scale(1)` },
    { offset: 0.1, opacity: 1, transform: `${at(a)} scale(1)` },
    press(0.2, a, 0.8), press(0.3, a, 1),
    { offset: 0.4, opacity: 0, transform: `${at(a)} scale(1)` },
    { offset: 0.5, opacity: 0, transform: `${at(b)} scale(1)` },
    { offset: 0.6, opacity: 1, transform: `${at(b)} scale(1)` },
    press(0.7, b, 0.8), press(0.8, b, 1),
    { offset: 0.9, opacity: 1, transform: `${at(b)} scale(1)` },
    { offset: 1, opacity: 0, transform: `${at(b)} scale(1)` },
  ] : [
    { offset: 0, opacity: 0, transform: `${at(a)} scale(1)` },
    { offset: 0.1, opacity: 1, transform: `${at(a)} scale(1)` },
    press(0.2, a, 0.85), press(0.3, a, 0.85),
    press(0.65, b, 0.85), press(0.75, b, 1),
    { offset: 0.85, opacity: 1, transform: `${at(b)} scale(1)` },
    { offset: 1, opacity: 0, transform: `${at(b)} scale(1)` },
  ], { duration: 2600, iterations: Infinity });
  if (tapTap) [[a, 0.2], [b, 0.7]].forEach(([p, t]) => {
    const ring = document.createElement('div');
    ring.className = 'coach-tap';
    ring.style.translate = `${Math.round(p.r.left + p.r.width / 2)}px ${Math.round(p.r.top + p.r.height / 2)}px`;
    ghostBox.append(ring);
    ring.animate([{ opacity: 0, scale: 0.3 }, { opacity: 0, scale: 0.3, offset: t }, { opacity: 1, scale: 0.5, offset: t + 0.01 }, { opacity: 0, scale: 1.4, offset: t + 0.12 }, { opacity: 0, scale: 1.4 }],
      { duration: 2600, iterations: Infinity });
  });
  const die = g.querySelector('.ghost-die');
  if (die) die.animate([{ opacity: 0 }, { opacity: 0, offset: 0.19 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0, offset: 0.71 }, { opacity: 0 }], { duration: 2600, iterations: Infinity });
}

// Taps outside the pointed thing are held back while a step waits, so the guide can't be lost mid-step.
function guardTap(e) {
  if (!coachOn) return;
  const btn = e.target.closest?.('[data-coach]');
  if (btn) {
    if (e.type !== 'click') return;
    const { st } = coachOn;
    if (btn.dataset.coach === 'skip') { P.guide.off = true; saveProfile(); log('guide', { step: st.id, how: 'skip' }); coachOn = null; placeCoach(); render(); }
    else { guideDone(st, 'next'); coach(); }
    return;
  }
  if (e.target.closest?.('.sheet')) return;
  const inside = coachOn.el.contains(e.target);
  if (inside && e.type === 'click' && e.target.closest('[data-a]') && !coachOn.st.next && !coachOn.st.until) guideDone(coachOn.st, 'tap');
  if (inside || coachOn.st.free || (coachOn.st.allow && e.target.closest?.(coachOn.st.allow))) return;
  e.stopPropagation();
  e.preventDefault();
}
['pointerdown', 'click'].forEach(t => document.addEventListener(t, guardTap, true));
addEventListener('resize', () => placeCoach());

// ---------- input ----------

let press = null;
let suppressUntil = 0;
let shownPhase = null;

function canDrag(i) {
  const f = S.fight;
  if (!f || S.phase !== 'fight' || S.busy || f.sub !== 'play') return false;
  const d = f.dice[i];
  return d && !d.used && d.placed == null && d.stolen == null && d.face.t !== 'blank';
}

// Each hand card is redrawn for the held die, so the ones it fits preview it in their slot and text.
function markDrops(d) {
  app.querySelectorAll('[data-drop]').forEach(el => {
    const i = +el.dataset.drop;
    el.outerHTML = handCardHtml(F().hand[i], i, d);
  });
  fitCards();
  app.querySelectorAll('[data-offer]').forEach(el => {
    if (canOffer(F().enemies[+el.dataset.offer], d)) el.classList.add('drop-ok');
  });
  updateMore();
}
const clearDrops = () => { app.querySelectorAll('.drop-ok, .drop-no, .drop-hover').forEach(el => el.classList.remove('drop-ok', 'drop-no', 'drop-hover')); updateMore(); };

app.addEventListener('contextmenu', e => e.preventDefault());

app.addEventListener('pointerdown', e => {
  if (info || !e.isPrimary) return;
  press?.ghost?.remove();
  const infoEl = e.target.closest('[data-info]');
  const dieEl = e.target.closest('[data-die]');
  const goldEl = S?.fight?.bless && S.fight.sub === 'play' ? e.target.closest('.og-prize.wait .golddie') : null;
  press = { x: e.clientX, y: e.clientY, dieEl, goldEl, dragging: false, timer: null };
  if (infoEl) {
    press.timer = setTimeout(() => {
      if (!press || press.dragging) return;
      info = infoEl.dataset.info;
      suppressUntil = Date.now() + 600;
      press = null;
      render();
    }, 420);
  }
});

window.addEventListener('pointermove', e => {
  if (!press || !e.isPrimary) return;
  if (!press.dragging) {
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) return;
    clearTimeout(press.timer);
    if (press.goldEl) startGoldDrag(press);
    else if (!press.dieEl || !canDrag(+press.dieEl.dataset.die)) { clearDrops(); press = null; return; }
    else startDrag(press);
  }
  moveDrag(press, e);
});

window.addEventListener('pointerup', e => {
  if (!press || !e.isPrimary) return;
  clearTimeout(press.timer);
  if (press.dragging) { endDrag(press, e); suppressUntil = Date.now() + 250; } else clearDrops();
  press = null;
});

window.addEventListener('pointercancel', e => {
  if (!press || !e.isPrimary) return;
  clearTimeout(press.timer);
  if (press.dragging) { press.ghost.remove(); render(); } else clearDrops();
  press = null;
});

function startDrag(p) {
  const i = +p.dieEl.dataset.die;
  p.dragging = true;
  p.die = i;
  const r = p.dieEl.getBoundingClientRect();
  p.ghost = p.dieEl.cloneNode(true);
  p.ghost.classList.add('ghost');
  p.ghost.style.width = `${r.width}px`;
  p.ghost.style.height = `${r.height}px`;
  fxLayer.appendChild(p.ghost);
  p.dieEl.classList.add('lifted');
  clearDrops();
  markDrops(F().dice[i]);
}

function startGoldDrag(p) {
  p.dragging = true;
  const r = p.goldEl.getBoundingClientRect();
  p.ghost = p.goldEl.cloneNode(true);
  p.ghost.classList.add('ghost');
  Object.assign(p.ghost.style, { width: `${r.width}px`, height: `${r.height}px` });
  fxLayer.appendChild(p.ghost);
  p.goldEl.classList.add('lifted');
}

const goldTarget = e => document.elementFromPoint(e.clientX, e.clientY - 30)?.closest('.die.blessable[data-die]');

function moveDrag(p, e) {
  p.ghost.style.left = `${e.clientX}px`;
  p.ghost.style.top = `${e.clientY - 30}px`;
  if (p.goldEl) {
    app.querySelectorAll('.drop-hover').forEach(el => el.classList.remove('drop-hover'));
    goldTarget(e)?.classList.add('drop-hover');
    return;
  }
  const under = document.elementFromPoint(e.clientX, e.clientY - 30)?.closest('[data-drop], [data-offer]');
  app.querySelectorAll('.drop-hover').forEach(el => el.classList.remove('drop-hover'));
  if (under?.classList.contains('drop-ok')) under.classList.add('drop-hover');
}

function endDrag(p, e) {
  p.ghost.remove();
  if (p.goldEl) {
    const t = goldTarget(e);
    return t ? blessDie(+t.dataset.die, true) : render();
  }
  const under = document.elementFromPoint(e.clientX, e.clientY - 30)?.closest('[data-drop], [data-offer]');
  // While the guide waits for a reroll, a die dragged from the tray goes back instead of onto a card.
  if (!under?.classList.contains('drop-ok') || coachOn?.st.allow) render();
  else if (under.dataset.offer != null) offer(p.die, +under.dataset.offer);
  else placeDie(p.die, +under.dataset.drop);
}

const ROOM_DONE = ['event', 'evolve'];

// A tap opens the info sheet on things a tap would not act on: units outside targeting, chips, the party, torches.
// Dice, cards, doors and rewards act on a tap, so there it stays a long press.
function tapOpensInfo(infoEl, el) {
  if (!el) return true;
  const a = el.dataset.a;
  if (a !== 'enemy' && a !== 'hero') return false;
  const f = S.fight;
  if (!f || f.sub !== 'play') return true;
  if (a === 'hero') return f.targeting == null || f.targetKind !== 'ally';
  const e = f.enemies[+el.dataset.i];
  return f.targeting == null && !offerOpen(e) && !(e.paid && !e.offered);
}

let verTaps = 0, verAt = 0;
app.addEventListener('click', e => {
  if (Date.now() < suppressUntil) return;
  if (info) { info = null; return render(); }
  const el = e.target.closest('[data-a]');
  const infoEl = e.target.closest('[data-info]');
  if (infoEl && !S.busy && tapOpensInfo(infoEl, el)) {
    info = infoEl.dataset.info;
    log('info', { key: info.split(':')[0], how: 'tap' });
    return render();
  }
  if (!el) return;
  const a = el.dataset.a;
  const i = +el.dataset.i;
  const id = el.dataset.id;
  if (a !== 'wipe') wipeArmed = false;
  if (S.busy) return;
  S.note = '';
  const actions = {
    update: () => { log('update', { from: VERSION, to: liveVersion }); upload(); location.reload(); },
    continue: () => { const s = loadSave(); if (s) { S = s.S; uid = s.uid; S.busy = false; S.activeSince = null; resumeClock('continue'); if (S.fight?.arrive) { S.fight.arrive = false; startTurn(true); } log('device', { ...device(), version: VERSION }); upload(); render(); } },
    newrun: () => { preRun.length = 0; S = { phase: 'pick', picked: [] }; render(); },
    setname: () => {
      const name = document.getElementById('player-name').value.trim();
      if (!name) return;
      P.player.name = name;
      saveProfile();
      render();
    },
    ver: () => {
      verTaps = Date.now() - verAt < 1500 ? verTaps + 1 : 1;
      verAt = Date.now();
      if (verTaps < 5) return;
      verTaps = 0; P.tester = !P.tester; saveProfile(); render();
    },
    rename: () => { P.player.name = ''; S.cog = false; saveProfile(); render(); },
    cog: () => { S.cog = !S.cog; render(); },
    lang: () => { if (id === LANG) return; P.lang = id; saveProfile(); location.reload(); },
    pick: () => { togglePick(id); render(); },
    begin: () => { if (S.picked.length === 3) { newRun(S.picked); render(); } },
    region: () => chooseRegion(id),
    door: () => enterDoor(i),
    torch: burnTorch,
    deck: () => { S.phase = 'deck'; render(); },
    back: () => { S.phase = 'path'; render(); },
    die: () => tapDie(i),
    card: () => tapCard(i),
    enemy: () => tapEnemy(i),
    hero: () => tapHero(id),
    heroview: () => {
      if (S.heroView === id) togglePick(id);
      else { S.heroView = id; log('heroview', { hero: id }); }
      render();
    },
    guide: () => { P.guide = {}; P.scriptDone = false; P.omenRigged = false; P.omenLearned = 0; saveProfile(); log('guide', { step: 'all', how: 'restart' }); render(); },
    gold: () => { if (F()?.bless) { goldPicked = !goldPicked; log('gold_pick', { on: goldPicked }); render(); } },
    reroll,
    end: endTurn,
    'card-reward': () => takeCard(id),
    'reward-pick': () => { if (S.phase === 'reward') { rewardSel = rewardSel === id ? null : id; log('reward_pick', { id: rewardSel }); render(); } },
    engrave: () => takeEngrave(i),
    event: () => eventChoice(id),
    evolve: () => evolveCard(id),
    'evolve-back': () => { if (S.phase === 'evolve' && S.evolveFrom === 'reward') { log('evolve_back', {}); S.phase = 'reward'; S.evolveFrom = null; evolvePick = null; render(); } },
    'evolve-pick': () => { if (S.phase === 'evolve') { evolvePick = id; render(); } },
    next: () => { if (ROOM_DONE.includes(S.phase)) advance(); },
    ossuary: () => { if (!S.log || S.phase === 'end') { S = { phase: 'ossuary' }; render(); } },
    runs: () => { S = { phase: 'runs' }; render(); },
    title: () => { S = { phase: 'title' }; render(); },
    buy: () => buy(id),
    refund: refundUnlocks,
    wipe: wipeProgress,
    export: exportLogs,
  };
  watchTap(a, e.timeStamp);
  actions[a]?.();
});

// Time from the tap to the next painted frame; 100 ms is roughly where a delay starts to feel slow.
// Frames pause while the app is hidden, so a tap followed by leaving the app isn't counted.
const SLOW_TAP_MS = 100;
function watchTap(action, at) {
  const run = S.log ? S : null;
  if (!run) return;
  const where = { phase: S.phase, enemies: S.fight?.enemies.length ?? 0, hand: S.fight?.hand.length ?? 0 };
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const ms = Math.round(performance.now() - at);
    if (ms >= SLOW_TAP_MS && run === S && !document.hidden) log('slow', { action, ms, ...where });
  }));
}

S = { phase: 'title' };
render();
// A fight with the Saint already fallen, so the cards of a fallen hero can be watched going to the discard.
// &guide=1 also shows the guide's tip for it, as on the first time it happens.
if (SCENE === 'fallen') {
  const q = new URLSearchParams(location.search);
  P = { marrow: 0, unlocked: [], mastery: {}, runs: [{ id: 'scene' }], logs: [], player: { id: 'scene', name: 'scene' }, lang: q.get('lang') || LANG,
    guide: q.get('guide') ? { off: true } : { off: true, fallen: true }, omenLearned: 3, omenRigged: true, scriptDone: true };
  saveProfile();
  newRun(['warden', 'saint', 'rime']);
  chooseRegion(S.offer.includes('ribcage') ? 'ribcage' : S.offer[0]);
  S.heroes.find(h => h.id === 'saint').hp = 0;
  startFight('normal', ['priest', 'knight'], 'card');
  render();
}

// Read-only view for tools/check's browser test; only exists when the page is opened with ?e2e.
if (globalThis.location?.search.includes('e2e')) {
  window.__e2e = {
    get S() { return S; }, get P() { return P; }, get coach() { return coachOn?.st.id ?? null; }, guidePair: () => guidePair,
    keepDie, usable, fits, cardPlayable, version: VERSION,
    // The test party is healed between fights, so a plain player reaches the guardian every time.
    mend: () => { S.heroes.forEach(h => { h.hp = maxHp(h); }); render(); },
    low: () => S.heroes.some(h => h.hp < maxHp(h) * 0.4),
  };
}
requestAnimationFrame(() => { loadMs = Math.round(performance.now()); });
resendLogs();
