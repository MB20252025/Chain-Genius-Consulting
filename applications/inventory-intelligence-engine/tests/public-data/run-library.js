#!/usr/bin/env node
/* Public dataset library runner (12 Dec 2026). Takes each downloaded public dataset (cache OUTSIDE the repository) through the
 * same path as a customer workbook: customer-style export (converters.js) -> the matching screen's own logic, with the choices a
 * consultant would make -> the engine -> findings. It records what worked, what failed and what SCIE could not handle, in
 * <cache>/library-results.json (outside the repository) and on screen. Sources, licences and real-or-synthetic status are in
 * sources.json; the library record is LIBRARY.md.
 *
 * The checks here are robustness and honesty checks (nothing crashes, no NaN or "undefined" reaches a finding, unknowns are never
 * £0, every item is classified or Not Assessed with its reason, results are plausible against the source). They are NOT
 * expected-figure checks, and a synthetic source is never evidence of real-world performance.
 *
 * Run: NODE_PATH=<pinned test node_modules> PUBLIC_DATA_DIR=<cache> node tests/public-data/run-library.js
 * Exit: 0 all reachable datasets passed their checks; 1 a check failed; 3 nothing could be run.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os'), cp = require('child_process');
const APP = path.resolve(__dirname, '..', '..'), CONV = require('./converters.js');
const CACHE = process.env.PUBLIC_DATA_DIR || path.join(os.tmpdir(), 'scie-public-data');
if (path.resolve(CACHE).startsWith(path.resolve(APP, '..', '..'))) { console.log('ERROR: the cache folder must be outside the repository'); process.exit(2); }
const SOURCES = JSON.parse(fs.readFileSync(path.join(__dirname, 'sources.json'), 'utf8')).sources;
let pass = 0, fail = 0, blocked = 0; const results = [];
const ok = (c, m, d) => { let v = false, why = ''; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message || e) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); return v; };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8'), fin = v => typeof v === 'number' && isFinite(v);

// engine + matching logic, loaded exactly as the node tests load them
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};globalThis.__mrp=()=>mrp();', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
vm.runInContext(read('js/import/customer-matching.js'), ctx, { filename: 'customer-matching.js' });
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S, L = ctx.CGMap.logic;
const book = sheets => { const wb = X.utils.book_new(); for (const [n, rows] of Object.entries(sheets)) X.utils.book_append_sheet(wb, rows.length ? X.utils.json_to_sheet(rows) : X.utils.aoa_to_sheet([['(empty)']]), n.slice(0, 31)); return X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }); };
const run = wb => { const t0 = Date.now(), e = E.runEngine({ workbook: X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }) }); ctx.__setR(e.result); const F = SH.findingsModel(), M = ctx.__mrp(); return { e, F, M, rec: SH.recheckRecord(), ms: Date.now() - t0 }; };
const plan = (wb, map, skip) => { const p = L.initialPlan(wb); for (const [sheet, [src, cols, extra]] of Object.entries(map)) { const q = p.find(x => x.sheet === sheet); q.src = src; if (extra) q.extra = extra; for (const [k, v] of Object.entries(cols)) { const c = q.cols.find(x => x.name === k); if (!c) throw new Error(`${sheet}: no SCIE column ${k}`); c.src = v; } }
  (skip || []).forEach(n => { p.find(x => x.sheet === n).src = L.SKIP; }); return p; };
function fetchGit(id, repo, commit, paths) { const dir = path.join(CACHE, id), git = (...a) => cp.execFileSync('git', ['-C', dir, ...a], { stdio: 'pipe', timeout: 900000 }).toString().trim();
  try { if (!fs.existsSync(path.join(dir, '.git'))) { fs.mkdirSync(CACHE, { recursive: true }); cp.execFileSync('git', ['clone', '-q', '--filter=blob:none', '--no-checkout', repo, dir], { stdio: 'pipe', timeout: 900000 }); }
    // only the folders this library uses: the Microsoft samples repository is several gigabytes
    for (const p of paths) if (!fs.existsSync(path.join(dir, p))) git('checkout', '-q', commit, '--', p);
    const at = git('rev-parse', 'HEAD'); if (at !== commit && git('rev-parse', commit + '^{commit}') !== commit) return null; return dir; } catch (e) { return null; } }

// common honesty checks on one analysis, and a summary row for the library record
function analyse(label, wb, p, opts, extra) {
  const t0 = Date.now(), v = L.validate(wb, p, opts), row = { label, real: extra.real, ok: v.ok, errors: v.errors, warnings: v.warnings.slice(0, 12), info: v.info.filter(i => /left out|taken from|combined|added up|not supplied/.test(i)).slice(0, 12) };
  console.log(`\n-- ${label}  (${extra.real ? 'REAL data' : 'SYNTHETIC data: a stress test, not real-world evidence'})`);
  if (!ok(v.ok, `${label}: passes the matching checks with the consultant's choices`, v.errors.slice(0, 4))) { results.push(row); return null; }
  let r; try { r = run(L.build(wb, p, opts)); } catch (e) { ok(false, `${label}: the analysis runs`, String(e && e.stack || e).slice(0, 300)); results.push(row); return null; }
  const R0 = r.e.result, items = [...R0.fg, ...R0.rm], text = JSON.stringify(r.F.rows);
  ok(items.length > 0 && R0.fg.length > 0, `${label}: the analysis runs (${R0.fg.length} products, ${R0.rm.length} materials, ${r.ms} ms)`);
  ok(!/NaN|undefined|Infinity/.test(text) && !/£0 at recorded|sell about £0 |Suggested new orders: £0\b/.test(text), `${label}: findings contain no NaN, "undefined" or £0 for an unknown`, (text.match(/.{50}(NaN|undefined|Infinity|£0 ).{20}/) || [''])[0]);
  ok(Object.values(r.rec.kpis).every(x => x === null || fin(x)), `${label}: every headline figure is a number or unknown`, r.rec.kpis);
  const bad = items.filter(x => x.sev == null && !(x.naWhy || (x.na && x.na.length)) && !x.assess);
  ok(!bad.length, `${label}: every item has a risk class or is Not Assessed with a reason`, bad.slice(0, 5).map(x => x.id));
  const sev = k => items.filter(x => x.sev === k).length, st = k => r.M.filter(m => m.st === k).length;
  Object.assign(row, { seconds: Math.round((Date.now() - t0) / 100) / 10, products: R0.fg.length, materials: R0.rm.length, critical: sev(3), high: sev(2), medium: sev(1), low: sev(0), notAssessed: items.filter(x => x.sev == null).length,
    mrp: { orderNow: st('ORDER NOW'), orderSoon: st('Order soon'), notAssessed: st('Not Assessed') }, suppliersScored: (R0.sup || []).filter(s => s.cat && !/Not Assessed/.test(s.cat)).length, suppliers: (R0.sup || []).length,
    leadTimeSources: items.reduce((o, x) => { const k = String((x.ltInfo && x.ltInfo.source) || x.ltSrc || 'none').split(' ')[0]; o[k] = (o[k] || 0) + 1; return o; }, {}),
    dataIssuesHigh: (R0.dq || []).filter(q => q.sev === 'High').map(q => `${q.sheet}: ${q.msg}`).slice(0, 8), findings: r.F.rows.map(x => `${x.tier}: ${x.title}`) });
  results.push(row); return { r, row };
}

// ---- 1. AdventureWorks: fictional manufacturer (Microsoft sample database) ----------------------------------------------------
{ const s = SOURCES.find(x => x.id === 'adventureworks'), dir = s && fetchGit('microsoft_sql-server-samples', s.repository, s.commit, ['samples/databases/adventure-works/oltp-install-script']);
  if (!dir || !fs.existsSync(path.join(CACHE, 'aw-columns.json'))) { blocked++; console.log('BLOCKED: adventureworks (repository or column list not available)'); }
  else for (const [flatten, itemPolicy] of [[false, false], [true, false], [true, true]]) {
    const c = CONV.adventureWorks(dir, { flatten }), wb = book(c.sheets);
    const p = plan(wb, {
      Products: ['Product Master', { SKU: 'Product No', Product_Name: 'Name', Product_Family: 'Subcategory', Standard_Cost_GBP: 'Standard Cost', Selling_Price_GBP: 'List Price', Made_or_Bought: 'Make or Buy' }],
      Materials: ['Components', { Material_ID: 'Component No', Material_Name: 'Name', Standard_Cost_GBP: 'Standard Cost', Default_Supplier_ID: 'Vendor', Lead_Time_Days: 'Avg Lead Time', Minimum_Order_Qty: 'Min Order Qty' }],
      BOM: ['Bill of Materials', { SKU: 'Assembly No', Material_ID: 'Component No', Qty_Per_Finished_Unit: 'Qty Per' }],
      'Demand History': ['Sales Order Lines', { Month_Start: 'Order Date', SKU: 'Product No', Units_Sold: 'Order Qty' }],
      Inventory: ['Inventory by Location', { Snapshot_Date: 'Stock Date', Item_Type: 'Type', Item_ID: 'Product No', On_Hand_Qty: 'Quantity', Allocated_Qty: L.ZERO, On_Order_Qty: 'On Order', Reorder_Point_Qty: 'Reorder Point', Safety_Stock_Qty: 'Safety Stock Level', Unit_Cost_GBP: 'Standard Cost', Location: 'Location' }],
      Suppliers: ['Vendors', { Supplier_ID: 'Vendor ID', Supplier_Name: 'Vendor Name' }],
      'Purchase Orders': ['Purchase Order Lines', { PO_ID: 'PO Number', Supplier_ID: 'Vendor', Material_ID: 'Component No', Order_Date: 'Order Date', Promised_Date: 'Due Date', Received_Date: 'Ship Date', Ordered_Qty: 'Order Qty', Received_Qty: 'Received Qty', Unit_Cost_GBP: 'Unit Price', PO_Status: 'Status' }],
      'Production Orders': ['Work Orders', { Production_Order_ID: 'Work Order', SKU: 'Product No', Planned_Start_Date: 'Start Date', Planned_Finish_Date: 'Due Date', Actual_Start_Date: 'Start Date', Actual_Finish_Date: 'End Date', Planned_Qty: 'Order Qty', Completed_Qty: 'Stocked Qty', Order_Status: 'Status' }] });
    const label = (flatten ? 'AdventureWorks, bill of materials flattened to purchased parts (consultant preparation)' : 'AdventureWorks, multi-level bill of materials as exported') + (itemPolicy ? ', reorder point and safety stock used once per item' : '');
    const opts = { gbp: true, dates: 'ymd', salesLines: true, sumLocations: true, itemPolicy }, v0 = L.validate(wb, p, opts);
    if (!itemPolicy) ok(v0.warnings.some(w => /exactly the same reorder point and safety stock on every location row/.test(w)), `${label}: matching warns that item-level reorder points repeated per location would be added up`);
    ok(!v0.warnings.some(w => /"Rejected".*read as still open/.test(w)), `${label}: "Rejected" purchase orders are recognised as cancelled (no open-status warning)`);
    const out = analyse(label, wb, p, opts, { real: false });
    if (out) { out.row.facts = c.facts; out.row.onOrderCheck = out.r.e.result.po.status + ' (gap ' + out.r.e.result.po.gap + ', cancelled ' + out.r.e.result.po.PC.can.q + ' units)';
      ok(out.row.mrp.orderNow + out.row.mrp.orderSoon + out.row.mrp.notAssessed >= 1 && out.row.suppliersScored >= 1, `${label}: purchase orders give supplier scores and materials get ordering statuses`, { mrp: out.row.mrp, scored: out.row.suppliersScored });
      { const G = SH.safeguards(); out.row.boughtIn = G.bom.boughtIn; out.row.bomLevel = G.bom.level;
        ok(G.bom.boughtIn > 0 && G.bom.level !== 'withhold' && !G.bom.noBom.length, `${label}: products the ERP marks as bought (MakeFlag) need no bill of materials, so material figures are no longer withheld (Stage 3)`, { boughtIn: G.bom.boughtIn, level: G.bom.level, noBom: G.bom.noBom.length }); }
      const lt = out.row.leadTimeSources; ok(Object.keys(lt).some(k => /Calculated|Supplied/.test(k)), `${label}: lead times come from the data (supplied or calculated), not only assumed`, lt);
      if (!flatten) out.row.note = `${c.facts.subAssembliesInBom} of the ${c.facts.materials} "materials" are sub-assemblies the company makes; they have no supplier or lead time, so SCIE cannot plan them (multi-level BOM not supported)`;
    } } }

// ---- 2. Northwind: fictional food wholesaler (Microsoft sample database) ---------------------------------------------------
{ const s = SOURCES.find(x => x.id === 'northwind'), dir = s && fetchGit('microsoft_sql-server-samples', s.repository, s.commit, ['samples/databases/northwind-pubs']);
  if (!dir) { blocked++; console.log('BLOCKED: northwind'); }
  else { const c = CONV.northwind(dir), wb = book(c.sheets);
    const p = plan(wb, {
      Products: ['Products', { SKU: 'Product ID', Product_Name: 'Product Name', Product_Family: 'Category', Selling_Price_GBP: 'Unit Price', Active_YN: 'Discontinued' }],
      'Demand History': ['Order Details', { Month_Start: 'Order Date', SKU: 'Product ID', Units_Sold: 'Quantity' }],
      Inventory: ['Stock Levels', { Snapshot_Date: 'As At', Item_ID: 'Product ID', On_Hand_Qty: 'Units In Stock', Allocated_Qty: L.ZERO, On_Order_Qty: 'Units On Order', Reorder_Point_Qty: 'Reorder Level' }],
      Suppliers: ['Suppliers', { Supplier_ID: 'Supplier ID', Supplier_Name: 'Company Name', Country: 'Country' }] }, ['Materials', 'BOM', 'Purchase Orders', 'Production Orders']);
    const vN = L.validate(wb, p, { gbp: true, productOnly: true, dates: 'ymd', salesLines: true });
    ok(vN.warnings.some(w => /"Discontinued" is matched to "Active \(Y\/N\)", but its name suggests the opposite/.test(w)), 'Northwind: matching warns that a "Discontinued" column has the opposite meaning to "Active"');
    // the consultant, warned, prepares the column: Active = N for a discontinued product (a recorded preparation step)
    const prepared = Object.assign({}, c.sheets, { Products: c.sheets.Products.map(x => Object.assign({}, x, { Active: x.Discontinued === 'Y' ? 'N' : 'Y' })) }), wbP = book(prepared);
    const pP = plan(wbP, { Products: ['Products', { SKU: 'Product ID', Product_Name: 'Product Name', Product_Family: 'Category', Selling_Price_GBP: 'Unit Price', Active_YN: 'Active' }],
      'Demand History': ['Order Details', { Month_Start: 'Order Date', SKU: 'Product ID', Units_Sold: 'Quantity' }],
      Inventory: ['Stock Levels', { Snapshot_Date: 'As At', Item_ID: 'Product ID', On_Hand_Qty: 'Units In Stock', Allocated_Qty: L.ZERO, On_Order_Qty: 'Units On Order', Reorder_Point_Qty: 'Reorder Level' }],
      Suppliers: ['Suppliers', { Supplier_ID: 'Supplier ID', Supplier_Name: 'Company Name', Country: 'Country' }] }, ['Materials', 'BOM', 'Purchase Orders', 'Production Orders']);
    ok(!L.validate(wbP, pP, { gbp: true, productOnly: true, dates: 'ymd', salesLines: true }).warnings.some(w => /opposite meaning/.test(w)), 'Northwind prepared: an "Active" column raises no opposite-meaning warning');
    const out = analyse('Northwind (wholesaler), Active column prepared from Discontinued', wbP, pP, { gbp: true, productOnly: true, dates: 'ymd', salesLines: true }, { real: false });
    if (out) { out.row.facts = c.facts; const t = JSON.stringify(out.r.F.rows);
      ok(out.r.rec.kpis.inventoryValue === null, 'Northwind: no cost prices, so stock value is unknown, not £0', out.r.rec.kpis.inventoryValue);
      const disc = out.r.e.result.fg.filter(x => ['5', '9', '17', '24', '28', '29', '42', '53'].includes(String(x.id)));
      out.row.discontinued = disc.map(x => `${x.id}: sev ${x.sev}`).join(', ');
      const discCrit = disc.filter(x => x.sev === 3).map(x => String(x.id)), fc = out.r.F.rows.find(x => x.id === 'FG-CRITICAL'), fx = out.r.F.rows.find(x => x.id === 'DISCONTINUED-EXCLUDED');
      ok(discCrit.length > 0 && fx && discCrit.every(id => fx.products.map(String).includes(id)) && (!fc || discCrit.every(id => !fc.products.map(String).includes(id))), `Northwind: the ${discCrit.length} discontinued products at critical risk are left out of the critical finding and listed separately`);
      ok(fc && out.r.e.result.fg.filter(x => x.sev === 3 && !x.disc).every(x => fc.products.map(String).includes(String(x.id))), 'Northwind: every critical product still sold stays in the critical finding');
      ok(!out.r.F.rows.some(x => x.id === 'DATA-ONORDER'), 'Northwind: no purchase orders, so no on-order discrepancy finding');
      out.row.note = `${discCrit.length} of the ${disc.length} discontinued products were at critical risk (stock 0); they are now listed separately, not as critical`; } } }

// ---- 3. Olist: REAL e-commerce marketplace orders (Brazil, 2016–2018) ----------------------------------------------------------
{ const s = SOURCES.find(x => x.id === 'olist'), dir = s && fetchGit('olist_work-at-olist-data', s.repository, s.commit, ['datasets']);
  if (!dir) { blocked++; console.log('BLOCKED: olist'); }
  else { const c = CONV.olist(dir);
    // (a) the export as it exists: orders and products, no stock
    const wbA = book({ order_items: c.lines.map(l => ({ order_purchase_timestamp: l.order_purchase_timestamp, product_id: l.product_id, qty: 1 })), products: c.products.map(p => ({ product_id: p.product_id, category: p.category, median_price: p.median_price })) });
    const pA = plan(wbA, { Products: ['products', { SKU: 'product_id', Product_Family: 'category', Selling_Price_GBP: 'median_price' }], 'Demand History': ['order_items', { Month_Start: 'order_purchase_timestamp', SKU: 'product_id', Units_Sold: 'qty' }] }, ['Materials', 'BOM', 'Suppliers', 'Purchase Orders', 'Production Orders']);
    const vA = L.validate(wbA, pA, { gbp: true, productOnly: true, dates: 'ymd', salesLines: true });
    ok(!vA.ok && vA.errors.some(e => /Inventory/.test(e)), 'Olist (real) as exported, with no stock: SCIE refuses clearly because stock on hand is required', vA.errors.slice(0, 2));
    results.push({ label: 'Olist (real marketplace orders), sales only', real: true, ok: vA.ok, errors: vA.errors.slice(0, 3), facts: c.facts, note: 'SCIE needs a stock position; a sales-only analysis (demand and forecasts only) is not offered' });
    // (b) a stock column that is empty in every row: SCIE must refuse rather than assume zero stock
    const top = [...c.counts.entries()].sort((a, b) => b[1] - a[1]), last = c.facts.last.slice(0, 10);
    const mk = (n, stockOf) => { const keep = new Set(top.slice(0, n).map(x => x[0])); return book({ order_items: c.lines.filter(l => keep.has(l.product_id)).map(l => ({ order_purchase_timestamp: l.order_purchase_timestamp, product_id: l.product_id, qty: 1 })), products: c.products.filter(p => keep.has(p.product_id)), stock: top.slice(0, n).map(([id, k]) => ({ product_id: id, on_hand: stockOf(k), as_at: last })) }); };
    const planB = wb => plan(wb, { Products: ['products', { SKU: 'product_id', Product_Family: 'category', Selling_Price_GBP: 'median_price' }], 'Demand History': ['order_items', { Month_Start: 'order_purchase_timestamp', SKU: 'product_id', Units_Sold: 'qty' }],
      Inventory: ['stock', { Snapshot_Date: 'as_at', Item_ID: 'product_id', On_Hand_Qty: 'on_hand', Allocated_Qty: L.ZERO }] }, ['Materials', 'BOM', 'Suppliers', 'Purchase Orders', 'Production Orders']);
    const wbE = mk(500, () => null), vE = L.validate(wbE, planB(wbE), { gbp: true, productOnly: true, dates: 'ymd', salesLines: true });
    ok(!vE.ok && vE.errors.some(e => /empty in every row/.test(e)), 'Olist (real): a stock column that is empty in every row is refused, never read as zero stock', vE.errors);
    // (c) scale and demand shape: REAL Olist sales with ILLUSTRATIVE stock (one month of average sales; invented, not Olist's) for the 500 and 3,000 best sellers
    for (const n of [500, 3000]) { const wbS = mk(n, k => Math.max(1, Math.round(k / 24))), out = analyse(`Olist real sales, ${n} best-selling products, illustrative stock`, wbS, planB(wbS), { gbp: true, productOnly: true, dates: 'ymd', salesLines: true }, { real: true });
      if (out) { const fg = out.r.e.result.fg, m = fg.map(x => (x.h || []).filter(v => v > 0).length).sort((a, b) => a - b), cls = {};
        fg.forEach(x => { cls[x.cls] = (cls[x.cls] || 0) + 1; }); out.row.stockClasses = cls; out.row.medianMonthsWithSales = m[Math.floor(m.length / 2)]; out.row.months = (fg[0].h || []).length;
        out.row.note = 'Stock is invented (one month of average sales per product), so risk classes here say nothing about Olist; this run tests scale, timing and how SCIE treats real intermittent marketplace demand';
        ok(out.row.seconds < 120, `Olist ${n}: the analysis finishes within two minutes (${out.row.seconds} s)`);
        ok(!out.r.F.rows.some(x => x.id === 'DATA-ONORDER'), `Olist ${n}: no purchase orders or on-order quantities, so no on-order discrepancy finding`); } }
    results.find(r => /sales only/.test(r.label)).facts = c.facts; } }

// ---- record -------------------------------------------------------------------------------------------------------------------
fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(path.join(CACHE, 'library-results.json'), JSON.stringify({ run: new Date().toISOString(), results }, null, 1));
console.log('\nRESULTS ' + JSON.stringify(results, null, 1));
console.log(`\nlibrary: ${pass} passed, ${fail} failed, ${blocked} blocked`); process.exit(fail ? 1 : pass ? 0 : 3);
