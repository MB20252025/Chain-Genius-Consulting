/* Root cause and consequence investigator (owner brief 31 Dec 2026). A rule-based reading of results SCIE has already made: it
 * calculates no new stock, forecast, supplier or money figure and changes nothing. For each urgent problem it says what is driving it,
 * how sure that is, what happens if nothing is done, and how problems connect across the supply chain, where the records show it.
 *
 * Reads only: the engine's results (R.fg, R.rm, R.sup, feasibility), the reseller analysis (CGResale: rows, suppliers, findings), the
 * demand analysis (CGDemand) and the exposure summary (CGExposure). Every statement names the finding or record it rests on.
 *
 * Three kinds of factor, never mixed up:
 *   cause         Confirmed cause: shown directly by the business's own records (stock against lead time, no order open, an order
 *                 overdue for this product, a production order held up by this material).
 *   contributing  Contributing factor: a recorded pattern that makes this problem worse (a supplier's late deliveries, rising sales,
 *                 a reorder point SCIE judges too low for demand over the lead time).
 *   risk          Possible risk: could make it worse but has not happened, or rests on an assumption (an assumed lead time, a single
 *                 often-late supplier, an old order that may not come).
 * Restricted: SCIE's calculated safety stock and reorder points are never read (ssR, ropR, ropGap, and the engine's "why" text, which
 * quotes them). Only the reorder-point VERDICT is used, as the customer pages show it.
 * Money: a problem carries at most one amount, taken unchanged from a figure SCIE already shows (sales at risk from a stock-out, a
 * purchase cost, stock at cost above 90 days). Different kinds of money are never added together, and no product is counted in two
 * problems: each product appears in the most urgent problem only.
 */
(function (G) {
  'use strict';
  const fin = v => typeof v === 'number' && isFinite(v), r0 = v => Math.round(v), days = n => `${n} day${n === 1 ? '' : 's'}`;
  const LIMIT = { problems: 60, factors: 6, materials: 4, cash: 4 };
  const TIER = { 'Act now': 0, 'Act this week': 1, Monitor: 2 };
  const assumedLt = x => /^Assumed/i.test(String((x && (x.ltSrc || (x.ltInfo && x.ltInfo.source))) || ''));

  function investigate(o) {
    const RES = (o && o.engine) || {}, A = (o && o.resale) || { rows: [], suppliers: [], findings: [] }, D = (o && o.demand) || { findings: [] }, feas = (o && o.feasibility) || null;
    const fgById = new Map((RES.fg || []).filter(x => !x.disc).map(x => [x.id, x])), rmById = new Map((RES.rm || []).map(x => [x.id, x]));
    const rowById = new Map((A.rows || []).map(r => [r.id, r])), F = id => (A.findings || []).concat(D.findings || []).find(f => f.id === id);
    const ids = id => new Set(((F(id) || {}).items || []).map(i => i.id)), item = (id, pid) => ((F(id) || {}).items || []).find(i => i.id === pid);
    const supById = new Map((A.suppliers || []).map(s => [s.id, s])), late = ids('RS-SUPPLIER-LATE'), rising = ids('DM-RISING'), spikes = ids('DM-SPIKE');
    const ltRising = ids('RS-LEADTIME-RISING'), ltVar = ids('RS-LEADTIME-VARIABLE'), dep = ids('RS-DEPENDENCY-RISK'), gap = F('RS-STOCKOUT-GAP');
    const overdue = ((F('RS-OVERDUE') || {}).items || []), into = ((F('RS-ORDER-INTO-EXCESS') || {}).items || []), falling = ids('DM-FALLING');
    const used = new Set(), problems = [], supplierLinks = new Map();
    const supName = s => (supById.get(s) || {}).name || s, link = (sup, pid) => { if (!sup) return; if (!supplierLinks.has(sup)) supplierLinks.set(sup, new Set()); supplierLinks.get(sup).add(pid); };

    // the factors behind a product that may run short: each one cites its finding or record
    function productFactors(x, r) {
      const out = [], sup = r && (r.onlySupplier || r.supplier), s = sup && supById.get(sup);
      // the lead time the customer sees: measured from their own orders where the reseller analysis has it, else the engine's; when the two
      // differ, both are named (1 Jan 2027: a finding said 7 days and its investigation 12 for the same product, with no explanation)
      const lt = r && fin(r.lt) ? r.lt : x.lt, ltAss = r && fin(r.lt) ? !!r.ltAssumed : assumedLt(x), measured = r && fin(r.lt) && !r.ltAssumed && /measured/i.test(String(r.ltSource || ''));
      if (fin(x.cover) && fin(lt) && x.cover < lt) out.push({ kind: ltAss ? 'risk' : 'cause', text: `Stock covers about ${days(r0(x.cover))} of sales against a ${r0(lt)}-day lead time${measured ? ' measured from your own orders' + (fin(x.lt) && r0(x.lt) !== r0(lt) ? ` (your product list gives ${r0(x.lt)} days, used in the findings)` : '') : ''}${ltAss ? ' (the lead time is assumed, not recorded, so this depends on the real lead time)' : ''}`, from: ['stock and lead time'] });
      if (r && r.openOrders === 0 && !(x.ooI > 0)) out.push({ kind: 'cause', text: 'No purchase order is open for it', from: ['open purchase orders'] });
      if (r && r.tier === 'Act now' && fin(r.actByDays) && r.actByDays <= 0 && !(fin(x.cover) && fin(lt) && x.cover < lt)) out.push({ kind: 'cause', text: 'Its stock has reached the point where an order is due, allowing for the lead time', from: ['RS-REORDER-NOW'] });
      const od = overdue.filter(l => l.id === x.id);
      if (od.length) out.push({ kind: 'cause', text: `An order for it is ${days(Math.max(...od.map(l => l.daysOverdue || 0)))} past its due date${od[0].supplierName || od[0].supplier ? ` (${od[0].supplierName || od[0].supplier})` : ''}`, from: ['RS-OVERDUE'] });
      if (s && late.has(s.id)) { out.push({ kind: 'contributing', text: `Its supplier ${s.name || s.id} often delivers late: ${s.late3Pct}% of ${s.orders} orders over 3 days late${fin(s.medianDaysLate) && s.medianDaysLate > 0 ? `, typically ${days(s.medianDaysLate)}` : ''}`, from: ['RS-SUPPLIER-LATE'] }); link(s.id, x.id); }
      if (s && ltRising.has(s.id)) out.push({ kind: 'contributing', text: `${s.name || s.id}'s lead time has been getting longer`, from: ['RS-LEADTIME-RISING'] });
      if (rising.has(x.id)) out.push({ kind: 'contributing', text: 'Sales over the last 3 months are running well above the 12-month average', from: ['DM-RISING'] });
      if (x.verdict === 'Existing ROP insufficient') out.push({ kind: 'contributing', text: 'Its reorder point is too low for demand over the lead time, so orders are placed too late', from: ['reorder-point check'] });
      if (dep.has(x.id)) out.push({ kind: 'risk', text: `It comes only from ${supName(sup)}, an often-late supplier, with no approved alternative`, from: ['RS-DEPENDENCY-RISK'] });
      if (s && ltVar.has(s.id)) out.push({ kind: 'risk', text: `${s.name || s.id}'s lead time varies widely, so the arrival date is uncertain`, from: ['RS-LEADTIME-VARIABLE'] });
      if (r && r.runsOutIfOldNotComing) out.push({ kind: 'risk', text: 'It relies on an order over 60 days late that may not be coming', from: ['RS-OVERDUE-OLD'] });
      if (spikes.has(x.id)) out.push({ kind: 'risk', text: 'One unusual month distorts its sales average', from: ['DM-SPIKE'] });
      if (sup) link(sup, x.id);
      const order = { cause: 0, contributing: 1, risk: 2 };
      return out.sort((a, b) => order[a.kind] - order[b.kind]).slice(0, LIMIT.factors);
    }
    // 1. products that will run short: stock-outs before replenishment, then critical stock, then purchases due now
    const short = [];
    ((gap && gap.items) || []).forEach(g => short.push({ id: g.id, tier: 'Act now', rank: 0, g }));
    (RES.fg || []).filter(x => x.sev === 3 && !x.disc).forEach(x => short.push({ id: x.id, tier: 'Act now', rank: 1 }));
    (A.rows || []).filter(r => r.tier === 'Act now' && r.qty > 0).forEach(r => short.push({ id: r.id, tier: 'Act now', rank: 2 }));
    short.sort((a, b) => a.rank - b.rank || ((a.g && a.g.firstDay) || 999) - ((b.g && b.g.firstDay) || 999));
    for (const s of short) {
      if (used.has(s.id) || problems.length >= LIMIT.problems) continue; const x = fgById.get(s.id), r = rowById.get(s.id); if (!x) continue;
      const factors = productFactors(x, r); if (!factors.some(f => f.kind === 'cause' || f.kind === 'contributing')) continue; // nothing to explain beyond the finding itself
      used.add(s.id);
      const runs = s.g && fin(s.g.firstDay) ? s.g.firstDay : fin(x.cover) ? r0(x.cover) : null, next = s.g && fin(s.g.nextArrivalDay) ? s.g.nextArrivalDay : null;
      const consequence = s.g ? { text: `It runs out in about ${days(runs)}${next != null ? `, about ${days(next - runs)} before the next order is due` : ', with no order due'}: customers cannot buy it until stock arrives.`, value: fin(s.g.salesGBP) ? s.g.salesGBP : null, measure: 'sales at selling price at the current rate', basis: 'Estimate', from: 'RS-STOCKOUT-GAP' }
        : r && r.qty > 0 && fin(r.valueGBP) ? { text: (() => { const lt = fin(r.lt) ? r.lt : x.lt, under = fin(x.cover) && fin(lt) && x.cover < lt; return under ? `If it is not reordered now, its stock lasts about ${days(runs)}, less than a delivery takes: it is likely to run out before new stock can arrive.` : `If it is not reordered now, the next delivery may not arrive before stock runs low${runs != null ? ` (stock lasts about ${days(runs)})` : ''}.`; })(), value: r.valueGBP, measure: 'purchase cost of the suggested order (not a loss)', basis: 'Calculated', from: 'RS-REORDER-NOW' }
        : { text: `A normal delivery delay could leave it out of stock${runs != null ? ` (stock lasts about ${days(runs)})` : ''}.`, value: null, measure: null, basis: null, from: 'critical stock' };
      problems.push({ key: 'short-' + s.id, area: 'stock', tier: s.tier, products: [s.id], title: `${x.name || x.id} may run out`, factors, consequence, confidence: r && r.conf ? r.conf : x.conf || null,
        sig: [r && (r.onlySupplier || r.supplier) || '', consequence.from, ...factors.map(f => f.kind + ':' + f.from.join('+') + ':' + (f.from[0] === 'stock and lead time' ? '' : f.text))].join('|'), runs, next, name: x.name || x.id });
    }
    // products whose problem has the same explanation (same supplier, same factors) read as one problem, not a list of repeats
    const groups = new Map(); problems.filter(p => p.area === 'stock').forEach(p => { if (!groups.has(p.sig)) groups.set(p.sig, []); groups.get(p.sig).push(p); });
    for (const g of groups.values()) { if (g.length < 2) continue; const lead = g[0], n = g.length, runs = g.map(p => p.runs).filter(fin), vals = g.map(p => p.consequence.value);
      const sup = supName(rowById.get(lead.products[0]) && (rowById.get(lead.products[0]).onlySupplier || rowById.get(lead.products[0]).supplier));
      const merged = { key: 'short-group-' + lead.products[0], area: 'stock', tier: lead.tier, products: g.map(p => p.products[0]), title: `${n} products${sup ? ' from ' + sup : ''} may run out`, names: g.map(p => p.name),
        factors: lead.factors.map(f => ({ ...f, text: f.from[0] === 'stock and lead time' ? 'Each one\'s stock covers less than its lead time' + (/assumed/.test(f.text) ? ' (lead times assumed, not recorded)' : '')
          : f.text.replace(/^No purchase order is open for it$/, 'No purchase order is open for any of them').replace(/^Its supplier /, 'Their supplier ').replace(/^It comes only from /, 'They come only from ').replace(/^Its reorder point is/, 'Their reorder points are').replace(/^Its stock has reached/, 'Their stock has reached').replace(/^It relies on /, 'They rely on ') })),
        consequence: { ...lead.consequence, text: lead.consequence.from === 'RS-STOCKOUT-GAP' ? `They run out in ${runs.length ? (Math.min(...runs) === Math.max(...runs) ? 'about ' + days(Math.min(...runs)) : `${Math.min(...runs)} to ${Math.max(...runs)} days`) : 'the coming weeks'}${g.every(p => p.next == null) ? ', with no order due' : ''}: customers cannot buy them until stock arrives.` : lead.consequence.from === 'RS-REORDER-NOW' ? (g.every(p => /likely to run out/.test(p.consequence.text)) ? 'If they are not reordered now, their stock lasts less than a delivery takes: they are likely to run out before new stock can arrive.' : 'If they are not reordered now, the next deliveries may not arrive before stock runs low.') : 'A normal delivery delay could leave them out of stock.',
          value: vals.every(fin) ? vals.reduce((a, b) => a + b, 0) : null }, confidence: lead.confidence };
      problems.splice(problems.indexOf(lead), 1, merged); g.slice(1).forEach(p => problems.splice(problems.indexOf(p), 1)); }
    problems.forEach(p => { delete p.sig; delete p.runs; delete p.next; delete p.name; });
    // 2. materials holding up production (manufacturing): the shortage SCIE's feasibility check records, the products held up, and why
    if (feas && Array.isArray(feas.rows)) {
      const byMat = new Map(); feas.rows.filter(w => w.status === 'Material shortage').forEach(w => (w.bl || []).forEach(b => { if (!byMat.has(b.id)) byMat.set(b.id, []); byMat.get(b.id).push(w); }));
      const mats = [...byMat].map(([id, ws]) => ({ m: rmById.get(id), ws })).filter(v => v.m).sort((a, b) => b.ws.length - a.ws.length || (a.m.cover || 0) - (b.m.cover || 0)).slice(0, LIMIT.materials);
      for (const { m, ws } of mats) {
        const skus = [...new Set(ws.map(w => w.o && w.o.sku).filter(Boolean))], sup = (RES.sup || []).find(s => s.id === m.sup), factors = [];
        factors.push({ kind: 'cause', text: `${ws.length} production order${ws.length === 1 ? ' is' : 's are'} held up waiting for it (${skus.length} product${skus.length === 1 ? '' : 's'})`, from: ['production feasibility'] });
        if (fin(m.cover) && fin(m.lt) && m.cover < m.lt) factors.push({ kind: assumedLt(m) ? 'risk' : 'cause', text: `Stock covers about ${days(r0(m.cover))} of use against a ${r0(m.lt)}-day lead time${assumedLt(m) ? ' (assumed lead time)' : ''}`, from: ['stock and lead time'] });
        if (!(m.ooI > 0)) factors.push({ kind: 'cause', text: 'No purchase order is open for it', from: ['open purchase orders'] });
        if (sup && fin(sup.otd) && sup.nOtd >= 5 && sup.otd < 0.8) { factors.push({ kind: 'contributing', text: `Its supplier ${sup.name || sup.id} delivered on time on ${r0(sup.otd * 100)}% of ${sup.nOtd} orders`, from: ['supplier performance'] }); link(sup.id, m.id); }
        if (m.verdict === 'Existing ROP insufficient') factors.push({ kind: 'contributing', text: 'Its reorder point is too low for use over the lead time', from: ['reorder-point check'] });
        const exposed = skus.map(k => fgById.get(k)).filter(x => x && (x.sev >= 2 || (fin(x.cover) && fin(x.lt) && x.cover < x.lt)));
        problems.push({ key: 'material-' + m.id, area: 'make', tier: 'Act now', products: [m.id, ...skus], title: `${m.name || m.id} is holding up production`, factors: factors.slice(0, LIMIT.factors),
          consequence: { text: exposed.length ? `${exposed.length} of the products it goes into ${exposed.length === 1 ? 'is' : 'are'} already low on stock, so customer orders for ${exposed.length === 1 ? 'it' : 'them'} could go unfilled.` : 'These production orders start late; the finished products it goes into have stock for now.', value: null, measure: null, basis: null, from: 'production feasibility' },
          links: exposed.map(x => x.id), confidence: m.conf || null });
        skus.forEach(k => used.add(k)); used.add(m.id);
      }
    }
    // 3. cash tied up: excess stock that is still growing (an order on the way) or selling more slowly (sales falling)
    const cash = (RES.fg || []).filter(x => !x.disc && fin(x.exVal) && x.exVal > 0 && !used.has(x.id) && (into.some(l => l.id === x.id) || falling.has(x.id))).sort((a, b) => b.exVal - a.exVal).slice(0, LIMIT.cash);
    for (const x of cash) {
      const ord = into.filter(l => l.id === x.id), factors = [{ kind: 'cause', text: 'Stock is above 90 days of sales at the 12-month average', from: ['excess stock'] }];
      if (ord.length) factors.push({ kind: 'cause', text: `An open order adds ${ord.reduce((q, l) => q + (l.qty || 0), 0)} more`, from: ['RS-ORDER-INTO-EXCESS'] });
      if (falling.has(x.id)) factors.push({ kind: 'contributing', text: 'Sales over the last 3 months are well below the 12-month average', from: ['DM-FALLING'] });
      used.add(x.id);
      problems.push({ key: 'cash-' + x.id, area: 'money', tier: ord.length ? 'Act this week' : 'Monitor', products: [x.id], title: `Cash tied up in ${x.name || x.id}`, factors,
        consequence: { text: `The excess ${ord.length ? 'grows when the order arrives' : 'takes longer to sell'}: cash and space stay tied up, and the stock may age.`, value: x.exVal, measure: 'stock at cost above 90 days of need (not a loss)', basis: 'Calculated', from: 'excess stock' }, confidence: x.conf || null });
    }
    problems.sort((a, b) => TIER[a.tier] - TIER[b.tier]); problems.splice(8);
    // 4. how problems connect: one supplier behind several of them (only where the records link the supplier to each product)
    const keyOf = new Map(); problems.forEach(p => p.products.forEach(id => { if (!keyOf.has(id)) keyOf.set(id, p.key); }));
    const connections = [...supplierLinks].map(([sup, set]) => ({ supplier: sup, name: supName(sup) || ((RES.sup || []).find(s => s.id === sup) || {}).name || sup, problems: [...new Set([...set].map(id => keyOf.get(id)).filter(Boolean))] }))
      .filter(c => c.problems.length >= 2).sort((a, b) => b.problems.length - a.problems.length);
    return { problems, connections, note: 'Amounts are the ones SCIE shows elsewhere in this report, each with its own measure; they are not added together.' };
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = v => '£' + Math.round(v).toLocaleString('en-GB');
  const LABEL = { cause: 'Confirmed cause', contributing: 'Contributing factor', risk: 'Possible risk' };
  // the report section: placed after the exposure summary, before the numbered sections
  function reportHtml(v) {
    if (!v || !v.problems.length) return '';
    const titleOf = new Map(v.problems.map(p => [p.key, p.title]));
    return `<section class="scie-report-sec scie-investigation"><h2 class="scie-report-h">Why these problems are happening</h2>
      <p>For the most urgent problems: what is driving each one, how sure that is, and what happens if nothing is done. A <strong>confirmed cause</strong> is shown directly by your records; a <strong>contributing factor</strong> is a recorded pattern that makes it worse; a <strong>possible risk</strong> could make it worse but has not happened, or rests on an assumption.</p>
      ${v.problems.map(p => `<div class="scie-inv"><h3 class="scie-subhead">${esc(p.title)} <span class="scie-note">(${esc(p.tier)})</span></h3>${p.names ? `<p class="scie-note">${esc(p.names.join(', '))}</p>` : ''}<ul>${p.factors.map(f => `<li><strong>${esc(LABEL[f.kind])}:</strong> ${esc(f.text)}.</li>`).join('')}</ul>
        <p><strong>If nothing is done:</strong> ${esc(p.consequence.text)}${p.consequence.value != null ? ` <span class="scie-note">${money(p.consequence.value)}: ${esc(p.consequence.measure)} (${esc(String(p.consequence.basis).toLowerCase())}).</span>` : ''}</p></div>`).join('')}
      ${v.connections.length ? `<h3 class="scie-subhead">How these problems connect</h3><ul>${v.connections.map(c => `<li>${esc(c.name)} is behind ${c.problems.length} of them: ${c.problems.map(k => esc(titleOf.get(k) || k)).join('; ')}.</li>`).join('')}</ul>` : ''}
      <p class="scie-note">${esc(v.note)}</p></section>`;
  }
  G.CGInvestigate = Object.freeze({ investigate, reportHtml, LABEL });
})(typeof window !== 'undefined' ? window : globalThis);
