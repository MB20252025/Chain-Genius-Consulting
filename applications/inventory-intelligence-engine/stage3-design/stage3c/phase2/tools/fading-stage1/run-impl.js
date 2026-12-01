// Fading Stage 1 IMPLEMENTATION run (owner authorisation 29 Nov 2026, "Fading Stage 1 - Execute the Approved Work"). SYNTHETIC.
// T1-T4 against the IMPLEMENTED js/forecasting.js (no prototype formula, no in-memory patch): for every product and decision,
//   approved = R.fg ropR / ssR;  v4 = CGShadow.policy(..., {fadingStage1: false}) (today's shadow, stage3c-p2-v4 branch);
//   impl = CGShadow.policy(...) (the implementation, default).
// Checks per lead time and seed (36-month groups at cuts 24-35; repeat4 at 20-47, repeat2 at 34-47):
//   T1  every suspected cut with demand in the last 24 months: impl ROP > 0, >= ropR, >= occ.rop; SS >= ssR, >= occ.ss;
//       ROP = ltDemand + SS; policy 'reorder point'; basis 'suspected fading'; order > 0 whenever position <= ROP (normal suggestion)
//   T2  (a) suspected intermittent/lumpy: impl ROP and SS >= own-segment Occasional (24-month) policy; (b) every unflagged cut:
//       impl identical, field for field, to the v4 branch
//   P   prototype agreement: impl ROP/SS against the v3 prototype formula computed here from the unchanged Occasional call
// The day-by-day replay (common-v3.js replay, unchanged) is then run for approved, today's shadow (v2 definition and literal run-down)
// and the implementation ('c24' slot). Depends on: common-v3.js (engineV3 with unpatched=true loads the real js/ files), common.js.
// Usage: node run-impl.js [leadDays=30] > <file>   (common approved opening stock: the governing method since Round 5)
//        OPENING=own node run-impl.js [leadDays=30]  (historical method; reproduces ../../fading-stage1/impl-replay-lt30.json)
'use strict';
/* REPLAY=v4 (Round 8, 30 Nov 2026): the versioned replay with missing months as unknown (common-v4.js). Default: common-v3.js,
   unchanged, so every recorded output stays reproducible byte for byte. Decisions are the same in both. */
const RV = process.env.REPLAY || 'v3'; if (!['v3', 'v4'].includes(RV)) throw new Error('REPLAY must be v3 or v4');
const C = require(RV === 'v4' ? './common-v4.js' : './common-v3.js'), path = require('path'), LT = +(process.argv[2] || 30);
const W = require(path.join(C.APP, 'tests/stage3c/make-library-workbook.js'));
['current', 'stage1sep24', 'c6', 'c12', 'c18', 'g6', 'g12', 'g18'].forEach(k => { if (k !== 'current') delete C.POLICIES[k]; });
const GR = ['genuine', 'longFade', 'intermittent', 'lumpy', 'gapReturn', 'other'];
function decideImpl(ctx, list, m, byId, chk) {
  const R = ctx.__go(W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 'fading stage 1 implementation run, ' + m + ' months' }));
  const prof = ctx.__E.profiles(), F = ctx.__fc(), last = R.months[R.months.length - 1], S = ctx.__S, out = {};
  R.fg.forEach(x => {
    const P = prof.products[x.id], f = F[x.id], s = byId[x.id], g = s.group, v4 = S.policy(x, f, P, last, { fadingStage1: false }), impl = S.policy(x, f, P, last);
    const A = chk[g] = chk[g] || { cuts: 0, suspected: 0, T1cuts: 0, T1fails: [], T2flagged: 0, T2fails: [], unflagged: 0, unflaggedDiffer: [], protoMaxAbsDiff: 0, floorBinds: 0, ordersExpected: 0, ordersMissing: 0, floorMissing: 0 };
    A.cuts++;
    if (P && P.segment === 'Fading') {
      A.suspected++; const occ = S.policy(x, f, Object.assign({}, P, { segment: 'Occasional' }), last), ropR = x.ropR, ssR = x.ssR;
      const pss = Math.max(occ.ss, isFinite(ssR) ? ssR : -Infinity, isFinite(ropR) ? ropR - occ.ltDemand : -Infinity), prop = occ.ltDemand + pss;
      A.protoMaxAbsDiff = Math.max(A.protoMaxAbsDiff, Math.abs(prop - impl.rop), Math.abs(pss - impl.ss)); if (impl.fadingStage1 && impl.fadingStage1.floorBinds) A.floorBinds++; if (impl.floorMissing) A.floorMissing++;
      if (x.hc.slice(-24).some(v => v > 0)) { A.T1cuts++; const bad = [];
        if (!(impl.rop > 0)) bad.push('rop<=0'); if (isFinite(ropR) && impl.rop < ropR - 1e-9) bad.push('rop<ropR'); if (isFinite(ssR) && impl.ss < ssR - 1e-9) bad.push('ss<ssR');
        if (impl.rop < occ.rop - 1e-9) bad.push('rop<occ'); if (impl.ss < occ.ss - 1e-9) bad.push('ss<occ'); if (Math.abs(impl.rop - (impl.ltDemand + impl.ss)) > 1e-9) bad.push('rop!=ltd+ss');
        if (impl.policy !== 'reorder point') bad.push('policy ' + impl.policy); if (impl.basis !== 'suspected fading') bad.push('basis ' + impl.basis);
        if (isFinite(x.pos) && x.pos <= impl.rop) { A.ordersExpected++; if (!(impl.order > 0)) { A.ordersMissing++; bad.push('no order at pos<=rop'); } }
        if (bad.length) A.T1fails.push({ id: x.id, m, bad }); }
      if (g === 'intermittent' || g === 'lumpy') { A.T2flagged++; if (impl.rop < occ.rop - 1e-9 || impl.ss < occ.ss - 1e-9) A.T2fails.push({ id: x.id, m }); }
    } else { A.unflagged++; if (JSON.stringify(impl) !== JSON.stringify(v4)) A.unflaggedDiffer.push({ id: x.id, m }); }
    out[x.id] = { seg: P && P.segment, pattern: P && P.pattern, approved: { rop: isFinite(x.ropR) ? x.ropR : null, ss: isFinite(x.ssR) ? x.ssR : null }, current: { rop: v4.rop, ss: v4.ss },
      win: { 24: { rop: impl.rop } }, impl: { rop: impl.rop, ss: impl.ss, order: impl.order, basis: impl.basis } };
  });
  return { out, cost: Object.fromEntries(R.fg.map(x => [x.id, x.cost])) };
}
const res = { leadDays: LT, engine: null, policies: Object.keys(C.POLICIES), note: "policy 'c24' = the IMPLEMENTATION (CGShadow.policy default); 'current' / 'currentRunDown' = the v4 branch via {fadingStage1:false}", seeds: {} };
for (const seed of C.SEEDS) {
  const ctx = C.engineV3(LT, true); res.engine = { VER: ctx.__S.VER, FADING_S1: ctx.__S.FADING_S1 };
  const G = C.groups(seed), list = [].concat(...GR.map(g => G[g])), RG = C.repeatGroups(seed), rlist = RG.repeat4.concat(RG.repeat2);
  const byId = Object.fromEntries(list.concat(rlist).map(s => [s.id, s])), chk = {}, rchk = {};
  const decs = []; for (let m = 24; m <= 35; m++) decs.push(decideImpl(ctx, list, m, byId, chk));
  const r4 = [], r2 = []; for (let m = 20; m <= 47; m++) { const d = decideImpl(ctx, rlist, m, byId, m >= 34 ? rchk : {}); r4.push(d); if (m >= 34) r2.push(d); }
  // checks: repeat4 and repeat2 cuts 34-47 are accumulated in rchk; repeat4 cuts 20-33 in r4c (repeat2 is replayed from 34 only)
  const r4c = {}; for (let m = 20; m <= 33; m++) decideImpl(ctx, RG.repeat4, m, byId, r4c);
  /* opening stock (owner decision 2, Round 5, 29 Nov 2026: the common approved opening stock governs every future T3/T4 comparison).
     Default 'approved' = every policy starts with the same stock (output identical to round4/impl-replay-opening-approved-lt*.json).
     OPENING=own reproduces the historical outputs (impl-replay-lt*.json, v2/v3 method) byte for byte; they are kept, not replaced. */
  const OP = process.env.OPENING || 'approved'; if (!['own', 'approved'].includes(OP)) throw new Error('OPENING must be own or approved'); if (OP !== 'own') res.opening = OP;
  const per = Object.assign({}, C.replay(list, decs, 24, LT, 0, false, OP), C.replay(RG.repeat4, r4, 20, LT, 10000, false, OP), C.replay(RG.repeat2, r2, 34, LT, 20000, false, OP));
  const compact = {}; Object.entries(per).forEach(([id, r]) => { if (!r.cost) { compact[id] = { g: r.group, cost: null }; return; } const c = compact[id] = { g: r.group, cost: r.cost, p: {} };
    Object.entries(r.pol).forEach(([p, a]) => { c.p[p] = [a.served, a.want, a.outs, a.daysOut, a.days, a.stockGBPdays, a.excessGBPdays, a.suspDays, a.excessGBPdaysSusp].concat(RV === 'v4' ? [a.unknownDays, a.excessDays] : []).map(v => +v.toFixed(3)); }); });
  const trim = o => { Object.values(o).forEach(A => { A.T1failCount = A.T1fails.length; A.T1fails = A.T1fails.slice(0, 10); A.T2failCount = A.T2fails.length; A.T2fails = A.T2fails.slice(0, 10); A.unflaggedDifferCount = A.unflaggedDiffer.length; A.unflaggedDiffer = A.unflaggedDiffer.slice(0, 10); }); return o; };
  res.seeds[seed] = { checks: trim(chk), repeatChecksCuts34to47: trim(rchk), repeat4ChecksCuts20to33: trim(r4c), perProduct: compact };
}
res.perProductFields = ['served', 'want', 'stockoutEvents', 'stockoutDays', 'days', 'stockGBPdays', 'excessGBPdays', 'suspectedDays', 'excessGBPdaysWhileSuspected'];
if (RV === 'v4') { res.perProductFields.push('unknownDemandDays', 'excessDays'); res.replay = C.REPLAY_VERSION; }
console.log(JSON.stringify(res));
