// Customer simulation (11 Dec 2026): realistic, messy and unfamiliar customer workbooks, built in memory from the fictional
// Northstar data, taken through the matching screen's own logic and the engine. Each messy workbook is checked against a clean
// workbook holding the same data: the results must be identical, so the preparation neither loses nor invents anything.
//   W1 wholesaler, report-style export: title and "printed" lines above the headings, "Total"/"Grand Total" rows, codes with
//      trailing spaces and in lower case in the sales, prices as "£1,234.50" text, UK text dates, one row per sale, stock on two
//      warehouse sheets.
//   W2 small retailer with only a sales export and a stock export: no product list, no costs, no allocation.
//   W3 manufacturer whose ERP uses German headings, matched by hand.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-customer-sim.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..'), FIX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const ok = (c, m) => { let v = false, why = '';
  try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message ? e.message : String(e)) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};globalThis.__mrp=()=>mrp();', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
vm.runInContext(read('js/import/customer-matching.js'), ctx, { filename: 'customer-matching.js' });
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S, M = ctx.CGMap, L = M.logic, CDate = vm.runInContext('Date', ctx);
const NS = path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const load = () => X.read(fs.readFileSync(NS), { cellDates: true });
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }); // through a real file
const rows = (wb, n) => X.utils.sheet_to_json(wb.Sheets[n], { defval: null, raw: true });
const run = wb => { const e = E.runEngine({ workbook: rt(wb) }); ctx.__setR(e.result); const mr = ctx.__mrp(); return { e, mr, F: SH.findingsModel() }; };
const sig = r => JSON.stringify({ mrp: r.mr.map(x => [x.x.id, x.st, x.qty, x.val, x.by, x.act]), fg: r.e.result.fg.map(x => [x.id, x.sev, x.cat, x.oh]), t: r.F.totals, f: r.F.rows.map(x => x.id + ':' + x.title) });
const setSheet = (wb, n, rs, hdr) => { wb.Sheets[n] = X.utils.json_to_sheet(rs, Object.assign({ cellDates: true }, hdr ? { header: hdr } : {})); // dates stay dates, as when read from a file
  if (!wb.SheetNames.includes(n)) wb.SheetNames.push(n); };
const planFor = wb => L.initialPlan(wb); // SCIE names: every column matches itself
const G = { gbp: true };
const pad = n => String(n).padStart(2, '0');

// 0. textDate
ok(() => { const a = L.textDate('01/11/2025', 'dmy'); return a.getFullYear() === 2025 && a.getMonth() === 10 && a.getDate() === 1; }, 'day-first text "01/11/2025" is 1 November 2025');
ok(() => L.textDate('2025-11-01', 'ymd').getMonth() === 10 && L.textDate('01/11/25', 'dmy').getFullYear() === 2025, 'year-first and two-digit-year text dates are read');
ok(L.textDate('31/02/2026', 'dmy') === null && L.textDate('13/13/2026', 'dmy') === null && L.textDate('01/11/2025', '') === null && L.textDate('Nov-25', 'dmy') === null, 'impossible dates, unknown formats and text without a chosen format are refused');


const XX = ctx.XLSX, day = d => new CDate(Math.round(d.getTime() / 864e5) * 864e5), ukd = d => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
const base = load(), P = rows(base, 'Products'), D = rows(base, 'Demand History'), FG = rows(base, 'Inventory').filter(r => r.Item_Type === 'Finished_Good');
const setp = (plan, sheet, src, cols, extra) => { const p = plan.find(q => q.sheet === sheet); p.src = src; if (extra) p.extra = extra; for (const [k, v] of Object.entries(cols || {})) p.cols.find(q => q.name === k).src = v; return plan; };
const skip = (plan, names) => { names.forEach(n => { plan.find(p => p.sheet === n).src = L.SKIP; }); return plan; };
const lines = []; D.forEach(r => { const d = day(r.Month_Start), u = r.Units_Sold, a = Math.floor(u / 3); [[3, a], [14, a], [27, u - 2 * a]].forEach(([dd, q]) => { if (q > 0) lines.push({ d: `${pad(dd)}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`, sku: r.SKU, q }); }); });
const half = (r, f, k) => (k ? r[f] - Math.floor(r[f] / 2) : Math.floor(r[f] / 2));
const W1 = messy => { const wb = XX.utils.book_new(), sheet = (title, head, body, total) => { const a = messy ? [[title], ['Printed 31/10/2026 17:05', null, 'Page 1 of 1'], [], head, ...body] : [head, ...body]; if (messy && total) a.push(total); return XX.utils.aoa_to_sheet(a, { cellDates: true }); };
  XX.utils.book_append_sheet(wb, sheet('Product List', ['Stock Code', 'Description', 'Product Group', 'Cost Price', 'Sale Price'], P.map(r => [messy ? r.SKU + '  ' : r.SKU, r.Product_Name, r.Product_Family, messy ? '£' + r.Standard_Cost_GBP.toFixed(2) : r.Standard_Cost_GBP, messy ? '£' + r.Selling_Price_GBP.toLocaleString('en-GB', { minimumFractionDigits: 2 }) : r.Selling_Price_GBP])), 'Products');
  XX.utils.book_append_sheet(wb, sheet('Sales Analysis', ['Inv Date', 'Stock Code', 'Qty'], lines.map(l => [l.d, messy ? l.sku.toLowerCase() : l.sku, messy && l.q >= 1000 ? l.q.toLocaleString('en-GB') : l.q]), ['', 'TOTAL', lines.reduce((s, l) => s + l.q, 0)]), 'Sales');
  for (const [k, site] of [[0, 'Leeds'], [1, 'Bristol']]) XX.utils.book_append_sheet(wb, sheet(`Stock Valuation - ${site}`, ['Stock Code', 'Qty In Stock', 'Qty Allocated', 'Qty On Order', 'Re-order Level', 'Safety Stock', 'Cost Price', 'Warehouse', 'As At'], FG.map(r => [r.Item_ID, half(r, 'On_Hand_Qty', k), half(r, 'Allocated_Qty', k), half(r, 'On_Order_Qty', k), half(r, 'Reorder_Point_Qty', k), half(r, 'Safety_Stock_Qty', k), r.Unit_Cost_GBP, site, ukd(day(r.Snapshot_Date))]), ['Grand Total', FG.reduce((s, r) => s + r.On_Hand_Qty, 0)]), `Stock ${site}`);
  return wb; };
const plan1 = wb => skip(setp(setp(setp(L.initialPlan(wb), 'Products', 'Products', { SKU: 'Stock Code', Product_Name: 'Description', Product_Family: 'Product Group', Standard_Cost_GBP: 'Cost Price', Selling_Price_GBP: 'Sale Price' }),
  'Demand History', 'Sales', { Month_Start: 'Inv Date', SKU: 'Stock Code', Units_Sold: 'Qty' }), 'Inventory', 'Stock Leeds', { Snapshot_Date: 'As At', Item_ID: 'Stock Code', On_Hand_Qty: 'Qty In Stock', Allocated_Qty: 'Qty Allocated', On_Order_Qty: 'Qty On Order', Reorder_Point_Qty: 'Re-order Level', Safety_Stock_Qty: 'Safety Stock', Unit_Cost_GBP: 'Cost Price', Location: 'Warehouse' }, ['Stock Bristol']),
  ['Materials', 'BOM', 'Suppliers', 'Purchase Orders', 'Production Orders']);
const O1 = { gbp: true, productOnly: true, dates: 'dmy', salesLines: true, sumLocations: true };

// W1
{ const m = W1(true), c = W1(false), pm = plan1(m), pc = plan1(c);
  ok(L.headersOf(m.Sheets.Sales).join('|') === 'Inv Date|Stock Code|Qty' && L.headersOf(m.Sheets['Stock Leeds'])[0] === 'Stock Code', 'W1: the heading row is found below the title and "printed" lines');
  const v0 = L.validate(m, pm, O1); ok(v0.warnings.some(w => /match a product only if capitals are ignored \(for example fg001 and FG001\)/.test(w)), 'W1: lower-case codes in the sales are spotted and the "capitals" option is offered', v0.warnings.slice(0, 3));
  const v = L.validate(m, pm, Object.assign({ caseFold: true }, O1));
  ok(v.ok && !v.warnings.some(w => /capitals|is blank in/.test(w)), 'W1: with the option ticked the checks pass, and "Total" rows do not appear as blank cells', v.errors.concat(v.warnings).slice(0, 4));
  ok(v.info.some(i => /Demand History: 1 row without a code or labelled Total left out/.test(i)) && v.info.some(i => /Inventory: 2 rows without a code or labelled Total left out/.test(i)), 'W1: the "Total" rows left out are reported', v.info.filter(i => /left out/.test(i)));
  const rm = run(L.build(m, pm, Object.assign({ caseFold: true }, O1))), rc = run(L.build(c, pc, O1));
  ok(sig(rm) === sig(rc) && rm.e.result.fg.length === 50 && rm.F.rows.length === rc.F.rows.length, 'W1: the messy export gives exactly the same results as the clean one (nothing lost or invented)');
  ok(!rm.e.result.fg.some(x => /total/i.test(x.id) || x.id !== x.id.trim()), 'W1: no "Total" product and no codes with stray spaces'); }

// W2: sales and stock exports only
{ const wb = XX.utils.book_new(); XX.utils.book_append_sheet(wb, XX.utils.json_to_sheet(D.map(r => ({ Period: r.Month_Start, SKU: r.SKU, 'Units Sold': r.Units_Sold })), { cellDates: true }), 'sales_export');
  XX.utils.book_append_sheet(wb, XX.utils.json_to_sheet(FG.map(r => ({ SKU: r.Item_ID, 'Stock on hand': r.On_Hand_Qty, 'On order': r.On_Order_Qty, Snapshot: ukd(day(r.Snapshot_Date)) }))), 'stock_export');
  const plan = L.initialPlan(wb), sug = Object.fromEntries(plan.map(p => [p.sheet, p.srcSuggest]));
  ok(sug['Demand History'] === 'sales_export' && sug.Inventory === 'stock_export', 'W2: export sheet names are suggested for the right parts (sales, stock)', sug);
  setp(plan, 'Demand History', 'sales_export', { Month_Start: 'Period', SKU: 'SKU', Units_Sold: 'Units Sold' }); setp(plan, 'Inventory', 'stock_export', { Item_ID: 'SKU', On_Hand_Qty: 'Stock on hand', On_Order_Qty: 'On order', Snapshot_Date: 'Snapshot', Allocated_Qty: L.ZERO });
  skip(plan, ['Products', 'Materials', 'BOM', 'Suppliers', 'Purchase Orders', 'Production Orders']);
  const o = { gbp: true, productOnly: true, dates: 'dmy' }, v = L.validate(wb, plan, o);
  ok(v.ok && v.info.some(i => /Products: not supplied/.test(i)) && v.info.some(i => /50 product codes taken from the sales and stock/.test(i)), 'W2: without a product list the analysis can go ahead, and the screen says products come from the codes', v.errors.concat(v.info).slice(0, 4));
  const r = run(L.build(wb, plan, o)), t = JSON.stringify(r.F.rows), rec = SH.recheckRecord();
  ok(r.e.result.fg.length === 50 && r.e.result.fg.every(x => x.sev != null || x.naWhy) && r.F.rows.some(x => x.id === 'DATA-HIGH') && (r.e.result.dq || []).some(q => q.sev === 'High' && /Missing or zero cost/.test(q.msg)) && !/NaN|undefined|sell about £0 |£0 at recorded/.test(t), 'W2: all 50 products get a risk class; the missing costs are a serious data issue; findings carry no NaN, "undefined" or £0 for unknown values');
  ok(rec.kpis.inventoryValue === null && rec.kpis.salesAtRisk === null, 'W2: stock and sales values are unknown (no costs or prices), not £0', rec.kpis); }

// W3: German headings matched by hand
{ const wb = XX.utils.book_new(), T = (n, mm) => XX.utils.book_append_sheet(wb, XX.utils.json_to_sheet(rows(base, n).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [mm[k] || k, v]))), { cellDates: true }), n);
  T('Products', { SKU: 'Artikelnummer', Product_Name: 'Bezeichnung', Product_Family: 'Warengruppe', Standard_Cost_GBP: 'Herstellkosten', Selling_Price_GBP: 'Verkaufspreis' });
  T('Demand History', { Month_Start: 'Monat', SKU: 'Artikelnummer', Units_Sold: 'Absatzmenge' });
  T('Inventory', { Snapshot_Date: 'Stichtag', Item_ID: 'Materialnummer', On_Hand_Qty: 'Bestand', Allocated_Qty: 'Reserviert', On_Order_Qty: 'Bestellt', Reorder_Point_Qty: 'Meldebestand', Safety_Stock_Qty: 'Sicherheitsbestand', Unit_Cost_GBP: 'Stueckkosten', Item_Type: 'Materialart' });
  for (const n of ['Materials', 'BOM', 'Suppliers', 'Purchase Orders', 'Production Orders']) XX.utils.book_append_sheet(wb, base.Sheets[n], n);
  const plan = L.initialPlan(wb); plan.forEach(p => { if (!p.src && p.srcSuggest) p.src = p.srcSuggest; p.cols.forEach(c => { if (!c.src && c.suggest) c.src = c.suggest; }); });
  setp(plan, 'Products', 'Products', { SKU: 'Artikelnummer', Product_Name: 'Bezeichnung', Product_Family: 'Warengruppe', Standard_Cost_GBP: 'Herstellkosten', Selling_Price_GBP: 'Verkaufspreis' });
  setp(plan, 'Demand History', 'Demand History', { Month_Start: 'Monat', SKU: 'Artikelnummer', Units_Sold: 'Absatzmenge' });
  setp(plan, 'Inventory', 'Inventory', { Snapshot_Date: 'Stichtag', Item_ID: 'Materialnummer', On_Hand_Qty: 'Bestand', Allocated_Qty: 'Reserviert', On_Order_Qty: 'Bestellt', Reorder_Point_Qty: 'Meldebestand', Safety_Stock_Qty: 'Sicherheitsbestand', Unit_Cost_GBP: 'Stueckkosten', Item_Type: 'Materialart' });
  const v = L.validate(wb, plan, { gbp: true }); ok(v.ok, 'W3: unfamiliar (German) headings can be matched by hand and pass the checks', v.errors.slice(0, 3));
  const r = run(L.build(wb, plan, { gbp: true })), ref = run(load());
  ok(sig(r) === sig(ref) && r.F.rows.map(x => x.id).join() === ref.F.rows.map(x => x.id).join(), 'W3: results identical to the same workbook with SCIE\'s own headings'); }

// plain sheets keep row 1 as the heading row (no change for tidy exports)
{ const wb = load(); ok(L.headersOf(wb.Sheets.Products)[0] === 'SKU' && L.headersOf(wb.Sheets.Inventory)[0] === 'Snapshot_Date', 'a tidy sheet keeps row 1 as its heading row'); }

console.log(`\ncustomer-sim: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
