// Runs a workbook through the same steps as a report (19 Dec 2026): matching with every suggestion accepted in memory (as a
// customer confirming them), the goods-received link and the stock-at-several-locations reading where the file shows them, the
// customer's answer on old open orders if given, build, the SCIE engine, then the reseller and demand analyses.
// Read-only: the workbook passed in is the in-memory copy; nothing is written anywhere.
import fs from 'node:fs'; import vm from 'node:vm';
const ROOT = process.env.SCIE_ROOT || new URL('../../', import.meta.url).pathname, // SCIE_ROOT: check another build (e.g. the live commit)
  APP = ROOT + 'applications/inventory-intelligence-engine/', read = f => fs.readFileSync(f, 'utf8');
export function loadScie() {
  const ctx = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Buffer, console, Date }); ctx.globalThis = ctx;
  vm.runInContext(read(APP + 'assets/xlsx.mini.min.js'), ctx);
  vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read(APP + 'js/' + n + '.js')).join('\n') + ';globalThis.__E=CGEngine;', ctx, { filename: 'engine' });
  ctx.window = ctx; ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} }; ctx.CG = { esc: s => String(s), api: async () => ({ rules: [] }) };
  for (const f of ['js/import/customer-matching.js', 'js/import/data-intel.js', 'js/resale/resale-ordering.js', 'js/analysis/demand-signals.js', 'js/analysis/exposure.js']) vm.runInContext(read(APP + f), ctx, { filename: f });
  vm.runInContext(read(ROOT + 'platform/public/js/intake.js'), ctx, { filename: 'intake.js' });
  return ctx;
}
export function analyseWorkbook(ctx, wb, extra = {}) {
  const X = ctx.XLSX, IN = ctx.CGIntake, I = ctx.CGIntel, L = ctx.CGMap.logic, RS = ctx.CGResale, DM = ctx.CGDemand, E = ctx.__E;
  const o = Object.assign({ gbp: true, productOnly: true }, extra.opts || {});
  o.receipts = [...new Set([...(o.receipts || []), ...wb.SheetNames.filter(n => I.receiptLinks(wb, n))])]; IN.applyWide(wb, o);
  const plan = IN.plan(wb, null, null, extra.pkg || 'diagnostic-stock').plan, po = plan.find(p => p.sheet === 'Purchase Orders');
  if (po) [['Received_Qty', /qty|unit|quant/i], ['Received_Date', /date/i]].forEach(([f, re]) => { const c = po.cols.find(x => x.name === f), h = L.headersOf(wb.Sheets[po.src] || {}).find(x => / \(from /.test(x) && re.test(x)); if (c && !c.src && h) Object.assign(c, { src: h, how: 'linked' }); });
  const ml = L.multiLocation(wb, plan); if (ml && ml.pure && o.sumLocations === undefined) o.sumLocations = true;
  I.assess(wb, plan); plan.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const old = L.oldOpenLines(wb, plan, o); if (extra.oldLines === 'all' && old) o.oldLines = { decided: true, notComing: old.lines.map(l => l.key), total: old.lines.length, at: 'test' };
  const chk = IN.check(wb, plan, o), built = IN.build(wb, plan, o), book = X.read(built, { type: 'array', cellDates: true }), e = E.runEngine({ workbook: book });
  if (!e || !e.result) return { plan, chk, old, error: e && e.errors };
  const rows = book.Sheets[RS.SHEET] ? X.utils.sheet_to_json(book.Sheets[RS.SHEET], { defval: null }) : [];
  const resale = RS.analyse(e.result, rows, RS.optionsFromBook ? RS.optionsFromBook(book, X) : ((b, X) => { const o = { supplierLead: {}, supplierNames: {}, productSupplier: {} }; (b.Sheets.Suppliers ? X.utils.sheet_to_json(b.Sheets.Suppliers, { defval: null }) : []).forEach(r => { if (r.Supplier_ID != null) { o.supplierLead[r.Supplier_ID] = r.Standard_Lead_Time_Days; o.supplierNames[r.Supplier_ID] = r.Supplier_Name; } }); (b.Sheets[RS.SUPPLIER_SHEET] ? X.utils.sheet_to_json(b.Sheets[RS.SUPPLIER_SHEET], { defval: null }) : []).forEach(r => { if (r.SKU != null) o.productSupplier[String(r.SKU).trim()] = r.Supplier; }); return o; })(book, X) /* the reading before 20 Dec 2026, for checks of older builds */), onOrder = {}; (resale.rows || []).forEach(r => { if (r.onOrder != null) onOrder[r.id] = r.onOrder; });
  const demand = DM.analyse(e.result, { onOrder });
  return { plan, chk, old, opts: o, built, engine: e.result, resale, demand, exposure: ctx.CGExposure.summarise({ engine: e.result, resale, demand }) };
}
