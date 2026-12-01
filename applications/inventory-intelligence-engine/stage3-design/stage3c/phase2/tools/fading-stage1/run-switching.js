// Suspected-state SWITCHING investigation (Round 5, 29 Nov 2026; owner instruction "Investigate suspected-state switching, but do not
// implement smoothing without presenting its safety trade-offs first"). SYNTHETIC. ANALYSIS ONLY: the engine is loaded unchanged
// (common-v3 engineV3(LT, true) = the real js/ files) and nothing is written to it. Smoothing options are applied HERE, to the sequence
// of detection results, to measure what they would do; none is implemented.
// For every product and monthly cut it records: detection (segment Fading or not), the approved ROP, today's shadow without Stage 1
// (v4), the implementation (Stage 1 when suspected) and "forced Stage 1" (the Stage 1 policy computed even when not suspected, so a
// smoothed state can be priced). Options (k = cuts):
//   none       the implementation as it is
//   exit2      leave the suspected state only after 2 consecutive non-suspected cuts (hold 1 extra cut)
//   exit3      leave only after 3 consecutive non-suspected cuts (hold 2 extra cuts)
//   enter2     enter only after 2 consecutive suspected cuts (confirmation delay of 1 cut); until then a detected product keeps the
//              policy of the segment its demand pattern gives it (Fast & steady, Variable or Occasional), or the approved policy
// changes = entries + exits of the (smoothed) suspected state, i.e. additions to and removals from the review list
// Measures: state changes and review-list churn, products that flip in and out, ROP jumps at changes, cuts where an option gives a
// LOWER reorder point than the implementation (less protection) and the day-by-day replay (common-v3 replay, opening 'approved'):
// units not served, average stock and hindsight excess (inventory values, not money). Usage: node run-switching.js [leadDays=30] [seeds=all]
'use strict';
const C = require('./common-v3.js'), path = require('path'), LT = +(process.argv[2] || 30), NSEED = +(process.argv[3] || C.SEEDS.length);
const W = require(path.join(C.APP, 'tests/stage3c/make-library-workbook.js'));
Object.keys(C.POLICIES).forEach(k => delete C.POLICIES[k]);
const OPT = ['none', 'exit2', 'exit3', 'enter2'];
C.POLICIES.approved = o => ({ rop: o.approved.rop });
C.POLICIES.v4 = o => ({ rop: o.v4 !== null ? o.v4 : o.approved.rop });
OPT.forEach(p => { C.POLICIES[p] = o => ({ rop: o.opt[p] !== null ? o.opt[p] : o.approved.rop }); });
const GR = ['genuine', 'longFade', 'intermittent', 'lumpy', 'gapReturn', 'other'];
function decide(ctx, list, m) {
  const R = ctx.__go(W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 'switching ' + m }));
  const prof = ctx.__E.profiles(), F = ctx.__fc(), last = R.months[R.months.length - 1], S = ctx.__S, out = {};
  R.fg.forEach(x => { const P = prof.products[x.id], f = F[x.id], impl = S.policy(x, f, P, last), v4 = S.policy(x, f, P, last, { fadingStage1: false }),
    forced = P && P.segment !== 'Fading' && P.pattern ? S.policy(x, f, Object.assign({}, P, { segment: 'Fading' }), last) : impl,
    /* for a suspected product NOT (yet) put in the suspected state: the policy of the segment its demand pattern gives it (what it
       would have without the Fading label); without a pattern label, the approved policy */
    asPattern = P && P.segment === 'Fading' && SEGOF[P.pattern] ? S.policy(x, f, Object.assign({}, P, { segment: SEGOF[P.pattern] }), last, { fadingStage1: false }) : null;
    out[x.id] = { seg: P && P.segment, susp: !!P && P.segment === 'Fading', approved: { rop: isFinite(x.ropR) ? x.ropR : null }, impl: num(impl.rop), v4: num(v4.rop), forced: forced.basis === 'suspected fading' ? num(forced.rop) : null, asPattern: asPattern ? num(asPattern.rop) : (isFinite(x.ropR) ? x.ropR : null) }; });
  return { out, cost: Object.fromEntries(R.fg.map(x => [x.id, x.cost])) };
}
const SEGOF = { smooth: 'Fast & steady', erratic: 'Variable', intermittent: 'Occasional', lumpy: 'Occasional' };
const num = v => (v === undefined || v === null || !isFinite(v) ? null : v);
/* smoothed suspected state for one product's sequence of booleans */
function smooth(seq, opt) { const out = []; let st = false, run = 0;
  for (let i = 0; i < seq.length; i++) { const s = seq[i];
    if (opt === 'none') st = s;
    else if (opt === 'enter2') st = s && i > 0 && seq[i - 1];
    else { const k = opt === 'exit2' ? 2 : 3; if (s) { st = true; run = 0; } else if (st) { run++; if (run >= k) st = false; } }
    out.push(st); }
  return out; }
function apply(decs, list) { // fills o.opt[p] and returns state statistics per group
  const st = {};
  list.forEach(s => { const seq = decs.map(d => d.out[s.id] ? d.out[s.id].susp : false), g = s.group;
    OPT.forEach(p => { const sm = smooth(seq, p), A = (st[g] = st[g] || {})[p] = (st[g] || {})[p] || { products: 0, cuts: 0, suspectedCuts: 0, everSuspected: 0, changes: 0, entries: 0, flipProducts: 0, ropJumps: [], lowerThanImpl: 0, lowerThanApproved: 0, lowerThanApprovedWhileSuspected: 0, notPriceable: 0, exits: 0 };
      A.products++; let ent = 0;
      sm.forEach((on, i) => { const o = decs[i].out[s.id]; if (!o) return; A.cuts++; if (on) A.suspectedCuts++;
        let rop = on ? (o.susp ? o.impl : o.forced) : (o.susp ? o.asPattern : o.impl); if (on && rop === null) { A.notPriceable++; rop = o.impl; }
        (o.opt = o.opt || {})[p] = rop;
        if (rop !== null && o.impl !== null && rop < o.impl - 1e-9) A.lowerThanImpl++;
        if (rop !== null && o.approved.rop !== null && rop < o.approved.rop - 1e-9) { A.lowerThanApproved++; if (on) A.lowerThanApprovedWhileSuspected++; }
        if (i > 0 && on !== sm[i - 1]) { A.changes++; if (on) { A.entries++; ent++; } else A.exits++; const prev = decs[i - 1].out[s.id] && decs[i - 1].out[s.id].opt && decs[i - 1].out[s.id].opt[p]; if (prev > 0 && rop !== null) A.ropJumps.push(Math.abs(rop - prev) / prev); }
        else if (i === 0 && on) { A.changes++; A.entries++; ent++; } });
      if (sm.some(Boolean)) A.everSuspected++; if (ent >= 2) A.flipProducts++; }); });
  return st; }
const med = a => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; };
const res = { leadDays: LT, analysisOnly: true, synthetic: true, options: OPT, opening: 'approved', seeds: {} };
for (const seed of C.SEEDS.slice(0, NSEED)) {
  const ctx = C.engineV3(LT, true); res.engine = { VER: ctx.__S.VER, FADING_S1: ctx.__S.FADING_S1 };
  const G = C.groups(seed), list = [].concat(...GR.map(g => G[g])), RG = C.repeatGroups(seed);
  const decs = []; for (let m = 24; m <= 35; m++) decs.push(decide(ctx, list, m));
  const r4 = []; for (let m = 20; m <= 47; m++) r4.push(decide(ctx, RG.repeat4, m));
  const stats = Object.assign(apply(decs, list), apply(r4, RG.repeat4));
  const per = Object.assign({}, C.replay(list, decs, 24, LT, 0, false, 'approved'), C.replay(RG.repeat4, r4, 20, LT, 10000, false, 'approved'));
  const rep = {}; Object.values(per).forEach(r => { if (!r.cost) return; const g = rep[r.group] = rep[r.group] || {}; Object.entries(r.pol).forEach(([p, a]) => { const o = g[p] = g[p] || { products: 0, want: 0, notServed: 0, stockGBPdays: 0, excessGBPdays: 0, days: 0, events: 0 };
    o.products++; o.want += a.want; o.notServed += a.want - a.served; o.stockGBPdays += a.stockGBPdays; o.excessGBPdays += a.excessGBPdays; o.days += a.days; o.events += a.outs; }); });
  Object.values(rep).forEach(g => Object.values(g).forEach(o => { const perProdDays = o.days / o.products; o.demandServed = +(1 - o.notServed / o.want).toFixed(5); o.notServed = Math.round(o.notServed); o.avgStockGBP = Math.round(o.stockGBPdays / perProdDays); o.avgExcessGBP = Math.round(o.excessGBPdays / perProdDays); o.eventsPerProductYear_secondary = +(o.events / (o.days / 365)).toFixed(3); delete o.stockGBPdays; delete o.excessGBPdays; delete o.days; delete o.events; delete o.want; }));
  Object.values(stats).forEach(g => Object.values(g).forEach(A => { A.medianRopJumpAtChange = A.ropJumps.length ? +med(A.ropJumps).toFixed(3) : null; A.p90RopJumpAtChange = A.ropJumps.length ? +A.ropJumps.slice().sort((a, b) => a - b)[Math.floor(0.9 * (A.ropJumps.length - 1))].toFixed(3) : null; delete A.ropJumps; }));
  res.seeds[seed] = { state: stats, replay: rep };
}
console.log(JSON.stringify(res));
