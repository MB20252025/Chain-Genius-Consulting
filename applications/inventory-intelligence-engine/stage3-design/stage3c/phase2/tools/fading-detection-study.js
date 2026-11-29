// Stage 3C Fading redesign study (owner instruction 29 Nov 2026, item 2: investigation approved, implementation NOT approved).
// SYNTHETIC DATA; analysis only, no production code is changed. Measures, on 3 seeds of the held-out library (variant full):
//   (a) detection of GENUINELY fading series (truth.fadeFrom known) at cuts after the fade starts, by months of fade seen;
//   (b) false positives: non-fading series classified Fading at cuts 24..35, by pattern;
// for the current rule (CGProfile.profile, unchanged) and for candidate stricter zero-run rules that a redesign could use.
// A candidate can only REMOVE zero-run Fading flags (the collapse rule is kept as it is), so it is computed from the current result:
//   K(f): the trailing zero run must also exceed f x the product's longest earlier zero run (in its recorded months).
// (c) for the three false positives of the 30-day replay (L0217, L0240, L0241 at month 24): the reorder point the Occasional policy
//   would give if fading were unconfirmed, against the approved and current shadow reorder points (policy called with the profile's
//   segment set to Occasional; an analysis call only).
// Usage: node tools/fading-detection-study.js <app dir>
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.resolve(process.argv[2]), L = require(path.join(APP, 'tests/stage3c/demand-library.js')), W = require(path.join(APP, 'tests/stage3c/make-library-workbook.js')), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') + '\n;this.__P=CGProfile;this.__go=wb=>{WB=wb;R=analyse();return R};this.__set=(k,v)=>{CFG[k]=v};this.__E=CGEngine;this.__S=CGShadow;this.__f=fcast;', ctx);
const runs = v => { const r = []; let n = 0; v.forEach(x => { if (x === 0) n++; else { if (x !== null && n) r.push(n); if (x !== null) n = 0; } }); return { trailing: n, earlier: r }; };
const FACT = [0, 1, 1.5, 2], out = { seeds: {}, candidates: FACT.map(f => f === 0 ? 'current rule' : `K(${f}): trailing zeros > ${f} x longest earlier zero run`) };
for (const seed of [20261205, 20261212, 20261128]) {
  const lib = L.build(seed).series.filter(s => s.set === 'library' && s.variant === 'full'), det = {}, fp = {}, n = {};
  for (const s of lib) for (let b = 24; b <= 35; b++) {
    const hc = s.values.slice(0, b + 1), P = ctx.__P.profile(hc), zr = P.segment === 'Fading' && /recorded months are all zero/.test(P.why), R = runs(hc), longest = R.earlier.length ? Math.max(...R.earlier) : 0;
    const flag = FACT.map(f => P.segment === 'Fading' && (!zr || f === 0 || R.trailing > f * longest));
    if (s.pattern === 'fading') { const age = b - s.truth.fadeFrom + 1; if (age < 1) { const k = 'before fade'; n[k] = (n[k] || 0) + 1; flag.forEach((x, i) => { det[k] = det[k] || FACT.map(() => 0); det[k][i] += x; }); continue; }
      const k = 'fade age ' + Math.min(age, 9) + (age >= 9 ? '+' : ''); n[k] = (n[k] || 0) + 1; flag.forEach((x, i) => { det[k] = det[k] || FACT.map(() => 0); det[k][i] += x; }); }
    else { const k = s.pattern; n['fp ' + k] = (n['fp ' + k] || 0) + 1; flag.forEach((x, i) => { fp[k] = fp[k] || FACT.map(() => 0); fp[k][i] += x; }); }
  }
  out.seeds[seed] = { detection: Object.fromEntries(Object.entries(det).sort().map(([k, v]) => [k, { cases: n[k], flagged: v, pct: v.map(x => +(100 * x / n[k]).toFixed(1)) }])),
    falsePositives: Object.fromEntries(Object.entries(fp).map(([k, v]) => [k, { cases: n['fp ' + k], flagged: v }]).filter(([, v]) => v.flagged.some(x => x))) };
}
// (c) the three replay false positives at month 24 (seed 20261205, 30-day lead time, the inventory-eval set-up)
{
  const lib = L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full').slice(0, 480);
  ctx.__set('fgLT', 30); ctx.__set('z', 1.65); const R = ctx.__go(W.workbook(lib.map(s => Object.assign({}, s, { values: s.values.slice(0, 24) })), { title: 't' })), pr = ctx.__E.profiles(), sh = ctx.__E.shadow(0.95), last = R.months[R.months.length - 1];
  out.replayFalsePositives = R.fg.filter(x => pr.products[x.id].segment === 'Fading').map(x => { const P = pr.products[x.id], F = ctx.__f(x, last), occ = ctx.__S.policy(x, F, Object.assign({}, P, { segment: 'Occasional' }), last), Rr = runs(x.hc), longest = Rr.earlier.length ? Math.max(...Rr.earlier) : 0;
    return { id: x.id, why: P.why, trailingZeros: Rr.trailing, longestEarlierZeroRun: longest, K15flags: Rr.trailing > 1.5 * longest, approvedROP: +x.ropR.toFixed(1), shadowFadingROP: +sh.items[x.id].rop.toFixed(1), occasionalPolicyROP: +occ.rop.toFixed(1), occasionalBasis: occ.basis }; });
}
console.log(JSON.stringify(out, null, 1));
