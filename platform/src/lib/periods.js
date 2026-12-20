// SCIE Monitor's monthly entitlement periods: pure date arithmetic, no imports (so it can be tested on its own). The rules are
// described in lib/monitor.js.
const MONTHS = { 'monitor-monthly': 1, 'monitor-annual': 12 };
// the start of the k-th monthly period after `fromIso`, on the anchor's day and time (or the month's last day)
export function periodStart(fromIso, k, anchorIso) {
  const f = new Date(fromIso), a = new Date(anchorIso || fromIso);
  if (k === 0) return f.toISOString();
  const m = f.getUTCMonth() + k, y = f.getUTCFullYear() + Math.floor(m / 12), mo = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, mo, Math.min(a.getUTCDate(), last), a.getUTCHours(), a.getUTCMinutes(), a.getUTCSeconds())).toISOString();
}
// the monthly entitlement periods of one paid period: 1 for a monthly plan, exactly 12 for an annual one
export function periods(plan, fromIso, untilIso, anchorIso) {
  const n = MONTHS[plan] || 1, out = [];
  const end = new Date(untilIso).toISOString();
  for (let k = 0; k < n; k++) out.push({ from: periodStart(fromIso, k, anchorIso), until: k === n - 1 ? end : periodStart(fromIso, k + 1, anchorIso) });
  return out.filter(p => p.from < end && p.until <= end);
}

