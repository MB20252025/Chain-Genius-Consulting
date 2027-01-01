// "Your results" (29 Dec 2026, owner decision): the customer's own results pages in the portal, alongside the PDF.
// Collected from the same SCIE run that builds the report (report-render.js), stored next to the report's PDF
// (<pdf key>.results.json) and shown to the customer only once that report is released (the same rule as the PDF download).
// Nothing is calculated here: every figure is SCIE's own (its view models, forecast rows and the report's summary).
// Free Health Check: the Overview only; the four other pages are shown locked with the fictional demonstration (no customer
// data for them is stored or sent). Deleted with the report (retention.js).
// Version 3 (30 Dec 2026, owner approval of "SCIE customer portal: what to expose, and to whom"): complete item-level results.
//   The main file (resultsKey) stays small: the pages' summaries and charts, the areas the package includes and, for the free
//   Health Check, counts only. Each included area's complete tables are stored as their own file (areaKey), already cut to the
//   package when the report is built, so the server streams them without reading them (Workers Free: about 10 ms of CPU a request)
//   and a locked area simply has no file. Old reports (versions 1 and 2) keep the pages they were built with.
export const RESULTS_VERSION = 3; // 2: money, forecast accuracy, actions, production, Monitor changes; 3: complete results by area
export const resultsKey = pdfKey => pdfKey + '.results.json';
export const AREAS = ['stock', 'money', 'forecast', 'buy', 'suppliers', 'make', 'data', 'excel'];
export const areaKey = (pdfKey, area) => resultsKey(pdfKey) + '.' + area + '.json';
export const resultsKeys = pdfKey => [resultsKey(pdfKey), ...AREAS.map(a => areaKey(pdfKey, a))]; // everything stored beside one report
// MAX.full is a safety ceiling on one stored table (a business has far fewer items), not a display limit
const MAX = { forecasts: 60, rows: 60, bars: 14, full: 20000 };

// runs inside the SCIE page after the report is assembled; returns plain data
function collectInPage(MAX) {
  const V = window.CGVM, S = V.source(), byId = {};
  for (const a of V.primary(S)) for (const s of a.subs || []) for (const vm of V.forSub(S, a.id, s.id)) byId[vm.id] = vm;
  // the Data area too (30 Dec 2026): data issues, gaps, questions and confidence; Settings is never taken
  for (const a of (V.NAV && V.NAV.utility) || []) if (a.id === 'data') for (const s of a.subs || []) { let L = []; try { L = V.forSub(S, a.id, s.id); } catch (e) { L = []; } for (const vm of L) byId[vm.id] = vm; }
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
  }).sort((a, b) => (b.next || 0) - (a.next || 0));
  // complete tables (30 Dec 2026): every row SCIE has, with the cells exactly as its screens show them
  const full = id => { const v = byId[id]; if (!v || v.kind !== 'table' || !v.rows) return null;
    return { title: v.title, columns: (v.columns || []).map(c => c.label), rows: v.rows.slice(0, MAX.full).map(r => (r.cells || []).map(c => (c == null ? null : typeof c === 'number' ? num(c) : String(c).slice(0, 600)))), total: v.rows.length }; };
  // the engine output workbook: SCIE's own export (exportWorkbook) with the download step caught, so its ENG_ sheets are exactly
  // what the owner's "Engine output workbook" button writes; the customer's own uploaded sheets are not taken
  const workbook = (() => { const X = window.XLSX; if (typeof window.exportWorkbook !== 'function' || !X) return null; const keep = X.writeFile; let got = null;
    try { X.writeFile = w => { got = w; }; window.exportWorkbook(); } catch (e) { /* a status line missing on this page: the workbook was already caught */ } finally { X.writeFile = keep; }
    if (!got) return null; const out = {};
    for (const n of got.SheetNames.filter(n => /^ENG_/.test(n))) out[n] = X.utils.sheet_to_json(got.Sheets[n], { header: 1, blankrows: false, defval: null }).slice(0, MAX.full + 1).map(r => r.map(c => (typeof c === 'number' ? num(c) : c == null ? null : String(c).slice(0, 600))));
    return out; })();
  // the assumptions the analysis used: SCIE's settings with their values, read only (never editable by a customer)
  const assumptions = (() => { try { /* global SETDEF, CFG */ return SETDEF.map(d => ({ setting: d[1], value: CFG[d[0]], section: d[5], what: d[6], why: d[7] || null })); } catch (e) { return null; } })();
  const detail = { products: full('fg-items'), materials: full('rm-items'), healthFg: full('he-items'), healthRm: full('he-items-rm'), abcFg: full('he-abc-fg'), abcRm: full('he-abc-rm'),
    excess: full('ex-items'), forecastRows: full('df-rows'), forecastAttention: full('df-attention'), accuracyRows: full('fa-items'), policyFg: full('rp-items'), policyRm: full('rp-items-rm'),
    mrpRows: full('mrp-rows'), mrpUrgent: full('mrp-urgent'), suppliers: full('su-rows'), recon: full('rc-rows'), feasibility: full('pf-rows'), attainment: full('pa-rows'),
    dataIssues: full('dq-rows'), duplicates: full('dg-groups'), gaps: full('dg-gap-rows'), questions: full('cq-rows'), confidence: full('dc-areas'), assumptions, workbook };
  return { detail,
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
  // manufacturing results only where SCIE actually analysed materials (30 Dec 2026: the package decides later whether they are shown)
  const D = p.detail || {}, mfgData = !!((D.materials && D.materials.total) || (p.rmCoverLt && p.rmCoverLt.labels.length) || (p.mrp.status && p.mrp.status.series[0].values.some(v => v > 0)));
  const s = summary || {};
  const all = { v: RESULTS_VERSION, kind: mfgData ? 'manufacturing' : 'stock', health: !!health, snap: (s.metrics && s.metrics.snap) || (s.facts && String(s.facts.snapshot || '').slice(0, 10)) || null,
    overview: { health: p.health, stockValue: p.stockValue, items: p.items, highRisk: p.highRisk, excess: p.excess, orderNow: p.orderNow, riskMix: p.riskMix, family: p.family, group: p.group, valueSplit: p.valueSplit, coverFg: p.coverFg,
      exposure: Array.isArray(s.exposure) ? s.exposure : null, investigation: s.investigation && Array.isArray(s.investigation.problems) ? s.investigation : null, sensitivity: s.sensitivity && Array.isArray(s.sensitivity.items) ? s.sensitivity : null, findings: Array.isArray(s.findings) ? s.findings.slice(0, 12).map(f => ({ rank: f.rank, tier: f.tier, title: f.title, impact: f.impact, confidence: f.confidence, ...(resaleTitles.has(f.title) ? { diagnostic: true } : {}) })) : null },
    stock: { fgCoverLt: p.fgCoverLt, rmCoverLt: p.rmCoverLt, coverRm: p.coverRm, arrival: s.arrivalRisk && Array.isArray(s.arrivalRisk.items) ? s.arrivalRisk.items.slice(0, 30) : null, excessClasses: p.excessClasses, excessItems: p.excessItems, abc: p.abc,
      dead: s.shadowInsights && Array.isArray(s.shadowInsights.dead) ? s.shadowInsights.dead.filter(d => (s.deadBoughtShown || []).includes(d.id)).slice(0, 20) : null },
    forecast: p.forecast,
    buy: { reorder: p.reorder, resaleFindings: s.resale && Array.isArray(s.resale.findings) ? s.resale.findings : null, mrp: p.mrp },
    suppliers: { scorecard: Array.isArray(s.supplierScorecard) ? s.supplierScorecard.slice(0, 30) : null, ...p.suppliers },
    production: { ...p.production, ...p.make }, money: p.money, accuracy: p.accuracy, recs: p.recs, reliance: p.reliance,
    ...(monitor ? { monitor } : {}), detail: D };
  all.counts = countsOf(all); // safe counts for the free Health Check's locked areas (numbers of items, never the items)
  if (health) return { v: all.v, kind: all.kind, health: true, snap: all.snap, overview: all.overview, counts: all.counts }; // a Health Check stores the Overview and counts only
  return all;
}

// ------------------------------------------------------------------------------------------------ packages (30 Dec 2026)
// Which areas each package includes. Materials and production only for a Manufacturing package AND data with materials; a Stock
// package never receives manufacturing results, even when the uploaded data held materials. The free Health Check: none.
const MFG_PKGS = ['diagnostic-manufacturing', 'quarterly-manufacturing'];
const STOCK_AREAS = ['stock', 'money', 'forecast', 'buy', 'suppliers', 'data', 'excel'];
export function areasFor(pkg, kind) {
  if (MFG_PKGS.includes(pkg)) return kind === 'manufacturing' ? ['stock', 'money', 'forecast', 'buy', 'suppliers', 'make', 'data', 'excel'] : STOCK_AREAS;
  if (['diagnostic-stock', 'quarterly-stock', 'monitor', 'monitor-monthly', 'monitor-annual'].includes(pkg)) return STOCK_AREAS;
  return [];
}
const isMfgPkg = pkg => MFG_PKGS.includes(pkg);
const rowsOf = t => (t && Array.isArray(t.rows) ? t.rows.length : null);
const colIx = (t, re) => (t && t.columns ? t.columns.findIndex(c => re.test(String(c))) : -1);
const countWhere = (t, re, col) => { const k = colIx(t, col); return t && k >= 0 ? t.rows.filter(r => re.test(String(r[k] || ''))).length : null; };
export function countsOf(all) {
  const D = all.detail || {}, mfg = all.kind === 'manufacturing';
  return { orderNow: all.overview && all.overview.orderNow != null ? all.overview.orderNow : null, products: rowsOf(D.products), forecastable: rowsOf(D.forecastRows),
    suppliers: rowsOf(D.suppliers), dataIssues: rowsOf(D.dataIssues), questions: rowsOf(D.questions), excessItems: rowsOf(D.excess),
    reorderPointsToReview: countWhere(D.policyFg, /insufficient/i, /^Verdict$/), // SCIE's verdict "Existing ROP insufficient": the reorder point looks too low
    materials: mfg ? rowsOf(D.materials) : null, materialsToOrder: mfg ? countWhere(D.mrpRows, /order now/i, /^Status$/) : null, materialReorderPointsToReview: mfg ? countWhere(D.policyRm, /insufficient/i, /^Verdict$/) : null };
}
// what a Stock package's main file must not carry when the data happened to include materials
function stockOnly(m) {
  const o = { ...m, kind: 'stock' };
  o.stock = { ...m.stock, rmCoverLt: null, coverRm: null };
  o.money = m.money ? { ...m.money, rmValue: null, abcRm: null, abcRmTable: null } : m.money;
  o.buy = { ...m.buy, mrp: null }; o.production = null;
  o.suppliers = m.suppliers ? { ...m.suppliers, rows: dropCols(m.suppliers.rows, /material/i) } : m.suppliers;
  if (o.overview) o.overview = { ...o.overview, group: null, investigation: o.overview.investigation ? { ...o.overview.investigation, problems: o.overview.investigation.problems.filter(p => p.area !== 'make'), connections: (o.overview.investigation.connections || []).map(c => ({ ...c, problems: c.problems.filter(t => o.overview.investigation.problems.some(p => p.area !== 'make' && p.title === t)) })).filter(c => c.problems.length >= 2) } : o.overview.investigation }; // materials holding up production: Manufacturing only
  if (o.overview && o.overview.sensitivity) { const sv = o.overview.sensitivity, items = (sv.items || []).filter(i => i.area !== 'make'); o.overview = { ...o.overview, sensitivity: { ...sv, items, changed: Math.max(items.length, (sv.changed || 0) - ((sv.items || []).length - items.length)) } }; } // 1 Jan 2027: no material decisions for a Stock package (defence in depth: the report checks materials only for Manufacturing packages)
  if (o.counts) o.counts = { ...o.counts, materials: null, materialsToOrder: null, materialReorderPointsToReview: null };
  if (m.reliance) o.reliance = dropRows(m.reliance, MFG_WORDS); // materials and production rows belong to the Manufacturing Diagnostic
  return o;
}
const dropCols = (t, re) => { if (!t || !t.columns) return t; const keep = t.columns.map((c, i) => (re.test(String(c)) ? -1 : i)).filter(i => i >= 0);
  return { ...t, columns: keep.map(i => t.columns[i]), rows: (t.rows || []).map(r => keep.map(i => r[i])) }; };
const dropRows = (t, re) => (t && t.rows ? { ...t, rows: t.rows.filter(r => !r.some(c => re.test(String(c == null ? '' : c)))), total: undefined } : t);
// rows whose item is one of the materials (first column), for a Stock package's lists
const dropItems = (t, mats) => { const ids = new Set(((mats && mats.rows) || []).map(r => String(r[0]))); return ids.size && t && t.rows ? { ...t, rows: t.rows.filter(r => !ids.has(String(r[0]))), total: undefined } : t; };
// removes, anywhere in a value, a table row whose first cell is a material code and an item whose id is one (a Stock package's summary)
function scrubItems(v, mats) {
  const ids = new Set(((mats && mats.rows) || []).map(r => String(r[0]))); if (!ids.size) return v;
  const is = x => (Array.isArray(x) ? x.length && ids.has(String(x[0])) : x && typeof x === 'object' && x.id != null && ids.has(String(x.id)));
  const walk = x => { if (Array.isArray(x)) return x.filter(y => !is(y)).map(walk); if (x && typeof x === 'object') { const o = {}; for (const [k, y] of Object.entries(x)) o[k] = walk(y); return o; } return x; };
  return walk(v);
}
const MFG_WORDS = /\b(materials?|BOM|bill of materials|production|MRP|routing)\b/i;
// SCIE-calculated safety stock is unapproved (shadow) and stays out of every customer table and sheet, with the reorder points
// and differences worked from it (owner's approved access design, 30 Dec 2026); the reorder-point verdicts themselves stay
const SHADOW_COL = /SCIE-calculated|\((?:recommended|calculated)\)|^Difference$|^SafetyRecalc$|^ROPRecalc$/i, SHADOW_TXT = /;?\s*calculated ROP is [\d.,]+\.?/gi;
// the same figures under other names a table, row or field could carry them by (engine field names, camel or snake case)
// (SCIE's own: ssR, ropR, ropGap in its view-models; SafetyRecalc, ROPRecalc in its workbook)
const SHADOW_KEY = /^(?:ssR|ropR|ropGap|ssGap)$|^(?:ss|rop|safety(?:stock)?)[_ ]?(?:re)?calc(?:ulated)?$|^(?:calc(?:ulated)?|recommended)[_ ]?(?:ss|rop|safety(?:stock)?)$|^rop[_ ]?recommended$/;
const SHADOW_KEY_I = /^(?:ss|rop|safety(?:stock)?)[_ ]?(?:re)?calc(?:ulated)?$|^(?:calc(?:ulated)?|recommended)[_ ]?(?:ss|rop|safety(?:stock)?)$|^rop[_ ]?recommended$/i;
const name = c => (typeof c === 'string' ? c : c && typeof c === 'object' ? String(c.label ?? c.name ?? c.key ?? c.title ?? '') : String(c ?? ''));
const SEEN = new Map(), isShadow = n => { let v = SEEN.get(n); if (v === undefined) { v = SHADOW_COL.test(n) || SHADOW_KEY.test(n) || SHADOW_KEY_I.test(n); if (SEEN.size < 5000) SEEN.set(n, v); } return v; };
// wording, in any case: a cheap native search first (every cell of a large table), the pattern only where it could match
const hasTxt = c => typeof c === 'string' && c.indexOf('alculated') >= 0 && /calculated ROP is/i.test(c);
const cleanTxt = c => (hasTxt(c) ? c.replace(SHADOW_TXT, '.').replace(/\.\.$/, '.') : c);
const unShadowTable = t => { const keep = t.columns.map((c, i) => (isShadow(name(c)) ? -1 : i)).filter(i => i >= 0), rows = t.rows;
  // CPU (Workers Free, 10 ms): a table with no restricted column, no row held as an object and no restricted wording is returned
  // as it is, without copying; anything else is copied without the restricted parts
  let plain = keep.length === t.columns.length;
  for (let i = 0; plain && i < rows.length; i++) { const r = rows[i]; if (!Array.isArray(r)) { if (r && typeof r === 'object' || hasTxt(r)) plain = false; continue; }
    for (let j = 0; j < r.length; j++) { const c = r[j]; if (typeof c === 'string' ? c.indexOf('alculated') >= 0 && hasTxt(c) : c && typeof c === 'object') { plain = false; break; } } }
  if (plain) return noShadowRest(t);
  const cell = c => (typeof c === 'string' ? cleanTxt(c) : c && typeof c === 'object' ? noShadow(c) : c);
  return { ...noShadowRest(t), columns: keep.map(i => t.columns[i]), rows: rows.map(r => (Array.isArray(r) ? keep.map(i => cell(r[i])) : noShadow(r))) }; };
// a table's other fields (title, notes, totals) get the same rule
const noShadowRest = t => { const r = {}; for (const [k, v] of Object.entries(t)) if (k === 'columns' || k === 'rows') r[k] = v; else if (!isShadow(k)) r[k] = noShadow(v); return r; };
export const noShadow = o => { if (typeof o === 'string') return cleanTxt(o); if (Array.isArray(o)) return o.map(noShadow); if (!o || typeof o !== 'object') return o;
  if (Array.isArray(o.columns) && Array.isArray(o.rows)) return unShadowTable(o);
  const r = {}; for (const [k, v] of Object.entries(o)) if (!isShadow(k)) r[k] = noShadow(v); return r; };
// the engine workbook's sheets a customer receives, with customer names; manufacturing sheets only for a Manufacturing package
const SHEETS = [['ENG_FG', 'Products'], ['ENG_RM', 'Materials', true], ['ENG_Forecast', 'Forecast'], ['ENG_ForecastCredibility', 'Forecast accuracy'], ['ENG_Suppliers', 'Suppliers'],
  ['ENG_Attainment', 'Production attainment', true], ['ENG_POReconciliation', 'On-order reconciliation', true], ['ENG_DataQuality', 'Data issues'], ['ENG_Confidence', 'Data confidence']];
function workbookFor(wb, mfg) {
  if (!wb) return null; const out = [];
  for (const [k, name, m] of SHEETS) { const a = wb[k]; if (!a || !a.length || (m && !mfg)) continue;
    let head = a[0], rows = a.slice(1);
    if (!mfg) { head = head.map(h => String(h).replace(/\s*\(est for RM\)/, '')); if (k === 'ENG_Suppliers') { const keep = head.map((h, i) => (/material/i.test(String(h)) ? -1 : i)).filter(i => i >= 0); head = keep.map(i => head[i]); rows = rows.map(r => keep.map(i => r[i])); }
      if (k === 'ENG_DataQuality' || k === 'ENG_Confidence') rows = rows.filter(r => !r.some(c => MFG_WORDS.test(String(c == null ? '' : c)))); }
    out.push({ name, columns: head, rows }); }
  return out;
}
// splits complete results into the main file and one file per included area, for this package
export function packageResults(all, pkg) {
  if (!all || all.error) return { main: all, areas: {} };
  if (all.health) return { main: all, areas: {} }; // the free Health Check: overview and counts, no area files
  const kind = isMfgPkg(pkg) && all.kind === 'manufacturing' ? 'manufacturing' : 'stock', mfg = kind === 'manufacturing', D = all.detail || {}, list = areasFor(pkg, kind);
  const { detail, ...rest } = all; let main = { ...rest, kind, pkg, areas: list };
  if (!mfg) main = scrubItems(stockOnly(main), D.materials); // a Stock package: no materials, and no row or item about one anywhere
  if (main.forecast && Array.isArray(main.forecast.products)) main.forecast = { ...main.forecast, products: main.forecast.products.slice(0, MAX.forecasts), total: main.forecast.products.length };
  const noMfg = t => (mfg ? t : dropRows(t, MFG_WORDS));
  const A = {
    stock: { products: D.products, health: D.healthFg, abc: D.abcFg, ...(mfg ? { materials: D.materials, healthMaterials: D.healthRm, abcMaterials: D.abcRm } : {}) },
    money: { excess: mfg ? D.excess : dropItems(D.excess, D.materials) },
    forecast: { products: (all.forecast && all.forecast.products) || [], months: all.forecast && all.forecast.months, rows: D.forecastRows, attention: D.forecastAttention, accuracy: D.accuracyRows },
    buy: { reorder: all.buy && all.buy.reorder, policy: D.policyFg, ...(mfg ? { policyMaterials: D.policyRm, mrp: D.mrpRows, urgent: D.mrpUrgent } : {}) },
    suppliers: { scorecard: mfg ? D.suppliers : dropCols(D.suppliers, /material/i) },
    make: mfg ? { materials: D.materials, mrp: D.mrpRows, feasibility: D.feasibility, attainment: D.attainment, reconciliation: D.recon } : null,
    data: { issues: noMfg(D.dataIssues), duplicates: D.duplicates, gaps: D.gaps, questions: noMfg(D.questions), confidence: noMfg(D.confidence), assumptions: D.assumptions },
    excel: { sheets: workbookFor(D.workbook, mfg), assumptions: D.assumptions },
  };
  const areas = {}; for (const a of list) if (A[a]) areas[a] = noShadow({ v: RESULTS_VERSION, area: a, pkg, kind, ...A[a] });
  return { main: { ...noShadow(main), shadowFree: 1 }, areas }; // shadowFree: area files stored by this version need no re-check when served
}

// what the customer receives from the main file. Version 3: already cut to the package when stored, checked again here.
// Versions 1-2 (built before 30 Dec 2026): everything for a Diagnostic or Monitor; the Overview only for the free Health Check
export const LOCKED_PAGES = ['stock', 'money', 'forecast', 'buy', 'suppliers'];
export const lockedFor = (r) => [...LOCKED_PAGES, ...(r && r.v >= 3 ? ['data'] : []), ...(r && r.v >= 3 && r.kind === 'manufacturing' ? ['make'] : [])];
export function forCustomer(r, pkg) { return noShadow(forCustomer0(r, pkg)); } // never a calculated safety stock, whatever the version
function forCustomer0(r, pkg) {
  if (!r || r.error) return null;
  // the free Health Check shows what its own report shows: SCIE's top five findings (none of the Diagnostic's), and the areas of
  // exposure with their priority and product count but no amount (the Diagnostic puts the value on each)
  // a report built as a free Health Check stays one even after the customer upgrades (its results hold only the overview)
  if (pkg === 'health-check' || r.health) { const o = r.overview || {}, c = r.counts || {};
    return { v: r.v, kind: r.kind, snap: r.snap, pkg: 'health-check', locked: lockedFor(r), areas: [], overview: { health: o.health, stockValue: o.stockValue, items: o.items, highRisk: o.highRisk, excess: o.excess, riskMix: o.riskMix, findings: (o.findings || []).filter(f => !f.diagnostic).slice(0, 5),
      exposure: Array.isArray(o.exposure) ? o.exposure.map(e => ({ key: e.key, tier: e.tier, products: e.products })) : null },
      ...(r.v >= 3 ? { counts: { orderNow: c.orderNow, products: c.products, forecastable: c.forecastable, suppliers: c.suppliers, dataIssues: c.dataIssues, questions: c.questions, excessItems: c.excessItems,
        reorderPointsToReview: c.reorderPointsToReview, ...(r.kind === 'manufacturing' ? { materials: c.materials, materialsToOrder: c.materialsToOrder, materialReorderPointsToReview: c.materialReorderPointsToReview } : {}) } } : {}) }; }
  if (r.v >= 3) { const p = pkg || r.pkg || null, allowed = areasFor(p, r.kind), out = { ...r, pkg: p, locked: [], areas: (r.areas || []).filter(a => allowed.includes(a)) };
    return r.kind === 'manufacturing' && !isMfgPkg(p) ? stockOnly(out) : out; } // checked again: never manufacturing results for a Stock package
  return { ...r, pkg: pkg || null, locked: [] };
}
