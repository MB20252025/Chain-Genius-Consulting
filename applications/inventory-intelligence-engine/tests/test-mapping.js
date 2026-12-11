#!/usr/bin/env node
/* Customer column matching (first customer release, 8 Dec 2026): js/import/customer-matching.js.
 * A customer-style copy of the fictional Northstar workbook is made with different sheet names, different column names, an extra
 * column and its columns in a different order. The checks prove that:
 *  - a workbook already in SCIE's format is recognised and goes straight through (the original import path);
 *  - only same-name matches (ignoring case, spaces, punctuation) are selected automatically; alternative names are suggested only;
 *  - after the customer accepts suggestions and confirms the rest, the rebuilt workbook gives EXACTLY the same engine results as the
 *    original (MRP rows, findings totals, health classes);
 *  - validation blocks missing required information and explains recommended gaps; blank safety stock stays blank (items Not
 *    Assessed, never zero); number text such as "1,200" becomes a number while non-numbers stay as they are; percentages given as
 *    whole numbers in the scrap column are refused; a sheet the customer does not have is accepted only when they say so;
 *  - "None allocated (0)" is used only when the customer chooses it.
 * Fixtures are read only. Run from tests/: NODE_PATH=<pinned node_modules> node test-mapping.js
 */
'use strict';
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
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} }; // the screen module needs a document; no #f input here, so it does not hook
vm.runInContext(read('js/import/customer-matching.js'), ctx, { filename: 'mapping.js' });
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S, M = ctx.CGMap, L = M.logic;
const NS = path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const load = () => X.read(fs.readFileSync(NS), { cellDates: true });
const run = wb => { const e = E.runEngine({ workbook: wb }); ctx.__setR(e.result); const mr = ctx.__mrp(); return { e, mr, F: SH.findingsModel() }; };
const sig = r => JSON.stringify({ mrp: r.mr.map(x => [x.x.id, x.st, x.qty, x.val, x.by, x.act]), fg: r.e.result.fg.map(x => [x.id, x.sev, x.cat]), t: r.F.totals });

// customer-style copy: other names, other order, an extra column
const REN = {
  Products: ['Product List', { SKU: 'Product Code', Product_Name: 'Description', Product_Family: 'Category', Unit_of_Measure: 'UOM', Standard_Cost_GBP: 'Cost', Selling_Price_GBP: 'Price', Active_YN: 'Active' }],
  Materials: ['Raw Materials', { Material_ID: 'Part Number', Material_Name: 'Description', Unit_of_Measure: 'UOM', Standard_Cost_GBP: 'Unit Cost', Default_Supplier_ID: 'Vendor', Lead_Time_Days: 'Lead Time', Minimum_Order_Qty: 'MOQ', Active_YN: 'Active' }],
  BOM: ['Bill of Materials', { SKU: 'Parent', Material_ID: 'Component', Qty_Per_Finished_Unit: 'Qty Per', Scrap_Factor_Pct: 'Scrap' }],
  'Demand History': ['Sales History', { Month_Start: 'Period', SKU: 'Product Code', Units_Sold: 'Qty Sold', Customer_Orders: 'Orders', Forecast_Units: 'Forecast' }],
  Inventory: ['Stock', { Snapshot_Date: 'As At', Item_Type: 'Type', Item_ID: 'Item Code', On_Hand_Qty: 'On Hand', Allocated_Qty: 'Allocated', On_Order_Qty: 'On Order', Reorder_Point_Qty: 'Reorder Level', Safety_Stock_Qty: 'Safety Stock', Unit_Cost_GBP: 'Unit Cost', Location: 'Warehouse' }],
  Suppliers: ['Vendors', { Supplier_ID: 'Vendor Code', Supplier_Name: 'Vendor Name', Country: 'Country', Standard_Lead_Time_Days: 'Lead Time', Payment_Terms: 'Terms', Active_YN: 'Active' }],
  'Purchase Orders': ['PO Lines', { PO_ID: 'PO Number', Supplier_ID: 'Vendor', Material_ID: 'Part Number', Order_Date: 'Date Ordered', Promised_Date: 'Due Date', Received_Date: 'Date Received', Ordered_Qty: 'Qty Ordered', Received_Qty: 'Qty Received', Unit_Cost_GBP: 'Unit Price', PO_Status: 'Status' }],
  'Production Orders': ['Works Orders', { Production_Order_ID: 'Job Number', SKU: 'Product Code', Planned_Start_Date: 'Start Date', Planned_Finish_Date: 'Finish Date', Actual_Start_Date: 'Actual Start', Actual_Finish_Date: 'Actual Finish', Planned_Qty: 'Quantity', Completed_Qty: 'Qty Completed', Production_Line_ID: 'Line', Order_Status: 'Job Status' }]
};
function customer(tweak) {
  const src = load(), out = X.utils.book_new();
  for (const [sn, [nn, ren]] of Object.entries(REN)) {
    let rows = X.utils.sheet_to_json(src.Sheets[sn], { defval: null, raw: true }).map(r => { const o = { Notes: '' }; for (const k of Object.keys(r).reverse()) o[ren[k] || k] = r[k]; return o; });
    if (tweak) rows = tweak(sn, rows) || rows;
    X.utils.book_append_sheet(out, X.utils.json_to_sheet(rows), nn);
  }
  return X.read(X.write(out, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }); // through a real file, as in the browser
}
const accept = plan => { for (const p of plan) { if (!p.src && p.srcSuggest) p.src = p.srcSuggest; } return plan; };
const replan = (wb, plan) => plan.map((p, i) => { if (!p.src || p.src === L.SKIP) return p; const hs = L.headersOf(wb.Sheets[p.src]); return Object.assign(p, { cols: M.SPEC[i].cols.map(c => { const g = L.suggestCol(c, hs); return { name: c.name, src: g.pick || g.suggest || null, how: g.how, suggest: g.suggest || null }; }) }); });
const pick = (plan, sheet, name, v) => { plan.find(p => p.sheet === sheet).cols.find(c => c.name === name).src = v; };

// 1. specification covers the engine's eight sheets and every Northstar column
const base = load();
ok(M.SPEC.map(s => s.sheet).join() === 'Products,Materials,BOM,Demand History,Inventory,Suppliers,Purchase Orders,Production Orders', 'the eight sheets SCIE reads, in order');
ok(M.SPEC.every(s => L.headersOf(base.Sheets[s.sheet]).every(h => s.cols.some(c => c.name === h))), 'every Northstar column has a field in the matching screen');
// 2. SCIE-format workbooks go straight through
ok(L.exactMatch(base), 'a workbook already in SCIE format is recognised (original import path, unchanged)');
const cw = customer();
ok(!L.exactMatch(cw), 'a customer-style workbook is sent to the matching screen');
// 3. automatic selection only for same names
const plan0 = L.initialPlan(cw);
ok(plan0.every(p => !p.src), 'no customer sheet is selected automatically when its name differs (sheets are only suggested)');
ok(plan0.find(p => p.sheet === 'BOM').srcSuggest === 'Bill of Materials' && plan0.find(p => p.sheet === 'Demand History').srcSuggest === 'Sales History' && plan0.find(p => p.sheet === 'Production Orders').srcSuggest === 'Works Orders', 'common alternative sheet names are suggested');
const plan1 = accept(L.initialPlan(cw)).map((p, i) => { const hs = L.headersOf(cw.Sheets[p.src]); return Object.assign(p, { cols: M.SPEC[i].cols.map(c => { const g = L.suggestCol(c, hs); return { name: c.name, src: g.pick, how: g.how, suggest: g.suggest || null }; }) }); });
const autos = plan1.flatMap(p => p.cols.filter(c => c.src).map(c => ({ c, p })));
ok(autos.every(({ c }) => L.norm(c.src) === L.norm(c.name) || L.norm(c.src) === L.norm(M.SPEC.find(s => s.cols.some(q => q.name === c.name)).cols.find(q => q.name === c.name).label)), `only same-name columns are selected automatically (${autos.length}: ${autos.map(a => a.c.src).join(', ')})`);
ok(plan1.find(p => p.sheet === 'Inventory').cols.find(c => c.name === 'Safety_Stock_Qty').suggest === 'Safety Stock' && !plan1.find(p => p.sheet === 'Inventory').cols.find(c => c.name === 'Safety_Stock_Qty').src, 'a likely match ("Safety Stock") is suggested but not selected until accepted');
const v1 = L.validate(cw, plan1);
ok(!v1.ok && v1.errors.some(x => /Product code" is required/.test(x)), 'continuing without the required matches is blocked, with a plain message');
// 4. accept suggestions, confirm the rest: identical engine results
const plan2 = replan(cw, accept(L.initialPlan(cw)));
const missing = plan2.flatMap(p => p.cols.filter(c => !c.src).map(c => p.sheet + '.' + c.name));
ok(true, `after accepting suggestions, fields still to choose by hand: ${missing.join(', ') || 'none'}`);
pick(plan2, 'Purchase Orders', 'Supplier_ID', 'Vendor'); pick(plan2, 'Purchase Orders', 'Material_ID', 'Part Number');
for (const p of plan2) for (const c of p.cols) if (!c.src) { const r = REN[p.sheet][1][c.name]; if (r) c.src = r; }
const v2 = L.validate(cw, plan2);
ok(v2.ok, `the confirmed matching passes the checks (${v2.errors.join(' | ') || 'no errors'})`);
const out2 = L.build(cw, plan2), a = run(load()), b = run(X.read(X.write(out2, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }));
ok(sig(a) === sig(b), 'the matched customer workbook gives exactly the same results as the original (MRP, health classes, findings totals)');
ok(Math.round(b.F.totals.uniqueSalesGBP) === 1010247 && Math.round(b.F.totals.newOrderSpendGBP) === 1988107, 'headline figures unchanged after matching (£1,010,247; £1,988,107)');
// 5. blanks, text numbers, bad values
const cw3 = customer((sn, rows) => { if (sn === 'Inventory') { const rm = rows.findIndex(r => r.Type === 'Raw_Material'); rows[rm]['Safety Stock'] = null; rows[1]['Safety Stock'] = ''; rows[2]['On Hand'] = '1,200'; rows[3]['Unit Cost'] = 'n/a'; } return rows; });
const plan3 = JSON.parse(JSON.stringify(plan2));
const v3 = L.validate(cw3, plan3);
ok(v3.ok && v3.warnings.some(x => /safety stock is blank in 2 of/.test(x) && /not treated as zero/.test(x)), 'blank safety stock is explained: Not Assessed, never zero');
ok(v3.warnings.some(x => /1 value in "Unit Cost" is not a number/.test(x) && /treated as missing, not as zero/.test(x)), 'a non-number is explained and kept as missing, not zero');
const out3 = L.build(cw3, plan3), inv3 = X.utils.sheet_to_json(out3.Sheets.Inventory, { defval: null, raw: true });
ok(inv3[2].On_Hand_Qty === 1200 && inv3[1].Safety_Stock_Qty === '' && inv3[3].Unit_Cost_GBP === 'n/a', 'number text "1,200" becomes 1200; blanks stay blank; "n/a" is passed on unchanged for the engine to report');
const r3 = run(X.read(X.write(out3, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true })), rmId = inv3.find(r => r.Item_Type === 'Raw_Material' && r.Safety_Stock_Qty === null).Item_ID, row0 = r3.mr.find(x => x.x.id === rmId);
ok(inv3[0].Safety_Stock_Qty !== undefined && row0 && row0.st === 'Not Assessed' && /customer-recorded safety stock is blank \(not treated as zero\)/.test(JSON.stringify(row0)), `the material with blank safety stock (${rmId}) gets no ordering advice (Not Assessed), never an order based on zero`);
ok(r3.e.result.dq.some(x => x.sheet === 'Inventory' && /Missing values in Safety_Stock_Qty/.test(x.msg)), 'blank safety stock is listed under Data quality');
// 5b. text dates are refused with a plain explanation, as the analysis itself refuses them (fixed 11 Dec 2026: UK text dates passed this check)
{ const cwd = customer((sn, rows) => { if (sn === 'Demand History') rows.forEach(r => { const d = r.Period; r.Period = String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear(); }); return rows; });
  const vd = L.validate(cwd, JSON.parse(JSON.stringify(plan2)));
  ok(!vd.ok && vd.errors.some(x => /Demand History: 600 values in "Period" are text, not an Excel date/.test(x) && /01\/11\/2025 could be 1 November or 11 January/.test(x)), 'text dates in a required date column are refused with a plain explanation (not read month-first)'); }
// 6. scrap as whole-number percentages is refused
const cw4 = customer((sn, rows) => { if (sn === 'BOM') rows[0].Scrap = 2; return rows; });
ok(!L.validate(cw4, JSON.parse(JSON.stringify(plan2))).ok, 'a scrap value of 2 (meaning 2%) is refused with an explanation, not guessed');
// 7. allocated stock not held, production orders not held
const cw5 = customer((sn, rows) => (sn === 'Inventory' ? rows.map(r => { const o = { ...r }; delete o.Allocated; return o; }) : rows));
const plan5 = JSON.parse(JSON.stringify(plan2)); pick(plan5, 'Inventory', 'Allocated_Qty', null); plan5.find(p => p.sheet === 'Production Orders').src = L.SKIP;
ok(!L.validate(cw5, plan5).ok, 'allocated stock is required: without a column or an explicit choice the check fails');
pick(plan5, 'Inventory', 'Allocated_Qty', L.ZERO);
const v5 = L.validate(cw5, plan5), out5 = L.build(cw5, plan5);
ok(v5.ok && v5.info.some(x => /set to none \(0\) for every row, as you chose/.test(x)) && v5.info.some(x => /Production Orders: not supplied/.test(x)), 'explicit "None allocated (0)" and "I don\'t have this" are accepted and stated');
const inv5 = X.utils.sheet_to_json(out5.Sheets.Inventory, { defval: null, raw: true });
ok(inv5.every(r => r.Allocated_Qty === 0) && X.utils.sheet_to_json(out5.Sheets['Production Orders']).length === 0, 'zero allocation only where chosen; a header-only production sheet is passed on');
let r5 = null; ok(() => (r5 = run(X.read(X.write(out5, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }))) && r5.e.result.dq.some(x => x.sheet === 'Production Orders' && /empty/i.test(x.msg)), 'the analysis runs without production orders and reports the sheet as empty');
// 8. customer data without material names (or with numeric names) is analysed, not stopped (fixed 8 Dec 2026: it used to throw)
{ const w = load(), rows = X.utils.sheet_to_json(w.Sheets.Materials, { defval: null, raw: true }), hs = Object.keys(rows[0]); rows[0].Material_Name = null; rows[1].Material_Name = 12345;
  w.Sheets.Materials = X.utils.json_to_sheet(rows, { header: hs }); let r = null;
  ok(() => (r = run(w)) && r.e.result.rm.length === 100 && r.e.result.dq.some(x => /Missing values in Material_Name/.test(x.msg)), 'blank or numeric material names no longer stop the analysis; the blank is reported under Data quality');
  const w2 = load(), rows2 = X.utils.sheet_to_json(w2.Sheets.Materials, { defval: null, raw: true }).map(r => { const o = { ...r }; delete o.Material_Name; return o; });
  w2.Sheets.Materials = X.utils.json_to_sheet(rows2); ok(() => run(w2).e.result.rm.length === 100, 'a Materials sheet with no name column at all is analysed'); }
// 9. a workbook with SCIE's sheet names keeps the original route even when a column is missing (X1 integrity reports it)
{ const w = load(), rows = X.utils.sheet_to_json(w.Sheets.Inventory, { defval: null, raw: true }).map(r => { const o = { ...r }; delete o.Allocated_Qty; return o; }); w.Sheets.Inventory = X.utils.json_to_sheet(rows);
  ok(L.exactMatch(w), 'SCIE-named sheets with a missing column take the original route (handled by the established import checks)'); }
ok(L.isExcel(fs.readFileSync(NS).buffer.slice(fs.readFileSync(NS).byteOffset)) && !L.isExcel(new TextEncoder().encode('a,b\n1,2').buffer), 'only real Excel files are offered the matching screen; text and corrupted files keep the original error messages');
// 10. other fixtures in SCIE format still go straight through
const fx = fs.readdirSync(path.join(FIX, 'suppliers')).filter(f => /\.xlsx$/.test(f)).slice(0, 5);
ok(fx.every(f => L.exactMatch(X.read(fs.readFileSync(path.join(FIX, 'suppliers', f)), { cellDates: true }))), `SCIE-format fixtures are recognised (${fx.length} checked)`);
console.log(`\nmapping: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
