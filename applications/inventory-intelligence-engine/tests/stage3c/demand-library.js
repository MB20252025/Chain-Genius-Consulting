// Stage 3C Phase 1 A: synthetic demand library (ROADMAP.md section 2, Phase 1 scope A). SYNTHETIC DATA ONLY.
// Deterministic: the same seed always gives the same library (mulberry32 generator, no Math.random, no clock).
// Every series carries its ground truth, written by the generator from the parameters it used, never by the profiler.
//
//   build(seed) -> { seed, months: 36, start: '2023-11', series: [...] }
//     library   480 products = 12 patterns x 40, 36 months, in six variants each (2,880 series):
//               full | cut24 | cut18 | cut12 (the most recent 24/18/12 months) | miss10 (10% of months blank, scattered) |
//               missEnd (the last 2-3 months blank); miss10 blanks 10% of the recorded months
//     shift     120 with a level shift of 40% or more (60 up, 60 down) + 200 without (smooth, trend up, trend down, seasonal,
//               erratic; 40 each), 36 months
//     seasonal  80 seasonal (amplitude 30-60%) + 200 not (smooth, trend up, trend down, erratic, level shift; 40 each), 36 months
//     borderline 120 series close to a threshold (ADI, CV2, small shifts, weak seasonality): reported only, never scored
//
// A series: { id, set, variant, pattern, values: [36 or fewer numbers; null = blank month], truth: {...} }
// truth.segment is the segment the pattern should receive (ROADMAP.md profile formulas): Fast & steady, Variable, Occasional,
// New, Fading. truth.shiftAt is the index of the first month at the new level; truth.seasonal the amplitude (0 = none).
'use strict';
const PATTERNS = ['smooth', 'trendUp', 'trendDown', 'seasonal', 'erratic', 'intermittent', 'lumpy', 'shiftUp', 'shiftDown', 'outliers', 'new', 'fading'];
const SEGMENT = { smooth: 'Fast & steady', trendUp: 'Fast & steady', trendDown: 'Fast & steady', seasonal: 'Fast & steady', shiftUp: 'Fast & steady',
  shiftDown: 'Fast & steady', outliers: 'Fast & steady', erratic: 'Variable', intermittent: 'Occasional', lumpy: 'Occasional', new: 'New', fading: 'Fading' };
const M = 36;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function tools(seed) {
  const r = rng(seed); let spare = null;
  const U = (a, b) => a + (b - a) * r(), I = (a, b) => Math.floor(U(a, b + 1)), pick = a => a[Math.floor(r() * a.length)];
  const N = () => { if (spare !== null) { const s = spare; spare = null; return s; } let u = 0, v = 0; while (u === 0) u = r(); v = r(); const m = Math.sqrt(-2 * Math.log(u)); spare = m * Math.sin(2 * Math.PI * v); return m * Math.cos(2 * Math.PI * v); };
  const level = () => Math.exp(U(Math.log(20), Math.log(500)));
  const q = v => Math.max(0, Math.round(v));
  return { r, U, I, pick, N, level, q };
}

/* one 36-month series of a pattern; returns values (numbers, no blanks) and truth */
function makeSeries(T, pattern, opt) {
  opt = opt || {};
  const { U, I, N, level, q, r } = T, L = level(), v = new Array(M).fill(0), truth = { pattern, segment: SEGMENT[pattern], shiftAt: null, shiftDir: null, seasonal: 0, trend: null, outliers: [], launch: null, fadeFrom: null };
  const smooth = (cv, f) => { for (let t = 0; t < M; t++) v[t] = q(f(t) * (1 + cv * N())); };
  switch (pattern) {
    case 'smooth': smooth(U(.10, .25), () => L); break;
    case 'trendUp': { const g = U(.015, .04); truth.trend = 'up'; smooth(U(.08, .20), t => L * Math.pow(1 + g, t)); break; }
    case 'trendDown': { const g = U(.015, .03); truth.trend = 'down'; smooth(U(.08, .20), t => L * Math.pow(1 - g, t)); break; }
    case 'seasonal': { const A = opt.amp || U(.30, .60), ph = I(0, 11), g = r() < .5 ? U(-.01, .015) : 0; truth.seasonal = A; smooth(opt.cv || U(.08, .20), t => L * Math.pow(1 + g, t) * (1 + A * Math.sin(2 * Math.PI * (t + ph) / 12))); break; }
    case 'erratic': { const s = opt.sigma || U(1.0, 1.3); for (let t = 0; t < M; t++) v[t] = q(L * Math.exp(s * N() - s * s / 2)); break; }
    case 'intermittent': case 'lumpy': {
      const p = opt.p || U(.30, .55), S = U(5, pattern === 'lumpy' ? 60 : 40), c = U(.15, .35), s = U(1.0, 1.4);
      for (let t = 0; t < M; t++) v[t] = r() < p ? Math.max(1, pattern === 'lumpy' ? q(S * Math.exp(s * N() - s * s / 2)) : q(S * (1 + c * N()))) : 0;
      break; }
    case 'shiftUp': case 'shiftDown': {
      const d = opt.delta || (pattern === 'shiftUp' ? U(.40, 1.0) : U(.40, .60)), k = opt.at || I(8, 28), f = pattern === 'shiftUp' ? 1 + d : 1 - d;
      truth.shiftAt = k; truth.shiftDir = pattern === 'shiftUp' ? 'up' : 'down'; truth.shiftSize = d;
      smooth(opt.cv || U(.08, .20), t => t < k ? L : L * f); break; }
    case 'outliers': {
      smooth(U(.08, .20), () => L); const n = I(1, 3), used = [];
      while (used.length < n) { const t = I(0, M - 1); if (used.every(u => Math.abs(u - t) >= 2)) used.push(t); }
      used.sort((a, b) => a - b).forEach(t => { v[t] = q(L * U(3, 6)); }); truth.outliers = used; break; }
    case 'new': {
      const tau = I(30, 32), blank = r() < .5; truth.launch = tau; truth.preLaunch = blank ? 'blank' : 'zero';
      const cv = U(.10, .25); for (let t = 0; t < M; t++) v[t] = t < tau ? (blank ? null : 0) : Math.max(1, q(L * (1 + cv * N()))); break; }
    case 'fading': {
      const z = I(8, 11), from = M - z, collapse = r() < .4, err = r() < .3; truth.fadeFrom = from; truth.fadeKind = collapse ? 'collapse' : 'zeros';
      const cv = U(.10, .25), k = collapse ? U(.03, .12) : 0;
      for (let t = 0; t < M; t++) { const base = err ? L * Math.exp(.7 * N() - .245) : L * (1 + cv * N()); v[t] = t < from ? q(base) : q(base * k); }
      break; }
    default: throw new Error('unknown pattern ' + pattern);
  }
  return { values: v, truth };
}

/* variants: the most recent k months (indices in truth shifted), or blanks added */
function cut(s, k) {
  const off = M - k, t = Object.assign({}, s.truth), sh = i => i === null || i === undefined ? i : i - off;
  t.shiftAt = s.truth.shiftAt !== null && s.truth.shiftAt - off >= 0 ? sh(s.truth.shiftAt) : null;
  t.outliers = s.truth.outliers.map(sh).filter(i => i >= 0); t.launch = sh(s.truth.launch); t.fadeFrom = sh(s.truth.fadeFrom);
  return { values: s.values.slice(off), truth: t };
}
function blanks(T, s, kind) {
  const v = s.values.slice(), t = Object.assign({}, s.truth), recorded = v.map((x, i) => x === null ? -1 : i).filter(i => i >= 0);
  if (kind === 'miss10') { const k = Math.round(recorded.length * .1), pool = recorded.slice(); for (let j = 0; j < k && pool.length; j++) { const i = pool.splice(Math.floor(T.r() * pool.length), 1)[0]; v[i] = null; } }
  else { const k = T.I(2, 3); for (let i = M - k; i < M; i++) v[i] = null; }
  t.blanks = v.map((x, i) => x === null && s.values[i] !== null ? i : -1).filter(i => i >= 0);
  return { values: v, truth: t };
}

function build(seed) {
  const out = [], T = tools(seed), add = (set, variant, pattern, id, s) => out.push({ id, set, variant, pattern, values: s.values, truth: s.truth });
  /* library: 12 x 40 */
  PATTERNS.forEach((p, pi) => { for (let j = 0; j < 40; j++) {
    const id = 'L' + String(pi * 40 + j + 1).padStart(4, '0'), s = makeSeries(T, p);
    add('library', 'full', p, id, s); [24, 18, 12].forEach(k => add('library', 'cut' + k, p, id, cut(s, k)));
    add('library', 'miss10', p, id, blanks(T, s, 'miss10')); add('library', 'missEnd', p, id, blanks(T, s, 'missEnd'));
  } });
  let n = 0; const id = pre => pre + String(++n).padStart(4, '0');
  /* shift detection set */
  for (let j = 0; j < 60; j++) add('shift', 'full', 'shiftUp', id('S'), makeSeries(T, 'shiftUp'));
  for (let j = 0; j < 60; j++) add('shift', 'full', 'shiftDown', id('S'), makeSeries(T, 'shiftDown'));
  ['smooth', 'trendUp', 'trendDown', 'seasonal', 'erratic'].forEach(p => { for (let j = 0; j < 40; j++) add('noShift', 'full', p, id('S'), makeSeries(T, p)); });
  /* seasonality detection set */
  for (let j = 0; j < 80; j++) add('seasonal', 'full', 'seasonal', id('Q'), makeSeries(T, 'seasonal'));
  ['smooth', 'trendUp', 'trendDown', 'erratic'].forEach(p => { for (let j = 0; j < 40; j++) add('noSeasonal', 'full', p, id('Q'), makeSeries(T, p)); });
  for (let j = 0; j < 40; j++) add('noSeasonal', 'full', j % 2 ? 'shiftDown' : 'shiftUp', id('Q'), makeSeries(T, j % 2 ? 'shiftDown' : 'shiftUp'));
  /* borderline (report only) */
  for (let j = 0; j < 30; j++) add('borderline', 'full', 'intermittent', id('B'), makeSeries(T, 'intermittent', { p: T.U(.70, .82) }));
  for (let j = 0; j < 30; j++) add('borderline', 'full', 'erratic', id('B'), makeSeries(T, 'erratic', { sigma: T.U(.55, .75) }));
  for (let j = 0; j < 30; j++) add('borderline', 'full', j % 2 ? 'shiftDown' : 'shiftUp', id('B'), makeSeries(T, j % 2 ? 'shiftDown' : 'shiftUp', { delta: T.U(.20, .35) }));
  for (let j = 0; j < 30; j++) add('borderline', 'full', 'seasonal', id('B'), makeSeries(T, 'seasonal', { amp: T.U(.15, .25) }));
  return { seed, months: M, start: '2023-11', series: out };
}
const SEEDS = { tune: 20261128, evaluate: 20261205 };
module.exports = { build, PATTERNS, SEGMENT, SEEDS, rng, M };
