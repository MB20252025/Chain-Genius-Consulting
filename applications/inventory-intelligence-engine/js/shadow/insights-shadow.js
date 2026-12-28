/* SHADOW ONLY: combined indicators proposed 28 Dec 2026 for the owner's review. NOT loaded by index.html or any screen: it cannot
 * reach customer-facing findings, screens, reports or exports. It reads the engine's finished-product results (R.fg) and, when
 * supplied, the purchase-order lines for products bought in; it changes nothing. tests/test-insights-shadow.js runs it on the
 * bundled examples and prints the output for review (SHADOW_REPORT=1).
 *
 * Only checks that no existing finding covers are here (already covered elsewhere and therefore NOT repeated: reordering into
 * excess RS-ORDER-INTO-EXCESS, rising or variable supplier lead times RS-LEADTIME-*, late or short suppliers RS-SUPPLIER-*,
 * supplier dependency RS-DEPENDENCY-RISK, stockout gaps allowing for supplier slip RS-STOCKOUT-GAP, rising demand DM-RISING,
 * negative stock, excess and dead stock):
 *
 *  IN-DEAD-BOUGHT  Dead stock still being bought. A product with stock on hand, no sales in each of its last 6 months of history,
 *                  sales at some point before those 6 months (so a newly listed product not yet selling is left out; revised
 *                  27 Dec after false-positive review), and a purchase order (not cancelled) placed in the last 182 days. Amount = the
 *                  value of those orders at their unit cost, else the recorded cost (purchase value, not a loss); null if neither.
 *  IN-OUTRUN       Demand outrunning cover. The last 3 months each above the long-run monthly average, averaging at least 30%
 *                  above it, AND stock at the recent rate lasting less than the lead time + 30 days, when at the average rate
 *                  it would last longer. This says the average understates need for this product; DM-RISING says demand is
 *                  rising, this says it now matters before the next delivery. Needs a lead time and 6+ months of history.
 *  IN-PRICE-CHECK  Purchase price far from the recorded cost: the median order unit cost (last 365 days, 2+ lines) at least 3x
 *                  or at most a third of the recorded cost. Usually a pack-size or unit difference; every value that uses
 *                  the cost depends on it. A data check: no amount.
 *  IN-SPIKE        One month that distorts the average: a month at least 5x the median of the product's other months with
 *                  sales and at least 10 units, while those other months number 6 or more. The average (and anything ordered
 *                  from it) includes that month. A data check: no amount.
 * Seasonal safeguard and confidence (28 Dec 2026): with 18+ months of history, a dead-stock item whose same 6 quiet months a year
 * earlier were also without sales, and a demand-outrun item whose same 3 months a year earlier were also above average, is marked
 * possiblySeasonal (stock bought ahead of a season, or a normal seasonal peak) and given Low confidence. Otherwise confidence is
 * High with 12+ months of history (dead stock also needs 2+ recent orders), Medium below that. Price and spike checks are data
 * checks: Medium, or Low when the spike is the latest month.
 * Each item carries the figures it rests on. Missing inputs mean the check is silent for that product, never a guess. */
(function (G) {
  const DAY = 864e5, fin = v => typeof v === 'number' && isFinite(v);
  const median = a => { const s = a.filter(fin).slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const toTime = v => v == null || v === '' ? null : v instanceof Date ? v.getTime() : typeof v === 'number' ? (v > 1e11 ? v : Math.round((v - 25569) * DAY)) : (t => isNaN(t) ? null : t)(Date.parse(v));
  const num = v => v == null || v === '' ? null : +v;
  const VOID = /cancel|void|reject/i;

  function insightsShadow(fg, poRows, opts) {
    opts = opts || {}; const t0 = fin(opts.snapshot) ? opts.snapshot : Date.now();
    const lines = (poRows || []).map(r => ({ sku: String(r.SKU != null ? r.SKU : r.Material_ID != null ? r.Material_ID : '').trim(), od: toTime(r.Order_Date), q: num(r.Ordered_Qty), cost: num(r.Unit_Cost_GBP), st: r.PO_Status == null ? '' : String(r.PO_Status), rd: toTime(r.Received_Date), rq: num(r.Received_Qty) }))
      .filter(l => l.sku && !VOID.test(l.st));
    const by = {}; lines.forEach(l => (by[l.sku] = by[l.sku] || []).push(l));
    const out = { dead: [], outrun: [], price: [], spike: [], notes: [] };
    if (!lines.length) out.notes.push('No purchase-order lines for products: dead-stock-still-bought and price checks were not run.');
    for (const x of fg || []) {
      const h = (x.h || []).filter(fin), pl = by[x.id] || [];
      // IN-DEAD-BOUGHT
      if (h.length >= 7 && h.slice(-6).every(v => v === 0) && h.slice(0, -6).some(v => v > 0) && fin(x.av) && x.av > 0) {
        const recent = pl.filter(l => fin(l.od) && l.od >= t0 - 182 * DAY && l.od <= t0 && fin(l.q) && l.q > 0);
        if (recent.length) { const priced = recent.every(l => fin(l.cost) || fin(x.cost));
          out.dead.push({ id: x.id, name: x.name || null, onHand: x.av, orders: recent.length, orderedQty: recent.reduce((a, l) => a + l.q, 0),
            valueGBP: priced ? Math.round(recent.reduce((a, l) => a + l.q * (fin(l.cost) ? l.cost : x.cost), 0)) : null, lastOrder: new Date(Math.max(...recent.map(l => l.od))).toISOString().slice(0, 10),
            why: `Sold before, but no sales in any of the last 6 months; ${x.av} still in stock; ${recent.length} order(s) placed in the last 6 months.` });
          const it = out.dead[out.dead.length - 1], seas = h.length >= 18 && h.slice(-18, -12).every(v => v === 0) && h.slice(-12, -6).some(v => v > 0);
          it.possiblySeasonal = seas; it.confidence = seas ? 'Low' : h.length >= 12 && recent.length >= 2 ? 'High' : 'Medium';
          if (seas) it.why += ' The same 6 months a year earlier were also without sales, followed by sales: this may be stock bought ahead of a season.'; }
      }
      // IN-OUTRUN
      if (h.length >= 6 && fin(x.m) && x.m > 0 && fin(x.lt) && x.lt > 0 && fin(x.av) && x.av >= 0) {
        const l3 = h.slice(-3), r = (l3[0] + l3[1] + l3[2]) / 3;
        if (l3.every(v => v > x.m) && r >= 1.3 * x.m) { const daysRecent = x.av / (r / 30.4), daysAvg = x.av / (x.m / 30.4), need = x.lt + 30;
          if (daysRecent < need && daysAvg >= need) { out.outrun.push({ id: x.id, name: x.name || null, monthlyAverage: Math.round(x.m * 10) / 10, recentMonthly: Math.round(r * 10) / 10,
            upPct: Math.round((r / x.m - 1) * 100), daysAtRecent: Math.round(daysRecent), daysAtAverage: Math.round(daysAvg), leadTimeDays: Math.round(x.lt),
            why: `Each of the last 3 months sold above the ${Math.round(x.m * 10) / 10}/month average; at the recent rate stock lasts ${Math.round(daysRecent)} days, less than the ${Math.round(x.lt)}-day lead time plus a month, though the average says ${Math.round(daysAvg)}.` });
          const it = out.outrun[out.outrun.length - 1], seas = h.length >= 15 && h.slice(-15, -12).every(v => v > x.m);
          // incoming stock (28 Dec 2026): open order lines not yet received count towards cover; if they close the gap the item is kept
          // for the record but marked covered and Low, so it can never be mistaken for a shortfall
          const inc = pl.filter(l => !fin(l.rd) && !/receiv|closed|complete/i.test(l.st) && fin(l.q) && l.q > 0).reduce((a, l) => a + l.q - (fin(l.rq) ? l.rq : 0), 0);
          it.incoming = inc; it.coveredByIncoming = inc > 0 && (x.av + inc) / (r / 30.4) >= need;
          it.possiblySeasonal = seas; it.confidence = seas || it.coveredByIncoming ? 'Low' : h.length >= 12 ? 'High' : 'Medium';
          if (seas) it.why += ' The same 3 months a year earlier were also above average: this may be a normal seasonal peak.';
          if (inc > 0) it.why += it.coveredByIncoming ? ` ${inc} on order and not yet received would cover the recent rate.` : ` ${inc} on order is not enough to cover the recent rate.`; } }
      }
      // IN-PRICE-CHECK
      if (fin(x.cost) && x.cost > 0) { const c = pl.filter(l => fin(l.cost) && l.cost > 0 && fin(l.od) && l.od >= t0 - 365 * DAY).map(l => l.cost);
        if (c.length >= 2) { const m = median(c), ratio = m / x.cost; if (ratio >= 3 || ratio <= 1 / 3) out.price.push({ id: x.id, name: x.name || null, recordedCost: x.cost, medianOrderCost: m, ratio: Math.round(ratio * 100) / 100, lines: c.length,
          why: `${c.length} order lines in the last year cost a median £${m} each against a recorded cost of £${x.cost}: often a pack bought and a single unit recorded (or the reverse).`, confidence: c.length >= 3 ? 'Medium' : 'Low' }); } }
      // IN-SPIKE
      const nz = h.map((v, i) => [v, i]).filter(([v]) => v > 0);
      if (nz.length >= 7) { const top = nz.reduce((a, b) => (b[0] > a[0] ? b : a)), rest = nz.filter(p => p !== top).map(p => p[0]), md = median(rest);
        if (top[0] >= 10 && md > 0 && top[0] >= 5 * md) { const latest = top[1] === h.length - 1; out.spike.push({ id: x.id, name: x.name || null, month: top[1] - h.length, units: top[0], medianOther: md, times: Math.round(top[0] / md * 10) / 10, latest,
          why: `${top[0]} units in one month against a usual ${md}; the average includes it.` + (latest ? ' It is the latest month, so it may be a real change rather than a one-off: check before acting.' : ''), confidence: latest ? 'Low' : 'Medium' }); } }
    }
    out.dead.sort((a, b) => (b.valueGBP || 0) - (a.valueGBP || 0));
    return out;
  }
  G.SCIE_SHADOW = Object.freeze(Object.assign({}, G.SCIE_SHADOW || {}, { insightsShadow }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
