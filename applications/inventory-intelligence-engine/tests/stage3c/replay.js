// Stage 3C Phase 1 B: replay simulator. A TESTING AND EVALUATION TOOL, not part of the application.
// Rolling-origin replay: at each calendar boundary b (the last month treated as known), a forecaster sees ONLY months 0..b and
// forecasts the months after b; the forecast is then scored against the months it never saw. Deterministic: no clock, no
// randomness (random inputs come from the seeded demand library), so a replay gives the same result every time (digest()).
//
//   forecastReplay({ values, boundaries, horizon, forecaster, months })
//     values      monthly demand at calendar positions (null = blank month: never scored, never treated as 0)
//     boundaries  calendar indices b; the forecast for b covers b+1 .. b+horizon (calendar months, whatever is blank before b)
//     forecaster  (view) -> array of `horizon` numbers; view = { values (a frozen copy of months 0..b), boundary, monthMs }
//     returns { records: [{ boundary, h, target, forecast, actual, status: 'scored'|'missing'|'beyond' }], summary }
//   engineForecaster(fcast, monthMs)  adapter for the approved engine's fcast(x, lastMs) (forecasting.js), given only the view
//   inventoryReplay({ demand, policy, leadMonths, startStock, unitCost })  a basic monthly reorder-point simulation (Phase 2
//     extends it): returns availability (share of known demand served from stock), stockout months and average stock
'use strict';
const crypto = require('crypto');

function forecastReplay(o) {
  const v = o.values, H = o.horizon || 12, recs = [];
  if (!Array.isArray(v)) throw new Error('values must be an array');
  (o.boundaries || []).forEach(b => {
    if (!Number.isInteger(b) || b < 0 || b >= v.length) throw new Error('boundary outside the series: ' + b);
    /* the leakage guard: the forecaster receives a frozen copy of the known months only; nothing after b exists for it */
    const view = Object.freeze({ values: Object.freeze(v.slice(0, b + 1)), boundary: b, monthMs: o.months ? o.months.slice(0, b + 1) : null });
    const f = o.forecaster(view);
    if (!Array.isArray(f) || f.length < H) throw new Error('the forecaster must return ' + H + ' values at boundary ' + b);
    for (let h = 1; h <= H; h++) {
      const t = b + h, a = t < v.length ? v[t] : undefined;
      recs.push({ boundary: b, h, target: t, forecast: f[h - 1], actual: a === undefined ? null : a, status: a === undefined ? 'beyond' : a === null ? 'missing' : 'scored' });
    }
  });
  return { records: recs, summary: summarise(recs, o.lead || 3) };
}

/* WAPE, bias and MAE by horizon over scored months; lead-time error: |sum of forecasts - sum of actuals| over horizons 1..lead,
   only where every one of those months is scored (a blank month is never filled in) */
function summarise(recs, lead) {
  const byH = {}, sc = recs.filter(r => r.status === 'scored');
  sc.forEach(r => { const q = byH[r.h] || (byH[r.h] = { n: 0, ae: 0, act: 0, e: 0 }); q.n++; q.ae += Math.abs(r.forecast - r.actual); q.act += r.actual; q.e += r.forecast - r.actual; });
  const horizon = Object.keys(byH).map(Number).sort((a, b) => a - b).map(h => { const q = byH[h]; return { h, n: q.n, wape: q.act ? q.ae / q.act : null, bias: q.act ? q.e / q.act : null, mae: q.ae / q.n }; });
  const lt = [], byB = {};
  recs.forEach(r => { (byB[r.boundary] || (byB[r.boundary] = [])).push(r); });
  Object.keys(byB).forEach(b => { const w = byB[b].filter(r => r.h <= lead); if (w.length === lead && w.every(r => r.status === 'scored')) { const F = w.reduce((q, r) => q + r.forecast, 0), A = w.reduce((q, r) => q + r.actual, 0); lt.push({ boundary: +b, forecast: F, actual: A, absErr: Math.abs(F - A) }); } });
  const ltA = lt.reduce((q, x) => q + x.actual, 0);
  return { scored: sc.length, missing: recs.filter(r => r.status === 'missing').length, beyond: recs.filter(r => r.status === 'beyond').length, horizon, leadTime: { lead, n: lt.length, relErr: ltA ? lt.reduce((q, x) => q + x.absErr, 0) / ltA : null, items: lt } };
}

/* the approved engine's forecast on the known months only. x.hc = the view (calendar positions, null = blank); x.h = its recorded
   values in order. lastMs = the boundary month, so the forecast starts the month after b, like the application. */
function engineForecaster(fcast, monthMs, H) {
  return view => {
    const hc = view.values.slice(), F = fcast({ hc, h: hc.filter(x => x !== null) }, monthMs[view.boundary]);
    return F && F.ok ? F.f.slice(0, H || 12) : new Array(H || 12).fill(null);
  };
}

/* basic monthly inventory replay. Each month: receive what arrives, serve known demand from stock (unserved demand is lost and
   counted), then if stock on hand + on order <= reorder point, order up to reorder point + order quantity. A blank demand month is
   unknown: nothing is served or counted for it. policy(month) -> { rop, q } */
function inventoryReplay(o) {
  const d = o.demand, L = Math.max(0, Math.round(o.leadMonths || 1)), pipe = [];
  let stock = o.startStock || 0, served = 0, demand = 0, stockoutMonths = 0, stockSum = 0, n = 0;
  for (let t = 0; t < d.length; t++) {
    for (let k = pipe.length - 1; k >= 0; k--) if (pipe[k].at === t) { stock += pipe[k].q; pipe.splice(k, 1); }
    if (d[t] !== null && d[t] !== undefined) { const s = Math.min(stock, d[t]); served += s; demand += d[t]; if (s < d[t]) stockoutMonths++; stock -= s; }
    const p = o.policy(t), ip = stock + pipe.reduce((q, x) => q + x.q, 0);
    if (p && ip <= p.rop) pipe.push({ at: t + L + (L ? 0 : 1), q: Math.max(0, p.rop + p.q - ip) });
    stockSum += stock; n++;
  }
  return { availability: demand ? served / demand : null, stockoutMonths, averageStock: n ? stockSum / n : 0, averageStockValue: n ? stockSum / n * (o.unitCost || 0) : 0, months: n };
}

const digest = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
module.exports = { forecastReplay, engineForecaster, inventoryReplay, summarise, digest };
