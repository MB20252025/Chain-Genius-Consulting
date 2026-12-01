// T4 (a) ROOT CAUSE (round 4, 29 Nov 2026). SYNTHETIC. Runs on the IMPLEMENTED engine (working-tree js/), like run-impl.js.
// Two questions:
//  (1) Is the excess caused by Stage 1's decisions, or by the test harness's OPENING-STOCK assumption? Since v2 every policy starts the
//      replay with its own ROP + order quantity, so a policy with a higher ROP at the first replayed month is credited with stock it is
//      assumed to have bought BEFORE the window. For a product that sells nothing afterwards, that stock is never used, and the whole
//      difference counts as excess for the full year. The replay is therefore run twice: opening 'own' (the v2/v3 method, unchanged)
//      and opening 'approved' (every policy starts with the same physical stock: approved ROP + order quantity).
//  (2) On suspected decisions, how far is the Occasional (24-month bootstrap) ROP above the approved ROP, how much of the 24-month window
//      lies before the fade, and how often does the approved floor bind?
// Criteria and benchmarks are NOT changed: T4 (a) is still Stage 1 excess <= 1.05 x approved; T3 is still >= approved - 2 points; T4 (b)
// is still gap-return stock-outs <= approved. Depends on: common-v3.js, common.js. Writes only to stdout.
// Usage: node run-t4-rootcause.js [leadDays=30] > ../../fading-stage1/round4/t4-rootcause-lt30.json
'use strict';
const C = require('./common-v3.js'), path = require('path'), LT = +(process.argv[2] || 30);
const W = require(path.join(C.APP, 'tests/stage3c/make-library-workbook.js'));
['stage1sep24', 'c6', 'c12', 'c18', 'g6', 'g12', 'g18'].forEach(k => delete C.POLICIES[k]);
const GR = ['genuine', 'longFade', 'intermittent', 'lumpy', 'gapReturn', 'other'];
function decide(ctx, list, m, byId, rc) {
  const R = ctx.__go(W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 'T4 root cause, ' + m + ' months' }));
  const prof = ctx.__E.profiles(), F = ctx.__fc(), last = R.months[R.months.length - 1], S = ctx.__S, out = {};
  R.fg.forEach(x => { const P = prof.products[x.id], f = F[x.id], s = byId[x.id], v4 = S.policy(x, f, P, last, { fadingStage1: false }), impl = S.policy(x, f, P, last);
    if (P && P.segment === 'Fading' && rc) { const occ = S.policy(x, f, Object.assign({}, P, { segment: 'Occasional' }), last), g = rc[s.group] = rc[s.group] || { suspected: 0, ratioOccToApproved: [], floorBinds: 0, preFadeShareOfWindow: [] };
      g.suspected++; if (isFinite(x.ropR) && x.ropR > 0) g.ratioOccToApproved.push(occ.rop / x.ropR); if (impl.fadingStage1 && impl.fadingStage1.floorBinds) g.floorBinds++;
      const ff = s.fadeFrom !== undefined ? s.fadeFrom : (s.gap !== undefined ? 31 - s.gap : null); if (ff !== null) { const lo = Math.max(0, m - 24); g.preFadeShareOfWindow.push(Math.max(0, Math.min(ff, m) - lo) / (m - lo)); } }
    out[x.id] = { seg: P && P.segment, approved: { rop: isFinite(x.ropR) ? x.ropR : null }, current: { rop: v4.rop }, win: { 24: { rop: impl.rop } } }; });
  return { out, cost: Object.fromEntries(R.fg.map(x => [x.id, x.cost])) };
}
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))].toFixed(3) : null; };
const res = { leadDays: LT, note: "policies: approved, current (today's shadow, v4 branch, reorders), currentRunDown (v4 literal), c24 (= the IMPLEMENTATION)", seeds: {} };
for (const seed of C.SEEDS) {
  const ctx = C.engineV3(LT, true), G = C.groups(seed), list = [].concat(...GR.map(g => G[g])), RG = C.repeatGroups(seed), byId = Object.fromEntries(list.concat(RG.repeat4, RG.repeat2).map(s => [s.id, s])), rc = {};
  const decs = []; for (let m = 24; m <= 35; m++) decs.push(decide(ctx, list, m, byId, rc));
  const r4 = [], r2 = []; for (let m = 20; m <= 47; m++) { const d = decide(ctx, RG.repeat4.concat(RG.repeat2), m, byId, null); r4.push(d); if (m >= 34) r2.push(d); }
  const S = res.seeds[seed] = { rootCause: {}, opening: {} };
  Object.entries(rc).forEach(([g, v]) => { S.rootCause[g] = { suspectedCuts: v.suspected, floorBindsShare: +(v.floorBinds / v.suspected).toFixed(3),
    occRopOverApprovedRop: { p10: q(v.ratioOccToApproved, .1), median: q(v.ratioOccToApproved, .5), p90: q(v.ratioOccToApproved, .9) },
    preFadeShareOf24MonthWindow: v.preFadeShareOfWindow.length ? { median: q(v.preFadeShareOfWindow, .5), p90: q(v.preFadeShareOfWindow, .9) } : null }; });
  for (const opening of ['own', 'approved']) {
    const per = Object.assign({}, C.replay(list, decs, 24, LT, 0, false, opening), C.replay(RG.repeat4, r4, 20, LT, 10000, false, opening), C.replay(RG.repeat2, r2, 34, LT, 20000, false, opening));
    const grp = {}; Object.values(per).forEach(r => { if (!r.cost) return; const g = grp[r.group] = grp[r.group] || {}; Object.entries(r.pol).forEach(([p, a]) => { const t = g[p] = g[p] || { served: 0, want: 0, outs: 0, days: 0, excessTotal: 0, stockTotal: 0, zeroDemandExcess: 0, products: 0 };
      t.products++; t.served += a.served; t.want += a.want; t.outs += a.outs; t.days += a.days; t.excessTotal += a.excessGBPdays / a.days; t.stockTotal += a.stockGBPdays / a.days; if (a.want === 0) t.zeroDemandExcess += a.excessGBPdays / a.days; }); });
    const O = S.opening[opening] = {};
    Object.entries(grp).forEach(([g, P]) => { const ap = P.approved, sh = P.current, s1 = P.c24, f = t => ({ demandServed: +(t.served / Math.max(1e-9, t.want)).toFixed(5), stockoutsPerProductYear: +(t.outs / (t.days / 365)).toFixed(3), excessTotalGBP: Math.round(t.excessTotal), stockTotalGBP: Math.round(t.stockTotal), excessOnZeroDemandProductsGBP: Math.round(t.zeroDemandExcess) });
      O[g] = { approved: f(ap), shadow: f(sh), shadowRunDown: f(P.currentRunDown), stage1: f(s1), T4a_ratioVsApproved: +(s1.excessTotal / ap.excessTotal).toFixed(3), T4a_pass: s1.excessTotal <= 1.05 * ap.excessTotal, ratioVsShadow: +(s1.excessTotal / sh.excessTotal).toFixed(3),
        T3_diffPts: +(100 * (s1.served / Math.max(1e-9, s1.want) - ap.served / Math.max(1e-9, ap.want))).toFixed(3), T3_pass: s1.served / Math.max(1e-9, s1.want) >= ap.served / Math.max(1e-9, ap.want) - 0.02,
        T4b_stockoutsLeApproved: (s1.outs / s1.days) <= (ap.outs / ap.days) + 1e-12 }; });
  }
}
console.log(JSON.stringify(res));
