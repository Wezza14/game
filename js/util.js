'use strict';
/* ============================================================
   util.js — math helpers, seeded hashing, value noise / fbm
   Everything hangs off the global `U`.
   ============================================================ */
const U = {};

U.clamp  = (v, a, b) => v < a ? a : (v > b ? b : v);
U.lerp   = (a, b, t) => a + (b - a) * t;
U.sat    = v => v < 0 ? 0 : (v > 1 ? 1 : v);
U.smooth = t => { t = U.sat(t); return t * t * (3 - 2 * t); };
// smoothstep between edges a..b
U.sstep  = (a, b, v) => U.smooth((v - a) / (b - a));
U.sign   = v => v < 0 ? -1 : 1;
U.deg    = r => r * 180 / Math.PI;
U.rad    = d => d * Math.PI / 180;
// wrap angle to (-PI, PI]
U.wrapPi = a => { a = a % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; return a; };
// move current toward target by at most maxDelta
U.approach = (cur, tgt, maxDelta) => {
  const d = tgt - cur;
  if (Math.abs(d) <= maxDelta) return tgt;
  return cur + Math.sign(d) * maxDelta;
};
// exponential smoothing rate helper (frame-rate independent)
U.damp = (cur, tgt, lambda, dt) => U.lerp(cur, tgt, 1 - Math.exp(-lambda * dt));

// ---------- units ----------
U.MS2KTS = 1.94384;   // m/s -> knots
U.M2FT   = 3.28084;   // m -> feet
U.MS2FPM = 196.85;    // m/s -> feet per minute

// ---------- formatting ----------
U.fmtTime = s => {
  s = Math.max(0, s);
  const m = Math.floor(s / 60), sec = s - m * 60;
  return m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(1);
};
U.pad2 = n => (n < 10 ? '0' : '') + n;

/* ============================================================
   Deterministic hashing & noise (seeded, no state)
   ============================================================ */
U.SEED = 1337;

// 2D integer hash -> [0,1)
U.hash2 = function (x, y) {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263 + U.SEED * 144665;
  h = (h ^ (h >>> 13)) >>> 0;
  h = (h * 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
};

// value noise, smooth-interpolated
U.vnoise = function (x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const a = U.hash2(xi, yi), b = U.hash2(xi + 1, yi);
  const c = U.hash2(xi, yi + 1), d = U.hash2(xi + 1, yi + 1);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

// fractal brownian motion, output roughly [0,1]
U.fbm = function (x, y, octaves, lac, gain) {
  lac = lac || 2.0; gain = gain || 0.5;
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * U.vnoise(x * freq, y * freq);
    norm += amp;
    amp *= gain; freq *= lac;
  }
  return sum / norm;
};

// ridged multifractal, output roughly [0,1] with sharp crests
U.ridged = function (x, y, octaves) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    let n = U.vnoise(x * freq, y * freq) * 2 - 1;
    n = 1 - Math.abs(n);
    n = n * n;
    sum += amp * n;
    norm += amp;
    amp *= 0.5; freq *= 2.1;
  }
  return sum / norm;
};

// cheap 1D time-noise for gusts/turbulence, [-1,1]
U.tnoise = function (t, salt) {
  const i = Math.floor(t), f = t - i;
  const a = U.hash2(i, salt) * 2 - 1, b = U.hash2(i + 1, salt) * 2 - 1;
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u;
};

// mulberry32 PRNG for repeatable placement streams
U.rng = function (seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/* ============================================================
   Small color helpers (work on {r,g,b} 0..1 triples)
   ============================================================ */
// authored (sRGB) hex -> linear THREE.Color, so it survives the
// renderer's sRGB output encoding looking the way it was written
U.lin = hex => new THREE.Color(hex).convertSRGBToLinear();

U.mixColor = function (c1, c2, t, out) {
  out.r = c1.r + (c2.r - c1.r) * t;
  out.g = c1.g + (c2.g - c1.g) * t;
  out.b = c1.b + (c2.b - c1.b) * t;
  return out;
};

// localStorage helpers (fail-safe: private mode etc.)
U.store = {
  get(k, def) {
    try { const v = localStorage.getItem('skybound_' + k); return v === null ? def : JSON.parse(v); }
    catch (e) { return def; }
  },
  set(k, v) {
    try { localStorage.setItem('skybound_' + k, JSON.stringify(v)); } catch (e) {}
  }
};
