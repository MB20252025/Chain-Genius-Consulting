/* Exposure summary (20 Dec 2026, owner brief): the important business exposures in one place, ordered by urgency then value,
 * each linked to the findings that support it. It reads the results of the engine, the reseller analysis and the demand analysis;
 * it calculates nothing new and changes nothing.
 *   basis  'Recorded'   a value from the business's own system (outstanding order values)
 *          'Calculated' from the business's data by a fixed rule (stock above 90 days of cover at cost; purchases suggested)
 *          'Estimate'   a projection that depends on sales continuing at the rate used (sales lost to a stock-out)
 * No grand total: lost sales, stock at cost and order values are different kinds of money. Within an item no product is counted
 * twice; where two items concern the same products in different ways (a stock-out and the purchase that fixes it), the overlap is
 * stated so the reader does not add them.
 */
(function (G) {
  'use strict';
  const fin = v => typeof v === 'number' && isFinite(v), sum = (a, f) => a.reduce((q, x) => q + (fin(f(x)) ? f(x) : 0), 0);
  const RANK = { 'Act now': 0, 'Act this week': 1, Monitor: 2 };
  // within each priority, a fixed order of significance: the amounts measure different things, so they are not compared with each other
  const ORDER = ['stockout', 'critical', 'overdue', 'purchases', 'old-orders', 'dependency', 'orders-into-excess', 'falling', 'excess', 'forecast'];
  function summarise(o) {
    const ENG = (o && o.engine) || {}, A = (o && o.resale) || { findings: [], rows: [], suppliers: [] }, D = (o && o.demand) || { findings: [] }, items = [];
    const ref = {}; (A.findings || []).forEach((f, i) => { ref[f.id] = 'R' + (i + 1); }); (D.findings || []).forEach((f, i) => { ref[f.id] = 'D' + (i + 1); });
    const F = id => (A.findings || []).concat(D.findings || []).find(f => f.id === id), rows = A.rows || [], byRow = new Map(rows.map(r => [r.id, r]));
    const fg = (ENG.fg || []).filter(x => !x.disc), add = it => { it.refs = (it.findings || []).filter(id => ref[id]).map(id => ref[id]); items.push(it); };
    const prodSet = {};
    // 1. sales lost to stock-outs before any replenishment can arrive
    const gap = F('RS-STOCKOUT-GAP'); if (gap) { const ids = gap.items.map(x => x.id), v = gap.items.every(x => fin(x.salesGBP)) ? sum(gap.items, x => x.salesGBP) : null; prodSet.stockout = new Set(ids);
      add({ key: 'stockout', tier: 'Act now', title: 'Sales at risk from stock running out before replenishment', value: v, measure: 'sales at selling price', basis: 'Estimate', products: ids.length,
        detail: `${sum(gap.items, x => x.units).toLocaleString('en-GB')} units over ${sum(gap.items, x => x.days)} product-days without stock`, findings: ['RS-STOCKOUT-GAP'] }); }
    // 2. products already below safety stock and lead-time demand (the engine's critical rule), not already counted above
    const crit = fg.filter(x => x.sev === 3 && !(prodSet.stockout && prodSet.stockout.has(x.id)));
    if (crit.length) { const rescued = crit.filter(x => { const r = byRow.get(x.id); return r && r.gapDays === 0 && r.openOrders > 0; }).length;
      add({ key: 'critical', tier: 'Act now', title: 'Stock already critically low', value: crit.every(x => fin(x.short)) ? sum(crit, x => x.short) : null, measure: 'cost to restore safety stock', basis: 'Calculated', products: crit.length,
        detail: rescued ? `${rescued} of them have an open order arriving before they run out` : 'see SCIE\'s priority findings', findings: ['RS-CRITICAL-COVERED'], section: 'Priority findings' }); }
    // 3. purchases needed now (the reorder suggestions due now or this week)
    const urg = rows.filter(r => (r.tier === 'Act now' || r.tier === 'Act this week') && r.qty > 0);
    if (urg.length) { const shared = prodSet.stockout ? urg.filter(r => prodSet.stockout.has(r.id)).length : 0;
      add({ key: 'purchases', tier: 'Act now', title: 'Purchases needed now or this week', value: urg.every(r => fin(r.valueGBP)) ? sum(urg, r => r.valueGBP) : null, measure: 'purchase cost', basis: 'Calculated', products: urg.length,
        detail: 'suggested quantities; SCIE places no orders' + ((k => k ? `; check ${k === 1 ? 'one product' : k + ' products'} first: sales have fallen` : '')(urg.filter(r => r.salesFallen).length)) + (shared ? `; ${shared} of these products ${shared === 1 ? 'is' : 'are'} also in the stock-out item above (different money: purchase cost, not lost sales)` : ''), findings: ['RS-REORDER-NOW', 'RS-REORDER-WEEK'] }); }
    // 4. supplier orders past due (up to 60 days, or confirmed still coming)
    const ov = F('RS-OVERDUE'); if (ov) add({ key: 'overdue', tier: 'Act now', title: 'Supplier orders past their due date', value: ov.items.every(x => fin(x.valueGBP)) ? sum(ov.items, x => x.valueGBP) : null, measure: 'outstanding order value', basis: 'Recorded',
      products: new Set(ov.items.map(x => x.id)).size, detail: `${ov.items.length} order line${ov.items.length === 1 ? '' : 's'} to chase`, findings: ['RS-OVERDUE'] });
    // 5. old open orders that may not be coming
    const old = F('RS-OVERDUE-OLD'); if (old) { const k = rows.filter(r => r.runsOutIfOldNotComing && !(r.gapDays > 0)).length;
      add({ key: 'old-orders', tier: 'Act this week', title: 'Old open orders that may not be coming', value: old.items.every(x => fin(x.valueGBP)) ? sum(old.items, x => x.valueGBP) : null, measure: 'order value recorded in your system (not money at risk)', basis: 'Recorded',
        products: new Set(old.items.map(x => x.id)).size, detail: `${old.items.length} line${old.items.length === 1 ? '' : 's'} over 60 days late${k ? `; if they are not coming, ${k} product${k === 1 ? '' : 's'} would run out within the lead time` : ''}`, findings: ['RS-OVERDUE-OLD'] }); }
    // 6. stock beyond 90 days of cover (the engine's excess rule), and open orders adding to it
    const ex = fg.filter(x => fin(x.exVal) && x.exVal > 0), rising = new Set(((F('DM-RISING') || {}).items || []).map(i => i.id)), exUp = ex.filter(x => rising.has(x.id));
    if (ex.length) add({ key: 'excess', tier: 'Monitor', title: 'Stock beyond 90 days of cover', value: sum(ex, x => x.exVal), measure: 'stock at cost', basis: 'Calculated', products: ex.length,
      detail: 'the part of each product\'s stock above 90 days of sales at the 12-month average' + (exUp.length ? `; ${exUp.length} of these products are selling faster now, so part of this may sell sooner` : ''), findings: exUp.length ? ['DM-RISING'] : [], section: 'Priority findings' });
    const ix = F('RS-ORDER-INTO-EXCESS'); if (ix) add({ key: 'orders-into-excess', tier: 'Act this week', title: 'Open orders for products already in excess', value: ix.items.every(x => fin(x.valueGBP)) ? sum(ix.items, x => x.valueGBP) : null, measure: 'order value (an upper bound: committed spend, not a loss)', basis: 'Recorded',
      products: new Set(ix.items.map(x => x.id)).size, detail: 'spend still to come on top of the excess stock already held (see "Stock beyond 90 days of cover")', findings: ['RS-ORDER-INTO-EXCESS'] });
    // 7. stock and orders for products whose sales have fallen (not classed as excess yet, so not in item 6)
    const fl = F('DM-FALLING'); if (fl) { const val = it => { const x = fg.find(q => q.id === it.id); return x && fin(x.cost) && fin(x.av) ? (x.av + (it.onOrder || 0)) * x.cost : null; };
      add({ key: 'falling', tier: fl.tier, title: 'Stock and orders for products whose sales have fallen', value: fl.items.every(it => val(it) != null) ? sum(fl.items, val) : null, measure: 'stock and open orders at cost', basis: 'Calculated', products: fl.items.length,
        detail: 'not yet classed as excess (the 12-month average still includes stronger months), so not in the excess item', findings: ['DM-FALLING'] }); }
    // 8. sales that depend on a single, often-late supplier
    const poor = new Set((A.suppliers || []).filter(s => s.orders >= 5 && s.late3Pct != null && s.late3Pct >= 20).map(s => s.id)), dep = rows.filter(r => r.onlySupplier && poor.has(r.onlySupplier) && !(r.altApproved > 0)), depCovered = rows.filter(r => r.onlySupplier && poor.has(r.onlySupplier) && r.altApproved > 0).length;
    if (dep.length) { const top = (A.suppliers || []).filter(s => poor.has(s.id) && s.spendShare != null).sort((a, b) => b.spendShare - a.spendShare)[0];
      add({ key: 'dependency', tier: F('RS-DEPENDENCY-RISK') ? 'Act this week' : 'Monitor', title: 'Sales depending on a single, often-late supplier', value: dep.every(r => fin(r.salesYearGBP)) ? sum(dep, r => r.salesYearGBP) : null, measure: 'yearly sales that rely on these suppliers (not a loss)', basis: 'Calculated', products: dep.length,
        detail: `${new Set(dep.map(r => r.onlySupplier)).size} supplier${new Set(dep.map(r => r.onlySupplier)).size === 1 ? '' : 's'}${top ? (new Set(dep.map(r => r.onlySupplier)).size === 1 ? `, which takes ${top.spendShare}% of purchase spend` : `; the largest takes ${top.spendShare}% of purchase spend`) : ''}${depCovered ? `; ${depCovered} more product${depCovered === 1 ? '' : 's'} with a dependable alternative supplier (verified, or approved by Chain Genius) ${depCovered === 1 ? 'is' : 'are'} not counted` : ''}`, findings: ['RS-DEPENDENCY-RISK', 'RS-SUPPLIER-LATE'] }); }
    // 9. forecasts consistently off (no value: a percentage)
    const fc = F('DM-FORECAST'); if (fc) add({ key: 'forecast', tier: 'Monitor', title: fc.title, value: null, measure: null, basis: 'Calculated', products: fc.items.length, detail: fc.impact, findings: ['DM-FORECAST'] });
    // 10. how far the figures can be relied on
    const na = rows.filter(r => r.status === 'Not assessed').length, assumed = rows.filter(r => r.ltAssumed).length, n = rows.length || fg.length;
    const conf = { products: n, notAssessed: na, assumedLeadTimes: assumed, unsureOrders: (old && old.items.filter(x => x.answer === 'unsure').length) || 0 };
    items.sort((a, b) => RANK[a.tier] - RANK[b.tier] || ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
    return { items, confidence: conf };
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = v => '£' + Math.round(v).toLocaleString('en-GB');
  function reportHtml(s) {
    if (!s || !s.items.length) return '';
    const c = s.confidence, rel = [c.notAssessed && `${c.notAssessed} product${c.notAssessed === 1 ? ' is' : 's are'} not assessed (missing data)`, c.assumedLeadTimes && `${c.assumedLeadTimes} use an assumed lead time`, c.unsureOrders && `${c.unsureOrders} old order line${c.unsureOrders === 1 ? '' : 's'} you were unsure about are counted as still coming`].filter(Boolean);
    return `<section class="scie-report-sec scie-exposure"><h2 class="scie-report-h">At a glance: where the business is exposed</h2>
      <p>The most important exposures from the analysis below, most urgent first (within each priority, losing sales comes first). Each says what its money measures, and whether it is <strong>recorded</strong> in your system, <strong>calculated</strong> from your data by a fixed rule, or an <strong>estimate</strong> that depends on sales continuing. The amounts measure different things, so they are not added together.</p>
      <div class="w"><table class="scie-table"><thead><tr><th>Priority</th><th>Exposure</th><th>Amount</th><th>Basis</th><th>Products</th><th>See</th></tr></thead><tbody>
      ${s.items.map(it => `<tr><td>${esc(it.tier)}</td><td><strong>${esc(it.title)}</strong><br><span class="scie-note">${esc(it.detail || '')}</span></td><td>${it.value != null ? `${money(it.value)}<br><span class="scie-note">${esc(it.measure)}</span>` : '–'}</td><td>${esc(it.basis)}</td><td>${it.products}</td><td>${esc([...(it.refs || []), it.section].filter(Boolean).join(', ') || '–')}</td></tr>`).join('')}
      </tbody></table></div><p class="scie-note">A product can appear in more than one row, because each row measures something different (for example, stock held beyond 90 days, and an order still to arrive). No order line or amount is counted in two rows.</p>${rel.length ? `<p class="scie-note">How far to rely on these figures: ${esc(rel.join('; '))}.</p>` : ''}</section>`;
  }
  /* The Free Health Check's short version (20 Dec 2026): the same areas, priorities and product counts, with a plain sentence on
     what each could mean for the business. Deliberately no amounts, evidence, finding references or recommendations: those are
     what the paid Diagnostic adds. The titles are fixed wording, except the forecast row, whose finding title can hold figures. */
  const MEANS = {
    stockout: ['Stock running out before the next delivery', 'Customers may not be able to buy these products until stock arrives: lost sales and disappointed customers.'],
    critical: ['Stock already critically low', 'Stock is at or below the level needed to cover the supplier\'s lead time, so a normal delay could leave shelves empty.'],
    overdue: ['Supplier orders past their due date', 'Stock the business is counting on has not arrived, so plans and promises built on it may be wrong.'],
    purchases: ['Purchases needed now or this week', 'These products need ordering soon to avoid running short.'],
    'old-orders': ['Old open orders that may not be coming', 'Orders long past their due date may never arrive, so the stock position may look healthier than it is.'],
    dependency: ['Sales depending on a single, often-late supplier', 'If that supplier is late again there is no recorded alternative, so these sales are exposed to its delays.'],
    'orders-into-excess': ['Open orders for products already in excess', 'More stock is on its way for products that already have too much: cash and space tied up for longer.'],
    falling: ['Stock and orders for products whose sales have fallen', 'Stock and orders are still set for earlier, higher sales, so stock may build up.'],
    excess: ['Stock beyond 90 days of cover', 'More stock than about three months of sales: cash and space tied up, with a risk of products ageing.'],
    forecast: ['Forecasts that differ from actual sales', 'Ordering based on these forecasts may buy too much or too little.']
  };
  function freeHtml(s) {
    if (!s || !s.items.length) return '';
    const rows = s.items.map(it => ({ tier: it.tier, products: it.products, m: MEANS[it.key] || [String(it.title || '').replace(/[£$€]\s?[\d,.]+[kKmM]?|\d[\d,.]*\s?%/g, '').trim(), ''] }));
    const act = s.items.filter(i => i.tier === 'Act now').length;
    return `<section class="scie-printonly scie-hc-exposure"><h2>Where the business is exposed</h2>
      <p>SCIE found ${s.items.length} area${s.items.length === 1 ? '' : 's'} of exposure in your data${act ? `, ${act} needing action now` : ''}. Most urgent first:</p>
      <div class="w"><table class="scie-table"><thead><tr><th>Priority</th><th>Area</th><th>Products</th><th>What it could mean</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(r.tier)}</td><td><strong>${esc(r.m[0])}</strong></td><td>${r.products}</td><td>${esc(r.m[1])}</td></tr>`).join('')}
      </tbody></table></div><p class="scie-note">A product can appear in more than one area. The SCIE Diagnostic gives the value of each exposure (recorded, calculated or estimated), the products and orders behind it, and what to do about it.</p></section>`;
  }
  G.CGExposure = Object.freeze({ summarise, reportHtml, freeHtml });
})(typeof window !== 'undefined' ? window : globalThis);
