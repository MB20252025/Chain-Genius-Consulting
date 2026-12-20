// Read-only (19 Dec 2026): runs the owner's own upload through the same path as a report (matching with every suggestion
// accepted in memory, the goods-received link applied, build, SCIE engine, reseller analysis) and prints the supplier figures and
// findings. Supplier and product codes are replaced by "Supplier 1", "P1"... because the log is public. Also recomputes each
// supplier's lead times and short deliveries directly from the raw sheets, independently of SCIE, so the figures can be checked.
// Nothing is written anywhere: the file and the saved matching are only read.
import fs from 'node:fs'; import vm from 'node:vm';
const [file, savedPath, pkg] = process.argv.slice(2), APP = '../applications/inventory-intelligence-engine/', read = f => fs.readFileSync(f, 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Buffer, console, Date }); ctx.globalThis = ctx;
vm.runInContext(read(APP + 'assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read(APP + 'js/' + n + '.js')).join('\n') + ';globalThis.__E=CGEngine;', ctx, { filename: 'engine' });
ctx.window = ctx; ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} }; ctx.CG = { esc: s => String(s), api: async () => ({ rules: [] }) };
for (const f of ['js/import/customer-matching.js', 'js/import/data-intel.js', 'js/resale/resale-ordering.js', 'js/analysis/demand-signals.js', 'js/analysis/exposure.js']) vm.runInContext(read(APP + f), ctx, { filename: f });
vm.runInContext(read('public/js/intake.js'), ctx, { filename: 'intake.js' });
const X = ctx.XLSX, IN = ctx.CGIntake, I = ctx.CGIntel, L = ctx.CGMap.logic, RS = ctx.CGResale, E = ctx.__E;
const b = fs.readFileSync(file), { wb } = IN.combine([{ name: process.env.FILE_NAME || 'upload.xlsx', buf: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }]);
const saved = savedPath && fs.existsSync(savedPath) ? JSON.parse(read(savedPath)) : null;
const o = Object.assign({ gbp: true, productOnly: true }, (saved && saved.result && saved.result.opts) || {}); o.receipts = [...new Set([...(o.receipts || []), ...wb.SheetNames.filter(n => I.receiptLinks(wb, n))])];
IN.applyWide(wb, o);
const plan = IN.plan(wb, null, null, pkg || 'diagnostic-stock').plan, po = plan.find(p => p.sheet === 'Purchase Orders');
if (po) [['Received_Qty', / \(from .*\)$/], ['Received_Date', / \(from .*\)$/]].forEach(([f]) => { const c = po.cols.find(x => x.name === f), h = L.headersOf(wb.Sheets[po.src] || {}).find(x => x.startsWith(f === 'Received_Qty' ? 'Received_Units' : 'Receipt_Date') || (/ \(from /.test(x) && (f === 'Received_Qty' ? /unit|qty|quant/i : /date/i).test(x))); if (c && !c.src && h) Object.assign(c, { src: h, how: 'linked' }); });
const ml = L.multiLocation(wb, plan); if (ml && ml.pure && o.sumLocations === undefined) { o.sumLocations = true; } console.log('MULTI_LOCATION', JSON.stringify(ml), 'sumLocations', !!o.sumLocations);
I.assess(wb, plan); plan.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
console.log('MATCHING', JSON.stringify(plan.map(p => [p.sheet, p.src === L.SKIP ? '-' : p.src, p.cols.filter(c => c.src && c.src !== L.SKIP).length + '/' + p.cols.length])));
console.log('PO_FIELDS', JSON.stringify(po ? po.cols.filter(c => c.src).map(c => [c.name, c.src, c.conf]) : null));
let chk = IN.check(wb, plan, o); console.log('CHECK', JSON.stringify({ toConfirm: chk.toConfirm, errors: (chk.errors || []).map(e => String(e).replace(/\d{2,}/g, '#').slice(0, 300)), opts: { dates: o.dates || '(auto)' } }));
if ((chk.errors || []).some(e => /date/i.test(String(e))) && !o.dates) { o.dates = 'dmy'; chk = IN.check(wb, plan, o); console.log('CHECK_WITH_UK_DATES', JSON.stringify({ toConfirm: chk.toConfirm, errors: (chk.errors || []).map(e => String(e).replace(/\d{2,}/g, '#').slice(0, 300)) })); }
const book = X.read(IN.build(wb, plan, o), { type: 'array', cellDates: true }); console.log('BUILT_SHEETS', JSON.stringify(book.SheetNames));
const e = E.runEngine({ workbook: book }); if (!e || !e.result) { console.log('ENGINE_FAILED', JSON.stringify(e && e.errors)); process.exit(0); }
const rows = book.Sheets[RS.SHEET] ? X.utils.sheet_to_json(book.Sheets[RS.SHEET], { defval: null }) : [], link = {};
if (book.Sheets[RS.SUPPLIER_SHEET]) X.utils.sheet_to_json(book.Sheets[RS.SUPPLIER_SHEET], { defval: null }).forEach(r => { if (r.SKU != null) link[String(r.SKU).trim()] = r.Supplier; });
const sup = book.Sheets.Suppliers ? X.utils.sheet_to_json(book.Sheets.Suppliers, { defval: null }) : [], lead = {}, names = {}; sup.forEach(r => { if (r.Supplier_ID != null) { lead[r.Supplier_ID] = r.Standard_Lead_Time_Days; names[r.Supplier_ID] = r.Supplier_Name; } });
const a = RS.analyse(e.result, rows, { supplierLead: lead, supplierNames: names, productSupplier: link });
// anonymise every code and name that can appear in text
const sa = new Map(), pa = new Map(); a.suppliers.forEach((s, i) => sa.set(String(s.id), 'Supplier ' + (i + 1)));
Object.keys(lead).forEach(k => { if (!sa.has(String(k))) sa.set(String(k), 'Supplier ' + (sa.size + 1)); });
(e.result.fg || []).forEach((x, i) => pa.set(String(x.id), 'P' + (i + 1)));
const swaps = [...[...sa].flatMap(([k, v]) => [[k, v], [names[k], v]]), ...[...pa].flatMap(([k, v]) => [[k, v], [(e.result.fg.find(x => String(x.id) === k) || {}).name, v + '-name']])].filter(([k]) => k != null && String(k).length > 1).sort((x, y) => String(y[0]).length - String(x[0]).length);
const anon = t => { let s = String(t == null ? '' : t); for (const [k, v] of swaps) s = s.split(String(k)).join(v); return s.replace(/PO-?\d+/g, 'PO-#'); };
console.log('SNAPSHOT', a.snapshot, a.snapshotFrom || '', 'PRODUCTS', a.products, 'LINES', a.lines, 'OPEN', a.openLines, 'UNMATCHED', a.linesUnmatched);
console.log('ROW_STATUS', JSON.stringify(a.rows.reduce((m, r) => (m[r.status] = (m[r.status] || 0) + 1, m), {})));
console.log('LT_SOURCES', JSON.stringify(a.rows.reduce((m, r) => { const k = String(r.ltSource || '-').replace(/\d+/g, 'n').replace(/measured from n orders from .*/, 'measured from n orders from <supplier>').replace(/^.*'s stated lead time \(supplier list\).*/, "<supplier>'s stated lead time via product list"); m[k] = (m[k] || 0) + 1; return m; }, {})));
for (const s of a.suppliers) console.log('SUPPLIER', anon(s.id), JSON.stringify({ orders: s.orders, onTimePct: s.onTimePct, late3Pct: s.late3Pct, medianDaysLate: s.medianDaysLate, short: s.shortLines + '/' + s.qtyLines, leadN: s.leadN, median: s.medianLeadDays, stated: s.statedLeadDays, p90: s.p90LeadDays, recent: s.recentMedianLeadDays, recentN: s.recentN, prior: s.priorMedianLeadDays, priorN: s.priorN }));
for (const f of a.findings) console.log('FINDING', JSON.stringify({ id: f.id, tier: f.tier, confidence: f.confidence, status: f.status || null, title: anon(f.title), impact: anon(f.impact), affectedCount: Array.isArray(f.items) ? f.items.length : null, why: f.why, action: f.action, evidence: anon(f.evidence), limits: f.limits }));
// independent recomputation from the raw sheets: lead time = latest receipt date - order date, per PO line; short = received < ordered
const raw = n => wb.Sheets[n] ? X.utils.sheet_to_json(wb.Sheets[n], { defval: null }) : [];
const pos = raw('Purchase Orders'), rec = raw('PO Receipts'), T = v => v instanceof Date ? +v : typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v) ? Date.parse(v.slice(0, 10)) : typeof v === 'number' ? Math.round((v - 25569) * 864e5) : null;
if (pos.length && rec.length) { const hp = Object.keys(pos[0]), hr = Object.keys(rec[0]), pick = (hs, re) => hs.find(h => re.test(h));
  const P = { id: pick(hp, /purchase_order_id|^po_?id/i), sup: pick(hp, /supplier/i), od: pick(hp, /order_date/i), due: pick(hp, /promised/i), q: pick(hp, /ordered/i) }, R = { id: pick(hr, /purchase_order_id|^po_?id/i), d: pick(hr, /receipt_date|received_date/i), q: pick(hr, /received_units|received_qty/i) };
  console.log('RAW_COLUMNS', JSON.stringify({ P, R }));
  const t0 = Date.parse(a.snapshot), got = new Map(); rec.forEach(r => { const k = String(r[R.id]).trim().toUpperCase(), g = got.get(k) || { d: null, q: 0 }; const d = T(r[R.d]); if (d != null && (g.d == null || d > g.d)) g.d = d; g.q += +r[R.q] || 0; got.set(k, g); });
  const by = {}; pos.forEach(p => { const g = got.get(String(p[P.id]).trim().toUpperCase()), od = T(p[P.od]); if (!g || g.d == null || od == null) return; const age = (t0 - g.d) / 864e5; if (age < 0 || age > 365) return;
    const s = by[p[P.sup]] || (by[p[P.sup]] = { lt: [], late: 0, n: 0, short: 0, qn: 0 }); s.lt.push(Math.round((g.d - od) / 864e5)); const due = T(p[P.due]); if (due != null) { s.n++; if (g.d > due) s.late++; } if (p[P.q] != null) { s.qn++; if (g.q < +p[P.q]) s.short++; } });
  const med = v => { const s = v.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
  for (const [k, s] of Object.entries(by)) console.log('INDEPENDENT', anon(k), JSON.stringify({ deliveries: s.lt.length, medianLead: med(s.lt), onTimePct: s.n ? Math.round(100 * (s.n - s.late) / s.n) : null, short: s.short + '/' + s.qn })); }
// status against evidence: what each PO_Status value means in this file (status words are generic, safe to print)
{ const rs = book.Sheets[RS.SHEET] ? X.utils.sheet_to_json(book.Sheets[RS.SHEET], { defval: null }) : [], tab = {};
  rs.forEach(r => { const st = r.PO_Status == null ? '(blank)' : String(r.PO_Status).trim(), k = st.slice(0, 30), t = tab[k] || (tab[k] = { lines: 0, withReceipt: 0, fullyReceived: 0, partly: 0, noReceipt: 0, dueBeforeSnapshot: 0 });
    t.lines++; const rq = +r.Received_Qty || 0, q = +r.Ordered_Qty; if (r.Received_Date != null) t.withReceipt++; else t.noReceipt++; if (q && rq >= q) t.fullyReceived++; else if (rq > 0) t.partly++;
    const due = r.Promised_Date instanceof Date ? +r.Promised_Date : Date.parse(r.Promised_Date); if (due < Date.parse(a.snapshot)) t.dueBeforeSnapshot++; });
  console.log('STATUS_VS_RECEIPTS', JSON.stringify(tab));
  const ds = rs.map(r => r.Promised_Date instanceof Date ? +r.Promised_Date : Date.parse(r.Promised_Date)).filter(x => x > 0).sort((p, q) => p - q), rd = rs.map(r => r.Received_Date instanceof Date ? +r.Received_Date : NaN).filter(x => x > 0).sort((p, q) => p - q), od = rs.map(r => r.Order_Date instanceof Date ? +r.Order_Date : NaN).filter(x => x > 0).sort((p, q) => p - q);
  const iso = v => v ? new Date(v).toISOString().slice(0, 10) : null;
  console.log('DATE_RANGES', JSON.stringify({ snapshot: a.snapshot, orders: [iso(od[0]), iso(od[od.length - 1])], due: [iso(ds[0]), iso(ds[ds.length - 1])], received: [iso(rd[0]), iso(rd[rd.length - 1])], receivedWithin365: rd.filter(x => (Date.parse(a.snapshot) - x) / 864e5 <= 365).length })); }
{ const fg = e.result.fg || [], ids = fg.map(x => String(x.id)), dup = ids.length - new Set(ids).size, rowsDup = a.rows.length - new Set(a.rows.map(r => r.id)).size;
  const keys = fg[0] ? Object.keys(fg[0]).filter(k => /loc|ware|site|branch/i.test(k)) : [];
  console.log('DUPLICATES', JSON.stringify({ engineItems: fg.length, distinctIds: new Set(ids).size, duplicateIds: dup, analysisRowsDuplicated: rowsDup, locationFields: keys, inventoryRows: (X.utils.sheet_to_json(book.Sheets.Inventory, { defval: null }) || []).length, sumLocations: !!o.sumLocations }));
  const t0 = Date.parse(a.snapshot), age = a.overdue.map(x => x.daysOverdue), band = (lo, hi) => age.filter(d => d > lo && d <= hi).length;
  console.log('OVERDUE_AGE', JSON.stringify({ upTo30: band(0, 30), d31to60: band(30, 60), d61to180: band(60, 180), over180: band(180, 1e9) }));
  const actNow = a.rows.filter(r => r.status === 'Act now'); console.log('ACT_NOW', JSON.stringify({ n: actNow.length, qtyZero: actNow.filter(r => !(r.qty > 0)).length, actions: actNow.reduce((m, r) => (m[r.action] = (m[r.action] || 0) + 1, m), {}) })); }

// changes in demand (19 Dec 2026): the findings, and how products are spread across the measures, to judge the thresholds
{ const DM = ctx.CGDemand, oo = {}; a.rows.forEach(r => { if (r.onOrder != null) oo[r.id] = r.onOrder; }); const d = DM.analyse(e.result, { onOrder: oo }), sh = (e.result.fg || []).map(x => ({ x, s: DM.shift(x) })).filter(z => z.s);
  const band = (lo, hi) => sh.filter(z => z.s.ratio >= lo && z.s.ratio < hi).length;
  console.log('DEMAND_SPREAD', JSON.stringify({ assessed: sh.length, of: (e.result.fg || []).length, histMonths: Math.max(0, ...(e.result.fg || []).map(x => (x.h || []).length)), seasonCheckable: sh.filter(z => z.s.season != null).length,
    ratio: { under06: band(0, 0.6), '0.6-0.8': band(0.6, 0.8), '0.8-1.2': band(0.8, 1.2), '1.2-1.3': band(1.2, 1.3), over13: band(1.3, 99) }, classes: (e.result.fg || []).reduce((m, x) => (m[x.cls] = (m[x.cls] || 0) + 1, m), {}), withForecast: (e.result.fg || []).filter(x => typeof x.bias === 'number').length }));
  for (const f of d.findings) console.log('DEMAND_FINDING', JSON.stringify({ id: f.id, tier: f.tier, confidence: f.confidence, title: anon(f.title), impact: anon(f.impact), evidence: anon(f.evidence), limits: f.limits })); }
{ const DM = ctx.CGDemand, fg = e.result.fg || [];
  console.log('WARNINGS', JSON.stringify((chk.warnings || []).map(w => anon(String(w)).replace(/\d{3,}/g, '#').slice(0, 260))));
  for (const x of fg) { const s = DM.shift(x); if (!s || (s.ratio >= 0.6 && s.ratio < 1.3)) continue;
    console.log('CANDIDATE', anon(x.id), JSON.stringify({ ratio: Math.round(s.ratio * 100) / 100, plan: Math.round(x.m * 10) / 10, last3: s.last3, season: s.season == null ? null : Math.round(s.season * 100) / 100, sev: x.sev, cls: x.cls, oo: x.oo, av: x.av, coverDays: x.cover == null ? null : Math.round(x.cover) })); }
  const cv = fg.map(x => x.cover).filter(v => typeof v === 'number' && isFinite(v)).sort((p, q) => p - q), q = k => cv[Math.floor(k * (cv.length - 1))];
  console.log('COVER_DAYS', JSON.stringify({ n: cv.length, p10: Math.round(q(0.1)), median: Math.round(q(0.5)), p90: Math.round(q(0.9)) }));
  const dh = X.utils.sheet_to_json(book.Sheets['Demand History'], { defval: null }), key = r => r.Item_ID + '|' + (r.Month_Start instanceof Date ? r.Month_Start.toISOString().slice(0, 7) : r.Month_Start), seen = new Map(); dh.forEach(r => seen.set(key(r), (seen.get(key(r)) || 0) + 1));
  const raw = X.utils.sheet_to_json(wb.Sheets['Sales History'] || {}, { defval: null });
  const dhKey = dh[0] ? Object.keys(dh[0]) : [], rk = new Map(); raw.forEach(r => { const k = r.SKU + '|' + (r.Sales_Month instanceof Date ? r.Sales_Month.toISOString().slice(0, 7) : String(r.Sales_Month).slice(0, 7)); rk.set(k, (rk.get(k) || 0) + 1); });
  const whPerSku = new Map(); raw.forEach(r => { const k = String(r.SKU); (whPerSku.get(k) || whPerSku.set(k, new Set()).get(k)).add(String(r.Warehouse_ID)); });
  const tot = raw.reduce((t, r) => t + (+r.Units_Sold || 0), 0), totBuilt = dh.reduce((t, r) => t + (+r.Demand_Qty || +r.Qty || +r.Units || 0), 0);
  console.log('SALES_CHECK', JSON.stringify({ builtColumns: dhKey, rawSkuMonths: rk.size, rawRowsPerSkuMonthMax: Math.max(...rk.values()), warehousesPerSkuMax: Math.max(...[...whPerSku.values()].map(x => x.size)), unitsRaw: tot, unitsBuilt: totBuilt }));
  console.log('SALES_ROWS', JSON.stringify({ builtRows: dh.length, distinctItemMonths: seen.size, rowsPerItemMonthMax: Math.max(...seen.values()), rawRows: raw.length, rawColumns: raw[0] ? Object.keys(raw[0]) : [], salesLinesOption: !!o.salesLines })); }

{ const old = L.oldOpenLines(wb, plan, o); console.log('OLD_LINES_QUESTION', JSON.stringify(old ? { n: old.lines.length, asOf: old.asOf, from: old.asOfFrom, canRecord: old.canRecord, oldestDays: old.lines[0] && old.lines[0].daysOverdue } : null));
  const g = a.rows.filter(r => r.gapDays > 0); console.log('GAPS', JSON.stringify({ products: g.length, critical: a.rows.filter(r => r.sev === 3).length, withOpenOrder: g.filter(r => r.gapNextArrivalDay != null).length, rateRecent: g.filter(r => r.rateBasis === 'recent').length, units: g.reduce((q, r) => q + r.gapUnits, 0) })); }

{ const S = await import('./study-demand-measure.mjs'); console.log('STUDY', JSON.stringify(S.study(e.result.fg))); console.log('VARIANTS', JSON.stringify(S.variants(e.result.fg))); }

{ const oo3 = {}; a.rows.forEach(r => { if (r.onOrder != null) oo3[r.id] = r.onOrder; }); const S = ctx.CGExposure.summarise({ engine: e.result, resale: a, demand: ctx.CGDemand.analyse(e.result, { onOrder: oo3 }) });
  for (const i of S.items) console.log('EXPOSURE', JSON.stringify({ tier: i.tier, key: i.key, value: i.value == null ? null : Math.round(i.value), basis: i.basis, measure: i.measure, products: i.products, refs: i.refs, detail: anon(i.detail) }));
  console.log('EXPOSURE_CONF', JSON.stringify(S.confidence)); const dep = a.findings.find(f => f.id === 'RS-DEPENDENCY-RISK'); console.log('DEPENDENCY', dep ? anon(dep.title + ' | ' + dep.evidence) : 'none');
  console.log('SOURCING', JSON.stringify({ singleSourced: a.rows.filter(r => r.onlySupplier).length, multi: a.rows.filter(r => r.sources > 1).length, none: a.rows.filter(r => !r.sources).length, topSpendShares: a.suppliers.map(s => s.spendShare).filter(v => v != null).sort((p, q) => q - p).slice(0, 5) })); }
