/* SHADOW ONLY (28 Dec 2026): supplier behaviour detection for the Supplier Behaviour Knowledge Library
 * (knowledge/supplier-behaviours.json). NOT loaded by index.html or any screen; it changes nothing and never reaches a customer
 * report. It reads purchase-order lines (Supplier_ID / Supplier / Supplier_Name, SKU or Material_ID, Order_Date, Promised_Date,
 * Received_Date, Ordered_Qty, Received_Qty, Unit_Cost_GBP, PO_Status) and, optionally, the product codes currently at critical
 * risk, so a supplier behaviour can be connected to the stock it affects.
 *
 * Only behaviours no existing finding covers are detected here (late deliveries RS-SUPPLIER-LATE, short deliveries
 * RS-SUPPLIER-SHORT, gradual lead-time rise RS-LEADTIME-RISING, variable lead times RS-LEADTIME-VARIABLE, dependency
 * RS-DEPENDENCY-RISK and stockout gaps RS-STOCKOUT-GAP already exist). Each behaviour compares a supplier with its OWN earlier
 * record (first half against second half of its received lines, in order-date order): no industry benchmark is assumed.
 *
 *  SB-ONTIME-DROP     on-time share fell from 80%+ to 50% or less (8+ received lines with promised dates)
 *  SB-RECOVERY        on-time share rose from 60% or less to 80%+ (8+ lines): improving, informational
 *  SB-SHORT-RISING    share of lines received short rose by 20+ points to 25%+ (8+ received lines)
 *  SB-EARLY           30%+ of lines arrived 7+ days before the promised date (6+ lines): stock and cash earlier than planned
 *  SB-PRICE-RISE      for one product from one supplier, the median of the last 3 priced lines is 10%+ above the median of the
 *                     first 3 (6+ priced lines over 120+ days); "sudden" when one step between consecutive lines is 20%+ and
 *                     the price stays up, else "gradual". Medians of 3 ignore a one-off price.
 *  SB-PRICE-FALL      the same, 10%+ lower: informational
 *  SB-PRODUCT-LATE    one product late on 50%+ of 4+ lines, and on at least 3 of them (28 Dec 2026: two small slips are a one-off), while
 *                     the supplier's other lines are late 20% or less (6+ others)
 *  SB-ORDERING-CHANGED (a safeguard, attached to SB-ONTIME-DROP): order-to-receipt days and order size both rose sharply
 *                     (median lead time 1.3x and median quantity 2x): the change may come from the business's own ordering.
 * Suppliers with fewer lines than a rule needs are listed as insufficient evidence, never judged.
 * Confidence: High with 16+ lines for that rule, otherwise Medium; Low when the ordering-change safeguard applies. */
(function (G) {
  const DAY = 864e5, fin = v => typeof v === 'number' && isFinite(v), VOID = /cancel|void|reject/i;
  const toTime = v => v == null || v === '' ? null : v instanceof Date ? v.getTime() : typeof v === 'number' ? (v > 1e11 ? v : Math.round((v - 25569) * DAY)) : (t => isNaN(t) ? null : t)(Date.parse(v));
  const num = v => v == null || v === '' ? null : +v;
  const med = a => { const s = a.filter(fin).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const share = (a, f) => a.length ? a.filter(f).length / a.length : null, pct = v => Math.round(v * 100);

  function supplierBehaviourShadow(poRows, opts) {
    opts = opts || {}; const risk = new Set((opts.atRisk || []).map(String));
    const L = (poRows || []).map(r => ({ sup: String(r.Supplier_ID != null && r.Supplier_ID !== '' ? r.Supplier_ID : r.Supplier != null ? r.Supplier : r.Supplier_Name != null ? r.Supplier_Name : '').trim(),
      name: r.Supplier_Name != null ? String(r.Supplier_Name) : null, sku: String(r.SKU != null ? r.SKU : r.Material_ID != null ? r.Material_ID : '').trim(),
      od: toTime(r.Order_Date), pd: toTime(r.Promised_Date), rd: toTime(r.Received_Date), q: num(r.Ordered_Qty), rq: num(r.Received_Qty), cost: num(r.Unit_Cost_GBP), st: r.PO_Status == null ? '' : String(r.PO_Status) }))
      .filter(l => l.sup && !VOID.test(l.st));
    const bySup = {}; L.forEach(l => (bySup[l.sup] = bySup[l.sup] || []).push(l));
    const out = { behaviours: [], insufficient: [] }, add = (b, lines) => { const prods = [...new Set(lines.map(l => l.sku).filter(Boolean))]; b.productsAtRisk = prods.filter(p => risk.has(p)); out.behaviours.push(b); };
    for (const [sup, ls] of Object.entries(bySup)) {
      const name = (ls.find(l => l.name) || {}).name || null;
      const rec = ls.filter(l => fin(l.rd) && fin(l.od)).sort((a, b) => a.od - b.od), withP = rec.filter(l => fin(l.pd));
      const late = l => l.rd > l.pd + DAY / 2, short = l => fin(l.q) && fin(l.rq) && l.rq < l.q;
      if (withP.length < 8) out.insufficient.push({ supplier: sup, name, receivedLines: withP.length });
      if (withP.length >= 8) {
        const h = Math.floor(withP.length / 2), a = withP.slice(0, h), b = withP.slice(h), oa = 1 - share(a, late), ob = 1 - share(b, late), conf = withP.length >= 16 ? 'High' : 'Medium';
        if (oa >= 0.8 && ob <= 0.5) {
          const lt = x => med(x.map(l => (l.rd - l.od) / DAY)), qty = x => med(x.map(l => l.q)), byOrdering = lt(b) >= 1.3 * lt(a) && qty(a) > 0 && qty(b) >= 2 * qty(a);
          add({ code: 'SB-ONTIME-DROP', supplier: sup, name, earlierOnTimePct: pct(oa), recentOnTimePct: pct(ob), lines: withP.length, orderingChanged: byOrdering, confidence: byOrdering ? 'Low' : conf,
            why: `On time on ${pct(oa)}% of its earlier ${a.length} deliveries but ${pct(ob)}% of the latest ${b.length}.` + (byOrdering ? ' Orders also became more than twice as large over the same period, so the change may come from the size of orders rather than the supplier.' : '') }, withP);
        }
        if (oa <= 0.6 && ob >= 0.8) add({ code: 'SB-RECOVERY', supplier: sup, name, earlierOnTimePct: pct(oa), recentOnTimePct: pct(ob), lines: withP.length, confidence: conf, why: `Improving: on time on ${pct(ob)}% of the latest ${b.length} deliveries, against ${pct(oa)}% earlier.` }, withP);
        const sa = share(a, short), sb = share(b, short);
        if (sb - sa >= 0.2 && sb >= 0.25) add({ code: 'SB-SHORT-RISING', supplier: sup, name, earlierShortPct: pct(sa), recentShortPct: pct(sb), lines: withP.length, confidence: conf, why: `${pct(sb)}% of the latest ${b.length} deliveries arrived short, against ${pct(sa)}% earlier.` }, withP);
        // product-specific lateness
        const bySku = {}; withP.forEach(l => (bySku[l.sku] = bySku[l.sku] || []).push(l));
        for (const [sku, pl] of Object.entries(bySku)) { const others = withP.filter(l => l.sku !== sku);
          if (pl.length >= 4 && others.length >= 6 && pl.filter(late).length >= 3 && share(pl, late) >= 0.5 && share(others, late) <= 0.2)
            add({ code: 'SB-PRODUCT-LATE', supplier: sup, name, product: sku, productLatePct: pct(share(pl, late)), otherLatePct: pct(share(others, late)), lines: pl.length, confidence: pl.length >= 8 ? 'High' : 'Medium',
              why: `${sku} arrived late on ${pct(share(pl, late))}% of ${pl.length} deliveries, while this supplier's other products were late on ${pct(share(others, late))}%: a problem with this product rather than the supplier generally.` }, pl); }
      }
      if (withP.length >= 6) { const e = share(withP, l => l.rd <= l.pd - 7 * DAY);
        if (e >= 0.3) add({ code: 'SB-EARLY', supplier: sup, name, earlyPct: pct(e), lines: withP.length, confidence: withP.length >= 16 ? 'High' : 'Medium', why: `${pct(e)}% of ${withP.length} deliveries arrived a week or more before the promised date: stock (and payment) earlier than planned, which ties up cash and space.` }, withP); }
      // price behaviour per product
      const pr = {}; ls.filter(l => fin(l.cost) && l.cost > 0 && fin(l.od)).forEach(l => (pr[l.sku] = pr[l.sku] || []).push(l));
      for (const [sku, pl] of Object.entries(pr)) { pl.sort((x, y) => x.od - y.od);
        if (pl.length < 6 || pl[pl.length - 1].od - pl[0].od < 120 * DAY) continue;
        const m0 = med(pl.slice(0, 3).map(l => l.cost)), m1 = med(pl.slice(-3).map(l => l.cost)), ch = m1 / m0 - 1;
        if (Math.abs(ch) < 0.1) continue;
        let step = null; for (let i = 1; i < pl.length; i++) if (pl[i].cost / pl[i - 1].cost - 1 >= 0.2 && pl.slice(i).every(l => l.cost >= pl[i].cost * 0.95)) { step = i; break; }
        add({ code: ch > 0 ? 'SB-PRICE-RISE' : 'SB-PRICE-FALL', supplier: sup, name, product: sku, from: m0, to: m1, changePct: pct(ch), pattern: ch > 0 ? (step != null ? 'sudden' : 'gradual') : null, lines: pl.length, confidence: pl.length >= 10 ? 'High' : 'Medium',
          why: `${sku}: typical unit cost moved from £${m0} (first 3 orders) to £${m1} (latest 3), ${ch > 0 ? '+' : ''}${pct(ch)}%` + (ch > 0 ? (step != null ? ', in one step that has held.' : ', gradually.') : '.') }, pl); }
    }
    // price rise -> margin (28 Dec 2026): only where the product has a recorded selling price (opts.products: id, price, d = daily demand);
    // once per product; the extra cost is at current sales if the new price holds, not a forecast; never estimated without a price
    const fgBy = new Map((opts.products || []).map(x => [String(x.id), x])), seenP = new Set();
    out.behaviours.filter(b => b.code === 'SB-PRICE-RISE' && b.product).forEach(b => { const x = fgBy.get(String(b.product));
      if (seenP.has(b.product) || !x || !(fin(x.price) && x.price > 0) || !(fin(x.d) && x.d >= 0)) { b.margin = null; return; } seenP.add(b.product);
      const m0 = (x.price - b.from) / x.price, m1 = (x.price - b.to) / x.price;
      b.margin = { sellingPrice: x.price, beforePct: Math.round(m0 * 100), afterPct: Math.round(m1 * 100), extraCostPerYearGBP: Math.round((b.to - b.from) * x.d * 365) };
      b.why += ` At the selling price of £${x.price}, the margin moves from ${b.margin.beforePct}% to ${b.margin.afterPct}%; about £${b.margin.extraCostPerYearGBP.toLocaleString('en-GB')} more a year at current sales if the new price holds.`; });
    return out;
  }
  G.SCIE_SHADOW = Object.freeze(Object.assign({}, G.SCIE_SHADOW || {}, { supplierBehaviourShadow }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
