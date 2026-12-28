/* SHADOW ONLY (28 Dec 2026): will incoming stock arrive before the stock runs out? Owner case page only; NOT loaded by the app and
 * never in a customer report. Connects supplier delivery behaviour to incoming orders and stockout timing.
 *
 * SCIE's customer findings already expect an open order at its promised date plus the supplier's median slip over 182 days
 * (js/resale/resale-ordering.js). This check adds what a single median hides:
 *   - recent behaviour: the supplier's last 10 dated deliveries, not six months, so a supplier that has started slipping counts;
 *   - likelihood: of those deliveries, how many were late by no more than this order can afford ("in 7 of the last 10, an order
 *     this late would still have arrived in time"). An evidence count, not a probability model.
 *
 * For each product selling with an open order not yet received:
 *   runs out in   = available stock / daily demand (from the stock date); the first open order (earliest promised date) is judged
 *   slack         = days between its promised date and the run-out date (how late it can be)
 *   in-time share = share of the supplier's last 10 dated deliveries late by no more than the slack (5 deliveries needed); when the
 *                   latest 5 are clearly worse (30+ points below all 10) the latest 5 are used and the reason given (deterioration)
 *   verdict       = likely in time (80%+), uncertain (50-79%), unlikely in time (under 50%), insufficient history, already out
 *   covered       = all open orders together give cover beyond the lead time plus a month AND the first one is likely in time:
 *                   existing stock and reliable incoming orders are enough, so no further order is suggested by this check
 *   sales at risk = only when unlikely in time AND a selling price is recorded: daily demand x selling price x the days between
 *                   the run-out date and the expected arrival (promised + the supplier's RECENT median lateness). Counted once per
 *                   product; sales at risk if nothing is done, not a loss. Never estimated without a price.
 * An open order already past its promised date is judged only against past deliveries at least that late; with fewer than 3 of those
 * it is 'overdue, check' (ask whether it is still coming) and never counted as cover.
 * Daily demand is SCIE's average, or the recent rate where the demand-trend check found a clear rise or fall (opts.recentRate).
 * Products running out within the lead time with nothing on order are listed as "nothing on order" (no supplier judgement). */
(function (G) {
  const DAY = 864e5, fin = v => typeof v === 'number' && isFinite(v), VOID = /cancel|void|reject/i, DONE = /receiv|closed|complete/i;
  const toTime = v => v == null || v === '' ? null : Object.prototype.toString.call(v) === '[object Date]' ? +v : typeof v === 'number' ? (v > 1e11 ? v : Math.round((v - 25569) * DAY)) : (t => isNaN(t) ? null : t)(Date.parse(v));
  const num = v => v == null || v === '' ? null : +v;
  const med = a => { const s = a.filter(fin).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
  const iso = t => new Date(t).toISOString().slice(0, 10), r1 = v => Math.round(v * 10) / 10;

  function arrivalRiskShadow(fg, poRows, opts) {
    opts = opts || {}; const t0 = fin(opts.snapshot) ? opts.snapshot : null, out = { items: [], notes: [] };
    if (t0 == null) { out.notes.push('No stock date: arrival risk not assessed.'); return out; }
    const L = (poRows || []).map(r => ({ sup: String(r.Supplier_ID != null && r.Supplier_ID !== '' ? r.Supplier_ID : r.Supplier != null ? r.Supplier : r.Supplier_Name != null ? r.Supplier_Name : '').trim(),
      sku: String(r.SKU != null ? r.SKU : r.Material_ID != null ? r.Material_ID : '').trim(), od: toTime(r.Order_Date), pd: toTime(r.Promised_Date), rd: toTime(r.Received_Date),
      q: num(r.Ordered_Qty), rq: num(r.Received_Qty), st: r.PO_Status == null ? '' : String(r.PO_Status) })).filter(l => l.sku && !VOID.test(l.st));
    // supplier delivery history up to the stock date: lateness in days, latest first
    const hist = {}; L.filter(l => fin(l.rd) && fin(l.pd) && l.rd <= t0).forEach(l => (hist[l.sup] = hist[l.sup] || []).push(l));
    Object.values(hist).forEach(a => a.sort((x, y) => y.rd - x.rd));
    const open = {}; L.filter(l => !fin(l.rd) && !DONE.test(l.st) && fin(l.q) && l.q > (fin(l.rq) ? l.rq : 0)).forEach(l => (open[l.sku] = open[l.sku] || []).push(l));
    if (!L.length) out.notes.push('No purchase-order lines: arrival risk not assessed.');
    for (const x of fg || []) {
      if (!fin(x.d) || x.d <= 0 || !fin(x.av)) continue;
      // changing demand (28 Dec 2026): a clear recent rise or fall (demand-trend check, High or Medium confidence) sets the daily rate
      const rr = opts.recentRate && opts.recentRate[x.id], d = rr && fin(rr.daily) && rr.daily > 0 ? rr.daily : x.d;
      const runOut = t0 + Math.max(0, x.av) / d * DAY, daysLeft = Math.max(0, x.av) / d, lt = fin(x.lt) ? x.lt : null, ol = (open[x.id] || []).filter(l => fin(l.pd)).sort((a, b) => a.pd - b.pd);
      const base = { id: x.id, name: x.name || null, available: x.av, dailyDemand: d < 1 ? Math.round(d * 100) / 100 : r1(d), demandBasis: d === x.d ? 'average' : `recent 3 months (${rr.trend})`, runsOut: iso(runOut), daysLeft: Math.round(daysLeft), leadTimeDays: lt == null ? null : Math.round(lt) };
      if (!ol.length) { if (lt != null && daysLeft < lt) out.items.push(Object.assign(base, { verdict: 'nothing on order', why: x.av <= 0 ? `None in stock at the stock date, and nothing is on order (lead time ${Math.round(lt)} days).` : `Stock lasts about ${Math.round(daysLeft)} days, less than the ${Math.round(lt)}-day lead time, and nothing is on order.` })); continue; }
      const first = ol[0], h = (hist[first.sup] || []).slice(0, 10), slips = h.map(l => (l.rd - l.pd) / DAY), slack = (runOut - first.pd) / DAY;
      const incoming = ol.reduce((a, l) => a + l.q - (fin(l.rq) ? l.rq : 0), 0), coverDays = (Math.max(0, x.av) + incoming) / d;
      const it = Object.assign(base, { supplier: first.sup, firstPromised: iso(first.pd), incoming, slackDays: Math.round(slack), deliveriesJudged: h.length });
      if (daysLeft <= 0) { it.verdict = 'already out'; it.why = 'No stock available at the stock date.'; }
      else if (h.length < 5) { it.verdict = 'insufficient history'; it.why = `Only ${h.length} dated deliveries from ${first.sup}: too few to judge whether the order on ${iso(first.pd)} arrives before ${iso(runOut)}.`; }
      else if (first.pd < t0 && slips.filter(s => s >= (t0 - first.pd) / DAY).length < 3) { const od = Math.round((t0 - first.pd) / DAY), n = slips.filter(s => s >= od).length;
        it.verdict = 'overdue, check'; it.overdueDays = od;
        it.why = `The first order was promised for ${iso(first.pd)} and is already ${od} days late at the stock date; only ${n} of ${first.sup}'s last ${h.length} deliveries were ever that late. Check whether it is still coming before counting on it.`; }
      else {
        // an overdue order is judged only against past deliveries that were at least as late (what happened to orders already this late)
        if (first.pd < t0) { const od = (t0 - first.pd) / DAY; it.overdueDays = Math.round(od); slips.splice(0, slips.length, ...slips.filter(s => s >= od)); }
        const kAll = slips.filter(s => s <= slack).length, rec = slips.slice(0, 5), kRec = rec.filter(s => s <= slack).length, recentLate = Math.max(0, med(rec));
        // a supplier that has started slipping is judged on its latest 5 deliveries when they are clearly worse (30+ points); a recovering
        // one is still judged on all 10, so an improvement is never taken on trust
        const worse = slips.length >= 10 && kRec / 5 <= kAll / slips.length - 0.3, k = worse ? kRec : kAll, n = worse ? 5 : slips.length, share = k / n;
        it.inTimeOf = `${k} of ${n}`; it.inTimeShare = Math.round(share * 100); it.recentMedianDaysLate = r1(recentLate); it.judgedOnRecent = worse;
        it.verdict = share >= 0.8 ? 'likely in time' : share >= 0.5 ? 'uncertain' : 'unlikely in time';
        it.why = slack < 0 ? `The first order is promised for ${iso(first.pd)}, after stock runs out on ${iso(runOut)}.` : `Stock runs out on ${iso(runOut)}; the first order (promised ${iso(first.pd)}) can be up to ${Math.round(slack)} days late.`;
        it.why += ` In ${k} of ${first.sup}'s last ${n} ${it.overdueDays ? 'comparably late ' : ''}deliveries, an order that late would still have arrived in time.` + (worse ? ` Judged on the latest 5: they are clearly worse than the 5 before (${kAll} of ${slips.length} over all 10).` : '') + (it.overdueDays ? ` The order is already ${it.overdueDays} days late, so only deliveries that were at least that late are counted.` : '');
        if (it.verdict === 'unlikely in time') { const exp = first.pd + recentLate * DAY, gap = Math.max(0, (exp - runOut) / DAY);
          it.expectedArrival = iso(exp); it.gapDays = Math.round(gap);
          it.salesAtRiskGBP = fin(x.price) && x.price > 0 && gap > 0 ? Math.round(gap * d * x.price) : null;
          if (it.salesAtRiskGBP != null) it.why += ` At its recent lateness (${r1(recentLate)} days) it would arrive about ${Math.round(gap)} days after stock runs out: about £${it.salesAtRiskGBP.toLocaleString('en-GB')} of sales at risk if nothing is done (not a loss).`;
          else if (gap > 0) it.why += opts.kind === 'material' ? ` At its recent lateness it would arrive about ${Math.round(gap)} days after the material runs out: production using it could stop for that time.` : ` At its recent lateness it would arrive about ${Math.round(gap)} days after stock runs out (no selling price recorded, so no sales figure).`; }
      }
      it.covered = it.verdict === 'likely in time' && lt != null && coverDays >= lt + 30;
      if (it.covered) it.why += ' Stock plus the orders already placed cover beyond the lead time plus a month: no further order is needed for now.';
      it.confidence = it.verdict === 'insufficient history' || it.verdict === 'already out' || it.verdict === 'overdue, check' ? null : h.length >= 10 && !it.judgedOnRecent ? 'High' : 'Medium';
      out.items.push(it);
    }
    const rank = { 'already out': 0, 'unlikely in time': 1, 'nothing on order': 2, 'overdue, check': 3, uncertain: 3, 'insufficient history': 4, 'likely in time': 5 };
    out.items.sort((a, b) => rank[a.verdict] - rank[b.verdict] || a.daysLeft - b.daysLeft);
    return out;
  }
  // Manufacturing materials (28 Dec 2026): the same judgement for materials, as their own case. A material runs out at its usage rate
  // (rm[].d, from production), and a late delivery stops production of the products that use it (bomS: product -> material lines).
  // No money figure: finished-goods stock may cushion a shortage and several materials can feed one product, so any figure would be
  // unsupported or double counted. Materials and their products are named instead.
  function materialArrivalRisk(rm, poRows, bomS, opts) {
    const usedIn = {}; Object.entries(bomS || {}).forEach(([sku, lines]) => (lines || []).forEach(l => { const m = String(l.Material_ID); (usedIn[m] = usedIn[m] || new Set()).add(String(sku)); }));
    const items = (rm || []).map(m => ({ id: m.id, name: m.name, d: m.d, av: m.av, lt: m.lt, price: null }));
    const out = arrivalRiskShadow(items, poRows, Object.assign({}, opts, { kind: 'material', recentRate: null }));
    out.items.forEach(it => { const u = [...(usedIn[String(it.id)] || [])]; it.usedIn = u.slice(0, 20); it.usedInCount = u.length; delete it.salesAtRiskGBP;
      if (it.verdict === 'nothing on order') it.why = it.why.replace('Stock lasts', 'The material lasts');
      if (u.length && /unlikely|nothing|already|overdue/.test(it.verdict)) it.why += ` Used in ${u.length} product${u.length === 1 ? '' : 's'}: ${u.slice(0, 5).join(', ')}${u.length > 5 ? ' and more' : ''}.`; });
    return out;
  }
  // Demand outrunning cover (insights-shadow IN-OUTRUN) counts open orders as cover. Incoming stock is not guaranteed: where arrival risk
  // finds the order unlikely to arrive in time, overdue or uncertain, the item is no longer treated as covered (28 Dec 2026).
  function reconcileOutrun(outrun, arrivalItems) {
    const by = new Map((arrivalItems || []).map(x => [String(x.id), x]));
    return (outrun || []).map(o => { const a = by.get(String(o.id)); if (!o || !o.coveredByIncoming || !a || !/unlikely|overdue|uncertain/.test(a.verdict)) return o;
      return Object.assign({}, o, { coveredByIncoming: false, incomingDoubtful: a.verdict, confidence: o.possiblySeasonal ? 'Low' : 'Medium',
        why: o.why + ` But the order on its way is ${a.verdict} (${a.inTimeOf ? a.inTimeOf + ' of the supplier\'s recent deliveries would have arrived in time' : 'see arrival risk'}), so it is not counted as cover.` }); });
  }
  G.SCIE_SHADOW = Object.freeze(Object.assign({}, G.SCIE_SHADOW || {}, { arrivalRiskShadow, reconcileOutrun, materialArrivalRisk }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
