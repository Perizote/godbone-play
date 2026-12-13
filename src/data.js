// Face codes: symbol letter + value + optional keyword. a=attack d=defend p=poison f=frost m=arcane, '*3' wild 3,
// '-' blank. Keyword suffix (see KEYWORDS), e.g. 'a3e'.
const LETTER = { a: 'atk', d: 'def', p: 'psn', f: 'frost', m: 'arc', '*': 'wild' };
const CODE = Object.fromEntries(Object.entries(LETTER).map(([k, v]) => [v, k]));

export function parseFace(s) {
  if (s === '-') return { t: 'blank', v: 0, k: '', s };
  const [, l, n, k] = s.match(/^([adpfm*])(\d*)([vgehls]?)$/);
  return { t: LETTER[l], v: +(n || 3), k, s };
}

export const faceString = (t, v, k = '') => (t === 'blank' ? '-' : `${CODE[t]}${v}${k}`);

export const KEYWORDS = {
  v: { name: 'Venom', help: 'When this face is used, it also poisons an enemy 2.' },
  g: { name: 'Guard', help: 'When this face is used, its hero gains 3 block.' },
  e: { name: 'Echo', help: 'After this face is used, the die comes back to the tray once per turn.' },
  h: { name: 'Heavy', help: 'Counts 2 higher, but once rolled it can\'t be rerolled that turn.' },
  l: { name: 'Lucky', help: 'Rolling this face gives +1 reroll (once per turn).' },
  s: { name: 'Keen', help: 'Damage from a card using this face ignores block.' },
};

export function faceScore(s) {
  const f = parseFace(s);
  return f.t === 'blank' ? -1 : f.t === 'wild' ? f.v + 3 : f.v;
}

export const SYMBOLS = {
  atk: { name: 'Attack', icon: 'sword', help: 'Fits ⚔ slots.' },
  def: { name: 'Defend', icon: 'shield', help: 'Fits shield slots.' },
  psn: { name: 'Poison', icon: 'drop', help: 'Fits poison slots.' },
  frost: { name: 'Frost', icon: 'snow', help: 'Fits frost slots.' },
  arc: { name: 'Arcane', icon: 'arc', help: 'Fits arcane slots. If unused at the end of your turn, it becomes 2 mana.' },
  wild: { name: 'Wild', icon: 'star', help: 'Fits any slot.' },
  blank: { name: 'Blank', icon: null, help: 'Does nothing. Engrave it into something better at a fire.' },
  any: { name: 'Any', icon: 'any', help: 'Takes any die that is not blank.' },
};

export const HEROES = [
  {
    id: 'warden', name: 'Warden', maxHp: 34, sprite: 'warden', color: '#d9a066',
    role: 'The tank. Big hits and shields, and he can pull enemy attacks onto himself.',
    dice: [['a2', 'a3', 'a4', 'd2', 'd3', '-'], ['a2', 'a3', 'a4', 'd2', 'd3', '-']],
    boons: ['a4', 'a5', 'd4'],
    deck: ['strike', 'strike', 'guard', 'provoke'],
    pool: ['crush', 'cleave', 'shieldWall', 'hammerfall', 'brace', 'shieldBash', 'challenge', 'lastStand'],
    locked: ['vengeance', 'bulwark'],
  },
  {
    id: 'saint', name: 'Saint', maxHp: 24, sprite: 'saint', color: '#a3c94a',
    role: 'Poison that hurts every turn and spreads when its victim dies. Heals the party a little.',
    dice: [['p1', 'p2', 'p2', 'd1', 'd2', '-'], ['p1', 'p2', 'p2', 'd1', 'd2', '-']],
    boons: ['p3', 'p4', 'd3'],
    deck: ['blight', 'mend', 'mercy', 'miasma'],
    pool: ['contagion', 'rotBurst', 'pestilence', 'sanctuary', 'absolve', 'plagueWind', 'blackDeath', 'miracle'],
    locked: ['lastRites', 'epidemic'],
  },
  {
    id: 'rime', name: 'Rime', maxHp: 24, sprite: 'rime', color: '#7fd0e0',
    role: 'Chills enemies so they hit softer, then shatters them for triple damage.',
    dice: [['f1', 'f2', 'f3', 'f2', 'a2', '-'], ['f1', 'f2', 'f3', 'f2', 'a2', '-']],
    boons: ['f3', 'f4', 'a3'],
    deck: ['frostbite', 'frostbite', 'iceWard', 'shatter'],
    pool: ['deepFreeze', 'blizzard', 'icicle', 'frostArmor', 'glaciate', 'frostMirror', 'permafrost', 'glassStorm'],
    locked: ['coldSnap', 'avalanche'],
  },
  {
    id: 'oracle', name: 'Oracle', maxHp: 24, sprite: 'oracle', color: '#b48ee0',
    role: 'Spells: saves up mana to cast big spells that ignore armor.',
    dice: [['m1', 'm2', 'm3', 'm2', 'd1', '-'], ['m1', 'm2', 'm3', 'm2', 'd1', '-']],
    boons: ['m3', 'm4', 'd2'],
    deck: ['bolt', 'channel', 'ward', 'starfall'],
    pool: ['comet', 'echo', 'siphon', 'manaShield', 'insight', 'empower', 'recall', 'cataclysm'],
    locked: ['foresight', 'overload'],
  },
  {
    id: 'pyre', name: 'Pyre', maxHp: 27, sprite: 'pyre', color: '#e07a2e', unlock: 'pyre',
    role: 'Covers your heroes in a flame cloak: an enemy that hits them gets burned.',
    dice: [['a1', 'a2', 'a3', 'a2', 'd2', '-'], ['a1', 'a2', 'a3', 'a2', 'd2', '-']],
    boons: ['a3', 'a4', 'd3'],
    deck: ['ember', 'ember', 'smolder', 'flashpoint'],
    pool: ['wildfire', 'ashCloud', 'immolate', 'scorch', 'fanFlames', 'detonate', 'inferno', 'eternalFlame'],
    locked: ['firewall', 'phoenix'],
  },
];

// Each hero's main symbol, used when grafting it onto another hero's die.
export const MAIN_SYMBOL = { warden: 'atk', saint: 'psn', rime: 'frost', oracle: 'arc', pyre: 'atk' };

// Runs needed with a hero for each mastery level.
export const MASTERY = [3, 8, 15];

export const HERO_BY_ID = Object.fromEntries(HEROES.map(h => [h.id, h]));

// desc(v, m): v = values of the dice in the slots (null when empty), m = resonance multiplier.
export const X = (v, i = 0) => v?.[i] ?? 'XY'[i];
export const plus = (v, n, i = 0) => (v?.[i] != null ? v[i] + n : `${'XY'[i]}+${n}`);
export const times = (v, n, i = 0) => (v?.[i] != null ? v[i] * n : `${n}${'XY'[i]}`);
export const sum = (v, m = 1, add = 0) => (v?.[0] != null && v?.[1] != null ? (v[0] + v[1] + add) * m : add ? `X+Y+${add}` : 'X+Y');
export const res = m => (m > 1 ? ' (×2)' : '');

export const CARDS = {
  // Warden
  strike: { name: 'Strike', hero: 'warden', slots: ['atk'], target: 'enemy', desc: v => `Deal ${plus(v, 1)}`, play: (g, v, t) => g.hit(t, v[0] + 1) },
  guard: { name: 'Guard', hero: 'warden', slots: ['def'], target: 'ally', desc: v => `A hero blocks ${plus(v, 2)}`, play: (g, v, t) => g.block(t, v[0] + 2) },
  provoke: {
    name: 'Provoke', hero: 'warden', slots: ['def'], target: 'none',
    desc: v => `Blocks ${plus(v, 2)}, draws attacks`,
    help: 'Every enemy that was going to attack a single hero attacks the Warden instead.',
    play: (g, v) => { g.block(g.me(), v[0] + 2); g.provoke(); },
  },
  crush: {
    name: 'Crush', hero: 'warden', slots: ['atk', 'atk'], target: 'enemy',
    desc: (v, m) => `Deal ${sum(v, m)}${res(m)}`, play: (g, v, t, m) => g.hit(t, (v[0] + v[1]) * m),
  },
  cleave: { name: 'Cleave', hero: 'warden', slots: ['atk'], target: 'none', desc: v => `Deal ${X(v)} to all`, play: (g, v) => g.hitAll(v[0]) },
  shieldWall: {
    name: 'Shield Wall', hero: 'warden', rarity: 'u', slots: ['def', 'def'], target: 'none',
    desc: (v, m) => `Every hero blocks ${sum(v, m)}${res(m)}`, play: (g, v, t, m) => g.heroes().forEach(h => g.block(h, (v[0] + v[1]) * m)),
  },
  hammerfall: {
    name: 'Hammerfall', hero: 'warden', rarity: 'u', slots: ['atk', 'def'], target: 'enemy',
    desc: (v, m) => `Deal ${v?.[0] != null ? v[0] * m : 'X'}, Warden blocks ${v?.[1] != null ? v[1] * m : 'Y'}. It stays next turn${res(m)}`,
    help: 'All of the Warden\'s block lasts through your next turn instead of fading.',
    play: (g, v, t, m) => { g.hit(t, v[0] * m); g.block(g.me(), v[1] * m); g.keepBlock(g.me()); },
  },

  // Saint
  blight: { name: 'Blight', hero: 'saint', slots: ['psn'], target: 'enemy', desc: v => `Poison ${X(v)}`, play: (g, v, t) => g.poison(t, v[0]) },
  mend: { name: 'Mend', hero: 'saint', slots: ['def'], target: 'none', desc: v => `Heal weakest ${plus(v, 1)}`, play: (g, v) => g.heal(g.weakest(), v[0] + 1) },
  miasma: { name: 'Miasma', hero: 'saint', slots: ['psn'], target: 'none', desc: v => `Poison all ${v ? Math.max(1, v[0] - 1) : 'X-1'}`, play: (g, v) => g.enemies().forEach(e => g.poison(e, Math.max(1, v[0] - 1))) },
  contagion: {
    name: 'Contagion', hero: 'saint', rarity: 'u', slots: ['psn'], target: 'enemy',
    desc: v => `Poison ${X(v)}, then double its poison`, play: (g, v, t) => { g.poison(t, v[0]); g.poison(t, t.poison); },
  },
  mercy: {
    name: 'Mercy', hero: 'saint', slots: ['psn'], target: 'enemy',
    desc: v => `Poison ${X(v)}, heal weakest 2`, play: (g, v, t) => { g.poison(t, v[0]); g.heal(g.weakest(), 2); },
  },
  rotBurst: {
    name: 'Rot Burst', hero: 'saint', slots: ['any'], target: 'enemy',
    desc: v => `Deal its poison + ${X(v)}`, play: (g, v, t) => g.hit(t, t.poison + v[0]),
  },
  pestilence: {
    name: 'Pestilence', hero: 'saint', rarity: 'u', slots: ['psn', 'psn'], target: 'none',
    desc: (v, m) => `Poison all ${sum(v, m)}${res(m)}`, play: (g, v, t, m) => g.enemies().forEach(e => g.poison(e, (v[0] + v[1]) * m)),
  },
  sanctuary: {
    name: 'Sanctuary', hero: 'saint', slots: ['def', 'def'], target: 'none',
    desc: (v, m) => `Heal all ${sum(v, m)}${res(m)}`, play: (g, v, t, m) => g.heroes().forEach(h => g.heal(h, (v[0] + v[1]) * m)),
  },

  // Rime
  frostbite: {
    name: 'Frostbite', hero: 'rime', slots: ['frost'], target: 'enemy',
    desc: v => `Deal ${X(v)}, chill ${X(v)}`, play: (g, v, t) => { g.hit(t, v[0]); g.chill(t, v[0]); },
  },
  iceWard: { name: 'Ice Ward', hero: 'rime', slots: ['frost'], target: 'ally', desc: v => `A hero blocks ${plus(v, 1)}`, play: (g, v, t) => g.block(t, v[0] + 1) },
  shatter: {
    name: 'Shatter', hero: 'rime', slots: ['atk'], target: 'enemy',
    desc: v => `Deal ${X(v)}, triple if chilled`, help: 'Triple damage against a chilled or frozen enemy. Chill lingers into your next turn, so set it up one turn and shatter the next.',
    play: (g, v, t) => g.hit(t, t.chill || t.frozen ? v[0] * 3 : v[0]),
  },
  deepFreeze: {
    name: 'Deep Freeze', hero: 'rime', rarity: 'u', slots: ['frost', 'frost'], target: 'enemy',
    desc: (v, m) => (m > 1 ? 'Freeze ALL enemies (×2)' : 'Freeze it. Resonance: all'),
    help: 'A frozen enemy skips its next turn. With matching numbers, every enemy is frozen.',
    play: (g, v, t, m) => (m > 1 ? g.enemies() : [t]).forEach(e => g.freeze(e)),
  },
  blizzard: {
    name: 'Blizzard', hero: 'rime', slots: ['frost'], target: 'none',
    desc: v => `Chill all ${X(v)}, deal 1 to all`, play: (g, v) => g.enemies().forEach(e => { g.chill(e, v[0]); g.hit(e, 1); }),
  },
  icicle: { name: 'Icicle', hero: 'rime', slots: ['frost'], target: 'enemy', desc: v => `Deal ${times(v, 2)}`, play: (g, v, t) => g.hit(t, v[0] * 2) },

  // Oracle
  bolt: { name: 'Bolt', hero: 'oracle', slots: ['arc'], target: 'enemy', desc: v => `Deal ${plus(v, 2)}`, play: (g, v, t) => g.hit(t, v[0] + 2) },
  channel: { name: 'Channel', hero: 'oracle', slots: ['arc'], target: 'none', desc: v => `Gain ${plus(v, 1)} mana`, play: (g, v) => g.gainMana(v[0] + 1) },
  ward: { name: 'Ward', hero: 'oracle', slots: ['arc'], target: 'ally', desc: v => `A hero blocks ${plus(v, 2)}`, play: (g, v, t) => g.block(t, v[0] + 2) },
  starfall: { name: 'Starfall', hero: 'oracle', slots: [], mana: 4, target: 'none', desc: () => 'Deal 8 to all', play: g => g.hitAll(8) },
  comet: { name: 'Comet', hero: 'oracle', rarity: 'r', slots: [], mana: 7, target: 'enemy', desc: () => 'Deal 24', play: (g, v, t) => g.hit(t, 24) },
  echo: {
    name: 'Echo', hero: 'oracle', rarity: 'u', slots: ['arc'], target: 'none',
    desc: () => 'Repeat the last card with dice you played this turn',
    help: 'Same numbers as the first time. If its target is gone, it picks another.', play: g => g.echo(),
  },
  siphon: {
    name: 'Siphon', hero: 'oracle', slots: ['arc'], target: 'enemy',
    desc: v => `Deal ${X(v)}, gain 2 mana`, play: (g, v, t) => { g.hit(t, v[0]); g.gainMana(2); },
  },
  manaShield: { name: 'Mana Shield', hero: 'oracle', slots: [], mana: 2, target: 'ally', desc: () => 'A hero blocks 9', play: (g, v, t) => g.block(t, 9) },

  // Mastery unlocks
  vengeance: {
    name: 'Vengeance', hero: 'warden', rarity: 'u', slots: ['atk'], target: 'enemy',
    desc: v => `Deal ${X(v)} + Warden's block`, play: (g, v, t) => g.hit(t, v[0] + g.me().block),
  },
  bulwark: {
    name: 'Bulwark', hero: 'warden', rarity: 'r', slots: ['def', 'any'], target: 'none',
    desc: (v, m) => `Warden blocks ${sum(v, m, 4)}. Enemies attack him${res(m)}`,
    play: (g, v, t, m) => { g.block(g.me(), (v[0] + v[1] + 4) * m); g.provoke(); },
  },
  lastRites: {
    name: 'Last Rites', hero: 'saint', rarity: 'u', slots: ['psn'], target: 'enemy',
    desc: v => `Remove its poison: deal twice that +${X(v)}`,
    play: (g, v, t) => { const p = t.poison; t.poison = 0; g.hit(t, p * 2 + v[0]); },
  },
  epidemic: {
    name: 'Epidemic', hero: 'saint', rarity: 'r', slots: ['psn', 'psn'], target: 'none',
    desc: (v, m) => `Poison all ${sum(v, m)}, heal all 3${res(m)}`,
    play: (g, v, t, m) => { g.enemies().forEach(e => g.poison(e, (v[0] + v[1]) * m)); g.heroes().forEach(h => g.heal(h, 3)); },
  },
  coldSnap: {
    name: 'Cold Snap', hero: 'rime', rarity: 'u', slots: ['frost'], target: 'none',
    desc: v => `Chill all ${X(v)}, already chilled ones ${times(v, 2)}`, play: (g, v) => { g.enemies().forEach(e => g.chill(e, e.chill ? v[0] * 2 : v[0])); },
  },
  avalanche: {
    name: 'Avalanche', hero: 'rime', rarity: 'r', slots: ['frost'], target: 'none', grows: 2,
    desc: v => `Deal ${X(v)} to all. Then +2, back to hand`,
    help: 'After each play it deals 2 more for the rest of this fight, and it goes back to your hand.',
    play: (g, v) => g.hitAll(v[0]),
  },
  foresight: {
    name: 'Foresight', hero: 'oracle', rarity: 'u', slots: ['arc'], target: 'none',
    desc: v => `Gain a reroll and ${v ? Math.max(0, v[0] - 1) : 'X-1'} mana`, play: (g, v) => { g.gainReroll(); g.gainMana(Math.max(0, v[0] - 1)); },
  },
  overload: { name: 'Overload', hero: 'oracle', rarity: 'r', slots: [], mana: 6, target: 'none', desc: () => 'Deal 4 to all, 3 times', play: g => { for (let i = 0; i < 3; i++) g.hitAll(4); } },

  // Pyre
  ember: { name: 'Ember', hero: 'pyre', slots: ['atk'], target: 'ally', desc: v => `Flame cloak ${plus(v, 3)} on a hero`, play: (g, v, t) => g.flames(t, v[0] + 3) },
  smolder: { name: 'Smolder', hero: 'pyre', slots: ['def'], target: 'ally', desc: v => `A hero blocks ${plus(v, 3)}`, play: (g, v, t) => g.block(t, v[0] + 3) },
  flashpoint: { name: 'Flashpoint', hero: 'pyre', slots: ['atk'], target: 'none', desc: v => `Flame cloak ${plus(v, 2)} on all heroes`, play: (g, v) => g.heroes().forEach(h => g.flames(h, v[0] + 2)) },
  wildfire: {
    name: 'Wildfire', hero: 'pyre', rarity: 'u', slots: ['atk'], target: 'ally',
    desc: v => `Flame cloak ${X(v)} on a hero. The others match it`,
    help: 'Then every other hero\'s cloak is as strong as this one, unless it is already stronger.',
    play: (g, v, t) => { g.flames(t, v[0]); g.heroes().filter(h => h !== t && h.flames < t.flames).forEach(h => g.flames(h, t.flames - h.flames)); },
  },
  ashCloud: {
    name: 'Ash Cloud', hero: 'pyre', slots: ['def'], target: 'none',
    desc: v => `Every hero blocks ${X(v)}`, play: (g, v) => g.heroes().forEach(h => g.block(h, v[0])),
  },
  immolate: {
    name: 'Immolate', hero: 'pyre', rarity: 'u', slots: ['any'], target: 'none',
    desc: v => `Deal ${X(v)} to all, flame cloak ${X(v)} on all heroes. Pyre takes 3`,
    play: (g, v) => { g.hitAll(v[0]); g.heroes().forEach(h => g.flames(h, v[0])); g.hurtHero(g.me(), 3); },
  },
  scorch: {
    name: 'Scorch', hero: 'pyre', slots: ['atk'], target: 'enemy',
    desc: v => `Flame cloak ${times(v, 2)} on the heroes it attacks`, help: 'Pick an enemy: every hero its shown attack will hit gets the cloak. Nothing if it isn\'t attacking.',
    play: (g, v, t) => g.targetOf(t).forEach(h => g.flames(h, v[0] * 2)),
  },
  detonate: {
    name: 'Detonate', hero: 'pyre', rarity: 'u', slots: ['any'], target: 'enemy',
    desc: v => `Spend every flame cloak: deal ${X(v)} + twice them`, help: 'Every hero loses its flame cloak; the enemy takes X plus twice what was spent.',
    play: (g, v, t) => { const b = g.heroes().reduce((a, h) => a + h.flames, 0); g.heroes().forEach(h => { h.flames = 0; }); g.hit(t, v[0] + b * 2); },
  },
  inferno: {
    name: 'Inferno', hero: 'pyre', rarity: 'r', slots: ['atk'], target: 'none',
    desc: v => `Flame cloak ${X(v)} on all heroes, then double it`, play: (g, v) => g.heroes().forEach(h => { g.flames(h, v[0]); g.flames(h, h.flames); }),
  },

  // New hero cards
  brace: { name: 'Brace', hero: 'warden', slots: ['def'], target: 'none', desc: v => `Warden blocks ${times(v, 2)}`, play: (g, v) => g.block(g.me(), v[0] * 2) },
  shieldBash: {
    name: 'Shield Bash', hero: 'warden', rarity: 'u', slots: ['def'], target: 'enemy',
    desc: v => `Warden blocks ${X(v)}, then deals his block`, play: (g, v, t) => { g.block(g.me(), v[0]); g.hit(t, g.me().block); },
  },
  challenge: {
    name: 'Challenge', hero: 'warden', rarity: 'r', slots: ['atk', 'def'], target: 'none',
    desc: (v, m) => `Enemies attack Warden. He hits each back for ${sum(v, m)}${res(m)}`,
    help: 'Every enemy whose attack this turn hits the Warden takes that much damage right after.',
    play: (g, v, t, m) => { g.provoke(); g.riposte((v[0] + v[1]) * m); },
  },
  absolve: {
    name: 'Absolve', hero: 'saint', slots: ['def'], target: 'ally',
    desc: v => `A hero blocks ${plus(v, 1)} and heals 2`, play: (g, v, t) => { g.block(t, v[0] + 1); g.heal(t, 2); },
  },
  plagueWind: {
    name: 'Plague Wind', hero: 'saint', rarity: 'u', slots: ['psn'], target: 'enemy',
    desc: v => `Poison ${X(v)}. Others get as much poison as it has`,
    play: (g, v, t) => { g.poison(t, v[0]); g.enemies().filter(e => e !== t).forEach(e => g.poison(e, t.poison)); },
  },
  blackDeath: {
    name: 'Black Death', hero: 'saint', rarity: 'r', slots: ['psn', 'psn'], target: 'enemy',
    desc: (v, m) => `Poison ${sum(v, m)}. When it dies, all its poison jumps${res(m)}`,
    help: 'Normally only a third of a dying enemy\'s poison jumps to the next one.',
    play: (g, v, t, m) => { g.poison(t, (v[0] + v[1]) * m); t.blackDeath = true; },
  },
  frostArmor: {
    name: 'Frost Armor', hero: 'rime', slots: ['frost'], target: 'none',
    desc: v => `Rime blocks ${plus(v, 2)}, chill all 1`, play: (g, v) => { g.block(g.me(), v[0] + 2); g.enemies().forEach(e => g.chill(e, 1)); },
  },
  glaciate: { name: 'Glaciate', hero: 'rime', rarity: 'u', slots: ['frost'], target: 'enemy', desc: v => `Chill ${times(v, 2)}`, play: (g, v, t) => g.chill(t, v[0] * 2) },
  permafrost: {
    name: 'Permafrost', hero: 'rime', rarity: 'r', slots: ['frost'], target: 'enemy',
    desc: v => `Chill ${X(v)}. Its chill never fades`, help: 'Its chill no longer halves after its turns, for the rest of the fight.',
    play: (g, v, t) => { g.chill(t, v[0]); t.permafrost = true; },
  },
  insight: {
    name: 'Insight', hero: 'oracle', slots: ['arc'], target: 'none',
    desc: v => `Gain ${v?.[0] != null ? Math.max(0, v[0] - 1) : 'X-1'} mana, draw a card`, play: (g, v) => { g.gainMana(Math.max(0, v[0] - 1)); g.draw(1); },
  },
  empower: { name: 'Empower', hero: 'oracle', rarity: 'u', slots: [], mana: 2, target: 'none', desc: () => 'Your next card with dice counts double', play: g => g.double() },
  cataclysm: {
    name: 'Cataclysm', hero: 'oracle', rarity: 'r', slots: [], mana: 1, target: 'enemy',
    desc: () => 'Spend all mana: deal 3 per mana', help: 'Counts the 1 mana it costs too.',
    play: (g, v, t) => { const n = g.spendMana() + 1; g.hit(t, n * 3); },
  },

  lastStand: {
    name: 'Last Stand', hero: 'warden', rarity: 'r', slots: ['atk', 'atk'], target: 'enemy',
    desc: (v, m) => `Deal ${sum(v, m)}, +1 per 2 HP Warden has lost${res(m)}`,
    play: (g, v, t, m) => g.hit(t, (v[0] + v[1]) * m + Math.floor(g.missingHp(g.me()) / 2)),
  },
  miracle: {
    name: 'Miracle', hero: 'saint', rarity: 'r', slots: ['def'], target: 'none',
    desc: v => `Revive a fallen hero with ${times(v, 3)} HP, or heal all ${X(v)}`,
    help: 'The risen hero rolls their dice again from your next turn.',
    play: (g, v) => { const h = g.fallen()[0]; if (h) g.raise(h, v[0] * 3); else g.heroes().forEach(x => g.heal(x, v[0])); },
  },
  frostMirror: {
    name: 'Frost Mirror', hero: 'rime', rarity: 'u', slots: ['frost'], target: 'enemy',
    desc: v => `Chill ${X(v)}, Rime blocks all enemies' chill`,
    play: (g, v, t) => { g.chill(t, v[0]); g.block(g.me(), g.enemies().reduce((a, e) => a + e.chill, 0)); },
  },
  glassStorm: {
    name: 'Glass Storm', hero: 'rime', rarity: 'r', slots: ['frost'], target: 'none',
    desc: v => `Chilled enemies take 3× chill + ${X(v)}, lose chill`,
    help: 'Every chilled enemy takes three times its chill plus X as damage, then its chill drops to 0.',
    play: (g, v) => g.enemies().filter(e => e.chill).forEach(e => { const c = e.chill; e.chill = 0; g.hit(e, c * 3 + v[0]); }),
  },
  recall: {
    name: 'Recall', hero: 'oracle', rarity: 'u', slots: ['arc'], target: 'none',
    desc: () => 'Your best used die comes back', help: 'The highest die you already used this turn returns to the tray, ready to use again.',
    play: g => g.recall(),
  },
  fanFlames: {
    name: 'Fan the Flames', hero: 'pyre', slots: ['atk'], target: 'none',
    desc: v => `Every hero with a flame cloak gets ${X(v)} more`, play: (g, v) => g.heroes().filter(h => h.flames).forEach(h => g.flames(h, v[0])),
  },
  eternalFlame: {
    name: 'Eternal Flame', hero: 'pyre', rarity: 'r', slots: ['atk', 'atk'], target: 'ally',
    desc: (v, m) => `Flame cloak ${sum(v, m)} on a hero. It never drops${res(m)}`, help: 'That hero\'s flame cloak no longer drops by 1 after each enemy turn, for the rest of the fight.',
    play: (g, v, t, m) => { g.flames(t, (v[0] + v[1]) * m); t.eternalFlames = true; },
  },
  firewall: {
    name: 'Firewall', hero: 'pyre', rarity: 'u', slots: ['def'], target: 'none',
    desc: v => `Pyre blocks ${plus(v, 2)}, flame cloak 3 on him`,
    play: (g, v) => { g.block(g.me(), v[0] + 2); g.flames(g.me(), 3); },
  },
  phoenix: {
    name: 'Phoenix', hero: 'pyre', rarity: 'r', slots: ['atk'], target: 'none',
    desc: v => `If Pyre falls, he rises with ${times(v, 2)} HP, flame cloak ${X(v)} on all`,
    help: 'Works once, for the rest of this fight.', play: (g, v) => g.phoenix(v[0] * 2, v[0]),
  },

  // Duo cards: only offered when both heroes are in the party, and need both alive to play.
  thornShield: {
    name: 'Thorn Shield', hero: 'warden', duo: ['warden', 'saint'], rarity: 'r', slots: ['def'], target: 'none',
    desc: v => `Warden blocks ${plus(v, 2)}, poison every attacker ${X(v)}`,
    play: (g, v) => { g.block(g.hero('warden'), v[0] + 2); g.enemies().filter(g.attacking).forEach(e => g.poison(e, v[0])); },
  },
  glacierWall: {
    name: 'Glacier Wall', hero: 'warden', duo: ['warden', 'rime'], rarity: 'r', slots: ['def', 'frost'], target: 'none',
    desc: (v, m) => `Warden blocks ${sum(v, m)}, chill all ${v?.[1] != null ? v[1] * m : 'Y'}${res(m)}`,
    play: (g, v, t, m) => { g.block(g.hero('warden'), (v[0] + v[1]) * m); g.enemies().forEach(e => g.chill(e, v[1] * m)); },
  },
  runeBulwark: {
    name: 'Rune Bulwark', hero: 'warden', duo: ['warden', 'oracle'], rarity: 'r', slots: [], mana: 3, target: 'enemy',
    desc: () => 'Warden blocks 8, then deals his block', play: (g, v, t) => { const w = g.hero('warden'); g.block(w, 8); g.hit(t, w.block); },
  },
  furnace: {
    name: 'Furnace', hero: 'warden', duo: ['warden', 'pyre'], rarity: 'r', slots: ['def'], target: 'none',
    desc: v => `Warden blocks ${X(v)}, then a flame cloak equal to his block`, play: (g, v) => { const w = g.hero('warden'); g.block(w, v[0]); g.flames(w, w.block); },
  },
  coldRot: {
    name: 'Cold Rot', hero: 'saint', duo: ['saint', 'rime'], rarity: 'r', slots: ['psn', 'frost'], target: 'enemy', noReso: true,
    desc: v => `Poison ${X(v)}, chill ${X(v, 1)}`,
    play: (g, v, t) => { g.poison(t, v[0]); g.chill(t, v[1]); },
  },
  prophecy: {
    name: 'Prophecy', hero: 'saint', duo: ['saint', 'oracle'], rarity: 'r', slots: [], mana: 2, target: 'none',
    desc: () => 'Every enemy gains half its poison', play: g => g.enemies().forEach(e => g.poison(e, Math.floor(e.poison / 2))),
  },
  feverDream: {
    name: 'Fever Dream', hero: 'saint', duo: ['saint', 'pyre'], rarity: 'r', slots: ['psn', 'atk'], target: 'enemy', noReso: true,
    desc: v => `Poison ${X(v)}, flame cloak ${X(v, 1)} on the heroes it attacks`,
    play: (g, v, t) => { g.poison(t, v[0]); g.targetOf(t).forEach(h => g.flames(h, v[1])); },
  },
  hailstorm: {
    name: 'Hailstorm', hero: 'rime', duo: ['rime', 'oracle'], rarity: 'r', slots: ['frost', 'arc'], target: 'none', noReso: true,
    desc: v => `Hit all ${X(v)} times for ${X(v, 1)}, each hit chills 1`,
    play: (g, v) => { for (let i = 0; i < v[0]; i++) g.enemies().forEach(e => { g.hit(e, v[1]); g.chill(e, 1); }); },
  },
  steam: {
    name: 'Steam', hero: 'rime', duo: ['rime', 'pyre'], rarity: 'r', slots: ['frost'], target: 'none',
    desc: v => `Chill all ${X(v)}, then thaw all`, help: 'Thaw: the enemy takes its chill as damage, and loses it.',
    play: (g, v) => g.enemies().forEach(e => { g.chill(e, v[0]); g.thaw(e); }),
  },
  pyromancy: {
    name: 'Pyromancy', hero: 'oracle', duo: ['oracle', 'pyre'], rarity: 'r', slots: ['arc'], target: 'none',
    desc: v => `Flame cloak ${X(v)} on all heroes, 1 mana per enemy`, play: (g, v) => { g.heroes().forEach(h => g.flames(h, v[0])); g.gainMana(g.enemies().length); },
  },

  // Second duo of each pair, only found as a reward (for Saint + Oracle the reward-only one is Prophecy).
  rotPlate: {
    name: 'Rot Plate', hero: 'saint', duo: ['saint', 'warden'], rarity: 'r', slots: ['psn'], target: 'enemy',
    desc: v => `Poison ${X(v)}, Warden blocks its poison`, play: (g, v, t) => { g.poison(t, v[0]); g.block(g.hero('warden'), t.poison); },
  },
  frozenBastion: {
    name: 'Frozen Bastion', hero: 'rime', duo: ['rime', 'warden'], rarity: 'r', slots: ['frost'], target: 'none',
    desc: v => `Chill all ${X(v)}, enemies attack Warden`, play: (g, v) => { g.enemies().forEach(e => g.chill(e, v[0])); g.provoke(); },
  },
  coldMercy: {
    name: 'Cold Mercy', hero: 'rime', duo: ['rime', 'saint'], rarity: 'r', slots: ['frost'], target: 'enemy',
    desc: v => `Chill ${X(v)}, heal weakest its chill`, play: (g, v, t) => { g.chill(t, v[0]); g.heal(g.weakest(), t.chill); },
  },
  bastionLore: {
    name: 'Bastion Lore', hero: 'oracle', duo: ['oracle', 'warden'], rarity: 'r', slots: ['arc'], target: 'none',
    desc: v => `Gain ${X(v)} mana + half Warden's block`, play: (g, v) => g.gainMana(v[0] + Math.floor(g.hero('warden').block / 2)),
  },
  venomScript: {
    name: 'Venom Script', hero: 'oracle', duo: ['oracle', 'saint'], rarity: 'r', slots: [], mana: 1, target: 'none',
    desc: () => 'Spend all mana: poison all 1 per mana', help: 'Counts the 1 mana it costs too.',
    play: g => { const n = g.spendMana() + 1; g.enemies().forEach(e => g.poison(e, n)); },
  },
  stasis: {
    name: 'Stasis', hero: 'oracle', duo: ['oracle', 'rime'], rarity: 'r', slots: [], mana: 5, target: 'none',
    desc: () => 'Freeze every enemy', help: 'A frozen enemy skips its next turn.', play: g => g.enemies().forEach(e => g.freeze(e)),
  },
  bait: {
    name: 'Bait', hero: 'pyre', duo: ['pyre', 'warden'], rarity: 'r', slots: ['atk'], target: 'none',
    desc: v => `Flame cloak ${X(v)} on Warden, every attack goes to him`,
    play: (g, v) => { g.flames(g.hero('warden'), v[0]); g.provoke(); },
  },
  plaguefire: {
    name: 'Plaguefire', hero: 'pyre', duo: ['pyre', 'saint'], rarity: 'r', slots: ['any'], target: 'enemy',
    desc: v => `Flame cloak ${X(v)} + its poison on the heroes it attacks`, play: (g, v, t) => g.targetOf(t).forEach(h => g.flames(h, v[0] + t.poison)),
  },
  thermalShock: {
    name: 'Thermal Shock', hero: 'pyre', duo: ['pyre', 'rime'], rarity: 'r', slots: ['atk'], target: 'enemy',
    desc: v => `Flame cloak ${X(v)} on those it attacks, triple if chilled`, play: (g, v, t) => g.targetOf(t).forEach(h => g.flames(h, t.chill || t.frozen ? v[0] * 3 : v[0])),
  },
  spellfire: {
    name: 'Spellfire', hero: 'pyre', duo: ['pyre', 'oracle'], rarity: 'r', slots: [], mana: 3, target: 'none',
    desc: () => 'Every enemy takes the strongest flame cloak on a hero', help: 'Cloaks stay as they are.', play: g => { const top = Math.max(0, ...g.heroes().map(h => h.flames)); g.enemies().forEach(e => g.hit(e, top)); },
  },

  // Evolved forms of the starting cards. They never drop: a card room or the marrow event evolves one card you own.
  sunder: {
    name: 'Sunder', hero: 'warden', evolvedFrom: 'strike', rarity: 'e', slots: ['atk'], target: 'enemy',
    desc: v => `Deal ${plus(v, 1)}, ignores block`, help: 'Enemy block absorbs none of it.', play: (g, v, t) => g.pierce(t, v[0] + 1),
  },
  shelter: {
    name: 'Shelter', hero: 'warden', evolvedFrom: 'guard', rarity: 'e', slots: ['def'], target: 'ally',
    desc: v => `A hero blocks ${plus(v, 2)}. It stays next turn`, help: 'That hero\'s block lasts through your next turn instead of fading.',
    play: (g, v, t) => { g.block(t, v[0] + 2); g.keepBlock(t); },
  },
  taunt: {
    name: 'Taunt', hero: 'warden', evolvedFrom: 'provoke', rarity: 'e', slots: ['def'], target: 'none',
    desc: v => `Blocks ${plus(v, 2)}, draws attacks, hits back ${X(v)}`,
    help: 'Enemies that were going to attack a single hero attack the Warden instead. He hits back each one whose attack hits him.',
    play: (g, v) => { g.block(g.me(), v[0] + 2); g.provoke(); g.riposte(v[0]); },
  },
  canker: {
    name: 'Canker', hero: 'saint', evolvedFrom: 'blight', rarity: 'e', slots: ['psn'], target: 'enemy',
    desc: v => `Poison ${X(v)}, +2 if already poisoned`, play: (g, v, t) => g.poison(t, v[0] + (t.poison > 0 ? 2 : 0)),
  },
  restore: {
    name: 'Restore', hero: 'saint', evolvedFrom: 'mend', rarity: 'e', slots: ['def'], target: 'none',
    desc: v => `Heal weakest ${plus(v, 2)}, it blocks ${X(v)}`, play: (g, v) => { const w = g.weakest(); g.heal(w, v[0] + 2); g.block(w, v[0]); },
  },
  grace: {
    name: 'Grace', hero: 'saint', evolvedFrom: 'mercy', rarity: 'e', slots: ['psn'], target: 'enemy',
    desc: v => `Poison ${X(v)}, heal weakest ${X(v)}`, play: (g, v, t) => { g.poison(t, v[0]); g.heal(g.weakest(), v[0]); },
  },
  chokingMist: {
    name: 'Choking Mist', hero: 'saint', evolvedFrom: 'miasma', rarity: 'e', slots: ['psn'], target: 'none',
    desc: v => `Poison all ${v ? Math.max(1, v[0] - 1) : 'X-1'}, heal all 1`, play: (g, v) => { g.enemies().forEach(e => g.poison(e, Math.max(1, v[0] - 1))); g.heroes().forEach(h => g.heal(h, 1)); },
  },
  hoarfrost: {
    name: 'Hoarfrost', hero: 'rime', evolvedFrom: 'frostbite', rarity: 'e', slots: ['frost'], target: 'enemy',
    desc: v => `Deal ${X(v)}, chill ${X(v)}. Freezes at 6 chill`, help: 'If its chill reaches 6 or more, it freezes and skips its next turn.',
    play: (g, v, t) => { g.hit(t, v[0]); g.chill(t, v[0]); if (t.chill >= 6) g.freeze(t); },
  },
  rimeShell: {
    name: 'Rime Shell', hero: 'rime', evolvedFrom: 'iceWard', rarity: 'e', slots: ['frost'], target: 'ally',
    desc: v => `A hero blocks ${plus(v, 1)}, chill all 1`, play: (g, v, t) => { g.block(t, v[0] + 1); g.enemies().forEach(e => g.chill(e, 1)); },
  },
  shardBurst: {
    name: 'Shard Burst', hero: 'rime', evolvedFrom: 'shatter', rarity: 'e', slots: ['atk'], target: 'enemy',
    desc: v => `Deal ${X(v)}, triple if chilled. ${X(v)} to the rest`, help: 'Triple damage against a chilled or frozen enemy. Every other enemy takes the plain amount.',
    play: (g, v, t) => { const rest = g.enemies().filter(e => e !== t); g.hit(t, t.chill || t.frozen ? v[0] * 3 : v[0]); rest.forEach(e => g.hit(e, v[0])); },
  },
  chainBolt: {
    name: 'Chain Bolt', hero: 'oracle', evolvedFrom: 'bolt', rarity: 'e', slots: ['arc'], target: 'enemy',
    desc: v => `Deal ${plus(v, 2)}, then ${X(v)} to another`, help: 'The second hit goes to a random other enemy.',
    play: (g, v, t) => { const rest = g.enemies().filter(e => e !== t); g.hit(t, v[0] + 2); if (rest.length) g.hit(rest[Math.floor(Math.random() * rest.length)], v[0]); },
  },
  wellspring: {
    name: 'Wellspring', hero: 'oracle', evolvedFrom: 'channel', rarity: 'e', slots: ['arc'], target: 'none',
    desc: v => `Gain ${plus(v, 1)} mana and a reroll`, play: (g, v) => { g.gainMana(v[0] + 1); g.gainReroll(); },
  },
  aegis: {
    name: 'Aegis', hero: 'oracle', evolvedFrom: 'ward', rarity: 'e', slots: ['arc'], target: 'none',
    desc: v => `Oracle blocks ${plus(v, 2)}, weakest blocks ${X(v)}`, play: (g, v) => { g.block(g.me(), v[0] + 2); g.block(g.weakest(), v[0]); },
  },
  meteorShower: {
    name: 'Meteor Shower', hero: 'oracle', evolvedFrom: 'starfall', rarity: 'e', slots: [], mana: 4, target: 'none',
    desc: () => 'Deal 8 to all, 2 mana per kill', play: g => { const before = g.enemies(); g.hitAll(8); g.gainMana(2 * before.filter(e => e.hp <= 0).length); },
  },
  kindle: {
    name: 'Kindle', hero: 'pyre', evolvedFrom: 'ember', rarity: 'e', slots: ['atk'], target: 'ally',
    desc: v => `Flame cloak ${plus(v, 3)} on a hero, 1 on the rest`, play: (g, v, t) => { g.flames(t, v[0] + 3); g.heroes().filter(h => h !== t).forEach(h => g.flames(h, 1)); },
  },
  embershield: {
    name: 'Embershield', hero: 'pyre', evolvedFrom: 'smolder', rarity: 'e', slots: ['def'], target: 'ally',
    desc: v => `A hero blocks ${plus(v, 3)}, flame cloak 1 on all heroes`, play: (g, v, t) => { g.block(t, v[0] + 3); g.heroes().forEach(h => g.flames(h, 1)); },
  },
  firestorm: {
    name: 'Firestorm', hero: 'pyre', evolvedFrom: 'flashpoint', rarity: 'e', slots: ['atk'], target: 'none',
    desc: v => `Flame cloak ${plus(v, 2)} on all heroes, deal 2 to all`, play: (g, v) => { g.heroes().forEach(h => g.flames(h, v[0] + 2)); g.hitAll(2); },
  },
};

export const EVOLVE = Object.fromEntries(Object.entries(CARDS).filter(([, c]) => c.evolvedFrom).map(([id, c]) => [c.evolvedFrom, id]));

// target: 'random' | 'weakest' (lowest HP) | 'all'. pattern 'cycle' repeats in order, 'random' picks each turn.
export const ENEMIES = {
  tick: {
    name: 'Marrow Tick', maxHp: 13, sprite: 'tick', pattern: 'random',
    intents: [
      { kind: 'attack', dmg: 5, target: 'random', label: 'Bite' },
      { kind: 'attack', dmg: 2, target: 'all', label: 'Spit' },
    ],
  },
  // A new player's first fight: one enemy that only ever hits one hero, so every move is simple to read.
  grub: {
    name: 'Bone Grub', maxHp: 26, sprite: 'gnawling', pattern: 'cycle',
    intents: [
      { kind: 'attack', dmg: 4, target: 'random', label: 'Bite' },
      { kind: 'attack', dmg: 5, target: 'random', label: 'Gnaw' },
      { kind: 'attack', dmg: 3, target: 'random', label: 'Bite' },
    ],
  },
  gnawling: {
    name: 'Gnawling', maxHp: 8, sprite: 'gnawling', pattern: 'random',
    intents: [
      { kind: 'attack', dmg: 3, target: 'random', label: 'Gnaw' },
      { kind: 'attack', dmg: 4, target: 'weakest', label: 'Nibble' },
    ],
  },
  priest: {
    name: 'Bile Priest', maxHp: 28, sprite: 'priest', pattern: 'cycle',
    intents: [
      { kind: 'blockAll', amount: 6, label: 'Bless' },
      { kind: 'attack', dmg: 4, target: 'all', label: 'Retch' },
      { kind: 'attack', dmg: 8, target: 'random', label: 'Bile' },
    ],
  },
  knight: {
    name: 'Rib Knight', maxHp: 40, sprite: 'knight', pattern: 'cycle',
    intents: [
      { kind: 'attack', dmg: 10, target: 'random', label: 'Slash' },
      { kind: 'block', amount: 12, label: 'Brace' },
      { kind: 'attack', dmg: 6, target: 'all', label: 'Cleave' },
    ],
  },
  hound: {
    name: 'Ossuary Hound', maxHp: 52, sprite: 'hound', pattern: 'cycle',
    intents: [
      { kind: 'attack', dmg: 5, hits: 2, target: 'weakest', label: 'Maul' },
      { kind: 'attack', dmg: 12, target: 'random', label: 'Lunge' },
      { kind: 'summon', what: 'gnawling', block: 0, label: 'Howl' },
    ],
  },
  cantor: {
    name: 'Hollow Cantor', maxHp: 64, sprite: 'cantor', pattern: 'cycle',
    intents: [
      { kind: 'blockAll', amount: 8, label: 'Hymn' },
      { kind: 'attack', dmg: 7, target: 'all', label: 'Scream' },
      { kind: 'drain', dmg: 10, target: 'weakest', label: 'Drink' },
    ],
  },
  heartworm: {
    name: 'The Heartworm', maxHp: 150, sprite: 'heartworm', pattern: 'cycle', boss: true, tricks: ['offering', 'seal'],
    intents: [
      { kind: 'attack', dmg: 8, target: 'all', label: 'Lash' },
      { kind: 'summon', what: 'gnawling', block: 10, label: 'Brood' },
      { kind: 'attack', dmg: 20, target: 'weakest', label: 'Devour' },
      { kind: 'attack', dmg: 6, hits: 2, target: 'random', label: 'Writhe' },
    ],
  },
};

// Tricks make guardians and the Heart mess with your dice instead of only hitting harder.
export const TRICKS = {
  thief: { name: 'Thief', icon: 'up', help: 'Takes your highest die at the start of your turn. Deal it 6 damage this turn and it drops the die.' },
  seal: { name: 'Seal', icon: 'seal', help: 'Locks every slot of one symbol for your turn. You see which symbol before you roll.' },
  offering: { name: 'Offering', icon: 'any', help: 'Its attacks show a slot. Tap the enemy, then dice adding up to 4 (any symbol), to halve that attack. Tap the enemy again to take back dice from an unfinished slot.' },
  plate: { name: 'Bone plate', icon: 'shield', help: 'Hits of 3 or less do nothing. Poison, flame cloaks, mana spells and hits on a frozen enemy still work.' },
};
export const THIEF_FREE = 6;
export const OFFER_NEED = 4;

export const ENCOUNTERS = {
  easy: [['tick', 'tick'], ['gnawling', 'gnawling', 'gnawling'], ['priest']],
  normal: [['tick', 'knight'], ['priest', 'gnawling', 'gnawling'], ['knight', 'gnawling'], ['tick', 'tick', 'priest']],
  boss: [['heartworm']],
  ambush: [['gnawling', 'gnawling']],
};

export const EVENTS = {
  shrine: {
    title: 'A Lesser Shrine',
    text: 'A small god died here. Its altar is still warm, and it still wants to be worshipped.',
    choices: [{ label: 'Pray. Every hero loses 5 HP. Choose a rare card.', act: 'shrine' }, { label: 'Leave', act: 'leave' }],
  },
  carver: {
    title: 'The Bone Carver',
    text: 'A hunched pilgrim sits over a pile of shavings. "Blood for bone," she says, holding out a knife.',
    choices: [{ label: 'Your healthiest hero pays 8 HP. She carves a keyword into one of their faces.', act: 'carver' }, { label: 'Leave', act: 'leave' }],
  },
  corpse: {
    title: "A Pilgrim's Corpse",
    text: 'Another party came this way before you. Their pack might still hold something. Something might still be eating.',
    choices: [{ label: 'Search the pack', act: 'corpse' }, { label: 'Leave', act: 'leave' }],
  },
  marrow: {
    title: 'Whispering Marrow',
    text: 'The marrow walls offer to reshape a memory, if you feed them.',
    choices: [{ label: 'Your healthiest hero pays 6 HP. Evolve a card.', act: 'evolve' }, { label: 'Leave', act: 'leave' }],
  },
  embers: {
    title: 'Banked Embers',
    text: 'Someone kept a fire alive down here, then never came back for it.',
    choices: [{ label: 'Rest. Every hero heals 35%, fallen heroes rise.', act: 'embers-heal' }, { label: 'Use the heat to engrave a die face.', act: 'embers-engrave' }],
  },
  lantern: {
    title: 'A Guttering Lantern',
    text: 'A dead pilgrim still holds a lantern. The flame is small, but it has not gone out.',
    choices: [{ label: 'Take it (+1 torch)', act: 'lantern' }, { label: 'Drink the oil. Every hero heals 6.', act: 'oil' }],
  },
};

// The god's body. Each region has a rule that changes its fights, the faces of its path die (the prize behind each
// door), and a guardian. Every door is a fight except 'quiet', which costs a torch.
export const REGIONS = {
  ribcage: {
    name: 'The Ribcage', rule: 'Bone armor: every fight, enemies and heroes start with 5 block.',
    faces: ['card', 'card', 'heal', 'engrave', 'engrave', 'quiet'], guardian: ['knight', 'knight'], guardianTricks: [['plate'], ['plate']],
  },
  lungs: {
    name: 'The Lungs', rule: 'Thin air: +1 reroll every turn, but you hold one card less.',
    faces: ['card', 'heal', 'heal', 'engrave', 'card', 'quiet'], guardian: ['cantor', 'tick'], guardianTricks: [['offering'], []],
  },
  gut: {
    name: 'The Gut', rule: 'Bile: enemies have 25% more HP, but every hero heals 2 after each fight.',
    faces: ['card', 'card', 'engrave', 'engrave', 'heal', 'quiet'], guardian: ['hound'], guardianTricks: [['thief']],
  },
  eye: {
    name: 'The Eye', rule: 'Glare: enemies hit 1 harder, but every die is worth 1 more.',
    faces: ['card', 'card', 'heal', 'card', 'engrave', 'engrave'], guardian: ['hound'], guardianTricks: [['seal']],
  },
};

export const PRIZES = {
  card: { name: 'Card', sub: 'New card', icon: 'card', help: 'Win the fight, then add one of three cards to your deck.' },
  heal: { name: 'Mend', sub: 'Heal all', icon: 'heart', help: 'Win the fight, then every hero heals 35%. Fallen heroes rise.' },
  engrave: { name: 'Engrave', sub: 'Change a die', icon: 'chisel', help: 'Win the fight, then change one face on one die.' },
  quiet: { name: 'Quiet', sub: 'No fight', icon: 'fire', help: 'No fight: something strange waits here. Entering costs a torch.' },
  guardian: { name: 'Guardian', icon: 'horns', help: 'The guardian of this region. Pays a better card (at least one rare), or healing.' },
  boss: { name: 'The Heart', icon: 'skull', help: 'The god\'s heart, and what lives in it.' },
};

// Bought with marrow between runs. Permanent strength stays small and capped; most unlocks add variety.
export const UNLOCKS = [
  { id: 'pyre', cost: 10, name: 'Pyre', desc: 'A new hero who covers your heroes in a flame cloak: enemies that hit them get burned.' },
  { id: 'torch', cost: 8, name: 'Torchbearer', desc: 'Start every run with 1 extra torch.' },
  { id: 'hp1', cost: 8, name: 'Thick Bones', desc: 'Heroes start runs with +3 max HP.' },
  { id: 'steady', cost: 12, name: 'Steady Hand', desc: '+1 reroll on the first turn of every fight.' },
];

// Brittle: a frozen enemy takes double from any single hit this big.
export const BRITTLE = 5;
export const ORACLE_MANA = 2;
export const GUT_HEAL = 2;
// Card rewards by room: weights per card of each rarity, the chance that one of the three is a duo card,
// and whether a rare is guaranteed.
export const DROPS = {
  normal: { odds: { c: 10, u: 3, r: 1 }, duo: 0.25, rare: false },
  guardian: { odds: { c: 10, u: 6, r: 3 }, duo: 0.5, rare: true },
  shrine: { odds: { c: 0, u: 0, r: 1 }, duo: 0.5, rare: true },
};
// Each pair of heroes starts the run with its duo card.
export const START_DUOS = ['thornShield', 'glacierWall', 'runeBulwark', 'furnace', 'coldRot', 'venomScript', 'feverDream', 'hailstorm', 'steam', 'pyromancy'];
export const RARITY = { c: 'Common', u: 'Uncommon', r: 'Rare', e: 'Evolved' };
