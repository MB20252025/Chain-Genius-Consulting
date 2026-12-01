// Stage 3C Fading, stage 1 design evidence (owner decision 29 Nov 2026, item 4: design direction approved, NOT implementation).
// SYNTHETIC DATA; analysis only: no production code is changed. Measures, on 3 seeds:
//  A. the suspected state = today's detection, unchanged (CGProfile.profile). For every product-cut flagged Fading, the reorder point
//     under the Occasional policy (the proposed suspected-state policy) against the policy of the product's own pattern segment
//     (what it would get if not flagged) and against today's Fading policy. Groups: genuine fades (library), long genuine fades
//     (built here), intermittent, lumpy, gap-return series (built here).
//  B. evidence-only CONFIRMATION candidates, tested (not accepted) on the same groups:
//     Z(n, f): trailing recorded zeros >= max(n, f x longest earlier zero run); n = 9, 12, 15; f = 3;
//     K9: the collapse rule's condition (last 6 months <= 25% of the typical month) held for 9+ consecutive cuts (sustained collapse).
// Built series: LONG FADE = a smooth or erratic library series zeroed (or cut to 3-12%) from month 14, 18 or 22, so fades of up to 22
// months are seen; GAP-RETURN = a smooth or erratic library series with a gap of 6, 9, 12 or 15 recorded zero months ending at month
// 30, after which demand returns (a NON-fade: any confirmation before the return is a false confirmation).
// Usage: node fading-confirmation-study.js <app dir>
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.resolve(process.argv[2]), L = require(path.join(APP, 'tests/stage3c/demand-library.js')), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext([js('calculations.js'), js('forecasting.js')].join('\n;\n') + '\n;this.__P=CGProfile;this.__S=CGShadow;this.__f=fcast;', ctx);
const SEG = { smooth: 'Fast & steady', erratic: 'Variable', intermittent: 'Occasional', lumpy: 'Occasional' }, DPM = 365 / 12, ms = Array.from({ length: 36 }, (_, i) => Date.UTC(2023, 10 + i, 1));
const runs = v => { const r = []; let n = 0; v.forEach(x => { if (x === 0) n++; else if (x !== null) { if (n) r.push(n); n = 0; } }); return { trailing: n, earlier: r }; };
const median = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const collapseNow = v => { const r = v.filter(x => x !== null); if (r.length < 14) return false; const l6 = r.slice(-6), pr = r.slice(-24, -6), mp = median(pr); return mp > 0 && l6.reduce((a, b) => a + b, 0) / 6 <= 0.25 * mp; };
const Z = (v, n, f) => { const R = runs(v), lo = R.earlier.length ? Math.max(...R.earlier) : 0; return R.trailing >= Math.max(n, f * lo) && R.earlier.length + 1 > 0 && v.some(x => x > 0); };
const K9 = v => { let c = 0; for (let b = v.length; b >= v.length - 8; b--) { if (collapseNow(v.slice(0, b))) c++; else break; } return c >= 9; };
const out = { seeds: {} };
for (const seed of [20261205, 20261212, 20261128]) {
  const lib = L.build(seed).series.filter(s => s.set === 'library' && s.variant === 'full'), G = { genuine: [], longFade: [], intermittent: [], lumpy: [], gapReturn: [] };
  lib.forEach(s => { if (s.pattern === 'fading') G.genuine.push({ v: s.values, from: s.truth.fadeFrom, id: s.id }); if (s.pattern === 'intermittent') G.intermittent.push({ v: s.values, id: s.id }); if (s.pattern === 'lumpy') G.lumpy.push({ v: s.values, id: s.id }); });
  const reg = lib.filter(s => s.pattern === 'smooth' || s.pattern === 'erratic');
  reg.forEach((s, i) => { const from = [14, 18, 22][i % 3], k = i % 2 ? 0 : 0.03 + 0.09 * ((i * 7) % 10) / 10; G.longFade.push({ v: s.values.map((x, t) => t < from ? x : (x === null ? null : Math.round(x * k))), from, id: s.id + '-LF' });
    const g = [6, 9, 12, 15][i % 4]; G.gapReturn.push({ v: s.values.map((x, t) => (t > 30 - g && t <= 30) ? (x === null ? null : 0) : x), gapEnd: 30, gap: g, id: s.id + '-GR' + g }); });
  const res = {};
  for (const [gname, list] of Object.entries(G)) {
    const r = res[gname] = { productCuts: 0, suspected: 0, susp_occROP_vs_ownSegmentROP: { lower: 0, equal: 0, higher: 0 }, susp_occROP_vs_fadingROP_higher: 0, confirmed: { 'Z9': 0, 'Z12': 0, 'Z15': 0, 'K9': 0 }, byAge: {} };
    for (const p of list) for (let b = 24; b <= 35; b++) {
      if (gname === 'gapReturn' && b > p.gapEnd) continue; // after the return, demand is visible again: only cuts up to the end of the gap matter
      const hc = p.v.slice(0, b + 1), P = ctx.__P.profile(hc); r.productCuts++;
      const age = p.from !== undefined ? b - p.from + 1 : null, ak = age === null ? null : (age < 1 ? 'before' : age >= 12 ? '12+' : String(age));
      if (ak) { r.byAge[ak] = r.byAge[ak] || { n: 0, suspected: 0, Z9: 0, Z12: 0, Z15: 0, K9: 0 }; r.byAge[ak].n++; }
      const conf = { Z9: Z(hc, 9, 3), Z12: Z(hc, 12, 3), Z15: Z(hc, 15, 3), K9: K9(hc) };
      Object.keys(conf).forEach(k => { if (conf[k]) { r.confirmed[k]++; if (ak) r.byAge[ak][k]++; } });
      if (P.segment !== 'Fading') continue;
      r.suspected++; if (ak) r.byAge[ak].suspected++;
      const x = { id: p.id, hc, h: hc.filter(v => v !== null), lt: 3 * DPM, ltS: 0, cost: 1, av: 0, pos: 0 }, F = ctx.__f(x, ms[b]);
      const own = SEG[P.pattern]; if (!own || !F.ok) continue;
      const occ = ctx.__S.policy(x, F, Object.assign({}, P, { segment: 'Occasional' }), ms[b]).rop, mine = ctx.__S.policy(x, F, Object.assign({}, P, { segment: own }), ms[b]).rop, fad = ctx.__S.policy(x, F, P, ms[b]).rop;
      const d = occ - mine; r.susp_occROP_vs_ownSegmentROP[Math.abs(d) < 1e-9 ? 'equal' : d < 0 ? 'lower' : 'higher']++; if (occ > fad + 1e-9) r.susp_occROP_vs_fadingROP_higher++;
    }
  }
  out.seeds[seed] = res;
}
console.log(JSON.stringify(out, null, 1));
