// portal: none
// Goods received kept in a separate sheet (19 Dec 2026): the owner's 17 Dec upload had "PO Receipts" beside "Purchase Orders",
// so received dates and quantities were lost. Fictional data shaped like that layout. Runs SCIE's matching files and the portal's
// intake code directly (no portal needed).
import fs from 'node:fs'; import vm from 'node:vm';
const APP = new URL('../../applications/inventory-intelligence-engine/', import.meta.url).pathname, PUB = new URL('../public/js/', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (c, s, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + s + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const fresh = () => { const ctx = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, console, Date, btoa, atob }); ctx.globalThis = ctx; ctx.window = ctx; ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
  for (const f of [APP + 'assets/xlsx.mini.min.js', APP + 'js/import/customer-matching.js', APP + 'js/import/data-intel.js', APP + 'js/resale/resale-ordering.js', PUB + 'common.js', PUB + 'intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f }); return ctx; };
const D = (m, d) => new Date(Date.UTC(2026, m - 1, d));
// 10 orders; PO-1001 has two lines; PO-1003 is delivered in two parts; PO-1009 and PO-1010 are still open; one stray receipt
const orders = [], receipts = [];
for (let i = 1; i <= 10; i++) { const po = 'PO-' + (1000 + i);
  orders.push({ Purchase_Order_ID: po, Supplier_ID: 'S' + (i % 3), SKU: 'FP' + i, Order_Date: D(10, i), Promised_Delivery_Date: D(10, i + 14), Ordered_Units: 100, Unit_Cost_GBP: 2.5, PO_Status: i > 8 ? 'Open' : 'Closed' });
  if (i === 1) orders.push({ Purchase_Order_ID: po, Supplier_ID: 'S1', SKU: 'FP11', Order_Date: D(10, 1), Promised_Delivery_Date: D(10, 15), Ordered_Units: 40, Unit_Cost_GBP: 3, PO_Status: 'Closed' });
  if (i <= 8) { if (i === 3) { receipts.push({ Receipt_ID: 'GRN-3a', Purchase_Order_ID: po, SKU: 'FP3', Received_Date: D(10, 18), Received_Units: 60 }); receipts.push({ Receipt_ID: 'GRN-3b', Purchase_Order_ID: po, SKU: 'FP3', Received_Date: D(10, 25), Received_Units: 40 }); }
    else receipts.push({ Receipt_ID: 'GRN-' + i, Purchase_Order_ID: po, SKU: 'FP' + i, Received_Date: D(10, i + 15), Received_Units: i === 5 ? 95 : 100 }); } }
receipts.push({ Receipt_ID: 'GRN-1b', Purchase_Order_ID: 'PO-1001', SKU: 'FP11', Received_Date: D(10, 20), Received_Units: 40 });
receipts.push({ Receipt_ID: 'GRN-X', Purchase_Order_ID: 'PO-9999', SKU: 'FP99', Received_Date: D(10, 20), Received_Units: 5 });
const book = ctx => { const X = ctx.XLSX, wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(Array.from({ length: 11 }, (_, i) => ({ SKU: 'FP' + (i + 1), Product_Description: 'Fictional ' + (i + 1), Unit_Cost_GBP: 2.5, Selling_Price_GBP: 6 }))), 'Products');
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(orders, { cellDates: true }), 'Purchase Orders');
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(receipts, { cellDates: true }), 'PO Receipts'); return wb; };

const ctx = fresh(), I = ctx.CGIntel, IN = ctx.CGIntake, L = ctx.CGMap.logic, wb = book(ctx);
const m = I.receiptLinks(wb, 'PO Receipts');
ok(m && m.target === 'Purchase Orders' && m.on.length === 2 && m.on[0][0] === 'Purchase_Order_ID' && m.qty === 'Received_Units' && m.date === 'Received_Date', 'R1 the receipts sheet is recognised and linked to the purchase orders by order number and product', m);
ok(!I.receiptLinks(wb, 'Purchase Orders') && !I.receiptLinks(wb, 'Products'), 'R2 nothing else is offered as a receipts sheet');
const plan = IN.plan(wb, null, null, 'diagnostic-stock').plan, po = plan.find(p => p.sheet === 'Purchase Orders'), col = n => po.cols.find(c => c.name === n);
const before = JSON.stringify(po.cols.filter(c => c.src).map(c => [c.name, c.src]));
ok(po.src === 'Purchase Orders' && !col('Received_Qty').src && !col('Received_Date').src, 'R3 before linking, received quantity and date are missing (the 17 Dec position)');
const r = I.addReceipts(wb, m), rows = ctx.XLSX.utils.sheet_to_json(wb.Sheets['Purchase Orders'], { defval: null }), get = (po_, sku) => rows.find(x => x.Purchase_Order_ID === po_ && x.SKU === sku);
ok(r.lines === 9 && r.parts === 1 && r.unmatched === 1 && r.dateUnclear === 0, 'R4 9 order lines received, 1 in part deliveries, 1 stray receipt not used', r);
ok(get('PO-1003', 'FP3')['Received_Units (from PO Receipts)'] === 100 && +new Date(get('PO-1003', 'FP3')['Received_Date (from PO Receipts)']) === +D(10, 25), 'R5 part deliveries: quantities added up, the latest date used', get('PO-1003', 'FP3'));
ok(get('PO-1001', 'FP1')['Received_Units (from PO Receipts)'] === 100 && get('PO-1001', 'FP11')['Received_Units (from PO Receipts)'] === 40, 'R6 an order with two lines: each line gets its own receipt (matched by product)');
ok(get('PO-1009', 'FP9')['Received_Units (from PO Receipts)'] == null && get('PO-1010', 'FP10')['Received_Date (from PO Receipts)'] == null, 'R7 open orders stay blank (still open)');
ok(get('PO-1005', 'FP5')['Received_Units (from PO Receipts)'] === 95 && rows.length === orders.length, 'R8 short deliveries are kept as received; no order line is added or lost');
// the matching: the person's own matches are untouched; the two new fields are suggestions that wait for the person
const o = { receipts: ['PO Receipts'], productOnly: true };
[['Received_Qty', r.qty], ['Received_Date', r.date]].forEach(([f, h]) => Object.assign(col(f), { src: h, how: 'linked', accepted: false }));
I.assess(wb, plan);
ok(JSON.stringify(po.cols.filter(c => c.src && c.how !== 'linked').map(c => [c.name, c.src])) === before, 'R9 every column already matched is unchanged');
ok(col('Received_Qty').conf === 'Likely' && !col('Received_Qty').accepted && col('Received_Date').conf === 'Likely' && !col('Received_Date').accepted, 'R10 the linked fields are suggestions (Likely) that the person confirms; never accepted automatically', [col('Received_Qty').conf, col('Received_Date').conf]);
plan.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; }); });
// a fresh copy of the same files: the saved link is re-applied the same way before the check (as the render service does)
const wb2 = book(ctx); IN.applyWide(wb2, o);
ok(L.headersOf(wb2.Sheets['Purchase Orders']).includes('Received_Units (from PO Receipts)'), 'R11 the saved link is re-applied to a fresh copy of the files (the stored file is never changed)');
const res = IN.check(wb2, plan, Object.assign({ gbp: true, dates: '', salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] }, o));
ok(res.toConfirm === 0 && !res.errors.some(e => /Purchase Orders/.test(e)), 'R12 the check passes with the linked fields', res.errors);
const out = ctx.XLSX.read(IN.build(wb2, plan, o).bytes || IN.build(wb2, plan, o), { type: 'array', cellDates: true }), pos = ctx.XLSX.utils.sheet_to_json(out.Sheets['Resale Purchase Orders'] || out.Sheets['Purchase Orders'], { defval: null });
const p3 = pos.find(x => x.PO_ID === 'PO-1003');
ok(p3 && p3.Received_Qty === 100 && p3.Received_Date && pos.filter(x => x.Received_Qty != null).length === 9, 'R13 the workbook SCIE analyses has Received_Qty and Received_Date on the purchase orders (the reseller purchase-order sheet for a shop)', [out.SheetNames, p3]);
// applying twice changes nothing
const wb3 = book(ctx); IN.applyWide(wb3, o); IN.applyWide(wb3, o);
ok(L.headersOf(wb3.Sheets['Purchase Orders']).filter(h => / \(from /.test(h)).length === 2, 'R14 linking is applied once only, however often the files are read');
// safety: receipts by order number only, while orders have several lines, are not linked (which line was received is unknown)
{ const c2 = fresh(), X = c2.XLSX, w = X.utils.book_new(); X.utils.book_append_sheet(w, X.utils.json_to_sheet(orders, { cellDates: true }), 'Purchase Orders');
  X.utils.book_append_sheet(w, X.utils.json_to_sheet(receipts.map(({ SKU, ...x }) => x), { cellDates: true }), 'PO Receipts');
  ok(!c2.CGIntel.receiptLinks(w, 'PO Receipts'), 'R15 receipts without a product, for orders with several lines, are not linked (no guessing)'); }
// text dates written year-first (2025-11-01) are read in any date setting; day-first or month-first text still needs the choice
{ const c3 = fresh(), X = c3.XLSX, L3 = c3.CGMap.logic, w = X.utils.book_new();
  X.utils.book_append_sheet(w, X.utils.json_to_sheet([{ SKU: 'A', Product_Description: 'Fictional', Unit_Cost_GBP: 2 }]), 'Products');
  X.utils.book_append_sheet(w, X.utils.json_to_sheet([{ SKU: 'A', Sales_Month: '2025-11-01', Units_Sold: 5 }, { SKU: 'A', Sales_Month: '2025-12-01', Units_Sold: 7 }]), 'Sales History');
  const pl = c3.CGIntake.plan(w, null, null, 'diagnostic-stock').plan; pl.forEach(p => { if (!p.src) p.src = L3.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; }); });
  const r1 = c3.CGIntake.check(w, pl, { gbp: true, productOnly: true }), dh = L3.prepare(w, pl, { gbp: true }).sheets['Demand History'];
  ok(!r1.errors.some(e => /Sales_Month/.test(e)) && dh && dh.rows[0].Month_Start instanceof c3.Date, 'R16 year-first text dates (2025-11-01) are read without asking, because they can only mean one thing', [r1.errors, dh && dh.rows[0]]);
  const w2 = X.utils.book_new(); X.utils.book_append_sheet(w2, w.Sheets.Products, 'Products'); X.utils.book_append_sheet(w2, X.utils.json_to_sheet([{ SKU: 'A', Sales_Month: '01/11/2025', Units_Sold: 5 }]), 'Sales History');
  const pl2 = c3.CGIntake.plan(w2, null, null, 'diagnostic-stock').plan; pl2.forEach(p => { if (!p.src) p.src = L3.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; }); });
  ok(c3.CGIntake.check(w2, pl2, { gbp: true, productOnly: true }).errors.some(e => /Sales_Month/.test(e) && /cannot be read safely/.test(e)), 'R17 day-first or month-first text (01/11/2025) still asks how dates are written'); }
console.log(`\npo-receipts: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
