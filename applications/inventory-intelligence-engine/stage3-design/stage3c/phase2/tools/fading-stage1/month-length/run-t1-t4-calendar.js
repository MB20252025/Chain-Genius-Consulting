// Fading Stage 1: executable T1-T4 (analysis only; SYNTHETIC). For each seed and each replay month m = 24..35 (months 0..m-1
// known), the decisions of common.js are computed for every product of every group; then
//   T1  suspected product-cuts with demand in the last 24 recorded months: stage1 ROP > 0, ROP >= approved ROP, ROP >= Occasional
//       ROP, SS >= approved SS, SS >= Occasional SS, policy is 'reorder point' (no run-down / no-reorder decision);
//   T2  intermittent and lumpy: flagged cuts -> stage1 ROP and SS >= own-segment shadow (Occasional) ROP/SS and >= approved;
//       unflagged cuts (every group) -> stage1 identical to today's shadow (no unintended effect);
//   T3  rolling replay of months 24..35 day by day: demand served per group, policy and seed; PASS when stage1 >= approved - 2 points;
//   T4  average stock GBP, hindsight excess GBP (stock not needed in the next 90 days), stock-out events per product-year and
//       stock-out days: genuine-fade groups (genuine, longFade) PASS when stage1 excess <= 1.05 x approved excess; gapReturn PASS
//       when stage1 stock-outs per product-year <= approved.
// Policies replayed: approved (ropR), current shadow, occOnly (Occasional for suspected, no floor: attribution only), stage1, stage1c,
// and two SAFEGUARD OPTIONS (not approved decisions; evidence for the owner): optApproved = a suspected product uses the approved ROP
// (floor and cap at once); optCap6 = stage1, but from the 6th consecutive suspected decision onwards the ROP is capped at the approved ROP. (where the shadow has no policy of its own, the approved ROP is used, as in
// tests/stage3c/inventory-eval.js), stage1, stage1c. Order quantity: the average of the last 12 known months (the same for every
// policy), recomputed each month. Daily demand: each month's units spread over its days with a fixed per-product generator.
// Usage: node run-t1-t4.js [leadDays=30] > out.json
'use strict';
const C = require('../common.js'), LT = +(process.argv[2] || 30), DIM = [30, 31, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31] /* CALENDAR: Nov 2025 - Oct 2026 (month-length audit copy of run-t1-t4.js; the only change) */;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const POL = ['approved', 'current', 'occOnly', 'stage1', 'stage1c', 'optApproved', 'optCap6'], GR = ['genuine', 'longFade', 'intermittent', 'lumpy', 'gapReturn', 'other'];
const result = { leadDays: LT, seeds: {} };
for (const seed of C.SEEDS) {
  const ctx = C.engine(LT), G = C.groups(seed), list = [].concat(...GR.map(g => G[g])), byId = Object.fromEntries(list.map(s => [s.id, s]));
  const T1 = { cuts: 0, fails: [] }, T2 = { flaggedCuts: 0, flaggedFails: [], unflaggedCuts: 0, unflaggedDiffer: [] }, floor = { suspected: 0, approvedNull: 0, noDemand24: 0, ropFloorBinds: 0, ssFloorBinds: 0, inconsistent: 0, upliftVsOccRop: 0, upliftVsCurrentRop: 0 };
  const flips = {}, dec = [], ropSeq = {};
  for (let m = 24; m <= 35; m++) { const d = C.decide(ctx, list, m); dec.push(d);
    for (const [id, o] of Object.entries(d.out)) { const s = byId[id];
      const susp = o.seg === 'Fading'; (flips[id] = flips[id] || []).push(susp ? 1 : 0); (ropSeq[id] = ropSeq[id] || []).push(o.stage1.rop !== undefined && o.stage1.rop !== null ? o.stage1.rop : o.approved.rop);
      if (susp) { floor.suspected++; if (o.approved.rop === null || o.approved.ss === null) floor.approvedNull++; if (!o.demand24) floor.noDemand24++; if (o.stage1.floorRop) floor.ropFloorBinds++; if (o.stage1.floorSs) floor.ssFloorBinds++; if (!o.stage1.consistent) floor.inconsistent++;
        floor.upliftVsOccRop += o.stage1.rop - o.occasional.rop; floor.upliftVsCurrentRop += o.stage1.rop - (o.current.rop || 0);
        if (o.demand24) { T1.cuts++; const a = o.approved, st = o.stage1, oc = o.occasional, bad = [];
          if (!(st.rop > 0)) bad.push('rop not > 0'); if (a.rop !== null && st.rop < a.rop - 1e-9) bad.push('rop < approved'); if (st.rop < oc.rop - 1e-9) bad.push('rop < occasional');
          if (a.ss !== null && st.ss < a.ss - 1e-9) bad.push('ss < approved'); if (st.ss < oc.ss - 1e-9) bad.push('ss < occasional'); if (st.policy !== 'reorder point') bad.push('no reorder');
          if (bad.length) T1.fails.push({ id, group: s.group, m, bad }); }
        if (s.group === 'intermittent' || s.group === 'lumpy') { T2.flaggedCuts++; const a = o.approved, st = o.stage1, oc = o.occasional, bad = [];
          if (st.rop < oc.rop - 1e-9 || st.ss < oc.ss - 1e-9) bad.push('below own-segment (Occasional)'); if ((a.rop !== null && st.rop < a.rop - 1e-9) || (a.ss !== null && st.ss < a.ss - 1e-9)) bad.push('below approved');
          if (bad.length) T2.flaggedFails.push({ id, group: s.group, m, bad }); }
      } else { T2.unflaggedCuts++; if (JSON.stringify(o.stage1) !== JSON.stringify(o.current)) T2.unflaggedDiffer.push({ id, m }); }
    } }
  /* T3/T4 rolling replay: month m (index 24..35) uses the decision made with months 0..m-1 known */
  const rep = {}; GR.forEach(g => { rep[g] = {}; POL.forEach(p => { rep[g][p] = { served: 0, want: 0, stockGBPdays: 0, excessGBPdays: 0, outs: 0, daysOut: 0, products: 0, days: 0 }; }); });
  list.forEach((s, k) => { const r = rng(1000 + k), daily = []; for (let m = 24; m <= 35; m++) { const u = s.values[m] || 0, n = DIM[m - 24], a = new Array(n).fill(0), c = Math.min(u, 400), unit = u / Math.max(1, c); for (let i = 0; i < c; i++) a[Math.floor(r() * n)] += unit; daily.push(a); }
    const cost = dec[0].cost[s.id]; if (!isFinite(cost)) return;
    for (const p of POL) { const acc = rep[s.group][p]; acc.products++; let stock = null, wasOut = false; const pipe = []; let t = 0; const flat = [].concat(...daily);
      for (let mi = 0; mi < 12; mi++) { const o = dec[mi].out[s.id]; if (!o) { t += daily[mi].length; continue; }
        let run6 = 0; for (let j = mi; j >= 0 && dec[j].out[s.id] && dec[j].out[s.id].seg === 'Fading'; j--) run6++;
        const susp = o.seg === 'Fading', base = o.stage1.rop !== undefined && o.stage1.rop !== null ? o.stage1.rop : o.approved.rop;
        const rop = p === 'approved' ? o.approved.rop : p === 'optApproved' ? (susp && o.approved.rop !== null ? o.approved.rop : base) : p === 'optCap6' ? (susp && run6 >= 6 && o.approved.rop !== null ? Math.min(base, o.approved.rop) : base) : (o[p].rop !== undefined && o[p].rop !== null ? o[p].rop : o.approved.rop); if (rop === null || !isFinite(rop)) { t += daily[mi].length; continue; }
        const known = s.values.slice(0, 24 + mi).filter(v => v !== null), q = known.slice(-12).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(12, known.length));
        if (stock === null) stock = rop + q;
        for (let di = 0; di < daily[mi].length; di++, t++) {
          for (let i = pipe.length - 1; i >= 0; i--) if (pipe[i].at <= t) { stock += pipe[i].q; pipe.splice(i, 1); }
          const dmd = flat[t], sv = Math.min(stock, dmd); acc.served += sv; acc.want += dmd; stock -= sv; const out = sv < dmd - 1e-9; if (out && !wasOut) acc.outs++; if (out) acc.daysOut++; wasOut = out;
          const ip = stock + pipe.reduce((a, b) => a + b.q, 0); if (ip <= rop) pipe.push({ at: t + LT, q: Math.max(0, rop + q - ip) });
          let need = 0; for (let j = t + 1; j < Math.min(flat.length, t + 91); j++) need += flat[j];
          acc.stockGBPdays += stock * cost; acc.excessGBPdays += Math.max(0, stock - need) * cost; acc.days++;
        } } } });
  const T34 = {}; GR.forEach(g => { T34[g] = {}; POL.forEach(p => { const a = rep[g][p], py = a.days / 365; T34[g][p] = { products: a.products, demandServed: a.want ? +(a.served / a.want).toFixed(4) : null, avgStockGBP: Math.round(a.stockGBPdays / Math.max(1, a.days / a.products) ), excessGBP: Math.round(a.excessGBPdays / Math.max(1, a.days / a.products)), stockoutsPerProductYear: +(a.outs / Math.max(1e-9, py)).toFixed(3), stockoutDaysPerProductYear: +(a.daysOut / Math.max(1e-9, py)).toFixed(2) }; });
    const ap = T34[g].approved, s1 = T34[g].stage1; T34[g].T3 = { pass: s1.demandServed >= ap.demandServed - 0.02, diffPts: +(100 * (s1.demandServed - ap.demandServed)).toFixed(2) };
    if (g === 'genuine' || g === 'longFade') { const cu = T34[g].current; T34[g].T4 = { rule: 'stage1 excess <= 1.05 x approved', ratio: ap.excessGBP ? +(s1.excessGBP / ap.excessGBP).toFixed(3) : null, pass: s1.excessGBP <= 1.05 * ap.excessGBP,
      secondary_vsCurrentShadow: { rule: 'stage1 excess <= 1.05 x current shadow (information: the Stage 1 increment alone)', ratio: cu.excessGBP ? +(s1.excessGBP / cu.excessGBP).toFixed(3) : null, pass: s1.excessGBP <= 1.05 * cu.excessGBP } }; }
    if (g === 'gapReturn') T34[g].T4 = { rule: 'stage1 stock-outs per product-year <= approved', stage1: s1.stockoutsPerProductYear, approved: ap.stockoutsPerProductYear, pass: s1.stockoutsPerProductYear <= ap.stockoutsPerProductYear }; });
  const sw = {}; Object.keys(flips).forEach(id => { const g = byId[id].group, a = flips[id], r = ropSeq[id], q = sw[g] = sw[g] || { products: 0, everSuspected: 0, switches: 0, twicePlus: 0, jumpAtSwitch: [], jumpOtherwise: [] }; q.products++; if (a.some(Boolean)) q.everSuspected++;
    let n = 0; for (let i = 1; i < a.length; i++) { const j = r[i - 1] > 0 && isFinite(r[i]) && isFinite(r[i - 1]) ? Math.abs(r[i] - r[i - 1]) / r[i - 1] : null; if (a[i] !== a[i - 1]) { n++; if (j !== null) q.jumpAtSwitch.push(j); } else if (j !== null) q.jumpOtherwise.push(j); } q.switches += n; if (n >= 2) q.twicePlus++; });
  const med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? +(s[s.length >> 1]).toFixed(3) : null; };
  Object.values(sw).forEach(q => { q.medianRelRopJumpAtSwitch = med(q.jumpAtSwitch); q.medianRelRopJumpOtherwise = med(q.jumpOtherwise); delete q.jumpAtSwitch; delete q.jumpOtherwise; });
  const flipCount = Object.values(flips).map(a => a.reduce((n, v, i) => n + (i && v !== a[i - 1] ? 1 : 0), 0)), multi = flipCount.filter(n => n >= 2).length;
  result.seeds[seed] = { T1: { cuts: T1.cuts, pass: T1.fails.length === 0, fails: T1.fails.slice(0, 20), failCount: T1.fails.length }, T2: { flaggedCuts: T2.flaggedCuts, flaggedPass: T2.flaggedFails.length === 0, flaggedFails: T2.flaggedFails.slice(0, 20), unflaggedCuts: T2.unflaggedCuts, unflaggedIdentical: T2.unflaggedDiffer.length === 0, unflaggedDiffer: T2.unflaggedDiffer.slice(0, 20) },
    floor: Object.assign(floor, { upliftVsOccRop: +(floor.upliftVsOccRop / Math.max(1, floor.suspected)).toFixed(2), upliftVsCurrentRop: +(floor.upliftVsCurrentRop / Math.max(1, floor.suspected)).toFixed(2) }),
    stateChangesByGroup: sw, stateChanges: { productsEverSuspected: Object.values(flips).filter(a => a.some(Boolean)).length, productsSwitchingTwiceOrMore: multi, maxSwitches: Math.max(...flipCount) },
    replay: T34 };
}
console.log(JSON.stringify(result, null, 1));
