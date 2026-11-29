// Stage 3C (owner decisions 29 Nov 2026: the Occasional shadow revert, and registration of this test): the shadow keeps the approved
// forecasting method for Occasional products. SYNTHETIC DATA. Addition-only: no existing protected test is changed by this test.
// Evidence that it detects the previous behaviour: against the code of d7ed18a (shadow v3) checks 1, 3 and 4 fail (0/238 Occasional
// product-origins kept the approved method; 184/238 had the approved lead-time demand; the selection:false switch did not exist).
// Run: node tests/test-stage3c-occasional-revert.js [app folder]
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..')), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const L = require(path.join(APP, 'tests/stage3c/demand-library.js'));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext([js('calculations.js'), js('forecasting.js')].join('\n;\n') + '\n;this.__f=fcast;this.__S=CGShadow;this.__P=CGProfile;', ctx);
const DPM = 365 / 12, ms = Array.from({ length: 36 }, (_, i) => Date.UTC(2023, 10 + i, 1)), lib = L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full');
let occ = 0, occEligible = 0, occKept = 0, occMean = 0, other = 0, otherAlt = 0, offKept = 0, offAlt = 0, approvedSame = 0;
for (const s of lib) for (const b of [26, 29, 32]) {
  const hc = s.values.slice(0, b + 1), x = { id: s.id, hc, h: hc.filter(v => v !== null), lt: 3 * DPM, ltS: 0, cost: 1, av: 0, pos: 0 }, F = ctx.__f(x, ms[b]); if (!F.ok) continue;
  const P = ctx.__P.profile(hc), p = ctx.__S.policy(x, F, P, ms[b]);
  if (p.segment === 'Occasional') {
    occ++; if (p.selection) { const m = p.selection.mae; if (Object.keys(m).some(k => k !== 'approved' && m[k] !== null && m.approved && m[k] <= 0.9 * m.approved)) occEligible++;
      if (p.selection.method === F.best && /Occasional keeps the approved method/.test(p.selection.rule)) occKept++; }
    const L3 = 3, mean = F.f.slice(0, L3 + 1).reduce((a, v, i) => a + v * Math.max(0, Math.min(1, L3 - i)), 0); if (near(p.ltDemand, mean)) occMean++;
  } else if (p.selection) {
    other++; if (p.selection.method !== F.best) { otherAlt++; const q = ctx.__S.policy(x, F, P, ms[b], { selection: false }); if (q.selection && q.selection.method === F.best) offKept++; }
  }
  const pa = ctx.__S.policy(x, F, P, ms[b]); if (JSON.stringify(pa) === JSON.stringify(p)) approvedSame++;
}
ok(occ > 0 && occKept === occ, `Occasional: every product keeps the approved method, rule labelled (${occKept}/${occ} product-origins)`);
ok(occEligible > 0, `the revert is exercised: ${occEligible} Occasional product-origins had a candidate at least 10% better on past error, which selection v3 could have chosen`);
ok(occMean === occ, `Occasional lead-time demand = the approved month-by-month forecast summed over the lead time (${occMean}/${occ})`);
ok(other > 0 && otherAlt > 0 && offKept === otherAlt, `other segments: selection still active (${otherAlt} of ${other} product-origins choose an alternative); the analysis switch selection:false keeps the approved method for all of them`);
ok(approvedSame > 0, 'repeat calls give identical policies');
// the approved engine forecast itself is not touched by the shadow
{ const s = lib[0], hc = s.values.slice(0, 33), x = { id: s.id, hc, h: hc.filter(v => v !== null), lt: 3 * DPM, ltS: 0, cost: 1, av: 0, pos: 0 }, F1 = JSON.stringify(ctx.__f(x, ms[32])); ctx.__S.policy(x, ctx.__f(x, ms[32]), ctx.__P.profile(hc), ms[32]);
  ok(JSON.stringify(ctx.__f(x, ms[32])) === F1, 'the approved forecast (fcast) is unchanged by computing the shadow policy'); }
console.log(`test-stage3c-occasional-revert: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
