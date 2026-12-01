// Missing-data stress replay (Round 8, 30 Nov 2026). SYNTHETIC. The recorded Stage 1 groups contain missing months only BEFORE
// products launch (never replayed), so the v3 and v4 replays agree on them exactly. This run adds missing months INSIDE the replay
// window to measure what the old treatment (v3: missing = zero demand) would have done compared with the corrected one (v4: unknown).
// Products: the 'other' group's complete series (every seed), each in four shapes:
//   full        unchanged (control: v3 = v4 exactly)
//   interior3   months 29-31 missing (a gap between recorded rows)
//   trailing3   the last 3 months missing (rows stopped)
//   trailing6   the last 6 months missing
// Decisions come from the unchanged engine (missing months are unknown there under every reading, A2); the SAME decisions are replayed
// by v3 and v4 with the common approved opening stock. Usage: node run-missing-stress.js [leadDays=30]
'use strict';
const V3 = require('./common-v3.js'), V4 = require('./common-v4.js'), path = require('path'), LT = +(process.argv[2] || 30);
const W = require(path.join(V3.APP, 'tests/stage3c/make-library-workbook.js'));
Object.keys(V3.POLICIES).forEach(k => { if (!['approved', 'current', 'c24'].includes(k)) delete V3.POLICIES[k]; });
const SH = { full: v => v, interior3: v => v.map((x, i) => (i >= 28 && i <= 30 ? null : x)), trailing3: v => v.map((x, i) => (i >= v.length - 3 ? null : x)), trailing6: v => v.map((x, i) => (i >= v.length - 6 ? null : x)) };
function decide(ctx, list, m) {
  const R = ctx.__go(W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 'missing stress ' + m }));
  const prof = ctx.__E.profiles(), F = ctx.__fc(), last = R.months[R.months.length - 1], S = ctx.__S, out = {};
  R.fg.forEach(x => { const P = prof.products[x.id], f = F[x.id], v4 = S.policy(x, f, P, last, { fadingStage1: false }), impl = S.policy(x, f, P, last);
    out[x.id] = { seg: P && P.segment, pattern: P && P.pattern, approved: { rop: isFinite(x.ropR) ? x.ropR : null, ss: isFinite(x.ssR) ? x.ssR : null }, current: { rop: v4.rop, ss: v4.ss }, win: { 24: { rop: impl.rop } }, impl: { rop: impl.rop } }; });
  return { out, cost: Object.fromEntries(R.fg.map(x => [x.id, x.cost])) };
}
const res = { leadDays: LT, synthetic: true, shapes: Object.keys(SH), seeds: {} };
for (const seed of V3.SEEDS) {
  const ctx = V3.engineV3(LT, true), base = V3.groups(seed).other.filter(s => s.values.every(v => v !== null)), list = [];
  Object.entries(SH).forEach(([k, f]) => base.forEach(s => list.push(Object.assign({}, s, { id: s.id + '-' + k, group: k, values: f(s.values.slice()) }))));
  const decs = []; let fadingCuts = {}; for (let m = 24; m <= 35; m++) { const d = decs[decs.length] = decide(ctx, list, m); Object.entries(d.out).forEach(([id, o]) => { const g = id.split('-').pop(); if (o.seg === 'Fading') fadingCuts[g] = (fadingCuts[g] || 0) + 1; }); }
  const a = V3.replay(list, decs, 24, LT, 0, false, 'approved'), b = V4.replay(list, decs, 24, LT, 0, false, 'approved'), S = {};
  Object.keys(a).forEach(id => { const g = a[id].group; if (!a[id].cost) return; Object.keys(a[id].pol).forEach(p => { const A = (S[g] = S[g] || {})[p] = (S[g] || {})[p] || { products: 0, v3: { served: 0, want: 0, outs: 0, days: 0, stock: 0, excess: 0 }, v4: { served: 0, want: 0, outs: 0, knownDays: 0, unknownDays: 0, stock: 0, excess: 0 } };
    const x = a[id].pol[p], y = b[id].pol[p]; A.products++; A.v3.served += x.served; A.v3.want += x.want; A.v3.outs += x.outs; A.v3.days += x.days; if (x.days) { A.v3.stock += x.stockGBPdays / x.days; A.v3.excess += x.excessGBPdays / x.days; }
    A.v4.served += y.served; A.v4.want += y.want; A.v4.outs += y.outs; A.v4.knownDays += y.days - y.unknownDays; A.v4.unknownDays += y.unknownDays; if (y.days) A.v4.stock += y.stockGBPdays / y.days; if (y.excessDays) A.v4.excess += y.excessGBPdays / y.excessDays; }); });
  res.seeds[seed] = { products: base.length, fadingCutsByShape: fadingCuts, byShape: S };
}
console.log(JSON.stringify(res));
