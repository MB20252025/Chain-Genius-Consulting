// Study (20 Dec 2026): would a more responsive demand measure judge excess stock better than the 12-month average?
// Excess = stock cover over 90 days at the planning rate, so the class is only as good as the rate. Rolling-origin backtest on each
// product's own sales history: at a cut-off month T, compute the 12-month average and the candidate measure from months before T,
// then compare each with the actual average of months T..T+2. Groups are scored separately: products with a sustained rise at T,
// seasonal ones (last year's same months rose as much), and all others. Also counts, on the latest data, how many products the
// candidate would take out of "excess" and how many it would add (it cannot add any by construction).
// Candidate (one-sided): rate = max(12-month average, last-3-month average) when each of the last 3 months beat the 12-month
// average by enough (avg >= 1.2x) and the same 3 months last year did not rise as much (not seasonal); otherwise the 12-month average.
// Read-only. Prints figures only (no codes or names), so it can run on customer data in a public log.
export function candidate(h, T) {
  const w = h.slice(Math.max(0, T - 12), T).filter(v => typeof v === 'number'), m12 = w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
  if (m12 == null || T < 3) return { m12, rate: m12, raised: false };
  const l3 = h.slice(T - 3, T), a3 = l3.reduce((a, b) => a + b, 0) / 3;
  let seasonal = false; if (T >= 24) { const ly = h.slice(T - 15, T - 12), base = h.slice(T - 24, T - 12), mb = base.reduce((a, b) => a + b, 0) / 12; if (mb > 0) { const s = ly.reduce((a, b) => a + b, 0) / 3 / mb; seasonal = s >= Math.max(1.2, (a3 / m12) * 0.8); } }
  const raised = m12 > 0 && l3.every(v => v > m12) && a3 >= 1.2 * m12 && !seasonal;
  return { m12, rate: raised ? a3 : m12, raised, seasonal };
}
export function study(fg) {
  const G = { rising: { n: 0, e12: 0, eC: 0, act: 0 }, seasonal: { n: 0, e12: 0, eC: 0, act: 0 }, other: { n: 0, e12: 0, eC: 0, act: 0 } };
  for (const x of fg) { const h = (x.h || []).filter(v => typeof v === 'number'); if (h.length < 18) continue;
    for (let T = h.length - 6; T <= h.length - 3; T++) { const c = candidate(h, T); if (c.m12 == null) continue; const act = (h[T] + h[T + 1] + h[T + 2]) / 3;
      const g = c.raised ? G.rising : c.seasonal ? G.seasonal : G.other; g.n++; g.e12 += Math.abs(c.m12 - act); g.eC += Math.abs(c.rate - act); g.act += act; } }
  const out = {}; for (const [k, g] of Object.entries(G)) out[k] = g.n ? { cases: g.n, errorPct12m: Math.round(100 * g.e12 / g.act), errorPctCandidate: Math.round(100 * g.eC / g.act) } : { cases: 0 };
  // classification on the latest data: excess = cover > 90 days at the rate
  let leave = 0, leaveRising = 0, stay = 0; const DPM = 30.4;
  for (const x of fg) { const h = (x.h || []).filter(v => typeof v === 'number'); if (!(x.av > 0) || h.length < 12) continue; const c = candidate(h, h.length); if (!(c.m12 > 0)) continue;
    const ex12 = x.av / (c.m12 / DPM) > 90, exC = x.av / (c.rate / DPM) > 90; if (ex12 && !exC) { leave++; if (c.raised) leaveRising++; } else if (ex12) stay++; }
  out.latest = { excessAt12m: leave + stay, wouldLeaveExcess: leave, ofWhichSustainedRise: leaveRising, wouldBeAdded: 0 };
  return out;
}
// variants (20 Dec 2026): judged the same way, over the products the base candidate would raise and over all products
export function variants(fg) {
  const V = { m12: [], blend50: [], m6: [], seasonCheckedOnly: [] }, err = { raised: {}, all: {} };
  for (const k of Object.keys(V)) { err.raised[k] = { e: 0, a: 0, n: 0 }; err.all[k] = { e: 0, a: 0, n: 0 }; }
  for (const x of fg) { const h = (x.h || []).filter(v => typeof v === 'number'); if (h.length < 18) continue;
    for (let T = h.length - 6; T <= h.length - 3; T++) { const c = candidate(h, T); if (c.m12 == null) continue; const act = (h[T] + h[T + 1] + h[T + 2]) / 3, a3 = (h[T - 1] + h[T - 2] + h[T - 3]) / 3, m6 = h.slice(T - 6, T).reduce((a, b) => a + b, 0) / 6;
      const r = { m12: c.m12, blend50: c.raised ? (c.m12 + a3) / 2 : c.m12, m6: Math.max(c.m12, m6), seasonCheckedOnly: c.raised && T >= 24 ? a3 : c.m12 };
      for (const k of Object.keys(r)) { for (const g of c.raised ? ['raised', 'all'] : ['all']) { err[g][k].e += Math.abs(r[k] - act); err[g][k].a += act; err[g][k].n++; } } } }
  const pct = g => Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.a ? Math.round(100 * v.e / v.a) : null]));
  return { casesRaised: err.raised.m12.n, raised: pct(err.raised), all: pct(err.all) };
}
