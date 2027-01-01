/* SCIE Monitor change explainer (owner brief 31 Dec 2026). Says WHY the important figures and findings moved between two Monitor
 * reports, not only that they moved. Rule-based, and it never runs the engine again: each report keeps a small snapshot of figures SCIE
 * already calculated (snapshot()), and the next report compares the two (explain()).
 *
 * Causes it can name, each only where both snapshots hold the figures it rests on:
 *   demand     units sold between the two reports, against the product's usual month
 *   stock      deliveries received (stock up, open orders down) and stock sold
 *   supply     a supplier's on-time record changing; an expected delivery that has not arrived (still on order, stock fell)
 *   on-order   new orders placed, orders received
 *   data       a different number of products or valued items, stock that rose with no order recorded, a changed unit cost
 * A change it cannot attribute from the records is reported as "other changes in the data", never given a guessed cause.
 * Restricted: no calculated safety stock or reorder point is read or kept (the snapshot holds stock, orders, sales, cost and the
 * engine's risk level only). Owner-only supplier history is not used: only the on-time share the customer's own results show.
 */
(function (G) {
  'use strict';
  const fin = v => typeof v === 'number' && isFinite(v), num = v => (fin(v) ? v : null), rnd = (v, d = 0) => (fin(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
  const MAX_ITEMS = 120, MONTHS = 6, VERSION = 1;
  const monthKey = d => { const t = d instanceof Date ? d : new Date(d); return isNaN(t) ? null : t.toISOString().slice(0, 7); };

  /* what each report keeps for the next comparison: [id, name, onHand, onOrder, cost, value, excessValue, risk level, supplier,
     usual monthly sales, sales in each of the last MONTHS months]; plus supplier on-time shares and a few data facts */
  function snapshot(RES, A, facts) {
    if (!RES || !Array.isArray(RES.fg)) return null;
    const months = (RES.months || []).map(monthKey).slice(-MONTHS), rows = new Map(((A && A.rows) || []).map(r => [r.id, r]));
    const named = new Set(((facts && facts.findings) || []).flatMap(f => f.products || []));
    const fg = RES.fg.filter(x => !x.disc), score = x => Math.max(num(x.val) || 0, num(x.exVal) || 0, (num(x.d) || 0) * 30.4 * (num(x.price) || num(x.cost) || 0));
    const pick = fg.filter(x => named.has(String(x.id))).concat(fg.filter(x => !named.has(String(x.id))).sort((a, b) => score(b) - score(a))).slice(0, MAX_ITEMS);
    // units received to date on the customer's purchase orders (1 Jan 2027), so the next report can use recorded deliveries rather than work
    // them out from stock: facts.lines are CGResale.lines() of the purchase-order file
    const snapT = RES.snap instanceof Date ? +RES.snap : null, lines = snapT != null && Array.isArray(facts && facts.lines) ? facts.lines : null, rc = new Map(); let poFrom = null;
    if (lines) for (const l of lines) { const t = [l.od, l.rec].filter(fin); if (t.length) poFrom = Math.min(poFrom == null ? Infinity : poFrom, ...t);
      if (fin(l.rec) && l.rec <= snapT && !/cancel|void|reject/i.test(l.status || '')) rc.set(l.sku, (rc.get(l.sku) || 0) + (fin(l.rq) ? l.rq : fin(l.q) ? l.q : 0)); }
    const items = pick.map(x => { const r = rows.get(x.id) || {}, h = (x.h || []).slice(-months.length);
      return [String(x.id), String(x.name || '').slice(0, 60), rnd(num(x.oh)), rnd(num(r.onOrder) ?? num(x.ooI)), rnd(num(x.cost), 2), rnd(num(x.val)), rnd(num(x.exVal)), fin(x.sev) ? x.sev : null,
        r.onlySupplier || r.supplier || null, rnd(num(x.m), 1), h.map(v => rnd(num(v), 1)), lines ? rnd(rc.get(String(x.id)) || 0, 1) : null]; });
    const suppliers = ((A && A.suppliers) || []).filter(s => s.orders > 0).slice(0, 40).map(s => [s.id, String(s.name || s.id).slice(0, 60), num(s.onTimePct), s.orders, num(s.medianLeadDays)]);
    return { v: VERSION, snap: RES.snap instanceof Date && +RES.snap > 0 ? RES.snap.toISOString().slice(0, 10) : null, months, products: fg.length, kept: items.length,
      valued: (RES.cov && num(RES.cov.valued)) ?? null, poFrom: poFrom != null && isFinite(poFrom) ? new Date(poFrom).toISOString().slice(0, 10) : null, items, suppliers, dataIssues: (RES.dq || []).filter(d => d.sev === 'High').length };
  }
  const unpack = a => ({ id: a[0], name: a[1], oh: a[2], oo: a[3], cost: a[4], val: a[5], ex: a[6], sev: a[7], sup: a[8], usual: a[9], h: a[10] || [], rc: fin(a[11]) ? a[11] : null });
  const gbp = v => '£' + Math.round(Math.abs(v)).toLocaleString('en-GB'), sign = v => (v < 0 ? 'down ' : 'up ') + gbp(v), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  function explain(prev, cur, findingRows) {
    if (!prev || !cur || prev.v !== VERSION || cur.v !== VERSION) return null;
    const P = new Map(prev.items.map(a => [a[0], unpack(a)])), C = new Map(cur.items.map(a => [a[0], unpack(a)])), both = [...C.keys()].filter(id => P.has(id));
    // units sold between the two reports: the months in the newer report after the older report's month (never guessed when absent)
    const pm = String(prev.snap || '').slice(0, 7), after = cur.months.map((m, i) => (m > pm ? i : -1)).filter(i => i >= 0);
    const soldOf = c => (after.length && after.every(i => fin(c.h[i])) ? after.reduce((q, i) => q + c.h[i], 0) : null);
    const recorded = !!(prev.snap && cur.poFrom && cur.poFrom <= prev.snap);
    const per = both.map(id => { const p = P.get(id), c = C.get(id), sold = soldOf(c), dOh = fin(c.oh) && fin(p.oh) ? c.oh - p.oh : null, inferred = sold != null && dOh != null ? dOh + sold : null;
      const rec = recorded && fin(c.rc) && fin(p.rc) && c.rc >= p.rc ? c.rc - p.rc : null, received = rec != null ? rec : inferred, countGap = rec != null && inferred != null ? inferred - rec : null;
      const ooFell = fin(p.oo) && fin(c.oo) ? p.oo - c.oo : null, due = fin(p.oo) && p.oo > 0 ? p.oo : 0, cost = fin(p.cost) ? p.cost : c.cost;
      return { id, p, c, sold, dOh, received, rec, countGap, ooFell, due, cost, costChanged: fin(p.cost) && fin(c.cost) && Math.abs(c.cost - p.cost) > Math.max(0.01, p.cost * 0.02) }; });
    const sum = (a, f) => a.reduce((q, x) => q + (fin(f(x)) ? f(x) : 0), 0), comparable = after.length > 0;
    // a delivery: recorded on the purchase orders when the two reports hold receipts, otherwise stock that rose while an order was open
    const delivered = x => (x.rec != null ? x.rec > 0.5 : x.received != null && x.received > 0.5 && x.due > 0);
    const figures = [], findings = [], suppliers = [], data = [];
    // 1. stock value: stock sold, deliveries received, cost changes, and what the records cannot explain
    { const dv = sum(per, x => fin(x.c.val) && fin(x.p.val) ? x.c.val - x.p.val : null);
      if (comparable && per.length) {
        let sales = -sum(per, x => x.sold != null && fin(x.cost) ? x.sold * x.cost : null);
        const useRec = per.some(x => x.rec != null), recv = per.filter(x => x.received != null && x.received > 0.5 && fin(x.cost));
        const recvOrdered = useRec ? recv.filter(x => x.rec != null) : recv.filter(x => x.due > 0), recvUnrec = useRec ? [] : recv.filter(x => x.received > x.due + 0.5);
        let deliveries = useRec ? sum(recvOrdered, x => x.rec * x.cost) : sum(recvOrdered, x => Math.min(x.received, x.due) * x.cost), unrecorded = useRec ? 0 : sum(recv, x => x.received * x.cost) - deliveries;
        const gaps = per.filter(x => x.countGap != null && Math.abs(x.countGap) >= 0.5 && fin(x.cost));
        let counted = sum(gaps, x => x.countGap * x.cost);
        let valuation = sum(per.filter(x => x.costChanged && fin(x.c.oh)), x => x.c.oh * (x.c.cost - x.p.cost));
        const drivers = [], r1 = v => Math.round(v), sales0 = sales, deliveries0 = deliveries, counted0 = counted, valuation0 = valuation, unrecorded0 = unrecorded;
        { const q = [sales0, deliveries0, counted0, valuation0, unrecorded0].map(r1); [sales, deliveries, counted, valuation, unrecorded] = q; }
        const usual = sum(per.filter(x => x.sold != null), x => fin(x.c.usual) && fin(x.cost) ? x.c.usual * after.length * x.cost : null), vs = usual > 0 ? -sales / usual - 1 : null;
        if (Math.abs(sales) >= 1) drivers.push({ cause: 'demand', value: rnd(sales), text: `stock sold: ${gbp(sales)} at cost${vs != null && Math.abs(vs) >= 0.1 ? `, ${Math.round(Math.abs(vs) * 100)}% ${vs > 0 ? 'more' : 'less'} than in a usual month` : ''}` });
        if (Math.abs(deliveries) >= 1) drivers.push({ cause: 'on-order', value: rnd(deliveries), text: useRec ? `deliveries recorded on your purchase orders: ${gbp(deliveries)} at cost (${plural(recvOrdered.filter(x => x.rec > 0).length, 'product')})`
          : `deliveries against orders that were open at the last report: ${gbp(deliveries)} at cost (${plural(recvOrdered.length, 'product')}; worked out from the stock and sales in the two reports)` });
        if (Math.abs(counted) >= 1) drivers.push({ cause: 'data', value: rnd(counted), text: `stock counts that differ from what was received and sold: ${sign(counted)} (${gaps.slice(0, 3).map(x => `${x.c.name} ${x.countGap > 0 ? '+' : ''}${rnd(x.countGap)}`).join(', ')}${gaps.length > 3 ? ` and ${gaps.length - 3} more` : ''}; check those counts)` });
        if (Math.abs(unrecorded) >= Math.max(50, Math.abs(dv) * 0.05)) drivers.push({ cause: 'data', text: `stock that rose with no open order recorded for it: ${gbp(unrecorded)} at cost (${plural(recvUnrec.length, 'product')}; check those stock counts or the orders file)`, value: rnd(unrecorded) });
        if (Math.abs(valuation) >= Math.max(50, Math.abs(dv) * 0.05)) drivers.push({ cause: 'data', text: `changed unit costs: ${sign(valuation)}`, value: rnd(valuation) });
        // 1 Jan 2027: whatever the named causes do not account for (small data changes included) is shown as unexplained, so the causes
        // listed always add up to the change (to the pound) and nothing is left silently out
        const rest = rnd(dv) - drivers.reduce((t, d) => t + d.value, 0);
        if (Math.abs(rest) >= 1) drivers.push({ cause: 'other', text: `other changes in the data that the two reports cannot explain: ${sign(rest)}`, value: rest });
        figures.push({ key: 'stockValue', label: 'Stock value (the products in both reports)', change: rnd(dv), drivers: drivers.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)) });
      }
    }
    // 2. stock above 90 days: the products that moved most, and why
    { const mv = per.filter(x => fin(x.c.ex) && fin(x.p.ex) && Math.abs(x.c.ex - x.p.ex) >= 25).sort((a, b) => Math.abs(b.c.ex - b.p.ex) - Math.abs(a.c.ex - a.p.ex));
      if (mv.length) { const why = x => { const d = x.c.ex - x.p.ex;
          if (d > 0 && x.received != null && x.received > 0.5) return { cause: delivered(x) ? 'on-order' : 'data', text: `${x.c.name}: up ${gbp(d)}, ${delivered(x) ? 'a delivery arrived' : 'stock rose with no order recorded'}` };
          if (d < 0 && x.sold != null && x.sold > 0 && !(x.received > 0.5)) return { cause: 'demand', text: `${x.c.name}: down ${gbp(d)}, stock sold and none received` };
          if (fin(x.c.usual) && fin(x.p.usual) && Math.abs(x.c.usual - x.p.usual) >= Math.max(1, x.p.usual * 0.1)) return { cause: 'demand', text: `${x.c.name}: ${d > 0 ? 'up' : 'down'} ${gbp(d)}, its usual monthly sales ${x.c.usual > x.p.usual ? 'rose' : 'fell'} (from ${x.p.usual} to ${x.c.usual} a month), which moves the 90-day line` };
          return { cause: 'other', text: `${x.c.name}: ${d > 0 ? 'up' : 'down'} ${gbp(d)}` }; };
        figures.push({ key: 'excess', label: 'Stock above 90 days of need', change: rnd(sum(per, x => fin(x.c.ex) && fin(x.p.ex) ? x.c.ex - x.p.ex : null)), drivers: mv.slice(0, 4).map(why), note: 'the products that moved most' }); }
    }
    // 3. findings: why each product joined or left a finding (urgent findings only: stock running out and critical stock)
    for (const r of (findingRows || []).filter(r => /CRITICAL|STOCKOUT|REORDER/.test(r.id) || r.tier === 'Act now')) {
      const add = r.change === 'new' || r.change === 'back' ? null : r.productsAdded, gone = r.change === 'gone' ? null : r.productsGone, reasons = [];
      const joined = (r.change === 'new' || r.change === 'back' ? [] : add || []).filter(id => P.has(id) && C.has(id)), left = (gone || []).filter(id => P.has(id) && C.has(id));
      for (const id of joined.slice(0, 4)) { const x = per.find(q => q.id === id); if (!x) continue;
        if (x.sold != null && fin(x.c.usual) && x.c.usual > 0 && x.sold / Math.max(1, after.length) >= 1.3 * x.c.usual) reasons.push({ cause: 'demand', text: `${x.c.name}: sold ${rnd(x.sold)} units, more than its usual ${rnd(x.c.usual * after.length)}` });
        else if (fin(x.p.oo) && x.p.oo > 0 && fin(x.c.oo) && x.c.oo >= x.p.oo && !(x.received > 0.5)) reasons.push({ cause: 'supply', text: `${x.c.name}: an order expected since the last report has not arrived (still ${x.c.oo} on order)` });
        else if (delivered(x)) reasons.push({ cause: 'on-order', text: `${x.c.name}: a delivery arrived, but ${x.sold != null ? `${rnd(x.sold)} were sold and ` : ''}stock is ${x.c.oh}${fin(x.c.oo) && x.c.oo > 0 ? ` with ${x.c.oo} on order` : ' with nothing on order'}` });
        else if (fin(x.p.oo) && x.p.oo === 0 && fin(x.c.oo) && x.c.oo === 0) reasons.push({ cause: 'on-order', text: `${x.c.name}: no order has been placed since the last report, and stock fell to ${x.c.oh}` });
        else if (x.dOh != null && x.dOh < 0) reasons.push({ cause: 'stock', text: `${x.c.name}: stock fell from ${x.p.oh} to ${x.c.oh}` });
        else reasons.push({ cause: 'other', text: `${x.c.name}: newly listed; the records do not show a single cause` }); }
      for (const id of left.slice(0, 4)) { const x = per.find(q => q.id === id); if (!x) continue;
        if (delivered(x)) reasons.push({ cause: 'on-order', text: `${x.c.name}: no longer listed: a delivery arrived (stock from ${x.p.oh} to ${x.c.oh})` });
        else if (x.ooFell != null && x.ooFell < 0) reasons.push({ cause: 'on-order', text: `${x.c.name}: no longer listed: an order was placed (${x.c.oo} now on order)` });
        else if (x.sold != null && fin(x.c.usual) && x.sold / Math.max(1, after.length) <= 0.7 * x.c.usual) reasons.push({ cause: 'demand', text: `${x.c.name}: no longer listed: it sold less than usual` });
        else reasons.push({ cause: 'other', text: `${x.c.name}: no longer listed; the records do not show why (the data sent may have changed)` }); }
      // still listed (an urgent finding in both reports): only where the records show something happened to it in between
      const stayed = r.change === 'continuing' ? (r.products || []).filter(id => !joined.includes(id) && P.has(id) && C.has(id)) : [];
      for (const id of stayed.slice(0, 3)) { const x = per.find(q => q.id === id); if (!x) continue;
        if (delivered(x)) reasons.push({ cause: 'on-order', text: `${x.c.name}: still listed: a delivery arrived, but ${x.sold != null ? `${rnd(x.sold)} were sold and ` : ''}stock is ${x.c.oh}${fin(x.c.oo) && x.c.oo > 0 ? ` with ${x.c.oo} on order` : ' with nothing on order'}` });
        else if (fin(x.p.oo) && x.p.oo > 0 && fin(x.c.oo) && x.c.oo >= x.p.oo) reasons.push({ cause: 'supply', text: `${x.c.name}: still listed: the order expected since the last report has not arrived (still ${x.c.oo} on order)` });
        else if (fin(x.p.oo) && x.p.oo === 0 && fin(x.c.oo) && x.c.oo === 0) reasons.push({ cause: 'on-order', text: `${x.c.name}: still listed: no order has been placed since the last report` }); }
      if (reasons.length) findings.push({ id: r.id, title: r.title, change: r.change, reasons });
    }
    // 4. suppliers whose on-time record moved by 10 points or more, with enough orders in both reports
    const PS = new Map((prev.suppliers || []).map(s => [s[0], s]));
    for (const s of cur.suppliers || []) { const p = PS.get(s[0]); if (!p || !fin(s[2]) || !fin(p[2]) || s[3] < 5 || p[3] < 5) continue; const d = s[2] - p[2];
      if (Math.abs(d) >= 10) suppliers.push({ cause: 'supply', text: `${s[1]}: on time on ${s[2]}% of orders, ${d > 0 ? 'up' : 'down'} from ${p[2]}%`, change: d }); }
    // 5. the data itself
    if (fin(prev.products) && fin(cur.products) && prev.products !== cur.products) data.push({ cause: 'data', text: `${plural(Math.abs(cur.products - prev.products), 'product')} ${cur.products > prev.products ? 'more' : 'fewer'} in this report's data (${prev.products} to ${cur.products}), so totals are not fully like for like` });
    if (fin(prev.valued) && fin(cur.valued) && prev.valued !== cur.valued) data.push({ cause: 'data', text: `${plural(Math.abs(cur.valued - prev.valued), 'item')} ${cur.valued > prev.valued ? 'more' : 'fewer'} with a stock value` });
    if (fin(prev.dataIssues) && fin(cur.dataIssues) && prev.dataIssues !== cur.dataIssues) data.push({ cause: 'data', text: `serious data issues ${cur.dataIssues < prev.dataIssues ? 'down' : 'up'} from ${prev.dataIssues} to ${cur.dataIssues}` });
    if (!comparable) data.push({ cause: 'data', text: 'the newer report has no sales for the months since the last report, so changes cannot be traced to sales or deliveries' });
    return { from: prev.snap, to: cur.snap, compared: per.length, figures, findings, suppliers, data,
      note: `Traced from the ${per.length} products both reports kept${cur.kept < cur.products ? ` (the ${cur.kept} largest by value and every product named in a finding)` : ''}. Amounts are at cost; nothing is estimated.` };
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CAUSE = { demand: 'Demand', stock: 'Stock', supply: 'Supply', 'on-order': 'Orders', data: 'Data', other: 'Other' };
  function html(x) {
    if (!x || !(x.figures.length || x.findings.length || x.suppliers.length || x.data.length)) return '';
    const li = d => `<li><strong>${esc(CAUSE[d.cause] || d.cause)}:</strong> ${esc(d.text)}</li>`;
    return `<div class="scie-why-changed"><h3>Why it changed</h3>
      ${x.figures.map(f => `<p><strong>${esc(f.label)}: ${Math.round(f.change || 0) === 0 ? 'no change' : `${f.change > 0 ? 'up' : 'down'} ${esc(gbp(f.change))}`}</strong>${f.note ? ` <span class="scie-note">(${esc(f.note)})</span>` : ''}</p><ul>${f.drivers.map(li).join('') || '<li>No single cause stands out in the records.</li>'}</ul>`).join('')}
      ${x.findings.map(f => `<p><strong>${esc(f.title)}</strong></p><ul>${f.reasons.map(li).join('')}</ul>`).join('')}
      ${x.suppliers.length ? `<p><strong>Suppliers</strong></p><ul>${x.suppliers.map(li).join('')}</ul>` : ''}
      ${x.data.length ? `<p><strong>Your data</strong></p><ul>${x.data.map(li).join('')}</ul>` : ''}
      <p class="scie-note">${esc(x.note)}</p></div>`;
  }
  G.CGChange = Object.freeze({ snapshot, explain, html, CAUSE, VERSION });
})(typeof window !== 'undefined' ? window : globalThis);
