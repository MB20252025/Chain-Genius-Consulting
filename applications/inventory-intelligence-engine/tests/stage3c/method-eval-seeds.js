// Split out of tests/stage3c/method-eval.js (owner decision 29 Nov 2026, item 2, reduced variant): that file is restored byte-identical to Tag-8;
// this copy carries the Phase 2 additions (an optional seed argument). Identical to the d7ed18a version apart from these two header lines and the usage name.
// Stage 3C Phase 2: does the shadow method selection lower lead-time forecast error? SYNTHETIC DATA ONLY (relative evidence).
// Held-out library (seed 20261205, variant full). At each boundary b = 23..32 (months known: 0..b only), a 3-month lead time:
// approved = the approved forecast summed over 3 months; shadow = CGShadow's lead-time demand (approved method, SBA or TSB as
// selected from the product's own earlier forecasts, and the segment rules). Error = |forecast total - actual total| over the
// next 3 months, summed and divided by the actual total, by pattern. Usage: node tests/stage3c/method-eval-seeds.js [seed]
// (default: the evaluation seed 20261205; the selection rules were adjusted on it, so a fresh seed is the independent check)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const L = require('./demand-library.js'), APP = path.join(__dirname, '..', '..');
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext(['calculations.js', 'forecasting.js'].map(n => fs.readFileSync(path.join(APP, 'js', n), 'utf8')).join('\n;\n') + '\n;this.__f=fcast;this.__S=CGShadow;this.__P=CGProfile;', ctx);
const DPM = 365 / 12, ms = Array.from({ length: 36 }, (_, i) => Date.UTC(2023, 10 + i, 1)), by = {};
L.build(+(process.argv[2] || L.SEEDS.evaluate)).series.filter(s => s.set === 'library' && s.variant === 'full').forEach(s => {
  const q = by[s.pattern] || (by[s.pattern] = { a: 0, sh: 0, act: 0, n: 0, alt: 0 });
  for (let b = 23; b <= 32; b++) {
    const hc = s.values.slice(0, b + 1), x = { id: s.id, hc, h: hc.filter(v => v !== null), lt: 3 * DPM, ltS: 0, cost: 1, av: 0, pos: 0 }, F = ctx.__f(x, ms[b]), P = ctx.__P.profile(hc);
    const act = s.values[b + 1] + s.values[b + 2] + s.values[b + 3]; if (!F.ok) continue;
    const p = ctx.__S.policy(x, F, P, ms[b]), ap = F.f[0] + F.f[1] + F.f[2], sh = p.ltDemand !== undefined ? p.ltDemand : ap;
    q.a += Math.abs(ap - act); q.sh += Math.abs(sh - act); q.act += act; q.n++; if (p.selection && p.selection.method !== F.best) q.alt++;
  }
});
console.log('pattern        approved 3-month error   shadow 3-month error   change   forecasts   alternative method chosen');
let A = 0, B = 0, C = 0;
Object.entries(by).forEach(([k, q]) => { A += q.a; B += q.sh; C += q.act; console.log(k.padEnd(14), (100 * q.a / q.act).toFixed(1).padStart(10) + '%', (100 * q.sh / q.act).toFixed(1).padStart(20) + '%', ((100 * (q.sh - q.a) / q.a).toFixed(1) + '%').padStart(9), String(q.n).padStart(10), String(q.alt).padStart(12)); });
console.log('ALL'.padEnd(14), (100 * A / C).toFixed(1).padStart(10) + '%', (100 * B / C).toFixed(1).padStart(20) + '%', ((100 * (B - A) / A).toFixed(1) + '%').padStart(9));
