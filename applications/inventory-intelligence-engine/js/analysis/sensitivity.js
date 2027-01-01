/* Decision-sensitivity checker (owner brief 31 Dec 2026). For SCIE's ordering decisions, asks one question: could a gap or an
 * uncertainty in the data change what the business should do? Only gaps that would change a meaningful decision are reported, and at
 * most five per report (the most significant). Rule-based; nothing is estimated beyond what the records show.
 *
 * The decision: does a product need ordering now (Act now / Act this week) or not yet (Monitor / Plan / Covered). Checks:
 *   lead time  the reorder decision moves day for day with the lead time (SCIE's act-by margin), so a different lead time shifts the act-by
 *              date by exactly the difference. The alternatives come from the records: the supplier's recent deliveries (4+ in 90 days)
 *              and the time its slowest 1 in 10 deliveries took (8+ deliveries). An ASSUMED lead time has no alternative: the check
 *              says at what lead time the decision would change, so it can be confirmed.
 *   demand     the reseller analysis is run again for the product with its sales rate one usual monthly swing higher and lower
 *              (its own recorded month-to-month variation).
 *   overdue    the reseller analysis is run again without the product's open orders that are past their due date (not confirmed as
 *              still coming): if they do not arrive, does the decision change?
 * The reseller analysis itself (CGResale.analyse) makes every re-assessed decision: this module never recalculates one. Products are run
 * again on their own, so the cost is small. Restricted: nothing about calculated safety stock or reorder points is read or shown.
 */
(function (G) {
  'use strict';
  const fin = v => typeof v === 'number' && isFinite(v), ORDER = s => s === 'Act now' || s === 'Act this week', MAX = 5, CANDIDATES = 40, HORIZON = 28;
  const days = n => `${Math.round(n)} day${Math.round(n) === 1 ? '' : 's'}`, gbp = v => '£' + Math.round(v).toLocaleString('en-GB');
  const decision = s => (ORDER(s) ? 'order now' : 'not order yet');
  // 1 Jan 2027: a lead-time alternative counts only when it differs materially (3+ days and 20%+): a day either way is noise, not a decision
  const material = (alt, used) => Math.abs(alt - used) >= Math.max(3, 0.2 * used);
  // the act-by margin and the status it gives: the reseller analysis's own boundaries (0, 7 and 14 days before the act-by date)
  const statusAt = (ob, coveredOrPlan) => (ob <= 0 ? 'Act now' : ob <= 7 ? 'Act this week' : ob <= 14 ? 'Monitor' : coveredOrPlan);

  // materials (1 Jan 2027, Manufacturing): SCIE's own MRP results (mrp(): status, order-by margin obDays, lead time). The MRP order-by
  // margin moves day for day with the lead time (it is the days until stock reaches its buffer, less the lead time), and the statuses
  // change at 0 and 14 days, so a different lead time is read from the margin, as for bought-in products. Alternatives come only from
  // the material supplier's MEASURED lead time (5+ measured deliveries), used only when the material's own lead time is not measured and the two differ by 3+ days and 20%+;
  // an assumed lead time gets the point where the decision changes.
  const MORDER = s => s === 'ORDER NOW' || s === 'Order soon', mstatusAt = (ob, net) => (ob <= 0 ? 'ORDER NOW' : ob <= 14 ? 'Order soon' : net <= 0 ? 'Covered' : 'Plan');
  const mdecision = s => (MORDER(s) ? 'order now' : 'not order yet');
  function materials(RES, rows) {
    const sup = new Map((RES.sup || []).map(s => [s.id, s])), out = [];
    const cand = (rows || []).filter(r => r && r.x && fin(r.obDays) && r.obDays <= HORIZON && r.st && r.st !== 'Covered' && !r.nc && fin(r.x.lt))
      .map(r => ({ r, value: (MORDER(r.st) ? r.val || 0 : 0) + (r.x.exposed || 0) / 52 })).sort((a, b) => b.value - a.value).slice(0, CANDIDATES);
    for (const { r, value } of cand) { const x = r.x, src = String((x.ltInfo && x.ltInfo.source) || ''), s = sup.get(x.sup), name = x.name || x.id;
      if (/assumed/i.test(src)) { const at = x.lt + r.obDays - 14;
        if (Math.abs(r.obDays - 14) <= 7 && (MORDER(r.st) ? Math.ceil(at) - 1 >= 1 : true))
          out.push({ id: x.id, name, area: 'make', now: r.st, could: MORDER(r.st) ? 'not order yet' : 'order now', kind: 'assumed lead time',
            text: MORDER(r.st) ? `this material's lead time is assumed (${days(x.lt)}); if it is really ${days(Math.ceil(at) - 1)} or less, it would not need ordering yet`
              : `this material's lead time is assumed (${days(x.lt)}); if it is really ${days(Math.ceil(at))} or more, it would need ordering now`, check: 'Confirm the lead time with the supplier', value });
        continue; }
      // the material's own measured lead time is better evidence than its supplier's average across every material
      if (/measured|actual|purchase order/i.test(src) || !s || !fin(s.ltA) || !(s.nLt >= 5) || !material(s.ltA, x.lt)) continue;
      const st = mstatusAt(r.obDays - (s.ltA - x.lt), r.net);
      if (MORDER(st) !== MORDER(r.st)) out.push({ id: x.id, name, area: 'make', now: r.st, could: mdecision(st), kind: 'lead time',
        text: `SCIE used a ${Math.round(x.lt)}-day lead time; ${s.name || s.id}'s ${s.nLt} measured deliveries took ${days(s.ltA)} on average, which would make it ${MORDER(st) ? 'need ordering now' : 'not need ordering yet'}`,
        check: MORDER(st) ? 'Check when an order placed now would arrive' : 'Check the lead time the supplier now quotes', value }); }
    return { checked: cand.length, items: out };
  }

  function check({ engine, resale, poRows, opts, analyse, cap, mrpRows }) {
    const mat = engine && Array.isArray(mrpRows) ? materials(engine, mrpRows) : null;
    if (!engine || (!mat && (!resale || !Array.isArray(resale.rows) || typeof analyse !== 'function'))) return null;
    if (!resale || !Array.isArray(resale.rows) || typeof analyse !== 'function') { const items = mat.items.sort((a, b) => MORDER(b.now) - MORDER(a.now) || b.value - a.value), max = Math.max(1, Math.min(MAX, cap || MAX));
      return { checked: mat.checked, changed: items.length, items: items.slice(0, max).map(({ value: v, ...o }) => o), more: Math.max(0, items.length - max) }; }
    const RES = engine, byId = new Map((RES.fg || []).map(x => [x.id, x])), sup = new Map((resale.suppliers || []).map(s => [s.id, s]));
    const t0 = +RES.snap > 0 ? +RES.snap : null, max = Math.max(1, Math.min(MAX, cap || MAX));
    const value = r => (ORDER(r.status) ? r.valueGBP || 0 : 0) + (r.gapSalesGBP || 0) + (r.salesYearGBP || 0) / 52;
    const cand = resale.rows.filter(r => r.status && r.status !== 'Not assessed' && fin(r.actByDays) && r.actByDays <= HORIZON && byId.has(r.id))
      .sort((a, b) => value(b) - value(a)).slice(0, CANDIDATES);
    const out = [];
    // 1. lead time
    for (const r of cand) { const s = sup.get(r.supplier), alts = [];
      if (r.ltAssumed) { // the lead time at which the act-by margin crosses the act-this-week boundary; reported when the decision is within a week of it
        const at = r.lt + r.actByDays - 7;
        if (Math.abs(r.actByDays - 7) <= 7 && (ORDER(r.status) ? Math.ceil(at) - 1 >= 1 : true))
          out.push({ id: r.id, name: r.name, now: r.status, could: ORDER(r.status) ? 'not order yet' : 'order now', kind: 'assumed lead time',
            text: ORDER(r.status) ? `its lead time is assumed (${days(r.lt)}); if it is really ${days(Math.ceil(at) - 1)} or less, it would not need ordering yet`
              : `its lead time is assumed (${days(r.lt)}); if it is really ${days(Math.ceil(at))} or more, it would need ordering now`,
            check: 'Confirm the lead time with the supplier', value: value(r) });
        continue; }
      if (s && fin(s.recentMedianLeadDays) && s.recentN >= 4 && material(s.recentMedianLeadDays, r.lt)) alts.push({ lt: s.recentMedianLeadDays, ev: `${s.name || s.id}'s last ${s.recentN} deliveries took ${days(s.recentMedianLeadDays)} (median)` });
      if (s && fin(s.p90LeadDays) && s.leadN >= 8 && s.p90LeadDays > r.lt && material(s.p90LeadDays, r.lt)) alts.push({ lt: s.p90LeadDays, ev: `1 in 10 deliveries from ${s.name || s.id} took ${days(s.p90LeadDays)} or more` });
      for (const a of alts) { const st = statusAt(r.actByDays - (a.lt - r.lt), r.status === 'Covered' ? 'Covered' : 'Plan');
        if (ORDER(st) !== ORDER(r.status)) { out.push({ id: r.id, name: r.name, now: r.status, could: decision(st), kind: 'lead time',
          text: `SCIE used a ${Math.round(r.lt)}-day lead time; ${a.ev}, which would make it ${ORDER(st) ? 'need ordering now' : 'not need ordering yet'}`,
          check: ORDER(st) ? 'Check when an order placed now would arrive' : 'Check whether the faster recent deliveries will continue', value: value(r) }); break; } } }
    // 2 and 3: the reseller analysis run again for the candidates on their own
    const seen = new Set(out.map(o => o.id)), rest = cand.filter(r => !seen.has(r.id)), rerun = (fg, rows) => {
      try { return new Map(analyse(Object.assign({}, RES, { fg }), rows, opts).rows.map(r => [r.id, r])); } catch (e) { return new Map(); } };
    const swing = x => (fin(x.cv) && x.cv > 0.05 && (x.h || []).filter(fin).length >= 6 ? Math.min(0.6, x.cv) : null);
    const dem = rest.filter(r => swing(byId.get(r.id)) != null);
    if (dem.length) { const scale = k => dem.map(r => { const x = byId.get(r.id), f = 1 + k * swing(x); return Object.assign({}, x, { d: x.d * f, m: x.m * f }); });
      const hi = rerun(scale(1), poRows), lo = rerun(scale(-1), poRows);
      for (const r of dem) { const x = byId.get(r.id), pct = Math.round(swing(x) * 100), alt = ORDER(r.status) ? lo.get(r.id) : hi.get(r.id);
        if (alt && alt.status && alt.status !== 'Not assessed' && ORDER(alt.status) !== ORDER(r.status)) { seen.add(r.id);
          out.push({ id: r.id, name: r.name, now: r.status, could: decision(alt.status), kind: 'demand',
            text: `its monthly sales usually vary by about ${pct}%; ${ORDER(r.status) ? `${pct}% lower sales` : `${pct}% higher sales`} would make it ${ORDER(alt.status) ? 'need ordering now' : 'not need ordering yet'}`,
            check: ORDER(r.status) ? 'Check whether recent sales are holding up before ordering' : 'Watch this month\'s sales: a busier month brings the order forward', value: value(r) }); } } }
    const late = rest.filter(r => !seen.has(r.id) && r.overdueOrders > 0 && !ORDER(r.status));
    if (late.length && t0 != null && Array.isArray(poRows) && G.CGResale) {
      const ids = new Set(late.map(r => r.id)), DONE = /^(received|closed|complete|completed|fully received|delivered|invoiced)$/i, VOID = /^(cancel.*|rejected|void|deleted)$/i;
      const keep = poRows.filter(row => { const l = G.CGResale.lines([row])[0]; if (!l || !ids.has(l.sku)) return true;
        const open = !VOID.test(l.status) && !DONE.test(l.status) && !(!l.status && l.rec != null) && l.rec == null;
        return !(open && l.due != null && l.due < t0 && !/customer confirmed still coming/i.test(l.status)); });
      const alt = rerun(late.map(r => byId.get(r.id)), keep);
      for (const r of late) { const a = alt.get(r.id);
        if (a && a.status && a.status !== 'Not assessed' && ORDER(a.status)) out.push({ id: r.id, name: r.name, now: r.status, could: 'order now', kind: 'overdue order',
          text: `${r.overdueOrders > 1 ? `${r.overdueOrders} orders` : 'an order'} past ${r.overdueOrders > 1 ? 'their' : 'its'} due date ${r.overdueOrders > 1 ? 'are' : 'is'} counted as on the way; if ${r.overdueOrders > 1 ? 'they do' : 'it does'} not arrive, it would need ordering now`,
          check: 'Ask the supplier for a delivery date', value: value(r) }); } }
    if (mat) out.push(...mat.items);
    const urgent = i => i.now === 'Act now' || i.now === 'ORDER NOW';
    out.sort((a, b) => urgent(b) - urgent(a) || b.value - a.value);
    return { checked: cand.length + (mat ? mat.checked : 0), changed: out.length, items: out.slice(0, max).map(({ value: v, ...o }) => o), more: Math.max(0, out.length - max) };
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function reportHtml(v) {
    if (!v || !v.checked) return '';
    const body = v.items.length ? `<ul class="scie-sens-list">${v.items.map(i => `<li><strong>${esc(i.name || i.id)}</strong> (now: ${esc(i.now)}; could be: ${esc(i.could)}): ${esc(i.text)}. <em>${esc(i.check)}.</em></li>`).join('')}</ul>`
      : '<p>None of them would change: each holds whichever way the lead times, sales and late orders in your records go.</p>';
    return `<section class="scie-report-sec scie-sens"><h2 class="scie-report-h">How sure are the ordering decisions?</h2>
      <p>SCIE checked the ${v.checked} most important ordering decisions against the uncertainties in your own records: lead times, sales that vary from month to month and orders that are late (for materials: lead times).
      ${v.items.length ? `${v.changed > v.items.length ? `${v.changed} could change; the ${v.items.length} that matter most are below.` : `${v.items.length === 1 ? 'One' : v.items.length} could change:`}` : ''}</p>${body}
      <p class="scie-note">The rest hold under every check. A decision that could change is not wrong: it is the one worth confirming before acting.</p></section>`;
  }
  G.CGSensitivity = Object.freeze({ check, reportHtml, MAX });
})(typeof window !== 'undefined' ? window : globalThis);
