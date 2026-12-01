// Fading Stage 1 v3: proves the in-memory lookback patch (common-v3.js) changes nothing unless a lookback is passed, and that
// lookback 24 reproduces today's Occasional policy exactly. SYNTHETIC. Depends on common-v3.js. Writes only to stdout.
// For each seed, lead time 30 and 60 days, cuts 24, 30 and 35: every product's CGShadow.policy output (all fields, all segments)
// from the UNPATCHED engine is compared with the patched engine called without a lookback; for every suspected product, the
// Occasional policy without a lookback is compared with lookback 24. Also every product's profile segment is compared.
// Usage: node check-lookback-patch.js > ../../fading-stage1/v3-lookback-patch-check.json   (exit 1 on any difference)
'use strict';
const C = require('./common-v3.js'), path = require('path'), W = require(path.join(C.APP, 'tests/stage3c/make-library-workbook.js'));
const GR = ['genuine', 'longFade', 'intermittent', 'lumpy', 'gapReturn', 'other'], res = { patch: { from: C.FROM, to: C.TO }, runs: [] }; let bad = 0;
const run = (ctx, list, m) => { const R = ctx.__go(W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 'patch check' })), prof = ctx.__E.profiles(), F = ctx.__fc(), last = R.months[R.months.length - 1], o = {};
  R.fg.forEach(x => { const P = prof.products[x.id], p = ctx.__S.policy(x, F[x.id], P, last); o[x.id] = { seg: P && P.segment, pol: JSON.stringify(p) };
    if (P && P.segment === 'Fading') { const PO = Object.assign({}, P, { segment: 'Occasional' }); o[x.id].occ = JSON.stringify(ctx.__S.policy(x, F[x.id], PO, last)); o[x.id].occ24 = JSON.stringify(ctx.__S.policy(x, F[x.id], PO, last, { lookback: 24 })); } }); return o; };
for (const LT of [30, 60]) for (const seed of C.SEEDS) {
  const A = C.engineV3(LT, true), B = C.engineV3(LT), G = C.groups(seed), list = [].concat(...GR.map(g => G[g]));
  for (const m of [24, 30, 35]) { const a = run(A, list, m), b = run(B, list, m); let n = 0, diff = 0, susp = 0, d24 = 0;
    Object.keys(a).forEach(id => { n++; if (a[id].pol !== b[id].pol || a[id].seg !== b[id].seg) diff++; if (b[id].occ) { susp++; if (b[id].occ !== b[id].occ24) d24++; } });
    bad += diff + d24; res.runs.push({ leadDays: LT, seed, cut: m, products: n, policyOrSegmentDifferences: diff, suspected: susp, lookback24Differences: d24 }); } }
res.pass = bad === 0; console.log(JSON.stringify(res, null, 1)); process.exit(bad ? 1 : 0);
