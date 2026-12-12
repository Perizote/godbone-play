// Pixel-art backdrops: the title screen, and for the region screens the door screen and the fights, one per area. Drawn
// into a small ImageData buffer scaled up by a whole number, on one fixed canvas behind the UI. Ported from proto/.
import { PALETTE } from './sprites.js';

const FPS_MS = 66;

/* ---------- helpers copied from proto/spine.js (it renders on import, so it can't be imported) ---------- */

const hex = h => {
  const n = parseInt(h.slice(1), 16);
  return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
};
const pal = arr => arr.map(hex);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
function dith(x, y, v, cols) {
  const f = clamp(v) * (cols.length - 1);
  const i = Math.floor(f);
  return cols[Math.min(cols.length - 1, i + (f - i > bayer(x, y) ? 1 : 0))];
}

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise(seed) {
  const n = 32, r = rng(seed), g = Float32Array.from({ length: n * n }, r);
  const at = (x, y) => g[(y & (n - 1)) * n + (x & (n - 1))];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = lerp(at(xi, yi), at(xi + 1, yi), fx), b = lerp(at(xi, yi + 1), at(xi + 1, yi + 1), fx);
    return lerp(a, b, fy);
  };
}

class Pix {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.img = new ImageData(w, h);
    this.d = new Uint32Array(this.img.data.buffer);
  }
  set(x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d[y * this.w + x] = c;
  }
  get(x, y) {
    x = Math.round(x); y = Math.round(y);
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x];
  }
  fill(fn) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.d[y * this.w + x] = fn(x, y);
  }
  clone() { const p = new Pix(this.w, this.h); p.d.set(this.d); return p; }
  blit(s, cx, cy) {
    const x0 = Math.round(cx - s.w / 2), y0 = Math.round(cy - s.h / 2);
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const c = s.d[y * s.w + x]; if (c) this.set(x0 + x, y0 + y, c); }
  }
}

function mask(w, h) { return { w, h, m: new Uint8Array(w * h) }; }
function stamp(M, pts, rad) {
  pts.forEach(([px, py], i) => {
    const r = typeof rad === 'function' ? rad(i / (pts.length - 1 || 1)) : rad;
    const R = Math.ceil(r);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > r * r + 0.3) continue;
      const x = Math.round(px + dx), y = Math.round(py + dy);
      if (x >= 0 && y >= 0 && x < M.w && y < M.h) M.m[y * M.w + x] = 1;
    }
  });
  return M;
}
function shade(pix, M, c) {
  const { w, h, m } = M;
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (on(x, y)) pix.d[y * w + x] = !on(x, y - 1) ? c.h : !on(x, y + 1) || !on(x + 1, y) ? c.s : c.f;
    else if (c.o && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) pix.d[y * w + x] = c.o;
  }
}
const bez = (p0, p1, p2, p3, n = 60) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, u = 1 - t;
  return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
});
const qbez = (p0, p1, p2, n = 40) => bez(p0, [p0[0] + (p1[0] - p0[0]) * 2 / 3, p0[1] + (p1[1] - p0[1]) * 2 / 3],
  [p2[0] + (p1[0] - p2[0]) * 2 / 3, p2[1] + (p1[1] - p2[1]) * 2 / 3], p2, n);

const BONE = [
  { o: hex('#1a1420'), h: hex('#efe6d0'), f: hex('#c9bfa8'), s: hex('#8f8270') },
  { o: hex('#140f19'), h: hex('#b9ad94'), f: hex('#958a76'), s: hex('#6b5f58') },
  { o: hex('#0f0b14'), h: hex('#857a6c'), f: hex('#655b55'), s: hex('#4a3f45') },
  { o: hex('#0b0810'), h: hex('#5a5058'), f: hex('#433a44'), s: hex('#342c38') },
];
const GLOOM = pal(['#0b0810', '#120e17', '#1a1420', '#241a2c', '#30223a']);

const VERT = {
  XL: [
    '.......kkkkk.......',
    '..kkk.kwwwbbk.kkk..',
    '.kwwbkwwbbbbmkbbmk.',
    'kwbbbbwbbbbbbbbbmmk',
    'kbbbbbbbbhhhbbbmmmk',
    '.kmmmmbbbhhhbbmmmk.',
    '..kkkkmbbbhbbmmkkk.',
    '......kmmbbbmmk....',
    '.......kkmddkk.....',
    '.........kddk......',
    '..........kk.......',
  ],
  L: [
    '.....kkkkk.....',
    '.kk.kwwbbbk.kk.',
    'kwbkwwbbbbbkbmk',
    'kbbbbbbhhbbbmmk',
    '.kmmbbbhhbbmmk.',
    '..kkkmbbbmmkk..',
    '.....kkmdkk....',
    '.......kdk.....',
    '........k......',
  ],
  M: [
    '...kkkkk...',
    'kkkwwbbbkkk',
    'kwbbbhhbbmk',
    '.kkmbhhbmk.',
    '...kkmdkk..',
    '.....kk....',
  ],
  S: ['.kkkkk.', 'kwbbbmk', 'kmbhbmk', '.kkdkk.'],
  XS: ['.kkk.', 'kwbmk', '.kdk.'],
};
const VPAL = [
  { k: '#1a1420', w: '#efe6d0', b: '#c9bfa8', m: '#a8987c', d: '#6b5a48', h: '#0b0810' },
  { k: '#120e17', w: '#b9ad94', b: '#958a76', m: '#7a6e62', d: '#4f4440', h: '#0b0810' },
  { k: '#0b0810', w: '#857a6c', b: '#655b55', m: '#4a3f45', d: '#342c38', h: '#0b0810' },
];
function sprite(rows, p, flip = false) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const d = new Uint32Array(w * h);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (p[ch]) d[(flip ? h - 1 - y : y) * w + x] = hex(p[ch]); }));
  return { w, h, d };
}
const VS = VPAL.map(p => Object.fromEntries(Object.entries(VERT).map(([k, rows]) => [k, sprite(rows, p)])));
const VSUP = VPAL.map(p => Object.fromEntries(Object.entries(VERT).map(([k, rows]) => [k, sprite(rows, p, true)])));

/* ---------- shared pieces: the starry void, drifting dust, ichor sparks, and the dimming toward the UI at the bottom ---------- */

// The void inside the god: dithered violet gloom with faint nebula and a few stars.
function voidValues(W, H, fx, fy, spread, seed, neb = 0.18) {
  const n = noise(seed), v = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x - fx) / W, dy = (y - fy) / H;
    v[y * W + x] = 1 - Math.sqrt(dx * dx * 2.2 + dy * dy * 1.4) * spread + (n(x * 0.07, y * 0.07) - 0.5) * neb;
  }
  return v;
}
const STAR = pal(['#3b3346', '#6e6577', '#a99fb8', '#e8e0f5']);
function bakeStars(pix, n, seed, maxY) {
  const r = rng(seed), out = [];
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * pix.w), y = Math.floor(r() * pix.h * maxY), b = r() < 0.15 ? 2 : r() < 0.5 ? 1 : 0;
    pix.set(x, y, STAR[b]);
    out.push({ x, y, b, ph: r() * 6, sp: 0.5 + r() });
  }
  return out;
}
// Twinkle only stars that nothing was drawn over.
function twinkle(pix, base, stars, t) {
  stars.forEach(s => {
    const i = s.y * pix.w + s.x;
    if (base.d[i] !== STAR[s.b]) return;
    const k = Math.sin(t * s.sp + s.ph);
    pix.d[i] = STAR[clamp(s.b + (k > 0.75 ? 1 : k < -0.8 ? -1 : 0), 0, 3)];
  });
}

function makeMotes(W, H, n, seed) {
  const r = rng(seed);
  return Array.from({ length: n }, () => ({ x: r() * W, y: r() * H, v: 0.6 + r() * 1.6, ph: r() * 6 }));
}
const MOTE = pal(['#3b3346', '#6e6577', '#8a8194']);
function drawMotes(pix, motes, t, H, dx = 0, y0 = 0) {
  motes.forEach(m => {
    const y = y0 + ((m.y - t * m.v) % H + H) % H, x = m.x + Math.sin(t * 0.4 + m.ph) * 2 + dx;
    pix.set(x, y, MOTE[Math.floor((Math.sin(t * 2 + m.ph) + 1) * 1.49)]);
  });
}

const SPARK = { head: hex('#fff6cf'), glow: hex('#f2c14e'), t1: hex('#e0a035'), t2: hex('#a8602a') };
function spark(pix, x, y, x1, y1, x2, y2) {
  pix.set(x2, y2, SPARK.t2); pix.set(x1, y1, SPARK.t1);
  pix.set(x - 1, y, SPARK.glow); pix.set(x + 1, y, SPARK.glow); pix.set(x, y - 1, SPARK.glow); pix.set(x, y + 1, SPARK.glow);
  pix.set(x, y, SPARK.head);
}
// Small golden embers of ichor that rise from a source and fade.
const EMBER = pal(['#fff1b8', '#f2c14e', '#a8782a', '#5a3a14']);
function drawEmbers(pix, embers, t) {
  embers.forEach(e => {
    const age = ((t + e.ph) % e.life) / e.life;
    pix.set(e.x + Math.sin(t * 1.3 + e.ph) * 1.5, e.y - age * e.rise, EMBER[Math.min(3, Math.floor(age * 4))]);
  });
}

// The UI sits on the lower half: below `from` the art sinks into the gloom in dithered steps.
// Light per pixel (0..256), in eighths with Bayer dither so the dimming stays pixel art.
// `spots` are soft dark halos behind the combatants so their silhouettes stand off the bone.
function makeDim(W, H, { from, to, top = 1, floor = 0.3, head = 0, spots = [] }) {
  const k = new Uint16Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let f = lerp(top, floor, clamp((y / H - from) / (to - from)));
    if (y / H < head) f *= lerp(0.5, 1, y / H / head);
    for (const s of spots) {
      const q = ((x - s.x) / s.rx) ** 2 + ((y - s.y) / s.ry) ** 2;
      if (q < 1) f *= 1 - s.a * (1 - q) * (1 - q);
    }
    k[y * W + x] = Math.min(256, Math.floor(f * 8 + bayer(x, y)) * 32);
  }
  return k;
}
function applyDim(pix, k) {
  const d = pix.d;
  for (let i = 0; i < d.length; i++) {
    const f = k[i];
    if (f === 256) continue;
    const c = d[i];
    d[i] = (0xff000000 | ((((c >> 16) & 255) * f >> 8) << 16) | ((((c >> 8) & 255) * f >> 8) << 8) | ((c & 255) * f >> 8)) >>> 0;
  }
}
const blend = (a, b, k) => {
  const m = 256 - k;
  return (0xff000000 | (((((a >> 16) & 255) * m + ((b >> 16) & 255) * k) >> 8) << 16)
    | (((((a >> 8) & 255) * m + ((b >> 8) & 255) * k) >> 8) << 8) | (((a & 255) * m + (b & 255) * k) >> 8)) >>> 0;
};

// Bone tube along a path with ring grooves across it, so it reads as segmented bone rather than flesh.
function boneTube(pix, pts, rad, c, ringEvery = 0) {
  const { w, h } = pix, M = stamp(mask(w, h), pts, rad);
  shade(pix, M, c);
  if (!ringEvery) return;
  let acc = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc < ringEvery) continue;
    acc = 0;
    const [x, y] = pts[i], dx = pts[i + 1][0] - pts[i - 1][0], dy = pts[i + 1][1] - pts[i - 1][1], L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L, r = (typeof rad === 'function' ? rad(i / (pts.length - 1)) : rad) - 0.6;
    for (let s = -r; s <= r; s += 0.5) {
      const X = Math.round(x + nx * s), Y = Math.round(y + ny * s);
      if (X >= 0 && Y >= 0 && X < w && Y < h && M.m[Y * w + X]) pix.d[Y * w + X] = c.s;
    }
  }
}

/* ---------- 1. Costillar: we walk inside the ribcage; rib arches hang from the spine overhead and recede into the void ---------- */
const ribcage = {
  id: 'ribcage', tab: 'Costillar',
  setup({ W, H, cx, doors }) {
    const vy = Math.round(H * (doors ? 0.42 : 0.26));
    const val = voidValues(W, H, cx, vy, 1.7, 31);
    const bg = new Pix(W, H);
    bg.fill((x, y) => dith(x, y, val[y * W + x], GLOOM));
    const stars = bakeStars(bg, 26, 5, 0.5);
    const zs = [0.13, 0.19, 0.27, 0.37, 0.5, 0.67, 0.9, 1.2];
    const frames = [0, 1, 2, 3].map(k => {
      const p = bg.clone(), a = 1 + 0.022 * k;
      const top = z => vy - H * 0.36 * z;
      zs.forEach((z, j) => {
        const hw = W * 0.6 * z * a, bot = vy + H * 0.5 * z * (2 - a), t0 = top(z);
        const c = BONE[z > 0.85 ? 1 : z > 0.45 ? 2 : 3];
        const r = lerp(0.7, 3.4, z / 1.2);
        [-1, 1].forEach(sg => {
          const pts = bez([cx + sg * 2, t0], [cx + sg * hw * 0.75, t0 - 2 * z], [cx + sg * hw * 1.18, lerp(t0, bot, 0.45)], [cx + sg * hw * 0.62, bot]);
          shade(p, stamp(mask(W, H), pts, u => r * (1 - 0.5 * u)), c);
        });
        if (j < zs.length - 1) {
          const z2 = (z + zs[j + 1]) / 2;
          p.blit(VSUP[z2 > 0.6 ? 1 : 2][z2 > 0.8 ? 'L' : z2 > 0.45 ? 'M' : z2 > 0.25 ? 'S' : 'XS'], cx, top(z2));
        }
        p.blit(VSUP[z > 0.6 ? 0 : z > 0.3 ? 1 : 2][z > 0.8 ? 'XL' : z > 0.45 ? 'L' : z > 0.25 ? 'M' : 'S'], cx, t0);
      });
      return p;
    });
    const r = rng(12);
    const embers = Array.from({ length: 6 }, () => ({ x: cx + (r() - 0.5) * W * 0.5, y: vy + 10 + r() * H * 0.25, rise: 14 + r() * 16, life: 3 + r() * 3, ph: r() * 6 }));
    return { frames, stars, motes: makeMotes(W, H * 0.7, 16, 7), embers, vy, cx };
  },
  frame(pix, t, st, g) {
    const k = Math.round((0.5 - 0.5 * Math.cos((t / 4.5) * Math.PI * 2)) * 3);
    const base = st.frames[k];
    pix.d.set(base.d);
    twinkle(pix, base, st.stars, t);
    drawMotes(pix, st.motes, t, g.H * 0.7);
    // Ichor sparks run down the spine overhead toward the far dark.
    for (let i = 0; i < 2; i++) {
      const q = (t / 5 + i / 2) % 1, y = lerp(-4, st.vy - 2, q * q * (3 - 2 * q));
      spark(pix, st.cx, y, st.cx, y - 2, st.cx, y - 4);
    }
    drawEmbers(pix, st.embers, t);
  },
};

/* ---------- 2. Pulmones: a vast airy vault; the bronchial tree hangs like bare bone trees, pale mist breathes in and out ---------- */
const lungs = {
  id: 'lungs', tab: 'Pulmones',
  setup({ W, H, cx, doors }) {
    const air = pal(['#0b0a12', '#12101e', '#1a1730', '#242140', '#322e52']);
    const val = voidValues(W, H, cx, H * 0.12, 1.25, 41, 0.22);
    const bg = new Pix(W, H);
    bg.fill((x, y) => dith(x, y, val[y * W + x], air));
    const stars = bakeStars(bg, 22, 9, 0.55);
    // Far vaults of the chamber: big faint domes.
    const vault = hex('#2c2846'), vaultHi = hex('#3a355a');
    [[cx - 44, H * 0.5, 40], [cx + 46, H * 0.46, 44], [cx, H * 0.62, 60]].forEach(([vx, vy2, R]) => {
      for (let a = Math.PI; a <= Math.PI * 2; a += 0.01) {
        bg.set(vx + Math.cos(a) * R, vy2 + Math.sin(a) * R * 0.9, vault);
        bg.set(vx + Math.cos(a) * R, vy2 + Math.sin(a) * R * 0.9 - 1, vaultHi);
      }
    });
    const tree = (p, x, y, ang, len, rad, depth, M, r, spread) => {
      const bend = (r() - 0.5) * 0.5;
      const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
      const mx = x + Math.cos(ang + bend) * len * 0.55, my = y + Math.sin(ang + bend) * len * 0.55;
      stamp(M, qbez([x, y], [mx, my], [ex, ey], Math.max(6, Math.round(len))), u => lerp(rad, rad * 0.72, u));
      if (depth <= 0 || rad < 0.45) return;
      const s = (0.32 + r() * 0.3) * spread;
      tree(p, ex, ey, ang - s, len * (0.68 + r() * 0.12), rad * 0.7, depth - 1, M, r, spread);
      tree(p, ex, ey, ang + s, len * (0.68 + r() * 0.12), rad * 0.7, depth - 1, M, r, spread);
    };
    const down = Math.PI / 2;
    const frames = [0, 1, 2, 3].map(k => {
      const p = bg.clone(), sp = 1 + 0.05 * k;
      [[W * 0.16, H * 0.06, 0.5], [W * 0.84, H * 0.04, 0.55]].forEach(([fx, fy, sc], j) => {
        const M = mask(W, H), r = rng(70 + j);
        stamp(M, [[fx, -2], [fx, fy]], 1.6 * sc);
        tree(p, fx, fy, down + (j ? 0.12 : -0.12), 16 * sc * 1.6, 1.4, 5, M, r, sp);
        shade(p, M, BONE[3]);
      });
      const M = mask(W, H), r = rng(77), split = [cx, H * (doors ? 0.2 : 0.11)];
      stamp(M, qbez([cx, -4], [cx, split[1] * 0.45], split, 20), 2.8);
      tree(p, split[0], split[1], down + 0.85 * sp, 22, 2.5, 5, M, r, sp);
      tree(p, split[0], split[1], down - 0.7 * sp, 24, 2.6, 5, M, r, sp);
      shade(p, M, BONE[2]);
      return p;
    });
    return { frames, stars, motes: makeMotes(W, H * 0.7, 18, 4), n1: noise(44), n2: noise(45), mist: hex('#b4aed0') };
  },
  frame(pix, t, st, g) {
    const { W, H } = g, ph = (t / 7) % 1, breath = 0.5 - 0.5 * Math.cos(ph * Math.PI * 2);
    const k = Math.round(breath * 3), base = st.frames[k];
    pix.d.set(base.d);
    twinkle(pix, base, st.stars, t);
    // Pale mist swells on the exhale and thins on the inhale.
    const d = pix.d, y0 = Math.floor(H * 0.12), y1 = Math.floor(H * 0.72), drift = t * 0.06 + breath * 0.5;
    for (let y = y0; y < y1; y++) {
      const env = Math.sin(((y - y0) / (y1 - y0)) * Math.PI);
      for (let x = 0; x < W; x++) {
        const v = (st.n1(x * 0.055 + drift, y * 0.11) * 0.65 + st.n2(x * 0.12 - drift * 1.6, y * 0.2 + t * 0.03) * 0.35) * env;
        const m = v - 0.62 + breath * 0.2;
        if (m <= 0) continue;
        const i = y * W + x;
        if (m > 0.12 + bayer(x, y) * 0.08) d[i] = blend(d[i], st.mist, 72);
        else if (m > bayer(x, y) * 0.1) d[i] = blend(d[i], st.mist, 36);
      }
    }
    drawMotes(pix, st.motes, t, H * 0.7, Math.sin(ph * Math.PI * 2) * 3);
  },
};

/* ---------- 3. Entrañas: a winding passage of bone hoops coils away into the dark; still pools of golden bile lie along its floor ---------- */
const gut = {
  id: 'gut', tab: 'Entrañas',
  setup({ W, H, cx, doors }) {
    const vy = H * (doors ? 0.4 : 0.24);
    const val = voidValues(W, H, cx, vy, 1.6, 51);
    const bg = new Pix(W, H);
    bg.fill((x, y) => dith(x, y, val[y * W + x], GLOOM));
    const stars = bakeStars(bg, 24, 13, 0.45);
    // Far coils hanging in the void at the edges.
    boneTube(bg, Array.from({ length: 161 }, (_, i) => { const s = i / 160; return [W * 0.12 + Math.sin(s * 10) * 7, -4 + s * H * 0.3 + Math.cos(s * 10) * 4]; }), 1.3, BONE[3]);
    boneTube(bg, Array.from({ length: 161 }, (_, i) => { const s = i / 160; return [W * 0.9 + Math.sin(s * 9 + 2) * 6, -4 + s * H * 0.24 + Math.cos(s * 9 + 2) * 4]; }), 1.2, BONE[3]);
    const zs = [0.1, 0.14, 0.19, 0.25, 0.33, 0.43, 0.56, 0.72, 0.92, 1.18];
    // The passage winds: each hoop's centre swings a little further from the last, near hoops lower and bigger.
    const ring = z => ({ x: cx + Math.sin(2.2 + z * 6.5) * W * 0.2 * (0.5 + z * 0.5), y: vy + H * 0.16 * z, rx: W * 0.52 * z, ry: W * 0.44 * z });
    const bile = pal(['#2a1a08', '#4a3010', '#7a5418', '#a8782a', '#d9a640']);
    const pools = [];
    const frames = [0, 1, 2, 3].map(k => {
      const p = bg.clone();
      zs.forEach((z, j) => {
        const R = ring(z), sw = 1 + 0.035 * Math.sin(z * 14 - k * Math.PI / 2);
        if (j > 0) {
          const P = ring((z + zs[j - 1]) / 2), px = P.x, py = P.y + P.ry * 0.78, rx = P.rx * 0.55, ry = Math.max(1, P.ry * 0.09);
          if (k === 0) pools.push([px, py, rx, ry]);
          for (let y = Math.floor(py - ry - 1); y <= py + ry + 1; y++) for (let x = Math.floor(px - rx - 1); x <= px + rx + 1; x++) {
            const q = ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2;
            if (q > 1) { if (q < 1.5 && y >= py) p.set(x, y, hex('#433a44')); continue; }
            p.set(x, y, dith(x, y, 0.3 + (1 - q) * 0.35 + (y < py ? 0.2 : 0) + (1 - z) * 0.15, bile));
          }
        }
        const c = BONE[z > 0.85 ? 1 : z > 0.4 ? 2 : 3];
        const pts = [];
        for (let a = 0.62; a <= Math.PI * 2 - 0.62 + 1e-6; a += 0.03) pts.push([R.x + Math.sin(a) * R.rx * sw, R.y + Math.cos(a) * R.ry * sw]);
        boneTube(p, pts, lerp(0.8, 3.4, z / 1.18), c, z > 0.3 ? 3.5 : 0);
      });
      return p;
    });
    const r = rng(53);
    const bubbles = Array.from({ length: 8 }, (_, i) => {
      const [px, py, rx] = pools[1 + (i % (pools.length - 1))];
      return { x: px + (r() - 0.5) * rx, y: py, rise: 8 + r() * 14, life: 3 + r() * 4, ph: r() * 8 };
    });
    return { frames, stars, pools, bubbles, motes: makeMotes(W, H * 0.5, 10, 6), glint: pal(['#f2c14e', '#fff1b8', '#a8782a']) };
  },
  frame(pix, t, st, g) {
    const k = Math.floor(t / 0.9) % 4, base = st.frames[k];
    pix.d.set(base.d);
    twinkle(pix, base, st.stars, t);
    drawMotes(pix, st.motes, t, g.H * 0.5);
    // A slow line of light slides across each still pool.
    st.pools.forEach(([px, py, rx], j) => {
      const q = ((t * 0.06 + j * 0.37) % 1) * 2 - 1, x = px + q * rx * 0.7, y = Math.round(py - 0.5);
      const w = Math.max(1, Math.round(rx * 0.15));
      for (let dx = -w; dx <= w; dx++) pix.set(x + dx, y, st.glint[Math.abs(dx) === w ? 2 : Math.abs(dx) ? 0 : 1]);
    });
    drawEmbers(pix, st.bubbles, t);
  },
};

/* ---------- 4. Ojo: a giant eye far in the dark, framed by the bone of its socket; its pupil is the void, and it watches ---------- */
const eye = {
  id: 'eye', tab: 'Ojo',
  setup({ W, H, cx, doors }) {
    const ex = cx, ey = Math.round(H * (doors ? 0.42 : 0.2)), R = Math.min(doors ? 21 : 28, Math.round(W * 0.21)), AX = Math.round(W * 0.44), AY = Math.round(R * 1.05);
    const val = voidValues(W, H, ex, ey, 1.9, 61);
    const ang = new Float32Array(W * H), fall = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      ang[i] = Math.atan2(y - ey, x - ex);
      fall[i] = clamp(1 - Math.hypot(x - ex, (y - ey) * 0.9) / (H * 0.55)) * (y < ey ? 1 : 0.6);
    }
    const lid = (x, y) => {
      const u = (x - ex) / AX;
      if (Math.abs(u) >= 1) return false;
      const half = AY * (1 - u * u) ** 0.8;
      return y > ey - half * 1.05 && y < ey + half * 0.85;
    };
    const fg = new Pix(W, H);
    const back = new Pix(W, H);
    back.fill((x, y) => dith(x, y, val[y * W + x], GLOOM));
    const stars = bakeStars(back, 30, 17, 0.65);
    // Brow ridge and cheekbone of the socket.
    const brow = bez([ex - W * 0.62, ey + 6], [ex - W * 0.42, ey - AY * 2.3], [ex + W * 0.42, ey - AY * 2.3], [ex + W * 0.62, ey + 6]);
    shade(fg, stamp(mask(W, H), brow, u => 2.2 + Math.sin(u * Math.PI) * 2.4), BONE[2]);
    const cheek = bez([ex - W * 0.55, ey + AY * 0.3], [ex - W * 0.3, ey + AY * 1.9], [ex + W * 0.3, ey + AY * 1.9], [ex + W * 0.55, ey + AY * 0.3]);
    shade(fg, stamp(mask(W, H), cheek, u => 1.6 + Math.sin(u * Math.PI) * 1.4), BONE[3]);
    const lidM = mask(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (lid(x, y)) lidM.m[y * W + x] = 1;
    const rim = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (lidM.m[y * W + x] && !(lid(x - 1, y) && lid(x + 1, y) && lid(x, y - 1) && lid(x, y + 1))) rim.push([x, y]);
    const lidRim = stamp(mask(W, H), rim, 1.1);
    shade(fg, lidRim, BONE[2]);
    const inner = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (lidM.m[y * W + x] && !fg.d[y * W + x]) inner.push(y * W + x);
    const r = rng(62);
    const deep = Array.from({ length: 14 }, () => [(r() - 0.5) * 1.6, (r() - 0.5) * 1.6, r() < 0.3 ? 2 : 1]);
    return {
      ex, ey, R, val, ang, fall, back, fg, stars, inner, deep, n: noise(63),
      sclera: pal(['#0e0a14', '#16111d', '#201828', '#2a2034']),
      iris: pal(['#1a1226', '#2e1f44', '#4a2e6a', '#6a4c93', '#7a5a2a', '#b08a38', '#e0b048']),
      ray: pal(['#0b0810', '#120e17', '#1a1420', '#241a2c', '#30223a', '#3a2a40', '#4a3446']),
      hi: hex('#efe6d0'), pupil: hex('#050308'),
    };
  },
  frame(pix, t, st, g) {
    const { W, H } = g, d = pix.d, bd = st.back.d, fd = st.fg.d;
    const rot = t * 0.04;
    for (let i = 0; i < d.length; i++) {
      if (fd[i]) { d[i] = fd[i]; continue; }
      const f = st.fall[i];
      if (f > 0) {
        const ray = Math.max(0, Math.cos(st.ang[i] * 9 + rot)) ** 6 * f * 0.55 + f * 0.18;
        const x = i % W, y = (i / W) | 0;
        d[i] = bd[i] === GLOOM[0] || bd[i] === GLOOM[1] || bd[i] === GLOOM[2] || bd[i] === GLOOM[3] || bd[i] === GLOOM[4]
          ? dith(x, y, st.val[i] * 0.7 + ray, st.ray) : bd[i];
      } else d[i] = bd[i];
    }
    twinkle(pix, st.back, st.stars, t);
    // The iris wanders slowly, now and then settling down on the party.
    const look = 0.5 + 0.5 * Math.sin(t * 0.11);
    const ox = Math.sin(t * 0.17) * 6 * (1 - look), oy = lerp(Math.sin(t * 0.13 + 1) * 1.5, 3, look);
    const ix = st.ex + ox, iy = st.ey + oy, R = st.R, Rp = R * (0.36 + 0.04 * Math.sin(t * 0.37));
    for (const i of st.inner) {
      const x = i % W, y = (i / W) | 0, dx = x - ix, dy = y - iy, dist = Math.hypot(dx, dy);
      if (dist < Rp) { d[i] = st.pupil; continue; }
      if (dist < R) {
        const a = Math.atan2(dy, dx), q = (dist - Rp) / (R - Rp);
        const fib = st.n(a * 7 + 40, dist * 0.18) - 0.5;
        d[i] = q > 0.9 ? st.iris[0] : dith(x, y, 0.95 - q * 0.85 + fib * 0.45 - (dy < 0 ? 0 : dy / R) * 0.12, st.iris);
        continue;
      }
      const lit = 0.5 - Math.abs(y - st.ey) / R * 0.4 - Math.abs(x - st.ex) / W * 0.5;
      d[i] = dith(x, y, lit, st.sclera);
    }
    // Stars inside the pupil drift with it: the void looks back.
    st.deep.forEach(([sx, sy, b]) => {
      const x = Math.round(ix + sx * Rp * 0.8), y = Math.round(iy + sy * Rp * 0.8);
      if (Math.hypot(x - ix, y - iy) < Rp - 1) pix.set(x, y, STAR[b + (Math.sin(t + sx * 9) > 0.7 ? 1 : 0)]);
    });
    pix.set(ix - R * 0.45, iy - R * 0.5, st.hi); pix.set(ix - R * 0.45 + 1, iy - R * 0.5, st.hi); pix.set(ix - R * 0.45, iy - R * 0.5 + 1, STAR[2]);
  },
};

/* ---------- 5. Corazón: the end; a vast vaulted chamber, a heart-shaped reliquary of bone hangs at the back and still beats ---------- */
const heart = {
  id: 'heart', tab: 'Corazón',
  setup({ W, H, cx, doors }) {
    const hx = cx, hy = Math.round(H * (doors ? 0.38 : 0.21)), s = Math.min(doors ? 27 : 34, W * 0.26);
    const warm = pal(['#0b0810', '#140d17', '#1f1220', '#2c1828', '#3d2030', '#55303a']);
    const val = voidValues(W, H, hx, hy, 1.8, 71, 0.14);
    const glow = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) glow[y * W + x] = clamp(1 - Math.hypot(x - hx, (y - hy) * 1.1) / (s * 2.6));
    const back = new Pix(W, H);
    back.fill((x, y) => dith(x, y, val[y * W + x], warm));
    const stars = bakeStars(back, 20, 21, 0.4);
    const fg = new Pix(W, H);
    // Vaulted ribs of the chamber, far to near, converging over the heart.
    [0.55, 0.8, 1.1].forEach((z, j) => {
      const hw = W * 0.5 * z + 8, floor = hy + H * 0.62 * z, apex = hy - s * 1.4 - H * 0.2 * z;
      [-1, 1].forEach(sg => shade(fg, stamp(mask(W, H), bez([cx + sg * hw, floor], [cx + sg * hw * 1.05, apex + H * 0.1], [cx + sg * hw * 0.35, apex], [cx + sg * 1, apex - 2]),
        u => lerp(1.4 + z * 2, 0.9 + z, u)), BONE[[3, 2, 2][j]]));
      [-1, 1].forEach(sg => {
        const key = z > 1 ? 'M' : z > 0.7 ? 'S' : 'XS', v = VS[z > 1 ? 1 : 2][key];
        for (let y = floor; y > floor - H * 0.3 * z; y -= v.h - 1) fg.blit(v, cx + sg * hw, y);
      });
    });
    // Two bone cords hang the reliquary from the dark above.
    [-1, 1].forEach(sg => boneTube(fg, qbez([hx + sg * s * 0.5, hy - s * 0.6], [hx + sg * s * 1.3, hy - s * 1.6], [hx + sg * s * 0.9, -6], 40), 1.6, BONE[2], 3));
    const inHeart = (x, y, k = 1) => {
      const u = (x - hx) / (s * k), v = -(y - hy) / (s * k) + 0.15;
      const q = u * u + v * v - 1;
      return q * q * q - u * u * v * v * v < 0;
    };
    const hm = mask(W, H), core = mask(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (inHeart(x, y)) hm.m[y * W + x] = 1;
      if (inHeart(x, y, 0.86)) core.m[y * W + x] = 1;
    }
    shade(fg, hm, BONE[1]);
    const dark = pal(['#0c0810', '#170d1c', '#25122a', '#361a38', '#4a2240']);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (core.m[y * W + x]) fg.set(x, y, dith(x, y, 0.75 - Math.hypot(x - hx + s * 0.4, y - hy + s * 0.5) / (s * 1.6), dark));
    // Reliquary cage: bars and a band of bone over the dark heart.
    const cage = mask(W, H);
    [-0.5, 0, 0.5].forEach(u => { const pts = []; for (let y = hy - s; y < hy + s * 1.3; y += 0.5) if (inHeart(hx + u * s, y, 0.92)) pts.push([hx + u * s, y]); stamp(cage, pts, 0.6); });
    { const pts = []; for (let x = hx - s * 1.2; x < hx + s * 1.2; x += 0.5) { const y = hy + s * 0.15 + Math.abs(x - hx) * 0.12; if (inHeart(x, y, 0.92)) pts.push([x, y]); } stamp(cage, pts, 0.6); }
    shade(fg, cage, { o: 0, h: hex('#b9ad94'), f: hex('#958a76'), s: hex('#6b5f58') });
    const coreIdx = [], coreVal = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (core.m[y * W + x] && !cage.m[y * W + x]) {
      coreIdx.push(y * W + x);
      coreVal.push(0.62 - Math.hypot(x - hx + s * 0.4, y - hy + s * 0.5) / (s * 1.6));
    }
    [[0, -0.95, 5], [-0.62, -1.3, 3], [0.62, -1.3, 3]].forEach(([u, v, len]) => {
      for (let k = 0; k < len; k++) { fg.set(hx + u * s, hy + v * s * 0.5 - k - 3, k === len - 1 ? hex('#efe6d0') : hex('#958a76')); }
    });
    // Golden veins: on the heart, then out over the floor and up the walls.
    const r = rng(72), veins = [];
    const walk = (x, y, a, len, d0, onHeart, depth) => {
      let d = d0;
      for (let i = 0; i < len; i++) {
        a += (r() - 0.5) * 0.6; x += Math.cos(a); y += Math.sin(a); d++;
        const X = Math.round(x), Y = Math.round(y);
        if (X < 0 || Y < 0 || X >= W || Y >= H) return;
        if (onHeart && !core.m[Y * W + X]) return;
        if (!onHeart && inHeart(X, Y, 1.08)) continue;
        if (!onHeart && fg.get(X, Y)) return;
        veins.push([X, Y, d]);
        if (depth < 1 && r() < 0.05) walk(x, y, a + (r() < 0.5 ? 0.7 : -0.7), len * 0.5, d, onHeart, depth + 1);
      }
    };
    for (let i = 0; i < 9; i++) walk(hx + (r() - 0.5) * s * 1.2, hy + s * (0.2 + r() * 0.6), r() * Math.PI * 2, 30, 0, true, 0);
    for (let i = 0; i < 6; i++) { const sg = i % 2 ? 1 : -1; walk(hx, hy + s * 0.8, Math.PI / 2 - sg * (0.5 + (i >> 1) * 0.4), 40 + r() * 30, 6, false, 0); }
    // The path of vertebrae ends here.
    for (let y = Math.round(H * 0.66), i = 0; y > hy + s * 1.15; i++) {
      const z = (y - hy) / (H * 0.66 - hy) * 0.8, key = z > 0.75 ? 'L' : z > 0.48 ? 'M' : z > 0.25 ? 'S' : 'XS';
      fg.blit(VS[z > 0.45 ? 0 : 1][key], hx, y);
      y -= Math.max(3, Math.round(VERT[key].length * 0.75));
    }
    const embers = Array.from({ length: 10 }, () => ({ x: hx + (r() - 0.5) * s * 2.4, y: hy + s * 0.9 + r() * 6, rise: 18 + r() * 26, life: 3 + r() * 4, ph: r() * 8 }));
    return { back, fg, glow, val, warm, stars, veins, embers, coreIdx, coreVal, dark, gold: pal(['#2a1a08', '#5a3a14', '#a8782a', '#f2c14e', '#fff1b8']) };
  },
  frame(pix, t, st) {
    const d = pix.d, bd = st.back.d, fd = st.fg.d;
    const beat = tt => { const p = ((tt % 1.6) + 1.6) % 1.6; return Math.exp(-(((p - 0.05) / 0.08) ** 2)) + 0.6 * Math.exp(-(((p - 0.32) / 0.08) ** 2)); };
    const b = beat(t), W = pix.w;
    for (let i = 0; i < d.length; i++) {
      if (fd[i]) { d[i] = fd[i]; continue; }
      const gl = st.glow[i];
      d[i] = gl > 0 && bd[i] !== STAR[0] && bd[i] !== STAR[1] && bd[i] !== STAR[2] ? dith(i % W, (i / W) | 0, st.val[i] + gl * (0.35 + 0.25 * b), st.warm) : bd[i];
    }
    twinkle(pix, st.back, st.stars, t);
    st.coreIdx.forEach((i, k) => { d[i] = dith(i % W, (i / W) | 0, st.coreVal[k] + 0.22 * b, st.dark); });
    st.veins.forEach(([x, y, dd]) => {
      const v = 0.25 + 0.75 * beat(t - dd * 0.025);
      d[y * W + x] = st.gold[Math.min(4, Math.round(v * 3.4))];
    });
    drawEmbers(pix, st.embers, t);
  },
};

/* ---------- Region pick: the approved "Costillar" fork; the spine splits toward each region card under breathing ribs ---------- */

class Path {
  constructor(pts) {
    this.pts = pts;
    this.cum = [0];
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    this.len = this.cum[this.cum.length - 1];
  }
  at(s) {
    s = clamp(s, 0, this.len);
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < s) i++;
    const t = (s - this.cum[i - 1]) / (this.cum[i] - this.cum[i - 1] || 1);
    return [lerp(this.pts[i - 1][0], this.pts[i][0], t), lerp(this.pts[i - 1][1], this.pts[i][1], t)];
  }
}

// `road` is the strip under the region cards in buffer pixels; `xs` are the cards' centres the branches aim at.
const fork = {
  setup({ W, H, road }) {
    const { x: ox, y: oy, w, h, xs } = road;
    const cx = Math.round(ox + w / 2), fy = Math.round(oy + h * 0.5), by = oy + h - 4;
    const trunk = [];
    for (let y = by; y >= fy; y--) trunk.push([cx, y]);
    const branches = xs.map(x => new Path([...trunk, ...qbez([cx, fy], [cx, oy + (fy - oy) * 0.3], [x, oy - 2]).slice(1)]));
    const trunkLen = by - fy;
    const bg = new Pix(W, H);
    bg.fill((x, y) => {
      const dx = (x - cx) / w, dy = (y - lerp(oy, fy, 0.8)) / h;
      return dith(x, y, 1 - Math.sqrt(dx * dx * 2.4 + dy * dy * 1.3) * 1.5, GLOOM);
    });
    const stars = bakeStars(bg, 30, 27, 1);
    const size = s => (s > 0.7 ? 'L' : s > 0.46 ? 'M' : s > 0.22 ? 'S' : 'XS');
    const places = [];
    branches.forEach((p, k) => {
      let s = 0;
      while (s < p.len + 2) {
        const [x, y] = p.at(s), rel = clamp((y - oy) / h), key = size(rel);
        if (k === 0 || s > trunkLen + 3) places.push({ x, y, key, far: rel < 0.4 ? 1 : 0 });
        s += Math.max(3, Math.round(VERT[key].length * 0.72));
      }
    });
    places.sort((a, b) => a.y - b.y);
    const ribYs = [];
    for (let y = fy + 2; y <= by - 2; y += 9) ribYs.push(y);
    const frames = [0, 1, 2, 3].map(k => {
      const p = bg.clone(), a = 1 + 0.03 * k;
      ribYs.forEach(y => {
        const z = (by - y) / (by - fy);
        const hw = w * (0.6 - 0.3 * z) * a, hh = h * 0.42 * (1 - 0.35 * z) * (2 - a);
        const r = lerp(2, 1, z), c = BONE[Math.min(3, Math.floor(z * 2.6))];
        [-1, 1].forEach(sg => {
          const pts = bez([cx + sg * 3, y], [cx + sg * hw * 0.85, y + 7 * (1 - z)], [cx + sg * hw * 1.12, y - hh * 0.65], [cx + sg * hw * 0.78, y - hh]);
          shade(p, stamp(mask(W, H), pts, u => r * (1 - 0.45 * u)), c);
        });
      });
      places.forEach(v => p.blit(VS[v.far][v.key], v.x, v.y));
      return p;
    });
    const rr = rng(7);
    const motes = Array.from({ length: 18 }, () => ({ x: ox + rr() * w, y: oy + rr() * h, v: 1 + rr() * 2, ph: rr() * 6 }));
    return { frames, stars, motes, branches, oy, h };
  },
  frame(pix, t, st) {
    const k = Math.round((0.5 - 0.5 * Math.cos(((t / 4.5) % 1) * Math.PI * 2)) * 3), base = st.frames[k];
    pix.d.set(base.d);
    twinkle(pix, base, st.stars, t);
    st.motes.forEach(m => {
      const y = st.oy + ((((m.y - st.oy) - t * m.v) % st.h) + st.h) % st.h, x = m.x + Math.sin(t * 0.4 + m.ph) * 2;
      pix.set(x, y, MOTE[Math.floor((Math.sin(t * 2 + m.ph) + 1) * 1.49)]);
    });
    st.branches.forEach((p, k) => {
      for (let i = 0; i < 3; i++) {
        const s = ((t / 3.3 + i / 3 + k * 0.17) % 1) * p.len;
        const [x, y] = p.at(s), [x1, y1] = p.at(s - 2), [x2, y2] = p.at(s - 4);
        spark(pix, x, y, x1, y1, x2, y2);
      }
    });
  },
};

/* ---------- Title: "Coloso al ocaso", a dead god lies across the valley as a mountain range; the party watches from a hillock ---------- */
// Ported from proto/title.js. The landscape fits between the title text (`top`) and the menu (`bot`), in buffer pixels.

const BR = pal(['#241a2c', '#342c38', '#433a44', '#4a3f45', '#655b55', '#6b5f58', '#8f8270', '#958a76', '#b9ad94', '#c9bfa8', '#efe6d0']);
const SKY = pal(['#0b0810', '#120e17', '#1a1420', '#241a2c', '#30223a', '#3e2840', '#4e2e44']);
const ROCK = pal(['#0b0810', '#120e17', '#1a1420', '#241a2c', '#30223a', '#433a44']);
const GLOW = pal(['#120e17', '#2a1a08', '#5a3a14', '#a8782a', '#f2c14e', '#fff1b8']);
const MIST = pal(['#30223a', '#433a52']);
const DARK = hex('#0b0810');

function ell(M, cx, cy, rx, ry, v = 1) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    if (x < 0 || y < 0 || x >= M.w || y >= M.h) continue;
    if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) M.m[y * M.w + x] = v;
  }
  return M;
}
function poly(M, pts, v = 1) {
  const ys = pts.map(p => p[1]);
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(M.h - 1, Math.ceil(Math.max(...ys))); y++) {
    const yc = y + 0.5, xs = [];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= yc) !== (b[1] <= yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    });
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.round(xs[k])); x < Math.min(M.w, Math.round(xs[k + 1])); x++) M.m[y * M.w + x] = v;
  }
  return M;
}
const line = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) + 1; return Array.from({ length: n + 1 }, (_, i) => [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]); };
const inM = (M, x, y) => x >= 0 && y >= 0 && x < M.w && y < M.h && M.m[y * M.w + x];

// Volume shading: dithered light from L(x,y), plus a lit top edge, shaded bottom and right edges and a dark outline.
function vol(pix, M, ramp, L, o) {
  const { w, h } = M, oc = o && hex(o);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (inM(M, x, y)) {
      let v = L(x, y);
      if (!inM(M, x, y - 1)) v += 0.22; else if (!inM(M, x, y + 1)) v -= 0.18;
      if (!inM(M, x - 1, y)) v += 0.05; else if (!inM(M, x + 1, y)) v -= 0.1;
      pix.d[y * w + x] = dith(x, y, v, ramp);
    } else if (oc && (inM(M, x - 1, y) || inM(M, x + 1, y) || inM(M, x, y - 1) || inM(M, x, y + 1))) pix.d[y * w + x] = oc;
  }
}
const boneL = (top, span, k = 1, base = 0.3) => (x, y) => (base + 0.45 * clamp((top + span - y) / span)) * k;

// The void above the dead god: dark at the top, a dusky violet glow at the horizon, faint nebula.
function skyFill(pix, hz, gx, seed, glow) {
  const n = noise(seed), { w: W } = pix;
  pix.fill((x, y) => {
    const g = Math.max(0, 1 - Math.hypot((x - gx) / (W * 0.6), (y - hz) / (hz * 0.55)));
    return dith(x, y, 0.06 + 0.42 * clamp(y / hz) ** 1.8 + glow * g + (n(x * 0.06, y * 0.06) - 0.5) * 0.2, SKY);
  });
}
// A mountain ridge: fills from a noisy crest down to the bottom, crest pixel lit.
function ridge(pix, base, amp, fq, seed, v0, lit) {
  const n = noise(seed), c = hex(lit), { w: W, h: H } = pix;
  for (let x = 0; x < W; x++) {
    const top = Math.round(base - amp * n(x * fq, 0.5));
    for (let y = Math.max(0, top); y < H; y++) pix.d[y * W + x] = y === top ? c : dith(x, y, v0 - (y - top) * 0.012, ROCK);
  }
}
// Below y0 the art sinks into the gloom in dithered steps, so the menu sits on dark.
function sink(pix, y0, y1, kmax = 0.82) {
  for (let y = Math.max(0, Math.floor(y0)); y < pix.h; y++) {
    const k = clamp((y - y0) / (y1 - y0)) * kmax;
    for (let x = 0; x < pix.w; x++) if (bayer(x, y) < k) pix.d[y * pix.w + x] = DARK;
  }
}
function mist(pix, n, t, y0, y1) {
  for (let y = Math.floor(y0); y <= y1; y++) {
    const band = 1 - Math.abs((2 * (y - y0)) / (y1 - y0 || 1) - 1);
    for (let x = 0; x < pix.w; x++) {
      const v = n(x * 0.07 + t * 0.12, y * 0.35) * band * 1.4;
      if (v > 0.5 + bayer(x, y) * 0.35) pix.set(x, y, MIST[v > 0.85 ? 1 : 0]);
    }
  }
}
// Pixels that pulse with golden light: precomputed so each frame only recolours them.
function glowSpot(W, cx, cy, rx, ry, keep = () => true) {
  const out = [];
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const q = Math.hypot((x - cx) / rx, (y - cy) / ry);
    if (q <= 1 && keep(x, y)) out.push({ i: y * W + x, x, y, v: (1 - q) ** 1.3 });
  }
  return out;
}
function drawGlow(pix, spot, k) { spot.forEach(p => { if (p.y >= 0 && p.y < pix.h && p.x >= 0 && p.x < pix.w) pix.d[p.i] = dith(p.x, p.y, p.v * k, GLOW); }); }
const pulse = (t, period, lo, hi) => lerp(lo, hi, 0.5 - 0.5 * Math.cos((t / period) * Math.PI * 2));

// A ribcage lying on its side: the spine along the ground and rib arcs rising from it like peaks.
function ribs(M, x0, x1, b, hmax, s, n = 7, back = 0) {
  if (!back) stamp(M, line([x0 - 4 * s, b - 3 * s], [x1 + 8 * s, b - 3 * s]), 1.8 * s);
  for (let i = 0; i < n; i++) {
    const x = lerp(x0, x1, i / (n - 1)) + back * 4 * s, h = hmax * (0.55 + 0.45 * Math.sin((Math.PI * (i + 0.5)) / n)) * (back ? 0.88 : 1);
    stamp(M, bez([x, b - 3 * s], [x - 3 * s, b - 3 * s - h * 1.3], [x + 9 * s, b - 3 * s - h * 1.3], [x + 11 * s, b]), u => (1.7 - 0.7 * u) * s);
  }
}

// The party seen from behind.
const MINI = [
  ['..kkk..', '.kgggk.', '.kgbgk.', '..kgk..', '.kgggk.', 'kugggk.', 'kuugggk', '.kgkgk.', '.kk.kk.'],
  ['..kkk..', '.kbbbk.', '.kbbbk.', '..kbk.P', '.kgggkp', 'kgggggk', 'kgggggk', 'kgggggk', '.kkkkk.'],
  ['..kkk..', '.kvvvk.', '.kvVvk.', '..kvk.V', '.kvvvkV', 'kvvvvvk', 'kvVvvvk', 'kvvvvvk', '.kkkkk.'],
].map(r => sprite(r, PALETTE));
function party(pix, x, feet, gap = 8) { MINI.forEach((s, i) => pix.blit(s, x + (i - 1) * gap, feet - (i === 1 ? 1 : 0) - s.h / 2)); }

const title = {
  setup({ W, H, top, bot }) {
    const s = clamp((bot - top) / 66, 0.8, 1.6), hz = Math.round(lerp(top, bot, 0.8)), b = hz + 1, X = f => W * f;
    const bg = new Pix(W, H);
    skyFill(bg, hz, X(0.55), 3, 0.42);
    const stars = bakeStars(bg, 42, 5, (hz - 16) / H);
    ridge(bg, hz - 5, 10 * s, 0.05, 11, 0.42, '#3e2840');
    ridge(bg, hz + 1, 3 * s, 0.09, 12, 0.3, '#241a2c');
    const back = mask(W, H);
    ribs(back, X(0.31), X(0.6), b - 1, 24 * s, s, 7, 1);
    vol(bg, back, BR, boneL(b - 34 * s, 34 * s, 0.6, 0.2), '#0b0810');
    const M = mask(W, H);
    ell(M, X(0.19), b - 13 * s, 12 * s, 10.5 * s);
    ell(M, X(0.1), b - 7 * s, 7 * s, 5.5 * s);
    poly(M, [[X(0.05), b - 3 * s], [X(0.2), b - 4 * s], [X(0.25), b], [X(0.04), b]]);
    ell(M, X(0.115), b - 11.5 * s, 3.2 * s, 3.4 * s, 0);
    ell(M, X(0.055), b - 7 * s, 1.2 * s, 1.8 * s, 0);
    for (let x = Math.round(X(0.045)); x < X(0.15); x++) M.m[Math.round(b - 3 * s) * W + x] = 0;
    for (let x = Math.round(X(0.055)); x < X(0.15); x += 2) M.m[Math.round(b - 2 * s) * W + x] = 0;
    ribs(M, X(0.3), X(0.58), b, 26 * s, s, 7);
    ell(M, X(0.73), b - 7 * s, 7 * s, 7 * s);
    ell(M, X(0.735), b - 7.5 * s, 2.5 * s, 3 * s, 0);
    const knee = [X(0.86), b - 24 * s];
    stamp(M, line([X(0.76), b - 6 * s], knee), 2.2 * s);
    ell(M, knee[0], knee[1], 3 * s, 3 * s);
    stamp(M, line(knee, [X(0.95), b]), 1.9 * s);
    ell(M, X(0.965), b - 1, 3 * s, 2 * s);
    vol(bg, M, BR, (x, y) => boneL(b - 36 * s, 36 * s, 1, 0.22)(x, y) + 0.12 * Math.max(0, 1 - Math.abs(x - X(0.55)) / X(0.35)), '#0b0810');
    // The dark eye socket of the side skull, and a faint golden heart still glowing under the ribs.
    glowSpot(W, X(0.115), b - 11.5 * s, 3.2 * s, 3.4 * s).forEach(p => { if (p.y >= 0 && p.y < H) bg.d[p.i] = DARK; });
    const heart = glowSpot(W, X(0.45), b - 6 * s, 9 * s, 6 * s, (x, y) => !inM(M, x, y) && !inM(back, x, y) && y < b);
    const fy = Math.round(Math.min(hz + 12 * s, bot - 3)), hill = mask(W, H);
    poly(hill, [[-2, fy + 2], [X(0.12), fy - 2 * s], [X(0.3), fy - 4 * s], [X(0.46), fy - 1], [X(0.7), fy + 8 * s], [X(0.7), H], [-2, H]]);
    vol(bg, hill, ROCK, (x, y) => 0.42 - (y - fy) * 0.03, '#0b0810');
    party(bg, X(0.27), Math.round(fy - 4 * s + 1));
    sink(bg, bot - 2, bot + 30);
    const r = rng(4);
    const embers = Array.from({ length: 6 }, () => ({ x: lerp(X(0.33), X(0.58), r()), y: lerp(b - 8 * s, b - 2, r()), rise: 26 * s * (0.6 + r() * 0.8), life: 3 + r() * 3, ph: r() * 6 }));
    return { base: bg, stars, heart, hz, top, span: Math.max(1, bot - top), n: noise(19), motes: makeMotes(W, Math.max(1, bot - top), 14, 7), embers };
  },
  frame(pix, t, st) {
    pix.d.set(st.base.d);
    twinkle(pix, st.base, st.stars, t);
    drawGlow(pix, st.heart, pulse(t, 4.5, 0.35, 0.7));
    mist(pix, st.n, t, st.hz - 4, st.hz + 4);
    drawMotes(pix, st.motes, t, st.span, 0, st.top);
    drawEmbers(pix, st.embers, t);
  },
};

const AREAS = { ribcage, lungs, gut, eye, heart, fork, title };

/* ---------- mounting ---------- */

let cv = null, view = null, raf = 0, key = '', spotKey = '', shown = null;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Page position without transforms, so a shaking or arriving unit doesn't move its halo.
function pagePos(el) {
  let x = 0, y = 0;
  for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
  return [x, y];
}

// Soft dark halos behind each combatant so pale sprites stay sharp against the bone.
function haloSpots(box, scale) {
  return [...document.querySelectorAll('#app .unit .sprite')].map(el => {
    const [x, y] = pagePos(el), w = el.offsetWidth;
    return { x: Math.round((x + w / 2 - box.left) / scale), y: Math.round((y + w / 2 - box.top) / scale), rx: (w / scale) * 1.05, ry: (w / scale) * 1.15, a: el.closest('.enemy') ? 0.7 : 0.5 };
  });
}

// The strip under the region cards, and the cards' centres, in buffer pixels.
function forkRoad(box, scale) {
  const road = document.querySelector('#app .road');
  if (!road) return null;
  const r = road.getBoundingClientRect();
  const xs = [...document.querySelectorAll('#app .fork .region-card')].map(c => {
    const b = c.getBoundingClientRect();
    return Math.round((b.left + b.width / 2 - box.left) / scale);
  });
  return { x: Math.round((r.left - box.left) / scale), y: Math.round((r.top - box.top) / scale), w: Math.round(r.width / scale), h: Math.round(r.height / scale), xs };
}

// Where the title text ends and the menu starts, in buffer pixels: the landscape fits between them.
function titleZone(box, scale) {
  const top = document.querySelector('#app [data-zone="top"]'), menu = document.querySelector('#app [data-zone="menu"]');
  if (!top || !menu) return null;
  return { top: Math.round((top.getBoundingClientRect().bottom - box.top) / scale), bot: Math.round((menu.getBoundingClientRect().top - box.top) / scale) };
}

function draw(t) {
  view.a.frame(view.pix, t, view.st, view.g);
  applyDim(view.pix, view.dim);
  view.ctx.putImageData(view.pix.img, 0, 0);
}

function loop(now) {
  raf = requestAnimationFrame(loop);
  if (now - view.last < FPS_MS) return;
  view.last = now;
  draw(now / 1000);
}

function run() {
  if (raf || !view || document.hidden) return;
  if (still()) { draw(2); return; }
  raf = requestAnimationFrame(loop);
}
function stop() { cancelAnimationFrame(raf); raf = 0; }

// Safe to call on every render: it only rebuilds when the area, mode, size or the combatants' places change.
export function mountBackdrop(area, mode) {
  if (typeof ImageData === 'undefined' || !AREAS[area]) return unmountBackdrop();
  shown = [area, mode];
  const app = document.getElementById('app');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'backdrop';
    document.body.insertBefore(cv, document.body.firstChild);
  }
  document.body.classList.add('has-backdrop');
  const box = app.getBoundingClientRect();
  const scale = Math.max(2, Math.round(box.width / 128));
  const W = Math.ceil(box.width / scale), H = Math.ceil(box.height / scale);
  const doors = mode === 'doors', pick = mode === 'pick', ttl = mode === 'title';
  const road = pick ? forkRoad(box, scale) : null;
  const zone = ttl ? titleZone(box, scale) : null;
  if ((pick && !road) || (ttl && !zone)) return unmountBackdrop();
  const k = `${area}|${mode}|${box.left}|${box.top}|${box.width}|${box.height}|${JSON.stringify(road)}|${JSON.stringify(zone)}`;
  if (k !== key) {
    key = k; spotKey = '';
    Object.assign(cv, { width: W, height: H });
    Object.assign(cv.style, { left: `${Math.round(box.left)}px`, top: `${Math.round(box.top)}px`, width: `${W * scale}px`, height: `${H * scale}px` });
    const g = { W, H, cx: Math.floor(W / 2), doors, road, ...zone };
    view = { g, a: AREAS[area], st: AREAS[area].setup(g), pix: new Pix(W, H), dim: null, ctx: cv.getContext('2d'), last: -1e9, box, scale };
  }
  const spots = doors || pick || ttl ? [] : haloSpots(view.box, view.scale);
  const sk = JSON.stringify(spots);
  if (sk !== spotKey) {
    spotKey = sk;
    view.dim = pick || ttl ? makeDim(W, H, { from: 2, to: 3 }) : doors ? makeDim(W, H, { from: 0.6, to: 0.86, head: 0.14 }) : makeDim(W, H, { from: 0.4, to: 0.68, top: 0.62, floor: 0.28, spots });
    if (still()) draw(2);
  }
  run();
}

export function unmountBackdrop() {
  stop();
  view = null; key = ''; spotKey = ''; shown = null;
  if (cv) { cv.remove(); cv = null; }
  document.body.classList.remove('has-backdrop');
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : run()));
  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(() => shown && mountBackdrop(...shown), 150); };
  addEventListener('resize', later);
  // iOS closes the on-screen keyboard without a window resize; the layout settles after it slides away.
  window.visualViewport?.addEventListener('resize', later);
  addEventListener('focusout', () => setTimeout(later, 300));
  // The title screen measures its text; the web font changes its height once it arrives.
  document.fonts?.ready.then(() => shown && mountBackdrop(...shown));
}
