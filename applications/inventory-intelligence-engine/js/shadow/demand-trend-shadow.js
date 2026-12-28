/* SHADOW ONLY (28 Dec 2026): how demand for each product is moving, in words a small business owner can use. Owner case page only; NOT
 * loaded by the app and not in customer reports until the owner decides to release it.
 *
 * Inputs: SCIE's monthly sales per product (fg[].h, oldest first, aligned with months[] = month-start times) and the stock date.
 * The latest month is left out when it is not complete at the stock date (stock date before the 25th of that month): a part month
 * must never look like a fall in sales. All comparisons are within this report's own history:
 *   recent  = the latest 3 complete months;  before = the 3 months before them
 * Classes, checked in this order:
 *   not enough history  fewer than 9 complete months, or no sales before the latest 6 (a new product)
 *   not selling         no sales in either period (left out of the list)
 *   too small to judge  under 2 units a month in both periods (left out: minor products are not worth a message)
 *   irregular           half or more of the last 12 months without sales, or month-to-month variation above 100%: no trend claimed
 *   one-off spike       one recent month at least 3x the typical month (median of the other months), and without it the change
 *                       would be under 30%: a spike, not a trend
 *   increasing / declining  recent at least 30% above / below before, every recent month above / below the before average, and at
 *                       least 2 units a month different; "possibly seasonal" when the same months a year earlier moved the same way
 *                       by at least half as much (needs 18+ months)
 *   seasonal            a rise or fall that the same months a year earlier also showed (28 Dec 2026: counted apart, never as a
 *                       rise or decline; found on staging, where a garden centre's autumn dip was 16 'declining' products)
 *   steady              anything else
 * Confidence: High with 18+ months and the change in all three recent months; otherwise Medium; possibly seasonal is Low.
 * Nothing is estimated: no forecast is made and no sales are filled in. */
(function (G) {
  const fin = v => typeof v === 'number' && isFinite(v), sum = a => a.reduce((x, y) => x + y, 0), avg = a => a.length ? sum(a) / a.length : 0;
  const med = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
  const r1 = v => Math.round(v * 10) / 10, mname = t => new Date(t).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

  function classify(h, months) {
    const n = h.length, r = h.slice(-3), b = h.slice(-6, -3), ra = avg(r), ba = avg(b), last12 = h.slice(-12);
    if (n < 9 || h.slice(0, -6).every(v => v === 0)) return { cls: 'not enough history', ra, ba };
    if (ra === 0 && ba === 0) return { cls: 'not selling', ra, ba };
    if (ra < 2 && ba < 2) return { cls: 'too small to judge', ra, ba };
    const zeros = last12.filter(v => v === 0).length, m12 = avg(last12), cv = m12 > 0 ? Math.sqrt(avg(last12.map(v => (v - m12) ** 2))) / m12 : 0;
    if (zeros >= last12.length / 2 || cv > 1) return { cls: 'irregular', ra, ba, zeros, cv };
    const typical = med(h.slice(0, -3).slice(-9));
    const big = r.findIndex(v => typical > 0 && v >= 3 * typical);
    if (big >= 0) { const rest = r.filter((_, i) => i !== big), ra2 = avg(rest); if (ba > 0 && Math.abs(ra2 / ba - 1) < 0.3) return { cls: 'one-off spike', ra, ba, spikeMonth: months ? months[n - 3 + big] : null, spike: r[big], typical }; }
    const up = ba > 0 ? ra >= 1.3 * ba : ra >= 2, down = ba > 0 && ra <= 0.7 * ba, diff = Math.abs(ra - ba) >= 2;
    const allUp = r.every(v => v > ba), allDown = r.every(v => v < ba);
    if ((up && allUp || down && allDown) && diff) {
      // the same 3 months a year earlier against the 3 before them (needs 18 months)
      let seasonal = false; if (n >= 18) { const r0 = avg(h.slice(-15, -12)), b0 = avg(h.slice(-18, -15)), ch = ba > 0 ? ra / ba - 1 : 1, ch0 = b0 > 0 ? r0 / b0 - 1 : 0;
        seasonal = b0 > 0 && ch0 !== 0 && Math.sign(ch0) === Math.sign(ch) && Math.abs(ch0) >= Math.abs(ch) / 2; }
      return { cls: seasonal ? 'seasonal' : up ? 'increasing' : 'declining', ra, ba, seasonal, dir: up ? 'up' : 'down' };
    }
    return { cls: 'steady', ra, ba };
  }

  function demandTrendShadow(fg, months, opts) {
    opts = opts || {}; const snap = fin(opts.snapshot) ? opts.snapshot : null, out = { items: [], counts: {}, notes: [], monthsUsed: null };
    let drop = 0; const M = (months || []).map(Number);
    if (snap != null && M.length) { const last = new Date(M[M.length - 1]), s = new Date(snap);
      if (s.getUTCFullYear() === last.getUTCFullYear() && s.getUTCMonth() === last.getUTCMonth() && s.getUTCDate() < 25) { drop = 1; out.notes.push(`${mname(M[M.length - 1])} is left out: it was not complete at the stock date.`); } }
    const useM = drop ? M.slice(0, -1) : M; out.monthsUsed = useM.length ? { from: mname(useM[0]), to: mname(useM[useM.length - 1]), n: useM.length } : null;
    for (const x of fg || []) {
      const h0 = (x.h || []).map(v => fin(v) ? v : null); if (!h0.length || h0.some(v => v === null)) { if (h0.length) out.counts['not enough history'] = (out.counts['not enough history'] || 0) + 1; continue; }
      const h = drop ? h0.slice(0, -1) : h0, c = classify(h, useM.slice(-h.length));
      out.counts[c.cls] = (out.counts[c.cls] || 0) + 1;
      if (/not selling|too small|steady/.test(c.cls)) continue;
      const it = { id: x.id, name: x.name || null, trend: c.cls, recentMonthly: r1(c.ra), beforeMonthly: r1(c.ba), changePct: c.ba > 0 ? Math.round((c.ra / c.ba - 1) * 100) : null };
      const val = fin(x.price) && x.price > 0 ? x.price : fin(x.cost) && x.cost > 0 ? x.cost : null; it.monthlyValueChange = val != null ? Math.round((c.ra - c.ba) * val) : null; it.valueBasis = val == null ? null : fin(x.price) && x.price > 0 ? 'selling price' : 'cost';
      if (c.cls === 'seasonal') { it.direction = c.dir; it.possiblySeasonal = true; it.confidence = 'Low';
        it.why = `Sold about ${r1(c.ra)} a month over the latest 3 months, against ${r1(c.ba)} in the 3 before (${it.changePct > 0 ? '+' : ''}${it.changePct}%), but the same months a year earlier moved the same way: a seasonal ${c.dir === 'up' ? 'rise' : 'dip'}, not a trend.`; }
      else if (c.cls === 'increasing' || c.cls === 'declining') {
        it.possiblySeasonal = !!c.seasonal; it.confidence = c.seasonal ? 'Low' : h.length >= 18 ? 'High' : 'Medium';
        it.why = `Sold about ${r1(c.ra)} a month over the latest 3 months, against ${r1(c.ba)} in the 3 before (${it.changePct > 0 ? '+' : ''}${it.changePct}%), ${c.cls === 'increasing' ? 'higher' : 'lower'} in each of the 3 months.` + (c.seasonal ? ' The same months a year earlier moved the same way: this may be seasonal.' : '');
      } else if (c.cls === 'one-off spike') { it.confidence = 'Medium'; it.why = `One month (${c.spikeMonth ? mname(c.spikeMonth) : 'recent'}) sold ${c.spike}, about ${r1(c.spike / c.typical)} times a typical month; without it sales are much as before. Treat it as a one-off unless it repeats.`; }
      else if (c.cls === 'irregular') { it.confidence = null; it.why = `Sales come and go (${c.zeros != null ? c.zeros + ' of the last 12 months without sales' : 'large swings from month to month'}): no trend is claimed.`; }
      else { it.confidence = null; it.why = `Fewer than 9 complete months of sales, or a new product: too early to judge a trend.`; }
      out.items.push(it);
    }
    const rank = { declining: 0, increasing: 1, seasonal: 2, 'one-off spike': 3, irregular: 4, 'not enough history': 5 };
    out.items.sort((a, b) => rank[a.trend] - rank[b.trend] || Math.abs(b.monthlyValueChange || 0) - Math.abs(a.monthlyValueChange || 0));
    return out;
  }
  // between two reports: what changed in each product's trend. Compared only when the second report's months run later than the first's
  // and cover the same length; otherwise the reporting coverage changed and no comparison is made.
  function compareTrends(prev, cur) {
    if (!prev || !cur || !prev.monthsUsed || !cur.monthsUsed) return { comparable: false, reason: 'no earlier trend to compare with', rows: [] };
    if (prev.monthsUsed.to === cur.monthsUsed.to) return { comparable: false, reason: 'the same months as the earlier report (no newer sales)', rows: [] };
    if (Math.abs(prev.monthsUsed.n - cur.monthsUsed.n) > 1) return { comparable: false, reason: 'a different length of sales history from the earlier report', rows: [] };
    const P = new Map((prev.items || []).map(x => [String(x.id), x])), C = new Map((cur.items || []).map(x => [String(x.id), x])), rows = [], firm = t => t === 'increasing' || t === 'declining';
    for (const [id, c] of C) { if (!firm(c.trend)) continue; const p = P.get(id); rows.push({ id, name: c.name, now: c.trend, was: p ? p.trend : 'steady or not listed', change: p && p.trend === c.trend ? 'continuing' : 'new' }); }
    for (const [id, p] of P) if (firm(p.trend) && !(C.has(id) && firm(C.get(id).trend))) rows.push({ id, name: p.name, now: C.has(id) ? C.get(id).trend : 'steady or not listed', was: p.trend, change: 'ended' });
    return { comparable: true, rows };
  }
  G.SCIE_SHADOW = Object.freeze(Object.assign({}, G.SCIE_SHADOW || {}, { demandTrendShadow, compareTrends }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
