// Fading Stage 1, v3 analysis harness (owner instruction 29 Nov 2026, "Continue the Fading Stage 1 investigation"). SYNTHETIC DATA.
// Self-contained prototype; reads the engine and the test library, writes nothing. Depends on ./common.js (groups(), SEEDS, APP).
//
// What is new against common.js (which is left unchanged so the v2 results stay reproducible):
//  1. engineV3(leadDays): the UNCHANGED engine files, except that the text of js/forecasting.js is altered IN MEMORY ONLY (the file
//     on disk is never written) at exactly one place: the Occasional branch's bootstrap sample
//        boot(v.slice(-24),K,x.id,1000)   ->   boot(v.slice(-((o&&o.lookback)||24)),K,x.id,1000)
//     With no o.lookback the expression is v.slice(-24), i.e. identical to today. check-lookback-patch.js proves the patched and the
//     unpatched engine give identical policies for every product when no lookback is passed.
//  2. Separation: the lookback option is passed ONLY on the call made for a SUSPECTED (P.segment === 'Fading') product, whose profile
//     is copied with segment 'Occasional' (decision 2). A genuine Occasional product is evaluated by the ordinary call without the
//     option, so it keeps the 24-month bootstrap: A1 baselines and today's shadow results are unaffected.
//  3. The approved consistent formula (owner decision 2, 29 Nov 2026):  SS = max(occ.ss, ssR, ropR - occ.ltDemand),
//     ROP = occ.ltDemand + SS, with the engine-calculated ropR / ssR (decision 3), for each lookback window N in WINS.
//  4. Repeated-gap groups (48 months): repeat4 = 20 regular months, then 4 cycles of (6 zero months + 1 month at the product's
//     historical average monthly rate); repeat2 = 34 regular months, then 2 such cycles.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const C = require('./common.js'), APP = C.APP;
const L = require(path.join(APP, 'tests/stage3c/demand-library.js')), W = require(path.join(APP, 'tests/stage3c/make-library-workbook.js'));
const js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const WINS = [6, 12, 18, 24], FROM = 'boot(v.slice(-24),K,x.id,1000)', TO = 'boot(v.slice(-((o&&o.lookback)||24)),K,x.id,1000)';
function patchedForecasting() {
  const src = js('forecasting.js'), n = src.split(FROM).length - 1;
  if (n !== 1) throw new Error('lookback patch: expected exactly 1 occurrence of the bootstrap call, found ' + n);
  return src.replace(FROM, TO);
}
function engineV3(leadDays, unpatched) {
  const ctx = vm.createContext({ XLSX, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  vm.runInContext([js('calculations.js'), unpatched ? js('forecasting.js') : patchedForecasting(), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') +
    '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__set=(k,v)=>{CFG[k]=v};this.__E=CGEngine;this.__S=CGShadow;this.__P=CGProfile;this.__fc=()=>fcAll();', ctx);
  ctx.__set('fgLT', leadDays); ctx.__set('z', 1.65); return ctx;
}
/* repeated-gap groups, built from the same library smooth/erratic series (80 per seed) as longFade and gapReturn */
function repeatGroups(seed) {
  const lib = L.build(seed).series.filter(s => s.set === 'library' && s.variant === 'full' && (s.pattern === 'smooth' || s.pattern === 'erratic'));
  const make = (s, reg, cycles, tag) => { const base = s.values.slice(0, reg), known = base.filter(v => v !== null), rate = Math.round(known.reduce((a, b) => a + b, 0) / known.length), v = base.slice();
    for (let c = 0; c < cycles; c++) { for (let i = 0; i < 6; i++) v.push(0); v.push(rate); }
    return Object.assign({}, s, { id: s.id + tag, group: tag === 'R4' ? 'repeat4' : 'repeat2', values: v, rate, regular: reg, cycles, returnMonths: Array.from({ length: cycles }, (_, c) => reg + 6 + 7 * c) }); };
  return { repeat4: lib.map(s => make(s, 20, 4, 'R4')), repeat2: lib.map(s => make(s, 34, 2, 'R2')) };
}
/* decisions for every product with the first m months known. For a suspected product: today's shadow, the v2 separate-floor policy
   (24 months) and the consistent formula for every window N. */
function decide(ctx, list, m) {
  const R = ctx.__go(W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 'fading stage 1 v3 analysis, ' + m + ' months' }));
  const prof = ctx.__E.profiles(), F = ctx.__fc(), last = R.months[R.months.length - 1], S = ctx.__S, out = {};
  R.fg.forEach(x => {
    const P = prof.products[x.id], f = F[x.id], cur = S.policy(x, f, P, last), apR = isFinite(x.ropR) ? x.ropR : null, apS = isFinite(x.ssR) ? x.ssR : null;
    const o = { seg: P && P.segment, pattern: P && P.pattern, why: P && P.why, approved: { rop: apR, ss: apS }, current: { rop: cur.rop, ss: cur.ss, order: cur.order, policy: cur.policy, basis: cur.basis }, demand24: x.hc.slice(-24).some(v => v > 0) };
    if (P && P.segment === 'Fading') {
      const PO = Object.assign({}, P, { segment: 'Occasional' }), occ24 = S.policy(x, f, PO, last);
      o.occ24 = { rop: occ24.rop, ss: occ24.ss, ltd: occ24.ltDemand, basis: occ24.basis };
      o.stage1 = { rop: Math.max(occ24.rop, apR === null ? -Infinity : apR), ss: Math.max(occ24.ss, apS === null ? -Infinity : apS) };
      o.win = {};
      WINS.forEach(N => { const oc = S.policy(x, f, PO, last, { lookback: N }), lt = oc.ltDemand, ss = Math.max(oc.ss, apS === null ? -Infinity : apS, apR === null ? -Infinity : apR - lt);
        o.win[N] = { rop: lt + ss, ss, ltd: lt, occRop: oc.rop, occSs: oc.ss, occBasis: oc.basis, floorBinds: ss > oc.ss + 1e-9 }; });
    }
    out[x.id] = o;
  });
  return { out, cost: Object.fromEntries(R.fg.map(x => [x.id, x.cost])) };
}
/* calendar days of month index t of a series of length n (the series always ends in Oct 2026) */
const daysOf = (n, t) => new Date(Date.UTC(2023, 10 + 36 - n + t + 1, 0)).getUTCDate();
const V2DIM = [31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/* policies replayed. Each returns {rop, noOrder} for decision o of a product (susp = suspected at that decision). */
const POLICIES = {
  approved: o => ({ rop: o.approved.rop }),
  current: o => ({ rop: o.current.rop !== undefined && o.current.rop !== null ? o.current.rop : o.approved.rop }),            // as replayed in v2
  currentRunDown: o => ({ rop: o.current.rop !== undefined && o.current.rop !== null ? o.current.rop : o.approved.rop, noOrder: o.seg === 'Fading' }), // literal shadow
  stage1sep24: o => ({ rop: o.seg === 'Fading' ? o.stage1.rop : POLICIES.current(o).rop }),                                     // v2 Stage 1 (separate floors)
};
WINS.forEach(N => { POLICIES['c' + N] = o => ({ rop: o.seg === 'Fading' ? o.win[N].rop : POLICIES.current(o).rop }); });
/* pattern-gated variant (an analysis variant, not an owner decision): the shorter window only when the suspected product's existing
   demand pattern label (P.pattern, unchanged profile) is smooth or erratic; a suspected product labelled intermittent or lumpy keeps
   the 24-month window, i.e. its own-segment Occasional protection */
[6, 12, 18].forEach(N => { POLICIES['g' + N] = o => ({ rop: o.seg === 'Fading' ? o.win[(o.pattern === 'smooth' || o.pattern === 'erratic') ? N : 24].rop : POLICIES.current(o).rop }); });
/* day-by-day replay. list: series; decs[i]: the decision made with months 0..m0+i-1 known, applied in month m0+i; k0: rng offset
   (the index of the product in the v2 list, so v2 groups keep their v2 daily demand). Returns per-product, per-policy metrics. */
/* opening (added 29 Nov 2026, round 4; default 'own' keeps every v3 / implementation output byte-identical):
     'own'      every policy starts the replay with ITS OWN reorder point + order quantity (the v2/v3 method)
     'approved' every policy starts with the SAME physical stock: the approved reorder point + order quantity of the first replayed
                decision (the stock a customer on today's approved policy actually holds). Opening stock is a fact of the past, not a
                decision of the policy being tested, so this isolates what each policy DOES from what it is assumed to have bought before
                the replay window. */
function replay(list, decs, m0, LT, k0, v2days, opening) {
  const res = {};
  list.forEach((s, k) => {
    const r = rng(1000 + k0 + k), daily = [], susp = [];
    for (let i = 0; i < decs.length; i++) { const m = m0 + i, u = s.values[m] || 0, n = v2days ? V2DIM[i] : daysOf(s.values.length, m), a = new Array(n).fill(0), c = Math.min(u, 400), unit = u / Math.max(1, c);
      for (let j = 0; j < c; j++) a[Math.floor(r() * n)] += unit; daily.push(a); }
    const cost = decs[0].cost[s.id]; if (!isFinite(cost)) { res[s.id] = { group: s.group, cost: null }; return; }
    const flat = [].concat(...daily), need = new Float64Array(flat.length); { let w = 0; for (let t = flat.length - 1; t >= 0; t--) { need[t] = w; w += flat[t]; if (t + 90 < flat.length) w -= flat[t + 90]; } }
    const R = res[s.id] = { group: s.group, cost, pol: {} };
    for (const p of Object.keys(POLICIES)) {
      const a = { served: 0, want: 0, outs: 0, daysOut: 0, days: 0, stockGBPdays: 0, excessGBPdays: 0, suspDays: 0, excessGBPdaysSusp: 0 }; let stock = null, wasOut = false, t = 0; const pipe = [];
      for (let mi = 0; mi < decs.length; mi++) { const o = decs[mi].out[s.id]; if (!o) { t += daily[mi].length; continue; }
        const d = POLICIES[p](o), rop = d.rop, sp = o.seg === 'Fading'; if (rop === null || rop === undefined || !isFinite(rop)) { t += daily[mi].length; continue; }
        const known = s.values.slice(0, m0 + mi).filter(v => v !== null), q = known.slice(-12).reduce((x, y) => x + y, 0) / Math.max(1, Math.min(12, known.length));
        if (stock === null) { const ar = o.approved && o.approved.rop !== null && isFinite(o.approved.rop) ? o.approved.rop : rop; stock = (opening === 'approved' ? ar : rop) + q; }
        for (let di = 0; di < daily[mi].length; di++, t++) {
          for (let i = pipe.length - 1; i >= 0; i--) if (pipe[i].at <= t) { stock += pipe[i].q; pipe.splice(i, 1); }
          const dmd = flat[t], sv = Math.min(stock, dmd); a.served += sv; a.want += dmd; stock -= sv; const out = sv < dmd - 1e-9; if (out && !wasOut) a.outs++; if (out) a.daysOut++; wasOut = out;
          const ip = stock + pipe.reduce((x, y) => x + y.q, 0); if (!d.noOrder && ip <= rop) pipe.push({ at: t + LT, q: Math.max(0, rop + q - ip) });
          const ex = Math.max(0, stock - need[t]) * cost; a.stockGBPdays += stock * cost; a.excessGBPdays += ex; a.days++; if (sp) { a.suspDays++; a.excessGBPdaysSusp += ex; }
        } }
      R.pol[p] = a;
    }
  });
  return res;
}
module.exports = { APP, SEEDS: C.SEEDS, WINS, FROM, TO, groups: C.groups, repeatGroups, engineV3, decide, replay, POLICIES, daysOf };
