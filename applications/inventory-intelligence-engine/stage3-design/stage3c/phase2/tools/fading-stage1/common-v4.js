// Stage 1 replay, VERSION 4 (Round 8, 30 Nov 2026; owner authority "Versioned Stage 1 replay"). SYNTHETIC.
// Identical to common-v3.js replay() except for the corrected missing-data interpretation (amendment A2):
//   - a month with no recorded value for the product (null in the series) is UNKNOWN demand, not zero. Its days consume nothing and
//     are left out of demand served / units wanted and stock-out counting (stock is carried through them unchanged);
//   - a day whose next 90 days include unknown demand is left out of the hindsight-excess measure (its excess cannot be known);
//   - two counters are added per policy: unknownDays and excessDays (the days in the excess measure).
// Everything else (decisions, policies, opening stock, order quantity, random daily spreading with the same seeds) is common-v3's,
// so for series without missing months v4 gives the same numbers as v3. common-v3.js and every recorded v3 output are unchanged.
'use strict';
const V3 = require('./common-v3.js');
const REPLAY_VERSION = 'stage1-replay-v4';
const V2DIM = [31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31]; // as common-v3.js (not exported there)
// the same generator as common-v3.js rng (copied: not exported there), so daily spreading uses the same random numbers
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function replay(list, decs, m0, LT, k0, v2days, opening) {
  const res = {};
  list.forEach((s, k) => {
    const r = rng(1000 + k0 + k), daily = [];
    for (let i = 0; i < decs.length; i++) { const m = m0 + i, raw = s.values[m], known = raw !== null && raw !== undefined, u = known ? raw : 0, n = v2days ? V2DIM[i] : V3.daysOf(s.values.length, m), a = new Array(n).fill(known ? 0 : null), c = Math.min(u, 400), unit = u / Math.max(1, c);
      for (let j = 0; j < c; j++) a[Math.floor(r() * n)] += unit; daily.push(a); }
    const cost = decs[0].cost[s.id]; if (!isFinite(cost)) { res[s.id] = { group: s.group, cost: null }; return; }
    const flat = [].concat(...daily), need = new Array(flat.length).fill(null);
    { let w = 0, unk = 0; for (let t = flat.length - 1; t >= 0; t--) { need[t] = unk ? null : w; const v = flat[t]; if (v === null) unk++; else w += v; if (t + 90 < flat.length) { const o = flat[t + 90]; if (o === null) unk--; else w -= o; } } }
    const R = res[s.id] = { group: s.group, cost, pol: {} };
    for (const p of Object.keys(V3.POLICIES)) {
      const a = { served: 0, want: 0, outs: 0, daysOut: 0, days: 0, stockGBPdays: 0, excessGBPdays: 0, suspDays: 0, excessGBPdaysSusp: 0, unknownDays: 0, excessDays: 0 }; let stock = null, wasOut = false, t = 0; const pipe = [];
      for (let mi = 0; mi < decs.length; mi++) { const o = decs[mi].out[s.id]; if (!o) { t += daily[mi].length; continue; }
        const d = V3.POLICIES[p](o), rop = d.rop, sp = o.seg === 'Fading'; if (rop === null || rop === undefined || !isFinite(rop)) { t += daily[mi].length; continue; }
        const known = s.values.slice(0, m0 + mi).filter(v => v !== null && v !== undefined), q = known.slice(-12).reduce((x, y) => x + y, 0) / Math.max(1, Math.min(12, known.length));
        if (stock === null) { const ar = o.approved && o.approved.rop !== null && isFinite(o.approved.rop) ? o.approved.rop : rop; stock = (opening === 'approved' ? ar : rop) + q; }
        for (let di = 0; di < daily[mi].length; di++, t++) {
          for (let i = pipe.length - 1; i >= 0; i--) if (pipe[i].at <= t) { stock += pipe[i].q; pipe.splice(i, 1); }
          const dmd = flat[t];
          if (dmd === null) a.unknownDays++; else { const sv = Math.min(stock, dmd); a.served += sv; a.want += dmd; stock -= sv; const out = sv < dmd - 1e-9; if (out && !wasOut) a.outs++; if (out) a.daysOut++; wasOut = out; }
          const ip = stock + pipe.reduce((x, y) => x + y.q, 0); if (!d.noOrder && ip <= rop) pipe.push({ at: t + LT, q: Math.max(0, rop + q - ip) });
          a.stockGBPdays += stock * cost; a.days++; if (sp) a.suspDays++;
          if (need[t] !== null) { const ex = Math.max(0, stock - need[t]) * cost; a.excessGBPdays += ex; a.excessDays++; if (sp) a.excessGBPdaysSusp += ex; }
        } }
      R.pol[p] = a;
    }
  });
  return res;
}
module.exports = Object.assign({}, V3, { replay, REPLAY_VERSION });
