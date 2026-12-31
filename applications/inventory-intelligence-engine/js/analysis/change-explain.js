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
  function snapshot(R, A, facts) {
    if (!R || !Array.isArray(R.fg)) return null;
    const months = (R.months || []).map(monthKey).slice(-MONTHS), rows = new Map(((A && A.rows) || []).map(r => [r.id, r]));
    const named = new Set(((facts && facts.findings) || []).flatMap(f => f.products || []));
    const fg = R.fg.filter(x => !x.disc), score = x => Math.max(num(x.val) || 0, num(x.exVal) || 0, (num(x.d) || 0) * 30.4 * (num(x.price) || num(x.cost) || 0));
    const pick = fg.filter(x => named.has(String(x.id))).concat(fg.filter(x => !named.has(String(x.id))).sort((a, b) => score(b) - score(a))).slice(0, MAX_ITEMS);
    const items = pick.map(x => { const r = rows.get(x.id) || {}, h = (x.h || []).slice(-months.length);
      return [String(x.id), String(x.name || '').slice(0, 60), rnd(num(x.oh)), rnd(num(r.onOrder) ?? num(x.ooI)), rnd(num(x.cost), 2), rnd(num(x.val)), rnd(num(x.exVal)), fin(x.sev) ? x.sev : null,
        r.onlySupplier || r.supplier || null, rnd(num(x.m), 1), h.map(v => rnd(num(v), 1))]; });
    const suppliers = ((A && A.suppliers) || []).filter(s => s.orders > 0).slice(0, 40).map(s => [s.id, String(s.name || s.id).slice(0, 60), num(s.onTimePct), s.orders, num(s.medianLeadDays)]);
    return { v: VERSION, snap: R.snap instanceof Date && +R.snap > 0 ? R.snap.toISOString().slice(0, 10) : null, months, products: fg.length, kept: items.length,
      valued: (R.cov && num(R.cov.valued)) ?? null, items, suppliers, dataIssues: (R.dq || []).filter(d => d.sev === 'High').length };
  }
  const unpack = a => ({ id: a[0], name: a[1], oh: a[2], oo: a[3], cost: a[4], val: a[5], ex: a[6], sev: a[7], sup: a[8], usual: a[9], h: a[10] || [] });
  const gbp = v => '£' + Math.round(Math.abs(v)).toLocaleString('en-GB'), sign = v => (v < 0 ? 'down ' : 'up ') + gbp(v), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  function explain(prev, cur, findingRows) {
    if (!prev || !cur || prev.v !== VERSION || cur.v !== VERSION) return null;
    const P = new Map(prev.items.map(a => [a[0], unpack(a)])), C = new Map(cur.items.map(a => [a[0], unpack(a)])), both = [...C.keys()].filter(id => P.has(id));
    // units sold between the two reports: the months in the newer report after the older report's month (never guessed when absent)
    const pm = String(prev.snap || '').slice(0, 7), after = cur.months.map((m, i) => (m > pm ? i : -1)).filter(i => i >= 0);
    const soldOf = c => (after.length && after.every(i => fin(c.h[i])) ? after.reduce((q, i) => q + c.h[i], 0) : null);
    const per = both.map(id => { const p = P.get(id), c = C.get(id), sold = soldOf(c), dOh = fin(c.oh) && fin(p.oh) ? c.oh - p.oh : null, received = sold != null && dOh != null ? dOh + sold : null;
      const ooFell = fin(p.oo) && fin(c.oo) ? p.oo - c.oo : null, cost = fin(p.cost) ? p.cost : c.cost;
      return { id, p, c, sold, dOh, received, ooFell, cost, costChanged: fin(p.cost) && fin(c.cost) && Math.abs(c.cost - p.cost) > Math.max(0.01, p.cost * 0.02) }; });
    const sum = (a, f) => a.reduce((q, x) => q + (fin(f(x)) ? f(x) : 0), 0), comparable = after.length > 0;
    const figures = [], findings = [], suppliers = [], data = [];
    // 1. stock value: stock sold, deliveries received, cost changes, and what the records cannot explain
    { const dv = sum(per, x => fin(x.c.val) && fin(x.p.val) ? x.c.val - x.p.val : null);
      if (comparable && per.length) {
        const sales = -sum(per, x => x.sold != null && fin(x.cost) ? x.sold * x.cost : null);
        const recv = per.filter(x => x.received != null && x.received > 0.5 && fin(x.cost)), recvOrdered = recv.filter(x => x.ooFell != null && x.ooFell > 0), recvUnrec = recv.filter(x => !(x.ooFell != null && x.ooFell > 0));
        const deliveries = sum(recvOrdered, x => Math.min(x.received, x.ooFell) * x.cost), unrecorded = sum(recv, x => x.received * x.cost) - deliveries;
        const valuation = sum(per.filter(x => x.costChanged && fin(x.c.oh)), x => x.c.oh * (x.c.cost - x.p.cost)), other = dv - sales - deliveries - unrecorded - valuation;
        const drivers = [];
        const usual = sum(per.filter(x => x.sold != null), x => fin(x.c.usual) && fin(x.cost) ? x.c.usual * after.length * x.cost : null), vs = usual > 0 ? -sales / usual - 1 : null;
        if (Math.abs(sales) >= 1) drivers.push({ cause: 'demand', value: rnd(sales), text: `stock sold: ${gbp(sales)} at cost${vs != null && Math.abs(vs) >= 0.1 ? `, ${Math.round(Math.abs(vs) * 100)}% ${vs > 0 ? 'more' : 'less'} than in a usual month` : ''}` });
        if (Math.abs(deliveries) >= 1) drivers.push({ cause: 'on-order', text: `deliveries received against your open orders: ${gbp(deliveries)} at cost (${plural(recvOrdered.length, 'product')})`, value: rnd(deliveries) });
        if (Math.abs(unrecorded) >= Math.max(50, Math.abs(dv) * 0.05)) drivers.push({ cause: 'data', text: `stock that rose with no open order recorded for it: ${gbp(unrecorded)} at cost (${plural(recvUnrec.length, 'product')}; check those stock counts or the orders file)`, value: rnd(unrecorded) });
        if (Math.abs(valuation) >= Math.max(50, Math.abs(dv) * 0.05)) drivers.push({ cause: 'data', text: `changed unit costs: ${sign(valuation)}`, value: rnd(valuation) });
        if (Math.abs(other) >= Math.max(50, Math.abs(dv) * 0.05)) drivers.push({ cause: 'other', text: `other changes in the data that the two reports cannot explain: ${sign(other)}`, value: rnd(other) });
        figures.push({ key: 'stockValue', label: 'Stock value (the products in both reports)', change: rnd(dv), drivers: drivers.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)) });
      }
    }
    // 2. stock above 90 days: the products that moved most, and why
    { const mv = per.filter(x => fin(x.c.ex) && fin(x.p.ex) && Math.abs(x.c.ex - x.p.ex) >= 25).sort((a, b) => Math.abs(b.c.ex - b.p.ex) - Math.abs(a.c.ex - a.p.ex));
      if (mv.length) { const why = x => { const d = x.c.ex - x.p.ex;
          if (d > 0 && x.received != null && x.received > 0.5) return { cause: x.ooFell > 0 ? 'on-order' : 'data', text: `${x.c.name}: up ${gbp(d)}, ${x.ooFell > 0 ? 'a delivery arrived' : 'stock rose with no order recorded'}` };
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
        else if (x.received != null && x.received > 0.5) reasons.push({ cause: 'on-order', text: `${x.c.name}: a delivery arrived, but ${x.sold != null ? `${rnd(x.sold)} were sold and ` : ''}stock is ${x.c.oh}${fin(x.c.oo) && x.c.oo > 0 ? ` with ${x.c.oo} on order` : ' with nothing on order'}` });
        else if (fin(x.p.oo) && x.p.oo === 0 && fin(x.c.oo) && x.c.oo === 0) reasons.push({ cause: 'on-order', text: `${x.c.name}: no order has been placed since the last report, and stock fell to ${x.c.oh}` });
        else if (x.dOh != null && x.dOh < 0) reasons.push({ cause: 'stock', text: `${x.c.name}: stock fell from ${x.p.oh} to ${x.c.oh}` });
        else reasons.push({ cause: 'other', text: `${x.c.name}: newly listed; the records do not show a single cause` }); }
      for (const id of left.slice(0, 4)) { const x = per.find(q => q.id === id); if (!x) continue;
        if (x.received != null && x.received > 0.5 && x.ooFell > 0) reasons.push({ cause: 'on-order', text: `${x.c.name}: no longer listed: a delivery arrived (stock from ${x.p.oh} to ${x.c.oh})` });
        else if (x.ooFell != null && x.ooFell < 0) reasons.push({ cause: 'on-order', text: `${x.c.name}: no longer listed: an order was placed (${x.c.oo} now on order)` });
        else if (x.sold != null && fin(x.c.usual) && x.sold / Math.max(1, after.length) <= 0.7 * x.c.usual) reasons.push({ cause: 'demand', text: `${x.c.name}: no longer listed: it sold less than usual` });
        else reasons.push({ cause: 'other', text: `${x.c.name}: no longer listed; the records do not show why (the data sent may have changed)` }); }
      // still listed (an urgent finding in both reports): only where the records show something happened to it in between
      const stayed = r.change === 'continuing' ? (r.products || []).filter(id => !joined.includes(id) && P.has(id) && C.has(id)) : [];
      for (const id of stayed.slice(0, 3)) { const x = per.find(q => q.id === id); if (!x) continue;
        if (x.received != null && x.received > 0.5) reasons.push({ cause: 'on-order', text: `${x.c.name}: still listed: a delivery arrived, but ${x.sold != null ? `${rnd(x.sold)} were sold and ` : ''}stock is ${x.c.oh}${fin(x.c.oo) && x.c.oo > 0 ? ` with ${x.c.oo} on order` : ' with nothing on order'}` });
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
