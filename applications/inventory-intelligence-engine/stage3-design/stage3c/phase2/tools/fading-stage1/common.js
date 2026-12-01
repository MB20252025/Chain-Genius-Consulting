// Fading Stage 1, analysis-only harness (owner instruction 29 Nov 2026 "Fading Stage 1 — specification, analysis and synthetic
// validation"). SYNTHETIC DATA. Loads the UNCHANGED engine (calculations.js, forecasting.js, app.js, excel-import.js, engine-api.js)
// into a vm context and computes, for every product at a decision point:
//   approved  = the approved engine's calculated policy (R.fg[].ropR / ssR; CFG.z = 1.65), the baseline the shadow reports against;
//   current   = today's shadow policy (CGShadow.policy, unchanged; Fading = no safety stock, no reorder suggestion);
//   stage1    = the PROPOSED Stage 1 policy, computed here and only here (nothing in production uses it):
//               not Fading -> identical to current; Fading (suspected) -> Occasional policy (CGShadow.policy with the profile's
//               segment set to 'Occasional'), then ROP = max(ROP_occ, ROP_approved), SS = max(SS_occ, SS_approved), normal order
//               suggestion recomputed with the shadow's own order formula at that ROP (fin() in forecasting.js);
//   stage1c   = a CONSISTENT variant for comparison: SS = max(SS_occ, SS_approved, ROP_approved - LTD_occ), ROP = LTD_occ + SS
//               (so ROP = lead-time demand + safety stock always holds);
//   occOnly   = the Occasional policy for suspected products WITHOUT the approved-method floor (attribution only).
// Groups (3 seeds): genuine (library 'fading'), longFade (built), intermittent, lumpy, gapReturn (built), other (every other library pattern).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.resolve(process.env.SCIE_APP || path.join(__dirname, '../../../../..'));
const L = require(path.join(APP, 'tests/stage3c/demand-library.js')), W = require(path.join(APP, 'tests/stage3c/make-library-workbook.js'));
const js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8'), DPM = 365 / 12, SEEDS = [20261205, 20261212, 20261128];
function engine(leadDays) {
  const ctx = vm.createContext({ XLSX, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') +
    '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__set=(k,v)=>{CFG[k]=v};this.__E=CGEngine;this.__S=CGShadow;this.__P=CGProfile;this.__fc=()=>fcAll();', ctx);
  ctx.__set('fgLT', leadDays); ctx.__set('z', 1.65); return ctx;
}
/* the five groups plus 'other', built deterministically from the library (same construction as tools/fading-confirmation-study.js) */
function groups(seed) {
  const lib = L.build(seed).series.filter(s => s.set === 'library' && s.variant === 'full'), G = { genuine: [], longFade: [], intermittent: [], lumpy: [], gapReturn: [], other: [] };
  lib.forEach(s => { const k = s.pattern === 'fading' ? 'genuine' : s.pattern === 'intermittent' ? 'intermittent' : s.pattern === 'lumpy' ? 'lumpy' : 'other'; G[k].push(Object.assign({}, s, { group: k, fadeFrom: s.truth && s.truth.fadeFrom })); });
  lib.filter(s => s.pattern === 'smooth' || s.pattern === 'erratic').forEach((s, i) => {
    const from = [14, 18, 22][i % 3], k = i % 2 ? 0 : 0.03 + 0.09 * ((i * 7) % 10) / 10, g = [6, 9, 12, 15][i % 4];
    G.longFade.push(Object.assign({}, s, { id: s.id + 'F', group: 'longFade', fadeFrom: from, values: s.values.map((x, t) => t < from ? x : (x === null ? null : Math.round(x * k))) }));
    G.gapReturn.push(Object.assign({}, s, { id: s.id + 'G', group: 'gapReturn', gapEnd: 30, gap: g, values: s.values.map((x, t) => (t > 30 - g && t <= 30) ? (x === null ? null : 0) : x) }));
  });
  return G;
}
/* policies for every product, with the first m months known (months 0..m-1) */
function decide(ctx, list, m) {
  const R = ctx.__go(W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 'fading stage 1 analysis, ' + m + ' months' }));
  const prof = ctx.__E.profiles(), F = ctx.__fc(), last = R.months[R.months.length - 1], S = ctx.__S, out = {};
  R.fg.forEach(x => {
    const P = prof.products[x.id], f = F[x.id], cur = S.policy(x, f, P, last), apR = isFinite(x.ropR) ? x.ropR : null, apS = isFinite(x.ssR) ? x.ssR : null;
    const o = { seg: P && P.segment, why: P && P.why, approved: { rop: apR, ss: apS }, current: { rop: cur.rop, ss: cur.ss, order: cur.order, policy: cur.policy, basis: cur.basis }, demand24: x.hc.slice(-24).some(v => v > 0) };
    if (P && P.segment === 'Fading') {
      const occ = S.policy(x, f, Object.assign({}, P, { segment: 'Occasional' }), last), lt = occ.ltDemand, rop = Math.max(occ.rop, apR === null ? -Infinity : apR), ss = Math.max(occ.ss, apS === null ? -Infinity : apS);
      const ord = (r) => { const mon = occ.monthDemand, pos = x.pos; let q = isFinite(pos) && pos <= r ? Math.max(0, Math.ceil(r + mon - pos)) : 0; if (q > 0 && x.moq > q) q = x.moq; return q; };
      const ssC = Math.max(occ.ss, apS === null ? -Infinity : apS, apR === null ? -Infinity : apR - lt), ropC = lt + ssC;
      o.occasional = { rop: occ.rop, ss: occ.ss, ltd: lt, basis: occ.basis };
      o.stage1 = { rop, ss, order: ord(rop), policy: 'reorder point', floorRop: apR !== null && apR > occ.rop, floorSs: apS !== null && apS > occ.ss, consistent: Math.abs(rop - (lt + ss)) < 1e-9 };
      o.stage1c = { rop: ropC, ss: ssC, order: ord(ropC) };
      o.occOnly = { rop: occ.rop, ss: occ.ss };
    } else { o.stage1 = Object.assign({}, o.current); o.stage1c = Object.assign({}, o.current); o.occOnly = { rop: o.current.rop, ss: o.current.ss }; }
    out[x.id] = o;
  });
  return { R, out, cost: Object.fromEntries(R.fg.map(x => [x.id, x.cost])) };
}
module.exports = { APP, SEEDS, DPM, engine, groups, decide };
