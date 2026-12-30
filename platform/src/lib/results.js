// "Your results" (29 Dec 2026, owner decision): the customer's own results pages in the portal, alongside the PDF.
// Collected from the same SCIE run that builds the report (report-render.js), stored next to the report's PDF
// (<pdf key>.results.json) and shown to the customer only once that report is released (the same rule as the PDF download).
// Nothing is calculated here: every figure is SCIE's own (its view models, forecast rows and the report's summary).
// Free Health Check: the Overview only; the four other pages are shown locked with the fictional demonstration (no customer
// data for them is stored or sent). Deleted with the report (retention.js).
export const RESULTS_VERSION = 2; // 2 (30 Dec 2026): money, forecast accuracy, recommended actions, production, Monitor changes
export const resultsKey = pdfKey => pdfKey + '.results.json';
const MAX = { forecasts: 60, rows: 60, bars: 14 };

// runs inside the SCIE page after the report is assembled; returns plain data
function collectInPage(MAX) {
  const V = window.CGVM, S = V.source(), byId = {};
  for (const a of V.primary(S)) for (const s of a.subs || []) for (const vm of V.forSub(S, a.id, s.id)) byId[vm.id] = vm;
  const num = v => (typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : null);
  const kpi = id => (byId[id] && byId[id].kind === 'kpi' ? num(byId[id].value) : null);
  const bars = (id, n = MAX.bars) => { const v = byId[id]; if (!v || v.kind !== 'bar' || !v.series || !v.series.length) return null;
    const labels = (v.labels || []).slice(0, n).map(l => (typeof l === 'object' && l ? (l.label || l.month || '') : String(l)));
    return { title: v.title, unit: v.unit || null, labels, series: v.series.map(s => ({ name: s.name, values: (s.values || s.data || []).slice(0, n).map(num) })) }; };
  const table = (id, n = MAX.rows) => { const v = byId[id]; if (!v || v.kind !== 'table' || !v.rows) return null;
    return { title: v.title, columns: (v.columns || []).map(c => c.label), rows: v.rows.slice(0, n).map(r => (r.cells || []).map(c => (c == null ? null : typeof c === 'number' ? num(c) : String(c).slice(0, 160)))), total: v.rows.length }; };
  // any view model by id, whatever its kind (30 Dec 2026): a number, a chart or a table, exactly as SCIE built it
  const any = (id, n) => { const v = byId[id]; if (!v) return null; if (v.kind === 'kpi') return num(v.value); if (v.kind === 'bar') return bars(id, n); if (v.kind === 'table') return table(id, n);
    if (v.kind === 'text' || typeof v.text === 'string') return { title: v.title, text: String(v.text || v.value || '').slice(0, 1200) }; return null; };
  const names = {}; for (const id of ['fg-items', 'rm-items']) { const t = byId[id]; if (t && t.rows) for (const r of t.rows) names[r.cells[0]] = r.cells[1]; }
  const named = b => b && Object.assign(b, { names: b.labels.map(l => names[l] || null) });
  const nameCol = t => { if (t && t.rows) for (const r of t.rows) if (typeof r[0] === 'string' && names[r[0]]) r[0] = r[0] + ' ' + names[r[0]]; return t; };
  // forecasts: SCIE's forecast rows (the same data the Demand forecast tab draws), for the products it can forecast
  const months = (V.at(S, 'R.months') || []).map(t => new Date(+t).toISOString().slice(0, 7));
  const fc = (V.items(S, ['fcRows']) || []).filter(r => r.f && r.f.ok).map(r => {
    const x = r.x || {}, cal = Array.isArray(x.hc) && x.hc.length >= (x.h || []).length, hist = (cal ? x.hc : x.h) || [];
    return { id: r.id, name: names[r.id] || x.name || null, hist: hist.map(num), f: (r.f.f || []).map(num), hi: (r.f.hi || []).map(num), lo: (r.f.lo || []).map(num),
      method: r.method || null, conf: r.f.conf || null, trend: r.f.trend || null, next: num(r.next) };
  }).sort((a, b) => (b.next || 0) - (a.next || 0)).slice(0, MAX.forecasts);
  return {
    health: kpi('ov-health'), stockValue: kpi('ov-value'), items: kpi('ov-items'), highRisk: kpi('ov-high-risk'), excess: kpi('ov-excess'), orderNow: kpi('ov-order-now'),
    riskMix: bars('ov-risk-mix'), family: bars('ov-family'), group: bars('ov-group'), valueSplit: bars('ov-value-split'), coverFg: bars('ov-cover-fg'), coverRm: bars('ov-cover-rm'),
    fgCoverLt: named(bars('fg-cover-lt', 12)), rmCoverLt: named(bars('rm-cover-lt', 12)), excessClasses: bars('ex-classes'), excessItems: table('ex-items', 15), abc: table('he-abc-fg', 5),
    forecast: { months, products: fc, act12: kpi('df-act12'), s12: kpi('df-s12tot'), rising: kpi('df-rising'), falling: kpi('df-falling'), confidence: bars('df-confidence') },
    mrp: { status: bars('mrp-status'), bySupplier: bars('mrp-by-supplier', 10), urgent: table('mrp-urgent'), orderNow: kpi('mrp-order-now'), soon: kpi('mrp-soon'), value: kpi('mrp-value') },
    suppliers: { rows: table('su-rows', 30), onTime: bars('su-otd-fill', 15), lead: bars('su-lt', 12), cats: bars('su-cats') },
    production: { attainment: named(bars('pa-chart', 10)), weighted: kpi('pa-weighted') },
    reorder: (window.__cgResults && window.__cgResults.reorder) || null,
    // 30 Dec 2026: more of SCIE's own figures for the customer's pages (owner brief: a more substantial deliverable)
    money: { fgValue: any('fg-value'), rmValue: any('rm-value'), physical: any('ex-physical'), uncommitted: any('ex-uncommitted'), listedValue: any('ex-listed-value'), spend: any('fi-spend'), shortage: any('ov-shortage'),
      abcFg: any('he-abc-fg-chart'), abcRm: any('he-abc-rm-chart'), abcRmTable: any('he-abc-rm', 5) },
    accuracy: { avg: any('fa-avg'), products: any('fa-products'), assessable: any('fa-assessable'), chart: named(any('fa-acc-chart', 10)), over: any('fa-bias-over', 8), under: any('fa-bias-under', 8) },
    // from the report SCIE has just assembled: its "Recommended next steps" and its "How far to rely on the results" table
    recs: (() => { const h = [...document.querySelectorAll('.scie-report h3')].find(x => /Recommended next steps/i.test(x.textContent)); const ol = h && h.nextElementSibling;
      return ol && ol.tagName === 'OL' ? { title: 'Recommended next steps', items: [...ol.querySelectorAll('li')].slice(0, 8).map(li => li.textContent.trim().slice(0, 300)) } : null; })(),
    reliance: (() => { const sec = [...document.querySelectorAll('.scie-report-sec')].find(x => /How far to rely/i.test((x.querySelector('h2') || {}).textContent || '')); const t = sec && sec.querySelector('table'); if (!t) return null;
      const cols = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim()); const rows = [...t.querySelectorAll('tbody tr')].slice(0, 12).map(tr => [...tr.children].map(td => td.textContent.trim().slice(0, 220)));
      return rows.length ? { title: 'How far to rely on the results', columns: cols.length ? cols : rows[0].map((_, i) => 'Column ' + (i + 1)), rows, total: rows.length } : null; })(),
    make: { feasibility: any('pf-status'), orders: any('pf-rows', 25), attainAvg: any('pa-avg'), attainOrders: any('pa-orders'), planned: any('pa-planned'), actual: any('pa-actual'),
      rmHighRisk: any('rm-high-risk'), rmCount: any('rm-count'), mrpNet: any('mrp-net'), topRm: nameCol(any('ov-top-rm', 10)), gapValue: any('rc-gap-value'), gapLargest: named(any('rc-largest', 10)) },
  };
}

// called by renderPrepared after the report is assembled (never fails the report: a failure just means no results pages)
export async function collectResults(page, summary, { health, pkg, monitor = null } = {}) {
  // findings the reseller step adds (purchase orders, reordering, suppliers) are the Diagnostic's: the free Health Check report does not list them
  const resaleTitles = new Set(((summary && summary.resale && summary.resale.findings) || []).map(f => f && f.title).filter(Boolean));
  let p = null; try { p = await page.evaluate(collectInPage, MAX); } catch (e) { return { v: RESULTS_VERSION, error: String(e && e.message || e).slice(0, 160) }; }
  const manufacturing = pkg === 'diagnostic-manufacturing' || ((p.rmCoverLt && p.rmCoverLt.labels.length) && (p.mrp.status && p.mrp.status.series[0].values.some(v => v > 0)));
  const s = summary || {};
  const all = { v: RESULTS_VERSION, kind: manufacturing ? 'manufacturing' : 'stock', health: !!health, snap: (s.metrics && s.metrics.snap) || (s.facts && String(s.facts.snapshot || '').slice(0, 10)) || null,
    overview: { health: p.health, stockValue: p.stockValue, items: p.items, highRisk: p.highRisk, excess: p.excess, orderNow: p.orderNow, riskMix: p.riskMix, family: p.family, group: p.group, valueSplit: p.valueSplit, coverFg: p.coverFg,
      exposure: Array.isArray(s.exposure) ? s.exposure : null, findings: Array.isArray(s.findings) ? s.findings.slice(0, 12).map(f => ({ rank: f.rank, tier: f.tier, title: f.title, impact: f.impact, confidence: f.confidence, ...(resaleTitles.has(f.title) ? { diagnostic: true } : {}) })) : null },
    stock: { fgCoverLt: p.fgCoverLt, rmCoverLt: p.rmCoverLt, coverRm: p.coverRm, arrival: s.arrivalRisk && Array.isArray(s.arrivalRisk.items) ? s.arrivalRisk.items.slice(0, 30) : null, excessClasses: p.excessClasses, excessItems: p.excessItems, abc: p.abc,
      dead: s.shadowInsights && Array.isArray(s.shadowInsights.dead) ? s.shadowInsights.dead.filter(d => (s.deadBoughtShown || []).includes(d.id)).slice(0, 20) : null },
    forecast: p.forecast,
    buy: { reorder: p.reorder, resaleFindings: s.resale && Array.isArray(s.resale.findings) ? s.resale.findings : null, mrp: p.mrp },
    suppliers: { scorecard: Array.isArray(s.supplierScorecard) ? s.supplierScorecard.slice(0, 30) : null, ...p.suppliers },
    production: { ...p.production, ...p.make }, money: p.money, accuracy: p.accuracy, recs: p.recs, reliance: p.reliance,
    ...(monitor ? { monitor } : {}) };
  return health ? { v: all.v, kind: all.kind, health: true, snap: all.snap, overview: all.overview } : all; // a Health Check stores the Overview only
}

// what the customer receives: everything for a Diagnostic or Monitor; the Overview only for the free Health Check
export const LOCKED_PAGES = ['stock', 'money', 'forecast', 'buy', 'suppliers'];
export function forCustomer(r, pkg) {
  if (!r || r.error) return null;
  // the free Health Check shows what its own report shows: SCIE's top five findings (none of the Diagnostic's), and the areas of
  // exposure with their priority and product count but no amount (the Diagnostic puts the value on each)
  // a report built as a free Health Check stays one even after the customer upgrades (its results hold only the overview)
  if (pkg === 'health-check' || r.health) { const o = r.overview || {};
    return { v: r.v, kind: r.kind, snap: r.snap, pkg: 'health-check', locked: LOCKED_PAGES, overview: { health: o.health, stockValue: o.stockValue, items: o.items, highRisk: o.highRisk, excess: o.excess, riskMix: o.riskMix, findings: (o.findings || []).filter(f => !f.diagnostic).slice(0, 5),
      exposure: Array.isArray(o.exposure) ? o.exposure.map(e => ({ key: e.key, tier: e.tier, products: e.products })) : null } }; }
  return { ...r, pkg: pkg || null, locked: [] };
}
