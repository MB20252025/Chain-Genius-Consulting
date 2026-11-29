// Stage 3C Phase 2 review (owner instruction 28 Nov 2026, item 4): per-product, PER-ORIGIN lead-time forecast records for the guard
// analysis. SYNTHETIC DATA. Same set-up as tests/stage3c/method-eval.js (held-out library, variant full, 3-month lead time), but
// origins b = 12..32 so that a guard deciding at an evaluation origin b = 23..32 can use the product's own earlier origins whose
// outcomes are known by then (b' <= b - 3). Records per origin: approved 3-month total, shadow lead-time demand, actual total.
// Analysis only: no production code is changed. Usage: node per-origin-forecast-records.js <app dir> seed...
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.resolve(process.argv[2]), L = require(path.join(APP, 'tests/stage3c/demand-library.js')), seeds = process.argv.slice(3).map(Number);
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext(['calculations.js', 'forecasting.js'].map(n => fs.readFileSync(path.join(APP, 'js', n), 'utf8')).join('\n;\n') + '\n;this.__f=fcast;this.__S=CGShadow;this.__P=CGProfile;', ctx);
const DPM = 365 / 12, ms = Array.from({ length: 36 }, (_, i) => Date.UTC(2023, 10 + i, 1)), out = {};
for (const seed of seeds) {
  out[seed] = L.build(seed).series.filter(s => s.set === 'library' && s.variant === 'full').map(s => {
    const o = [];
    for (let b = 12; b <= 32; b++) {
      const hc = s.values.slice(0, b + 1), x = { id: s.id, hc, h: hc.filter(v => v !== null), lt: 3 * DPM, ltS: 0, cost: 1, av: 0, pos: 0 }, F = ctx.__f(x, ms[b]);
      const ac = s.values[b + 1] + s.values[b + 2] + s.values[b + 3]; if (!F.ok) { o.push(null); continue; }
      const p = ctx.__S.policy(x, F, ctx.__P.profile(hc), ms[b]), ap = F.f[0] + F.f[1] + F.f[2], v = p.ltDemand !== undefined ? p.ltDemand : ap;
      o.push([+ap.toFixed(4), +v.toFixed(4), ac]);
    }
    return { id: s.id, pattern: s.pattern, firstOrigin: 12, o };
  });
}
console.log(JSON.stringify(out));
