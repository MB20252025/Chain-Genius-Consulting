// Supplier performance across successive reports (28 Dec 2026, owner only; never in customer reports or in SCIE Monitor).
// Each build stores the supplier scorecard (on time, short deliveries, orders over the last 365 days). Read across the business's last
// reports (oldest first), each supplier gets a trend:
//   getting worse  on-time share fell at each of the last two reports and by 10+ points over them
//   recovering     on-time share rose at each of the last two reports and by 10+ points over them
//   steady         otherwise
//   not enough reports  fewer than 3 reports where the supplier had 3+ orders
// and "repeated problem" when it was below 70% on time in 3 or more of those reports. The windows overlap (each covers a year), so a
// trend moves slowly and lags real change: the owner page says so. Reports with the same stock date count once.
export function supplierTrends(reports) {
  // one point per stock date (28 Dec 2026, found on staging): reports built again from the same data (a Health Check, the Diagnostic and a
  // Monitor refresh of the same files) are one piece of evidence, not three; the latest report for each stock date is kept
  const seen = new Map(); for (const r of reports || []) { const k = r && r.snap ? 'snap:' + r.snap : 'rep:' + seen.size; seen.set(k, r); } reports = [...seen.values()];
  const by = {};
  for (const r of reports || []) for (const x of (r && r.scorecard) || []) {
    if (!x || x.id == null || typeof x.onTimePct !== 'number' || !(x.orders >= 3)) continue;
    (by[x.id] = by[x.id] || { id: x.id, name: x.name || null, series: [] }).series.push({ date: r.date || null, onTimePct: x.onTimePct, shortPct: x.shortPct ?? null, orders: x.orders });
  }
  return Object.values(by).map(s => {
    const v = s.series.map(p => p.onTimePct), n = v.length, poor = v.filter(p => p < 70).length;
    let trend = 'not enough reports';
    if (n >= 3) { const a = v[n - 3], b = v[n - 2], c = v[n - 1]; trend = c < b && b < a && a - c >= 10 ? 'getting worse' : c > b && b > a && c - a >= 10 ? 'recovering' : 'steady'; }
    return Object.assign(s, { trend, repeatedProblem: poor >= 3, poorReports: poor });
  });
}
