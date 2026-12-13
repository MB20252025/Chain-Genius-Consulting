// Real export files (owner brief 13 Dec 2026, section 3): genuine inventory exports from Shopify, Xero and QuickBooks Online,
// published in public GitHub repositories, read exactly as the portal reads a customer's upload (CSV without date guessing,
// profiling, what each sheet holds, column matching, conversions offered to the person, SCIE's checks and readiness).
// The files are NOT in this repository: their owners have not given a licence. They are fetched into PUBLIC_DATA_DIR/exports
// (source repository, path, commit and SHA-256 in LIBRARY.md, "Real export files") and only read here.
// These files are stock and product exports only (no sales history), so the engine itself is not run on them: the test is that
// SCIE reads them correctly and says plainly what else it needs. Not commercial validation.
// Run: PUBLIC_DATA_DIR=<cache> NODE_PATH=<pinned test packages> node tests/public-data/run-exports.js   (no cache: BLOCKED)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const APP = path.join(__dirname, '..', '..'), read = f => fs.readFileSync(path.join(APP, f), 'utf8'), DIR = path.join(process.env.PUBLIC_DATA_DIR || '', 'exports');
const FILES = { // file: [sha256 prefix, system, layout]
  'shopify-old-bandisha.csv': ['f6fbd01508911e4f', 'Shopify', 'inventory export, older layout (Location, Committed, Available, On hand)'],
  'shopify-old-jevon.csv': ['07975f838f6ff9c2', 'Shopify', 'inventory export, older layout, two locations'],
  'shopify-allstates-olbap.csv': ['b24bd8a35e9b8bc2', 'Shopify', 'inventory export, "All states" layout (On hand (current), Committed (not editable))'],
  'shopify-available-omar.csv': ['57f5b171d2769fb9', 'Shopify', 'inventory export, "Available" layout (one column per location)'],
  'shopify-available-chageni.csv': ['d90ba58fd09c0285', 'Shopify', '"Available" layout, eleven locations and fulfilment services'],
  'shopify-available-schoolshoes.csv': ['39d8c04a5c2bd7d3', 'Shopify', '"Available" layout, one location, products without SKUs'],
  'xero-andi.csv': ['8887a52f4dd0f507', 'Xero', 'inventory items export (older layout, no quantity)'],
  'xero-andi-qty.csv': ['905d21612616c49b', 'Xero', 'inventory items export with Quantity'],
  'xero-kenzo.csv': ['61d5c1f57baf91e6', 'Xero', 'inventory items export (*ItemCode heading)'],
  'quickbooks-team23.csv': ['af2715fe8968830a', 'QuickBooks Online', 'products and services export, 2,965 items'],
  'odoo-products-isgalvez.csv': ['ee398583b23ac88c', 'Odoo', 'product list export (Odoo\'s default list columns, with Forecasted Quantity)'],
  'odoo-count-harrybird.csv': ['c6af15ffc7d866e3', 'Odoo', 'stock count export, products as "[internal reference] name"'] };
const SALES_FILES = { // sales history exports (13 Dec 2026): personal columns removed before caching (LIBRARY.md); fictional or demonstration businesses
  'shopify-orders-xeno-stripped.csv': ['feebeda8b86cc61e', 'Shopify', 'orders export (one row per order line), customer columns removed'],
  'odoo-docs-order-lines.csv': ['c39a02908e8005b1', 'Odoo', 'quotations with order lines (Odoo documentation sample: related lines under each order)'],
  'xero-sales-invoices-runpantry.csv': ['490c6b81333b48ce', 'Xero', 'sales invoices export (fictional .example businesses), with drafts, voided invoices and a credit note'] };
if (!process.env.PUBLIC_DATA_DIR || !fs.existsSync(DIR)) { console.log('BLOCKED: PUBLIC_DATA_DIR/exports not found (the real export files are fetched, not stored in the repository)'); process.exit(3); }
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console, Date }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx); ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of ['js/import/customer-matching.js', 'js/import/data-intel.js']) vm.runInContext(read(f), ctx, { filename: f });
const X = ctx.XLSX, L = ctx.CGMap.logic, I = ctx.CGIntel;
let pass = 0, fail = 0; const ok = (c, m, d) => { let v = false; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { d = String(e && e.stack || e).slice(0, 300); }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); };
const load = f => { const text = fs.readFileSync(path.join(DIR, f)), w = I.readCsv(text.toString('utf8')), wb = X.utils.book_new(); X.utils.book_append_sheet(wb, w.Sheets[w.SheetNames[0]], f.replace(/\.csv$/, '').slice(0, 31)); return { wb, sha: crypto.createHash('sha256').update(text).digest('hex').slice(0, 16) }; };
const run = (f, choose) => { const { wb, sha } = load(f), n = wb.SheetNames[0], wide = I.wideLocations(wb, n), vk0 = I.variantKeys(wb, n);
  if (choose && choose.melt && wide) I.meltLocations(wb, wide); const vk = I.variantKeys(wb, n); if (choose && choose.keys && vk) I.addVariantKeys(wb, vk);
  const prof = I.profile(wb), plan = L.initialPlan(wb); I.propose(wb, plan); I.assess(wb, plan);
  const get = (sheet, field) => { const p = plan.find(q => q.sheet === sheet); if (!p || !p.src || p.src === L.SKIP) return null; const c = p.cols.find(x => x.name === field); return c && c.src ? { src: c.src, conf: c.conf } : null; };
  return { f, sha, wb, n, wide, vk0, prof, plan, get, sheetOf: s => { const p = plan.find(q => q.sheet === s); return p && p.src && p.src !== L.SKIP ? p : null; } }; };
const anyMoneyAsQty = r => r.plan.some(p => p.src && p.src !== L.SKIP && p.cols.some(c => /_Qty$/.test(c.name) && c.src && /price|cost|rate|value/i.test(c.src)));
const availAsOnHand = r => { const c = r.get('Inventory', 'On_Hand_Qty'); return c && /available|free to use|committed/i.test(c.src) && c.conf !== 'Unsure'; };

for (const [f, [sha]] of Object.entries({ ...FILES, ...SALES_FILES })) ok(() => fs.existsSync(path.join(DIR, f)) && load(f).sha === sha, `RX0 ${f}: present and unchanged since recorded (SHA-256 ${sha}…)`);
// Shopify, older layout
{ const r = run('shopify-old-bandisha.csv', { keys: true });
  ok(!r.wide && r.prof.sheets[0].guess.type === 'Inventory' && r.prof.sheets[0].guess.confidence === 'Certain', 'RX1 Shopify older layout: recognised as stock (one row per product and location), not mistaken for the one-column-per-location layout');
  ok(r.get('Inventory', 'On_Hand_Qty').src === 'On hand' && r.get('Inventory', 'Allocated_Qty').src === 'Committed' && r.get('Inventory', 'On_Order_Qty').src === 'Incoming' && r.get('Inventory', 'Location').src === 'Location', 'RX2 On hand, Committed (allocated), Incoming (on order) and Location matched; Available is never used for stock on hand');
  ok(r.vk0 && r.vk0.blank === 2 && r.get('Inventory', 'Item_ID').src === 'Variant (handle and options)', 'RX3 products without SKUs: SCIE offers the handle and options as the code; applied only when the person chooses it'); }
{ const r = run('shopify-old-jevon.csv', { keys: true }), oh = r.get('Inventory', 'On_Hand_Qty');
  ok(oh && oh.src === 'On hand' && !availAsOnHand(r), 'RX4 Shopify, two locations with "not stocked": On hand still matched ("not stocked" read as blank, never zero or a number)', oh);
  ok(r.sheetOf('Products') && r.sheetOf('Products').srcConf === 'Likely' && r.sheetOf('Products').srcAccepted === false, 'RX5 the same export also offered as the product list (titles), waiting for the person to confirm'); }
// Shopify, All states
{ const r = run('shopify-allstates-olbap.csv');
  ok(!r.wide && r.get('Inventory', 'On_Hand_Qty').src === 'On hand (current)' && r.get('Inventory', 'Allocated_Qty').src === 'Committed (not editable)' && r.get('Inventory', 'On_Order_Qty').src === 'Incoming (not editable)', 'RX6 Shopify "All states": On hand (current), Committed and Incoming matched; nothing counted twice');
  ok(r.get('Inventory', 'Item_ID').src === 'SKU' && r.prof.sheets[0].rows === 9, 'RX7 nine products read with their SKUs (the accented French titles are kept as written)'); }
// Shopify, Available (one column per location)
for (const [f, locs] of [['shopify-available-omar.csv', 3], ['shopify-available-chageni.csv', 11], ['shopify-available-schoolshoes.csv', 1]]) {
  const before = run(f), r = run(f, { melt: true, keys: true }), oh = r.get('Inventory', 'On_Hand_Qty');
  ok(before.wide && before.wide.locations.length === locs, `RX8 ${f}: the one-column-per-location layout found, with ${locs} location${locs > 1 ? 's' : ''}`, before.wide && before.wide.locations);
  ok(oh && oh.src === 'Available (all locations sheet)' && oh.conf === 'Unsure', `RX9 ${f}: once converted, "Available" is offered for stock on hand only as Unsure, with the reason (it excludes stock promised to orders)`, oh);
  ok(!X.utils.sheet_to_json(r.wb.Sheets[r.n], { defval: null }).some(x => x['Available (all locations sheet)'] == null), `RX10 ${f}: "not stocked" locations produce no rows`); }
// Xero
{ const r = run('xero-andi.csv');
  ok(r.get('Products', 'SKU') && r.get('Products', 'SKU').src === 'ItemCode', 'RX11 Xero with a byte-order mark: ItemCode matched (the hidden mark is not part of the heading)', r.get('Products', 'SKU')); }
{ const r = run('xero-andi-qty.csv');
  ok(r.get('Products', 'Product_Name').src === 'ItemName' && r.get('Products', 'Selling_Price_GBP').src === 'SalesUnitPrice' && r.get('Products', 'Standard_Cost_GBP').src === 'PurchasesUnitPrice' && r.get('Products', 'Standard_Cost_GBP').conf !== 'Certain', 'RX12 Xero: name, selling price, and purchase price as cost (Likely: a price, so a person confirms it is the cost)');
  ok(r.sheetOf('Inventory') && r.get('Inventory', 'On_Hand_Qty').src === 'Quantity' && r.sheetOf('Inventory').srcAccepted === false, 'RX13 Xero: the same export offered as stock (Quantity), waiting for confirmation'); }
{ const r = run('xero-kenzo.csv'); ok(r.get('Products', 'SKU').src === '*ItemCode', 'RX14 Xero "*ItemCode" (the asterisk marks a required field in Xero\'s import template) matched as the product code'); }
// QuickBooks Online
{ const r = run('quickbooks-team23.csv');
  ok(r.prof.sheets[0].rows === 2965 && r.get('Inventory', 'On_Hand_Qty').src === 'Quantity on Hand' && r.get('Inventory', 'Item_ID').src === 'SKU', 'RX15 QuickBooks: 2,965 items; Quantity on Hand and SKU matched');
  ok(r.get('Products', 'Product_Name').src === 'Product/Service Name' && r.get('Products', 'Selling_Price_GBP').src === 'Sales Price / Rate', 'RX16 QuickBooks: product name (behind a byte-order mark) and selling price matched'); }
// Odoo (13 Dec 2026)
{ const r = run('odoo-products-isgalvez.csv');
  ok(r.get('Products', 'SKU').src === 'Internal Reference' && r.get('Products', 'Standard_Cost_GBP').src === 'Cost' && r.get('Inventory', 'On_Hand_Qty').src === 'Quantity On Hand' && !r.plan.some(p => p.cols.some(c => c.src === 'Forecasted Quantity')), 'RX21 Odoo product export: Internal Reference, Cost and Quantity On Hand matched; "Forecasted Quantity" never used'); }
{ const before = run('odoo-count-harrybird.csv'), d = I.displayCodes(before.wb, before.n);
  ok(!before.get('Inventory', 'Item_ID') && d && d.withCode === d.rows && d.rows === 41, 'RX22 Odoo stock count: no code column as exported; all 41 products carry "[internal reference] name" and the split is offered', d);
  I.addDisplayCodes(before.wb, d); const plan = L.initialPlan(before.wb); I.propose(before.wb, plan); const inv = plan.find(p => p.sheet === 'Inventory'), f = n => (inv.cols.find(c => c.name === n) || {}).src;
  const rows = X.utils.sheet_to_json(before.wb.Sheets[before.n], { defval: null });
  ok(f('Item_ID') === 'Internal Reference' && f('On_Hand_Qty') === 'inventoried quantity' && rows.every(x => x['Internal Reference'] && !/[\[\]]/.test(x['Internal Reference'])) && rows.some(x => x.Name === 'M8 SS316 nut, bolt, washer (qty 50)'), 'RX23 after the split: each code on its own (no brackets), names kept, the counted quantity matched as stock on hand'); }
// Sales history exports (13 Dec 2026): read as the portal reads them, then added up by month as SCIE's import does
const monthly = (wb, plan, dates) => { const dh = plan.find(p => p.sheet === 'Demand History'); dh.srcAccepted = true; dh.cols.forEach(c => { if (c.src) c.accepted = true; });
  return L.prepare(wb, [dh], { salesLines: true, dates }).sheets['Demand History'].rows.filter(r => r.Units_Sold != null).map(r => ({ m: r.Month_Start.getFullYear() + '-' + String(r.Month_Start.getMonth() + 1).padStart(2, '0'), sku: r.SKU, u: r.Units_Sold })); };
{ const r = run('shopify-orders-xeno-stripped.csv'), d = I.dateOrder(r.wb, r.plan);
  ok(r.get('Demand History', 'Month_Start').src === 'Created at' && r.get('Demand History', 'SKU').src === 'Lineitem sku' && r.get('Demand History', 'Units_Sold').src === 'Lineitem quantity', 'RX24 Shopify orders export: order date, line SKU and line quantity matched as sales history');
  ok(d && d.order === 'ymd' && d.values === 12 && monthly(r.wb, r.plan, '').length === 0, 'RX25 Shopify writes dates as text ("2025-09-13 02:06:18 -0400"): without a date order nothing is read (never guessed); the dates themselves show year-first, and SCIE offers that', d);
  const m = monthly(r.wb, r.plan, d.order); ok(m.length === 10 && m.every(x => x.m === '2025-09') && m.reduce((a, x) => a + x.u, 0) === 12, 'RX26 read year-first: 12 units across 10 products, all in September 2025 (the local order date, not shifted by the time zone)', m); }
{ const r = run('odoo-docs-order-lines.csv'), rl = I.relatedLines(r.wb, r.n);
  ok(rl && rl.prefix === 'Order Lines/' && rl.continuation === 3 && rl.rows === 5, 'RX27 Odoo related-lines export: 3 of 5 lines have the order\'s date and reference blank (they belong to the order above); copying them down is offered', rl);
  I.fillRelated(r.wb, rl); const plan = L.initialPlan(r.wb); I.propose(r.wb, plan); const rows = X.utils.sheet_to_json(r.wb.Sheets[r.n], { defval: null }), d = I.dateOrder(r.wb, plan);
  ok(rows.every(x => x['Order Date']) && rows.filter(x => x['Order Reference'] === rows[0]['Order Reference']).length > 1 && 'Quantity' in rows[0] && 'Product' in rows[0], 'RX28 after copying: every line has its order\'s date and reference; line columns named without the prefix (Quantity, Product)');
  const m = monthly(r.wb, plan, d && d.order); ok(d && d.order === 'ymd' && m.reduce((a, x) => a + x.u, 0) === 70 && m.some(x => x.sku === '[FURN_7777] Office Chair'), 'RX29 read by month: all 70 units counted; a product exported as "[code] name" stays as written here and is offered for splitting only when most rows have a code (1 of 5 here: services have none)', m); }
{ const r = run('xero-sales-invoices-runpantry.csv'), iv = I.invoiceLines(r.wb, r.n), d = I.dateOrder(r.wb, r.plan);
  ok(iv && iv.excluded === 2 && iv.credits === 1 && iv.excludedStatuses.includes('Voided') && iv.excludedStatuses.includes('Draft'), 'RX30 Xero sales invoices: the draft and voided invoices (never issued) and the credit note are found, and "keep issued invoices; credit notes as returns" is offered', iv);
  const before = X.utils.sheet_to_json(r.wb.Sheets[r.n], { defval: null }); I.keepIssued(r.wb, iv); const after = X.utils.sheet_to_json(r.wb.Sheets[r.n], { defval: null }), cn = after.find(x => /credit/i.test(x[iv.type]));
  ok(after.length === before.length - 2 && cn && Number(cn[iv.qty]) < 0 && !after.some(x => /draft|void/i.test(x[iv.status])), 'RX31 after the conversion: 2 rows fewer, the credit note counted as a negative quantity (a return)', cn);
  ok(d && d.monthFirst && !d.order && monthly(r.wb, r.plan, 'dmy').length === 0, 'RX32 month-first (US) dates such as "06/30/2026" are recognised and refused with an explanation, never read the wrong way round', d);
  ok(!r.get('Demand History', 'SKU'), 'RX33 these invoices carry no item code (services), so SCIE cannot join them to products and does not pretend to: no product code is matched'); }
// across every file
{ const all = Object.keys(FILES).map(f => run(f, { melt: true, keys: true }));
  ok(all.every(r => !anyMoneyAsQty(r)), 'RX17 no money column is matched to a quantity in any file (QuickBooks "Sales Price / Rate" was once suggested as allocated)');
  ok(all.every(r => !availAsOnHand(r)), 'RX18 no "Available" or "Committed" column is ever accepted as stock on hand without a person');
  ok(all.every(r => r.plan.every(p => !p.src || p.src === L.SKIP || p.cols.every(c => !c.src || c.conf !== 'Certain' || c.accepted))), 'RX19 Certain matches are accepted; everything else waits for a person');
  const rd = all.map(r => I.readiness(r.wb, r.plan.map(p => Object.assign({}, p, { cols: p.cols.map(c => Object.assign({}, c)) })), { productOnly: true }));
  ok(rd.every(x => x.items.find(i => i.id === 'forecast').status === 'more-info'), 'RX20 none of these files holds sales history, and SCIE says so (forecasts: more information required)'); }
console.log(`\nreal exports: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
