/* Demand signals (19 Dec 2026, owner brief: demand trends, forecast against actual sales, risks from the data).
 * A separate reading of the engine's own results: it changes no calculation, class, reorder date or quantity. Each finding appears
 * only when it changes what the business should do, and does not repeat a finding the engine already makes:
 *   DM-RISING     sales in the last 3 months well above the 12-month average SCIE plans on, not explained by last year's season,
 *                 for products not already at critical risk. At the recent rate, when does stock reach safety stock?
 *   DM-FALLING    sales in the last 3 months well below the 12-month average, on products the engine does not already class as
 *                 excess, potentially obsolete or without demand; worth acting on when stock or open orders depend on the old rate.
 *   DM-SPIKE      one month several times the others inflates the 12-month average, so plans assume demand that may not return.
 *   DM-FORECAST   the business's own forecasts, where supplied, were consistently above or below what actually sold.
 * Inputs per product (from the engine): h monthly sales oldest first (last = latest month), m 12-month planning rate per month,
 * av available stock, ssU safety stock units, lt lead time days, oo on order, sev/cat/cls engine risk and class, bias/fcu forecast.
 */
(function (G) {
  'use strict';
  const DPM = 30.4, fin = v => typeof v === 'number' && isFinite(v), mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  const r1 = v => Math.round(v * 10) / 10, pct = v => Math.round(v * 100) + '%';
  const list = (a, f, n) => a.slice(0, n || 8).map(f).join('; ') + (a.length > (n || 8) ? `; and ${a.length - (n || 8)} more` : '');
  const DONE_CLS = /excess|obsolete|no recorded demand|not assessed/i;

  /* the last 3 months against the planning rate, and the same 3 months a year earlier against the 12 months before them */
  function shift(x) {
    const h = (x.h || []).map(v => (fin(v) ? v : null)); if (h.length < 9 || !fin(x.m) || x.m <= 0) return null;
    const last3 = h.slice(-3); if (last3.some(v => v == null)) return null;
    const r3 = mean(last3), ratio = r3 / x.m;
    let season = null; // with 24 months: did the same months rise or fall by the same amount last year?
    if (h.length >= 24) { const ly = h.slice(-15, -12), base = h.slice(-24, -12).filter(v => v != null); if (ly.every(v => v != null) && base.length >= 9 && mean(base) > 0) season = mean(ly) / mean(base); }
    return { r3, ratio, season, last3 };
  }

  /* ctx.onOrder (optional): open purchase-order quantity per product from the reseller analysis. For a business that buys in,
     the engine's own "on order" comes from the stock list only, so without this, stock on order would be missed. */
  function analyse(res, ctx) {
    const fg = (res && res.fg || []).filter(x => !x.disc), F = [], rising = [], falling = [], spikes = [], ON = ctx && ctx.onOrder || null;
    const ooOf = x => { const a = ON && fin(ON[x.id]) ? ON[x.id] : 0, b = fin(x.oo) ? x.oo : 0; return Math.max(a, b); };
    for (const x of fg) {
      const s = shift(x); if (!s) continue;
      const seasonal = up => s.season != null && (up ? s.season >= s.ratio * 0.8 && s.season >= 1.2 : s.season <= s.ratio * 1.25 && s.season <= 0.8);
      const rate = s.r3 / DPM, av = fin(x.av) ? x.av : null, ss = fin(x.ssU) ? x.ssU : 0, lt = fin(x.lt) ? x.lt : null;
      // rising: 30% and at least 2 units a month above plan, every one of the last 3 months above plan, not last year's season too
      if (s.ratio >= 1.3 && s.r3 - x.m >= 2 && s.last3.every(v => v > x.m) && !seasonal(true) && x.sev !== 3) {
        const daysAtRecent = av != null && rate > 0 ? Math.max(0, (av + ooOf(x) - ss) / rate) : null;
        rising.push({ id: x.id, name: x.name || '', planned: r1(x.m), recent: r1(s.r3), up: s.ratio - 1, daysToSafety: daysAtRecent == null ? null : Math.round(daysAtRecent), lt,
          short: daysAtRecent != null && lt != null && daysAtRecent <= lt + 7, conf: x.conf || null, seasonChecked: s.season != null,
          excessAt12m: /excess/i.test(String(x.cls || '')), coverRecent: av != null && rate > 0 ? Math.round(av / rate) : null });
      }
      // falling: 40% or more below plan, each of the last 3 months below plan, not already an engine excess/obsolete class
      if (s.ratio <= 0.6 && x.m - s.r3 >= 2 && s.last3.every(v => v < x.m) && !seasonal(false) && !DONE_CLS.test(String(x.cls || ''))) {
        const coverRecent = av != null ? (rate > 0 ? Math.round(av / rate) : Infinity) : null, oo = ooOf(x);
        if (oo > 0 || (coverRecent != null && coverRecent > 120)) falling.push({ id: x.id, name: x.name || '', planned: r1(x.m), recent: r1(s.r3), down: 1 - s.ratio, onOrder: oo,
          coverPlanned: av != null ? Math.round(av / (x.m / DPM)) : null, coverRecent: coverRecent === Infinity ? null : coverRecent, noSales: s.r3 === 0, value: fin(x.cost) && av != null ? Math.round(av * x.cost) : null, conf: x.conf || null, seasonChecked: s.season != null });
      }
      // a one-off month: the largest of the 12 is 3 times the median of the others and lifts the planning rate by 25% or more
      const w = (x.h || []).slice(-12).filter(fin);
      if (w.length >= 9) { const mx = Math.max(...w), i = w.indexOf(mx), rest = w.filter((_, k) => k !== i), md = median(rest), without = mean(rest);
        if (md > 0 && mx >= 3 * md && mx - md >= 10 && without > 0 && mean(w) / without >= 1.25 && (ooOf(x) > 0 || x.sev >= 1))
          spikes.push({ id: x.id, name: x.name || '', peak: mx, typical: md, planned: r1(mean(w)), withoutPeak: r1(without), lift: mean(w) / without - 1 }); }
    }
    const conf = a => (a.some(r => r.conf === 'Low') ? 'Low' : a.every(r => r.seasonChecked && r.conf === 'High') ? 'High' : 'Medium');
    if (rising.length) { const now = rising.filter(r => r.short);
      F.push({ id: 'DM-RISING', tier: now.length ? 'Act this week' : 'Monitor', confidence: conf(rising),
        title: `Sales are rising faster than planned for ${rising.length} product${rising.length > 1 ? 's' : ''}${now.length ? `: ${now.length} could reach safety stock within the lead time at the recent rate` : ''}`,
        impact: now.length ? `${now.length} product${now.length > 1 ? 's' : ''} at risk of running short if the recent rate continues` : 'Reorder points and quantities planned on the 12-month average may be too low',
        affected: list(rising, r => `${r.id} ${r.name}`.trim()),
        why: 'SCIE plans on the average of the last 12 months. These products sold at least 30% more in each of the last 3 months, so plans based on the average understate current demand.' + (rising.some(r => r.seasonChecked) ? ' Where 2 years of sales are available, the same months last year did not rise in the same way, so this is not just the season.' : ''),
        action: now.length ? 'Check stock and open orders for the products at risk now and order earlier if the higher sales are expected to continue. Review the others before their next order.' : 'Before the next order, decide whether the higher sales will continue, and if so order more than the plan suggests.',
        evidence: list(rising, r => `${r.id}: ${r.recent} a month over the last 3 months against ${r.planned} planned (+${pct(r.up)})${r.daysToSafety != null ? `, about ${r.daysToSafety} days to safety stock at that rate (lead time ${r.lt} days)` : ''}${r.excessAt12m && r.coverRecent != null ? `; classed as excess on the 12-month average, it holds about ${r.coverRecent} days at the recent rate` : ''}`, 6),
        limits: 'Three months can be a temporary rise; confirm with sales before ordering much more. SCIE keeps judging excess stock on the 12-month average: tested against later sales, reacting to 3-month rises was less accurate (most faded or were seasonal).' + (rising.some(r => !r.seasonChecked) ? ' Some products have less than 2 years of sales, so the season could not be checked.' : ''), items: rising }); }
    if (falling.length) { const withOrders = falling.filter(r => r.onOrder > 0);
      F.push({ id: 'DM-FALLING', tier: withOrders.length ? 'Act this week' : 'Monitor', confidence: conf(falling),
        title: `Sales have fallen well below plan for ${falling.length} product${falling.length > 1 ? 's' : ''}${withOrders.length ? `, ${withOrders.length} with stock still on order` : ''}`,
        impact: withOrders.length ? `${withOrders.length} open order${withOrders.length > 1 ? 's' : ''} placed for demand that has fallen` : 'Stock will last much longer than planned',
        affected: list(falling, r => `${r.id} ${r.name}`.trim()),
        why: 'These products sold at least 40% less in each of the last 3 months than their 12-month average. Plans based on the average keep buying for demand that is no longer there; they are not yet classed as excess because the average still includes the stronger months.',
        action: withOrders.length ? 'Ask whether the open orders can be reduced or delayed, and pause reordering until sales recover.' : 'Pause or reduce reordering until sales recover, and check why sales fell.',
        evidence: list(falling, r => `${r.id}: ${r.recent} a month over the last 3 months against ${r.planned} planned (-${pct(r.down)})${r.coverRecent != null ? `, stock lasts about ${r.coverRecent} days at the recent rate (${r.coverPlanned} at the plan)` : r.noSales ? ', no sales in the last 3 months' : ''}${r.onOrder ? `, ${r.onOrder} on order` : ''}`, 6),
        limits: 'A fall over three months can be temporary or seasonal; where less than 2 years of sales is available the season could not be checked.', items: falling }); }
    if (spikes.length) F.push({ id: 'DM-SPIKE', tier: 'Monitor', confidence: 'Medium',
      title: `One unusually large month lifts the planned demand for ${spikes.length} product${spikes.length > 1 ? 's' : ''}`,
      impact: list(spikes, r => `${r.id}: planned ${r.planned} a month, ${r.withoutPeak} without the one large month`, 4),
      affected: list(spikes, r => `${r.id} ${r.name}`.trim()),
      why: 'A single month several times larger than the others (often a one-off order) raises the 12-month average SCIE plans on, so reorder quantities assume demand that may not come again.',
      action: 'Check whether the large month was a one-off. If it was, order to the lower figure.',
      evidence: list(spikes, r => `${r.id}: largest month ${r.peak}, typical month ${r.typical}`, 6), limits: 'Only products with stock on order or already at some risk are listed.', items: spikes });
    // the business's own forecasts against actual sales (engine: bias = (forecast - actual) / actual, fcu = forecast - actual)
    const fc = fg.filter(x => fin(x.bias) && fin(x.fcu) && x.bias !== 0).map(x => ({ id: x.id, name: x.name || '', bias: x.bias, actual: x.fcu / x.bias, forecast: x.fcu / x.bias + x.fcu }));
    if (fc.length >= 5) { const A = fc.reduce((s, r) => s + r.actual, 0), Fc = fc.reduce((s, r) => s + r.forecast, 0), b = A > 0 ? (Fc - A) / A : null, same = fc.filter(r => Math.sign(r.bias) === Math.sign(b || 0) && Math.abs(r.bias) >= 0.15);
      if (b != null && Math.abs(b) >= 0.15 && same.length >= Math.max(5, fc.length * 0.5)) F.push({ id: 'DM-FORECAST', tier: 'Monitor', confidence: fc.length >= 20 ? 'High' : 'Medium',
        title: `Your forecasts were ${pct(Math.abs(b))} ${b > 0 ? 'above' : 'below'} actual sales across ${fc.length} products`,
        impact: b > 0 ? 'Buying to these forecasts builds stock that does not sell' : 'Buying to these forecasts leaves stock short',
        affected: list(same.sort((x, y) => Math.abs(y.bias) - Math.abs(x.bias)), r => `${r.id} ${r.name}`.trim()),
        why: `Over the months where both are recorded, the forecasts you supplied add up to ${Math.round(Fc).toLocaleString('en-GB')} against ${Math.round(A).toLocaleString('en-GB')} actually sold, and ${same.length} products are ${b > 0 ? 'over' : 'under'}-forecast by 15% or more.`,
        action: b > 0 ? 'Bring forecasts down towards recent sales, starting with the products listed.' : 'Raise forecasts towards recent sales, starting with the products listed.',
        evidence: list(same, r => `${r.id}: forecast ${r.bias > 0 ? '+' : ''}${pct(r.bias)} against actual`, 6), limits: 'Only months with both a forecast and recorded sales are compared.', items: same }); }
    return { findings: F, rising, falling, spikes, products: fg.length };
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TONE = { 'Act now': 'red', 'Act this week': 'orange', Monitor: 'blue' };
  /* the report section, in SCIE's own report markup and styles; nothing at all when there is nothing to report */
  function reportHtml(o, n) {
    if (!o || !o.findings.length) return '';
    const row = (l, v) => (v ? `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>` : '');
    return `<section class="scie-report-sec scie-demand"><h2 class="scie-report-h">${esc(n)}. Changes in demand</h2>
      <p>SCIE plans on the average of the last 12 months. This section lists products whose recent sales have moved well away from that average, where the change affects what to order. Products already reported as at critical risk, in excess or without demand are not repeated here.</p>
      <ol class="scie-findings">${o.findings.map((x, i) => `<li class="scie-finding" data-tier="${TONE[x.tier] || 'blue'}"><details open><summary><span class="scie-frank">D${i + 1}</span><span class="scie-ftier">${esc(x.tier)}</span><span class="scie-ftitle">${esc(x.title)}</span></summary>
        <dl class="scie-fdl">${row('Impact', x.impact)}${row('Affected', x.affected)}${row('Why it matters', x.why)}${row('What to do', x.action)}${row('Evidence', x.evidence)}${row('Confidence', x.confidence)}${row('Limitations', x.limits)}</dl></details></li>`).join('')}</ol></section>`;
  }
  G.CGDemand = Object.freeze({ analyse, reportHtml, shift });
})(typeof window !== 'undefined' ? window : globalThis);
