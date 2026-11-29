// Stage 3C Phase 2 review, round 2 (owner instruction 29 Nov 2026, item 4): per-product, per-origin lead-time forecast records that
// separate method selection from every other shadow rule. SYNTHETIC DATA. Analysis only; no production code is changed.
// For each library product (variant full) and origin b = 12..32 (3-month lead time, as tests/stage3c/method-eval.js):
//   ap = approved 3-month total; sh = shadow lead-time demand (selection as in the code under test);
//   ns = shadow lead-time demand with selection turned off (policy option selection:false), so sh - ns is selection alone;
//   ac = actual 3-month total; seg = the shadow segment at that origin; el = selection was evaluated (4+ back-test origins, no
//   seasonal/level-shift flag, no recent level change, not lumpy, not Occasional; the same tests as forecasting.js, recomputed here); alt = the method selected differs from approved.
// Usage: node per-origin-forecast-records-v2.js <app dir> seed...  ->  JSON on stdout
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.resolve(process.argv[2]), L = require(path.join(APP, 'tests/stage3c/demand-library.js')), seeds = process.argv.slice(3).map(Number);
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext(['calculations.js', 'forecasting.js'].map(n => fs.readFileSync(path.join(APP, 'js', n), 'utf8')).join('\n;\n') + '\n;this.__f=fcast;this.__S=CGShadow;this.__P=CGProfile;', ctx);
const DPM = 365 / 12, ms = Array.from({ length: 36 }, (_, i) => Date.UTC(2023, 10 + i, 1)), out = { version: ctx.__S.VER, seeds: {} };
for (const seed of seeds) {
  out.seeds[seed] = L.build(seed).series.filter(s => s.set === 'library' && s.variant === 'full').map(s => {
    const o = [];
    for (let b = 12; b <= 32; b++) {
      const hc = s.values.slice(0, b + 1), x = { id: s.id, hc, h: hc.filter(v => v !== null), lt: 3 * DPM, ltS: 0, cost: 1, av: 0, pos: 0 }, F = ctx.__f(x, ms[b]);
      const ac = s.values[b + 1] + s.values[b + 2] + s.values[b + 3]; if (!F.ok) { o.push(null); continue; }
      const P = ctx.__P.profile(hc), p = ctx.__S.policy(x, F, P, ms[b]), q = ctx.__S.policy(x, F, P, ms[b], { selection: false }), ap = F.f[0] + F.f[1] + F.f[2];
      const sh = p.ltDemand !== undefined ? p.ltDemand : ap, ns = q.ltDemand !== undefined ? q.ltDemand : ap, sel = p.selection;
      const rv = hc.filter(v => v !== null), l3 = rv.slice(-3), p9 = rv.slice(-12, -3), av = a => a.length ? a.reduce((u, v) => u + v, 0) / a.length : 0,
        moved = P.pattern !== 'intermittent' && p9.length >= 6 && av(p9) > 0 && Math.abs(av(l3) / av(p9) - 1) > 0.3; // the same test as forecasting.js selection v3, rule (3)
      const el = !!(sel && p.segment !== 'Occasional' && sel.origins >= 4 && !P.flags.some(f => f === 'seasonal' || /^level-shift/.test(f)) && P.pattern !== 'lumpy' && !moved);
      o.push({ ap: +ap.toFixed(4), sh: +sh.toFixed(4), ns: +ns.toFixed(4), ac, seg: p.segment, el, alt: !!(sel && sel.method !== F.best), m: sel ? sel.method : null });
    }
    return { id: s.id, pattern: s.pattern, firstOrigin: 12, o };
  });
}
console.log(JSON.stringify(out));
