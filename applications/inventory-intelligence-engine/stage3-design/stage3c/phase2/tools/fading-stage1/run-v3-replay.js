// Fading Stage 1 v3: lookback windows, absolute excess GBP per product, repeated-gap scenarios, T1-T4 re-run. SYNTHETIC.
// Depends on: common-v3.js (and through it common.js), the unchanged engine js/, tests/stage3c/demand-library.js and
// make-library-workbook.js (read only). Writes only to stdout.
// Usage: node run-v3-replay.js [leadDays=30] > ../../fading-stage1/v3-replay-lt30.json
//        V2DAYS=1 node run-v3-replay.js 30   (the v2 harness's month lengths; used only to show the v3 harness reproduces v2)
'use strict';
const C = require('./common-v3.js'), LT = +(process.argv[2] || 30), V2D = process.env.V2DAYS === '1';
const GR = ['genuine', 'longFade', 'intermittent', 'lumpy', 'gapReturn', 'other'];
const out = { leadDays: LT, v2days: V2D, windows: C.WINS, policies: Object.keys(C.POLICIES), seeds: {} };
function checks(decs, byId, acc) {
  decs.forEach(d => Object.entries(d.out).forEach(([id, o]) => { const s = byId[id]; if (!s) return; const g = s.group;
    const A = acc[g] = acc[g] || { cuts: 0, suspected: 0, suspectedWithDemand: 0, T1fails: {}, T2flagged: 0, T2fails: {}, floorBinds: {}, approvedNull: 0 };
    A.cuts++; if (o.seg !== 'Fading') return; A.suspected++; if (o.approved.rop === null || o.approved.ss === null) A.approvedNull++;
    A.patterns = A.patterns || {}; A.patterns[o.pattern] = (A.patterns[o.pattern] || 0) + 1;
    ['c6', 'c12', 'c18', 'c24', 'g6', 'g12', 'g18'].forEach(key => { const N = key[0] === 'c' ? +key.slice(1) : ((o.pattern === 'smooth' || o.pattern === 'erratic') ? +key.slice(1) : 24), w = o.win[N], a = o.approved, bad = [];
      if (w.floorBinds) A.floorBinds[key] = (A.floorBinds[key] || 0) + 1;
      if (o.demand24) { if (!(w.rop > 0)) bad.push('rop<=0'); if (a.rop !== null && w.rop < a.rop - 1e-9) bad.push('rop<approved'); if (a.ss !== null && w.ss < a.ss - 1e-9) bad.push('ss<approved');
        if (w.ss < w.occSs - 1e-9) bad.push('ss<occ(N)'); if (w.rop < w.occRop - 1e-9) bad.push('rop<occ(N)'); if (Math.abs(w.rop - (w.ltd + w.ss)) > 1e-9) bad.push('rop!=ltd+ss');
        if (bad.length) (A.T1fails[key] = A.T1fails[key] || []).push({ id, bad }); }
      if (g === 'intermittent' || g === 'lumpy') { const b2 = []; if (w.rop < o.occ24.rop - 1e-9) b2.push('rop<own-segment Occasional(24)'); if (w.ss < o.occ24.ss - 1e-9) b2.push('ss<own-segment Occasional(24)');
        if (b2.length) (A.T2fails[key] = A.T2fails[key] || []).push({ id, b2, rop: +w.rop.toFixed(2), occ24rop: +o.occ24.rop.toFixed(2) }); }
    });
    if (o.demand24) A.suspectedWithDemand++; if (g === 'intermittent' || g === 'lumpy') A.T2flagged++;
  }));
}
function states(decs, list) { const r = {}; list.forEach(s => { const seq = decs.map(d => d.out[s.id] ? d.out[s.id].seg : null), g = r[s.group] = r[s.group] || { products: 0, everSuspected: 0, switches: [], suspectedShare: 0, cuts: 0, seqExample: null };
  g.segCounts = g.segCounts || {}; seq.forEach(x => { g.segCounts[x] = (g.segCounts[x] || 0) + 1; }); g.products++; if (seq.includes('Fading')) g.everSuspected++; let n = 0; for (let i = 1; i < seq.length; i++) if ((seq[i] === 'Fading') !== (seq[i - 1] === 'Fading')) n++; g.switches.push(n);
  g.suspectedShare += seq.filter(x => x === 'Fading').length; g.cuts += seq.length; if (!g.seqExample) g.seqExample = { id: s.id, seq }; });
  Object.values(r).forEach(g => { const a = g.switches.slice().sort((x, y) => x - y); g.medianSwitches = a[a.length >> 1]; g.maxSwitches = a[a.length - 1]; g.twicePlus = a.filter(x => x >= 2).length; g.suspectedShare = +(g.suspectedShare / g.cuts).toFixed(3); delete g.switches; }); return r; }
for (const seed of C.SEEDS) {
  const ctx = C.engineV3(LT), G = C.groups(seed), list = [].concat(...GR.map(g => G[g])), byId = Object.fromEntries(list.map(s => [s.id, s]));
  const decs = []; for (let m = 24; m <= 35; m++) decs.push(C.decide(ctx, list, m));
  const RG = C.repeatGroups(seed), rlist = RG.repeat4.concat(RG.repeat2), rById = Object.fromEntries(rlist.map(s => [s.id, s]));
  const rdecs = []; for (let m = 20; m <= 47; m++) rdecs.push(C.decide(ctx, rlist, m));
  const acc = {}; checks(decs, byId, acc);
  const racc = {}; checks(rdecs.slice(0), Object.fromEntries(RG.repeat4.map(s => [s.id, s])), racc); checks(rdecs.slice(14), Object.fromEntries(RG.repeat2.map(s => [s.id, s])), racc);
  const per = Object.assign({}, C.replay(list, decs, 24, LT, 0, V2D), V2D ? {} : C.replay(RG.repeat4, rdecs, 20, LT, 10000, false), V2D ? {} : C.replay(RG.repeat2, rdecs.slice(14), 34, LT, 20000, false));
  const compact = {}; Object.entries(per).forEach(([id, r]) => { if (!r.cost) { compact[id] = { g: r.group, cost: null }; return; } const c = compact[id] = { g: r.group, cost: r.cost, p: {} };
    Object.entries(r.pol).forEach(([p, a]) => { c.p[p] = [a.served, a.want, a.outs, a.daysOut, a.days, a.stockGBPdays, a.excessGBPdays, a.suspDays, a.excessGBPdaysSusp].map(v => +v.toFixed(3)); }); });
  out.seeds[seed] = { checks: acc, repeatChecks: racc, states: Object.assign(states(decs, list), states(rdecs, RG.repeat4), states(rdecs.slice(14), RG.repeat2)),
    repeatRates: { repeat4: RG.repeat4.map(s => s.rate), repeat2: RG.repeat2.map(s => s.rate) }, perProduct: compact };
}
out.perProductFields = ['served', 'want', 'stockoutEvents', 'stockoutDays', 'days', 'stockGBPdays', 'excessGBPdays', 'suspectedDays', 'excessGBPdaysWhileSuspected'];
console.log(JSON.stringify(out));
