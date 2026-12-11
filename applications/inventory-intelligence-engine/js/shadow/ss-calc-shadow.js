/* SHADOW ONLY: SCIE-calculated safety stock where the customer has none ("option B", owner approval 11 Dec 2026 for development
 * and shadow testing only; see PROPOSAL-CALCULATED-SAFETY-STOCK.md). NOT loaded by index.html or any screen: nothing here can
 * reach customer-facing findings, screens, reports or exports. It changes no engine result.
 *
 * How it works, without changing the engine: the engine is run twice on the same workbook, once with the business's own safety
 * stock (policy 0, the approved default) and once with SCIE-calculated safety stock for every item (policy 1, an existing
 * approved setting). For each item this module then chooses:
 *   - a safety stock is RECORDED: the policy-0 result, unchanged (customer-entered figures are never replaced);
 *   - none is recorded and the data supports a calculation: the policy-1 result, labelled "SCIE-calculated (none recorded)";
 *   - none is recorded and the data does not support it: the policy-0 result (no ordering advice, as today) with the reason.
 * Item results are independent of each other for risk class and ordering status, so this per-item choice is what a per-item
 * policy would produce for those two figures.
 *
 * "Data supports a calculation" (all required): demand history of at least 6 months; demand in at least half of those months
 * (very irregular demand is excluded: the calculation assumes roughly steady demand); a lead time of any source.
 * Confidence of a calculated figure (cap): High = 12+ months, demand in 80%+ of months and a lead time supplied or measured
 * from 5+ orders; Low = lead time assumed (a default); otherwise Medium. The item's own confidence is lowered to the cap,
 * never raised. */
(function (G) {
  'use strict';
  const fin = v => typeof v === 'number' && isFinite(v);
  const RANK = { High: 3, Medium: 2, Low: 1 };
  const ltSource = x => String((x.ltInfo && x.ltInfo.source) || x.ltSrc || '');
  const ltOrders = x => (x.ltInfo && fin(x.ltInfo.n)) ? x.ltInfo.n : 0;
  function support(x) {
    const h = Array.isArray(x.h) ? x.h.filter(fin) : [], months = h.length, withDemand = h.filter(v => v > 0).length, src = ltSource(x);
    const why = [];
    if (months < 6) why.push(`only ${months} month${months === 1 ? '' : 's'} of demand history (6 needed)`);
    else if (withDemand * 2 < months) why.push(`demand too irregular to calculate (sales in ${withDemand} of ${months} months)`);
    if (!fin(x.lt) || x.lt <= 0) why.push('no lead time of any kind');
    const assumed = /^Assumed/i.test(src);
    const cap = assumed ? 'Low' : months >= 12 && withDemand * 5 >= months * 4 && (/^Supplied/i.test(src) || ltOrders(x) >= 5) ? 'High' : 'Medium';
    return { ok: !why.length, why: why.join('; '), cap, months, withDemand, ltSource: src || 'unknown' };
  }
  /* res0/res1: engine results under policy 0 and policy 1; mrp0/mrp1: the MRP rows of each run (optional) */
  function ssCalcShadow(res0, res1, mrp0, mrp1) {
    const i1 = new Map([...(res1.fg || []), ...(res1.rm || [])].map(x => [x.id, x]));
    const m0 = new Map((mrp0 || []).map(r => [r.x.id, r])), m1 = new Map((mrp1 || []).map(r => [r.x.id, r]));
    return [...(res0.fg || []), ...(res0.rm || [])].map(x0 => {
      const x1 = i1.get(x0.id) || {}, recorded = fin(x0.ss) && x0.ss >= 0, s = support(x0);
      const use = recorded ? 'recorded' : s.ok ? 'calculated' : 'not calculated';
      const pick = use === 'calculated' ? x1 : x0, mr = use === 'calculated' ? m1.get(x0.id) : m0.get(x0.id);
      const conf = use === 'calculated' && pick.conf && RANK[pick.conf] > RANK[s.cap] ? s.cap : (pick.conf || null);
      return { id: x0.id, type: x0.type, use, label: use === 'calculated' ? 'SCIE-calculated (none recorded)' : use === 'recorded' ? 'recorded by the business' : 'none recorded',
        safetyStock: use === 'calculated' ? (fin(x1.ssR) ? Math.round(x1.ssR * 10) / 10 : null) : recorded ? x0.ss : null,
        why: use === 'not calculated' ? s.why : use === 'calculated' ? `calculated from ${s.months} months of demand and a lead time (${s.ltSource}); confidence at most ${s.cap}` : '',
        sevBefore: fin(x0.sev) ? x0.sev : null, sevAfter: fin(pick.sev) ? pick.sev : null, confBefore: x0.conf || null, confAfter: conf, cap: use === 'calculated' ? s.cap : null,
        orderBefore: (m0.get(x0.id) || {}).st || null, orderAfter: (mr || {}).st || null };
    });
  }
  G.SCIE_SHADOW = Object.freeze(Object.assign({}, G.SCIE_SHADOW || {}, { ssCalcShadow, ssSupport: support }));
})(typeof window !== 'undefined' ? window : globalThis);
