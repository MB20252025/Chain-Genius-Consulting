// Stage 3C Phase 2 (owner instruction 28 Nov 2026, item 6): forecasting regressions PER PRODUCT, not only by pattern. SYNTHETIC DATA.
// Same set-up as tests/stage3c/method-eval.js (held-out library, variant full, boundaries b = 23..32, 3-month lead time): per product,
// approved error = sum |approved 3-month total - actual|, shadow error = the same for CGShadow's lead-time demand, both over the 10
// origins. "Materially worse" (defined here, before looking at results): shadow error at least 10% above approved AND the increase at
// least 5% of the product's actual demand over the 10 windows (5 points of WAPE). Usage: node per-product-forecast-eval.js <app dir> [seed...]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.resolve(process.argv[2]), L = require(path.join(APP, 'tests/stage3c/demand-library.js'));
const seeds = process.argv.slice(3).map(Number); if (!seeds.length) seeds.push(L.SEEDS.evaluate);
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext(['calculations.js', 'forecasting.js'].map(n => fs.readFileSync(path.join(APP, 'js', n), 'utf8')).join('\n;\n') + '\n;this.__f=fcast;this.__S=CGShadow;this.__P=CGProfile;', ctx);
const DPM = 365 / 12, ms = Array.from({ length: 36 }, (_, i) => Date.UTC(2023, 10 + i, 1)), out = { definition: 'materially worse = shadow error >= 1.10 x approved AND increase >= 5% of actual demand over the 10 windows', seeds: {} };
for (const seed of seeds) {
  const prods = [];
  L.build(seed).series.filter(s => s.set === 'library' && s.variant === 'full').forEach(s => {
    let a = 0, sh = 0, act = 0, n = 0, alt = 0;
    for (let b = 23; b <= 32; b++) {
      const hc = s.values.slice(0, b + 1), x = { id: s.id, hc, h: hc.filter(v => v !== null), lt: 3 * DPM, ltS: 0, cost: 1, av: 0, pos: 0 }, F = ctx.__f(x, ms[b]), P = ctx.__P.profile(hc);
      const ac = s.values[b + 1] + s.values[b + 2] + s.values[b + 3]; if (!F.ok) continue;
      const p = ctx.__S.policy(x, F, P, ms[b]), ap = F.f[0] + F.f[1] + F.f[2], v = p.ltDemand !== undefined ? p.ltDemand : ap;
      a += Math.abs(ap - ac); sh += Math.abs(v - ac); act += ac; n++; if (Math.abs(v - ap) > 1e-9) alt++;
    }
    if (n) prods.push({ id: s.id, pattern: s.pattern, n, changedOrigins: alt, approvedErr: a, shadowErr: sh, actual: act });
  });
  const worse = p => p.shadowErr >= 1.1 * p.approvedErr && (p.shadowErr - p.approvedErr) >= 0.05 * Math.max(p.actual, 1e-9);
  const better = p => p.approvedErr >= 1.1 * p.shadowErr && (p.approvedErr - p.shadowErr) >= 0.05 * Math.max(p.actual, 1e-9);
  const byP = {};
  prods.forEach(p => { const q = byP[p.pattern] || (byP[p.pattern] = { products: 0, changed: 0, worse: 0, better: 0, worstIncreasePts: 0 }); q.products++; if (p.changedOrigins) q.changed++; if (worse(p)) q.worse++; if (better(p)) q.better++;
    q.worstIncreasePts = Math.max(q.worstIncreasePts, p.actual ? 100 * (p.shadowErr - p.approvedErr) / p.actual : 0); });
  Object.values(byP).forEach(q => { q.worstIncreasePts = +q.worstIncreasePts.toFixed(1); });
  const W = prods.filter(worse).map(p => ({ id: p.id, pattern: p.pattern, approvedWAPE: +(100 * p.approvedErr / p.actual).toFixed(1), shadowWAPE: +(100 * p.shadowErr / p.actual).toFixed(1), changedOrigins: p.changedOrigins }))
    .sort((x, y) => (y.shadowWAPE - y.approvedWAPE) - (x.shadowWAPE - x.approvedWAPE));
  out.seeds[seed] = { products: prods.length, changed: prods.filter(p => p.changedOrigins).length, materiallyWorse: W.length, materiallyBetter: prods.filter(better).length,
    unchanged: prods.filter(p => !p.changedOrigins).length, byPattern: byP, worse: W };
}
console.log(JSON.stringify(out, null, 1));
