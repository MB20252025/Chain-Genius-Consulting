/* SHADOW ONLY: buy-by dates for finished products that are bought, not made (proposal P1, owner approval 11 Dec 2026
 * "for a shadow run only"). NOT loaded by index.html or any screen: it cannot reach customer-facing findings, screens, reports
 * or exports. It reads the engine's existing results and changes none of them. Used by tests/test-fg-buyby-shadow.js, which
 * also writes the shadow comparison for the owner's review.
 *
 * Rule under review (mirrors the approved material rule, "order at safety stock", 7 Dec 2026):
 *   - applies to finished products with no bill of materials (bought in, as for a retailer or wholesaler); products with a
 *     bill of materials are made, and are left to production planning;
 *   - act-by days = days until projected stock reaches the safety stock in use, minus the product's lead time, using the
 *     engine's even daily demand (x.d), available stock (x.av) and safety stock (x.ssU);
 *   - stock on order counts: dated receipts from the engine's schedule if the product has any (with the supplier's recent
 *     slip, as for materials); otherwise the inventory-recorded on-order quantity, assumed to arrive one lead time after the
 *     snapshot (a cautious assumption, stated on every row);
 *   - REVISION 2 (owner approval 11 Dec 2026, shadow only): suggested quantity = ONE REVIEW PERIOD of demand (default 1 month,
 *     cfg.reviewMonths) + safety stock - available - on order, rounded up to the minimum order quantity if recorded (revision 1
 *     used the 12-month planning horizon and suggested a year of stock); value = quantity x recorded unit cost, or null (never
 *     zero) when the cost is unknown;
 *   - REVISION 2: an optional product lead time (opts.leadTimes: product code -> days, from a 'Lead time (days)' column on the
 *     customer's product list) is used when supplied. Otherwise the engine's lead time is used; when that is an assumed default,
 *     the row says so and its confidence is at most Medium;
 *   - REVISION 2: a product that must be reordered while its risk class is still Low or Medium is worded 'Reorder now to stay
 *     above safety stock', not as a risk;
 *   - status and urgency use the material thresholds: act-by today or passed = ORDER NOW; 1-14 days = Order soon (Act this
 *     week for 1-7, Monitor for 8-14); otherwise Covered or Plan;
 *   - a product whose inputs are missing (no demand, no lead time, no available stock or no safety stock) is Not Assessed,
 *     with the reason; nothing is estimated in its place. */
(function (G) {
  'use strict';
  const fin = v => typeof v === 'number' && isFinite(v);
  const daysToSS = (av, d, thr, rec) => { let stock = av, t = 0; for (const r of rec) { const tout = t + (stock - thr) / d; if (tout < r.t) return Math.max(t, tout); stock -= d * (r.t - t); t = r.t; stock += r.q; } return Math.max(t, t + (stock - thr) / d); };
  function fgBuyByShadow(res, cfg, opts) {
    const LT = (opts && opts.leadTimes) || {}, REV = Math.min(12, Math.max(0.25, (cfg && cfg.reviewMonths) || 1)), CAP = { High: 'Medium' }, H = Math.min(12, Math.max(1, (cfg && cfg.hor) || 12)), t0 = +res.snap, DPM = 365 / 12, bom = res.bom || {}, sched = res.sched || {}, slip = res.slip || {};
    const made = new Set(Object.values(bom).flat().map(b => b && b.SKU).filter(Boolean));
    return (res.fg || []).filter(x => !made.has(x.id)).map(x0 => {
      const sup = fin(LT[x0.id]) && LT[x0.id] >= 0, x = sup ? Object.assign({}, x0, { lt: LT[x0.id], ltSrc: 'Supplied (product lead-time column)' }) : x0, assumed = !sup && /^Assumed/.test(String(x0.ltSrc || ''));
      const miss = [[x.d, 'no demand rate'], [x.lt, 'no lead time'], [x.av, 'available stock unknown'], [x.ssU, 'no safety stock recorded']].filter(q => !fin(q[0]) || (q[1] === 'no demand rate' && !(q[0] > 0))).map(q => q[1]);
      if (miss.length) return { id: x.id, name: x.name, status: 'Not Assessed', why: miss.join('; '), actByDays: null, qty: null, valueGBP: null, receipts: null, conf: x.conf || null };
      const sl = slip[x.sup] || { days: 0 };
      const dated = (sched[x.id] || []).filter(s => fin(s.q) && s.q > 0 && (s.d - t0) / 864e5 <= H * DPM);
      const rec = dated.length ? dated.map(s => ({ t: Math.max(0, (s.d - t0) / 864e5 + (sl.days || 0)), q: s.q })).sort((a, b) => a.t - b.t)
        : fin(x.ooI) && x.ooI > 0 ? [{ t: x.lt, q: x.ooI }] : [];
      const onOrder = rec.reduce((q, r) => q + r.q, 0), ob = daysToSS(x.av, x.d, x.ssU, rec) - x.lt;
      const net = Math.max(0, x.m * REV + x.ssU - x.av - onOrder), qty = net > 0 ? Math.ceil(net / (x.moq || 1)) * (x.moq || 1) : 0;
      const status = ob <= 0 ? 'ORDER NOW' : ob <= 14 ? 'Order soon' : net <= 0 ? 'Covered' : 'Plan';
      const tier = status === 'ORDER NOW' ? 'Act now' : status === 'Order soon' ? (ob <= 7 ? 'Act this week' : 'Monitor') : null;
      return { id: x.id, name: x.name, status, tier, actByDays: Math.round(ob * 10) / 10, actByDate: new Date(t0 + Math.max(0, ob) * 864e5).toISOString().slice(0, 10), qty, valueGBP: qty > 0 ? (fin(x.cost) ? qty * x.cost : null) : 0,
        receipts: dated.length ? 'dated open orders' : rec.length ? 'inventory on-order, assumed one lead time away' : 'none', lt: x.lt, ltSource: x.ltSrc || null, ltAssumed: assumed, riskClass: x.cat || null, sev: fin(x.sev) ? x.sev : null,
        conf: assumed ? (CAP[x.conf] || x.conf || null) : (x.conf || null), reviewMonths: REV,
        wording: status === 'ORDER NOW' || status === 'Order soon' ? (fin(x.sev) && x.sev >= 2 ? 'At risk: order now' : 'Reorder now to stay above safety stock') : null };
    });
  }
  G.SCIE_SHADOW = Object.freeze(Object.assign({}, G.SCIE_SHADOW || {}, { fgBuyByShadow }));
})(typeof window !== 'undefined' ? window : globalThis);
