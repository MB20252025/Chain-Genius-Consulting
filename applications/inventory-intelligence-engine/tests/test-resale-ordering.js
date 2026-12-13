// Reseller replenishment (owner brief 13 Dec 2026, section 2): js/resale/resale-ordering.js, a separate analysis of purchase
// orders for products bought for resale. Proves that the engine's results are unchanged by it (the lines go to their own
// sheet), works two products by hand, checks the edge cases (missing inputs, unknown cost, cancelled and unknown lines, made
// products), and checks the planted findings in the pet shop and builders merchant examples. Demonstration data only.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-resale-ordering.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console, Date }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of ['js/import/customer-matching.js', 'js/import/data-intel.js', 'js/resale/resale-ordering.js']) vm.runInContext(read(f), ctx, { filename: f });
const X = ctx.XLSX, L = ctx.CGMap.logic, I = ctx.CGIntel, E = ctx.__E, SH = ctx.__S, RS = ctx.CGResale, GEN = require(path.join(APP, 'examples', 'generate.js'));
let pass = 0, fail = 0; const ok = (c, m, d) => { let v = false; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { d = String(e && e.stack || e).slice(0, 300); }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); };
const DAY = 864e5, T0 = Date.UTC(2026, 10, 30), at = d => new Date(T0 + d * DAY);

// ---- 1. by hand ------------------------------------------------------------------------------------------------------------
const res = { snap: new Date(T0), months: [], bom: { X1: [{ SKU: 'MADE', Material_ID: 'M1' }] }, fg: [
  { id: 'A', name: 'Product A', d: 2, m: 60.8, av: 50, ssU: 10, lt: 7, ltSrc: 'Assumed (default setting)', cost: 5, conf: 'High', sev: 0, cat: 'Healthy', ooI: 30, cls: 'Active' },
  { id: 'B', name: 'Product B', d: 2, m: 60.8, av: 15, ssU: 10, lt: 7, ltSrc: 'Assumed (default setting)', cost: null, conf: 'High', sev: 2, cat: 'At risk', ooI: 0, cls: 'Active' },
  { id: 'C', name: 'Product C', d: 0, m: 0, av: 5, ssU: 2, lt: 7, ltSrc: 'Assumed', cost: 1, conf: 'Low', sev: 0, cat: 'Healthy', ooI: 0, cls: 'Excess stock' },
  { id: 'MADE', name: 'Made product', d: 1, m: 30, av: 1, ssU: 5, lt: 7, cost: 1, conf: 'High', sev: 3, ooI: 0, cls: 'Active' }] };
const po = [ // three received orders for A from S1: 10 days from order to receipt, 2 days after the due date
  ...[-100, -70, -40].map((d, i) => ({ PO_ID: 'P' + i, Supplier_ID: 'S1', SKU: 'A', Order_Date: at(d), Promised_Date: at(d + 8), Received_Date: at(d + 10), Ordered_Qty: 30, Received_Qty: 30, Unit_Cost_GBP: 5, PO_Status: 'Received' })),
  { PO_ID: 'P9', Supplier_ID: 'S1', SKU: 'A', Order_Date: at(-3), Promised_Date: at(5), Received_Date: null, Ordered_Qty: 30, Received_Qty: 0, Unit_Cost_GBP: 5, PO_Status: 'Open' },
  { PO_ID: 'PX', Supplier_ID: 'S1', SKU: 'A', Order_Date: at(-3), Promised_Date: at(5), Received_Date: null, Ordered_Qty: 99, Received_Qty: 0, Unit_Cost_GBP: 5, PO_Status: 'Cancelled' },
  { PO_ID: 'PU', Supplier_ID: 'S1', SKU: 'UNKNOWN', Order_Date: at(-3), Promised_Date: at(5), Received_Date: null, Ordered_Qty: 9, Received_Qty: 0, Unit_Cost_GBP: 5, PO_Status: 'Open' },
  { PO_ID: 'PM', Supplier_ID: 'S1', SKU: 'MADE', Order_Date: at(-3), Promised_Date: at(5), Received_Date: null, Ordered_Qty: 9, Received_Qty: 0, Unit_Cost_GBP: 5, PO_Status: 'Open' }];
const h = RS.analyse(res, po, {}), A = h.rows.find(r => r.id === 'A'), B = h.rows.find(r => r.id === 'B'), C = h.rows.find(r => r.id === 'C');
// A: slip 2 days, so the open order (due day 5) is expected on day 7; lead time measured 10 days (3 orders). Stock 50 falls 2 a
// day to 36 on day 7, then 66; it reaches safety stock 10 on day 7 + 56/2 = 35; act by 35 - 10 = 25 days. Quantity: 60.8 + 10 - 50 - 30 < 0, so none.
ok(() => A.lt === 10 && /measured from 3 of your orders/.test(A.ltSource) && !A.ltAssumed && A.actByDays === 25 && A.status === 'Covered' && A.qty === 0 && A.onOrder === 30, 'RS1 by hand: product A, open order on its expected date (due + 2-day slip), measured lead time 10 days, act by day 25, covered', A);
// B: no orders, so the engine's assumed 7 days; reaches safety stock on day (15 - 10)/2 = 2.5; act by -4.5: Act now; quantity ceil(60.8 + 10 - 15) = 56; no cost: value unknown (null), never £0
ok(() => B.ltAssumed && B.lt === 7 && B.actByDays === -4.5 && B.status === 'Act now' && B.qty === 56 && B.valueGBP === null && B.conf === 'Medium' && B.wording === 'At risk: order now', 'RS2 by hand: product B, assumed lead time (confidence capped at Medium), act now, 56 units, value unknown not £0', B);
ok(() => C.status === 'Not assessed' && /no sales rate/.test(C.why) && C.qty === null, 'RS3 a product with no sales rate is Not assessed, with the reason; nothing is estimated');
ok(() => !h.rows.some(r => r.id === 'MADE') && h.products === 3, 'RS4 products with a bill of materials are made, not bought: left out');
ok(() => h.linesUnmatched === 2 && h.openLines === 1 && !h.recon.length, 'RS5 a cancelled line is ignored; lines for an unknown product and for a made product are counted and left out; on order 30 = open orders 30 (no mismatch)', [h.linesUnmatched, h.openLines, h.recon]);
ok(() => { const s = h.suppliers[0]; return s.id === 'S1' && s.orders === 3 && s.onTimePct === 0 && s.medianDaysLate === 2 && s.late3Pct === 0 && s.medianLeadDays === 10; }, 'RS6 supplier S1: 3 orders, none on or before the due date, median 2 days late, none over 3 days late, lead time 10 days', h.suppliers);
ok(() => h.findings.some(f => f.id === 'RS-REORDER-NOW' && /Product B/.test(f.affected) && /unknown/.test(f.impact)) && !h.findings.some(f => f.id === 'RS-SUPPLIER-LATE'), 'RS7 findings: reorder now for B (value unknown); no late-supplier finding for 2-day delays');
{ const r2 = RS.analyse(Object.assign({}, res, { snap: new Date(0), months: [new Date(Date.UTC(2026, 10, 1))] }), po, {});
  ok(() => r2.snapshot === '2026-11-30' && /no stock date/.test(r2.snapshotFrom), 'RS8 no stock date: the last day of the latest sales month is used, and the report says so'); }
ok(() => { const s = RS.reportHtml(h, 6); return /Reordering products you buy in/.test(s) && /SCIE suggests; you decide/.test(s) && !/undefined|NaN/.test(s); }, 'RS9 the report section reads cleanly (no "undefined" or "NaN") and says SCIE places no orders');

// ---- 1b. supplier links from the product list (owner approval 13 Dec 2026) ------------------------------------------------
{ const lead = { S1: 12, S2: null }, names = { S1: 'Supplier One', S2: 'Supplier Two' };
  // no purchase orders: B linked by code (S1, stated 12 days), C linked by NAME ("supplier two", no stated lead time), A linked to a supplier not in the list
  const n = RS.analyse(res, [], { supplierLead: lead, supplierNames: names, productSupplier: { B: 'S1', C: 'supplier two', A: 'Unknown Ltd' } }), r = id => n.rows.find(x => x.id === id);
  ok(() => r('B').lt === 12 && !r('B').ltAssumed && /Supplier One's stated lead time \(supplier list\), linked to this product by your product list/.test(r('B').ltSource), 'RL1 no purchase orders: the product list links B to S1, whose stated 12 days is used, and the row says where it came from', r('B'));
  ok(() => r('A').lt === 7 && r('A').ltAssumed && r('C').ltAssumed && n.links.unknown.join() === 'A' && n.links.noLeadTime.join() === 'C' && n.links.fromProductList === 1, 'RL2 a supplier the supplier list does not know (A), or one with no stated lead time (C, found by name): never guessed, lead time stays assumed and is reported', n.links);
  const html = RS.reportHtml(n, 6);
  ok(() => /No purchase orders were supplied/.test(html) && /For 1 products the lead time is the supplier's stated lead time/.test(html) && /1 products name a supplier your supplier list does not have \(A\)/.test(html) && /1 products' supplier has no stated lead time/.test(html) && !/undefined|NaN/.test(html), 'RL3 the report says no purchase orders were supplied, how many lead times came from supplier links, and which links failed');
  const m = RS.analyse(res, po, { supplierLead: lead, supplierNames: names, productSupplier: { A: 'S1', B: 'S1' } });
  ok(() => m.rows.find(x => x.id === 'A').lt === 10 && /measured from 3 of your orders/.test(m.rows.find(x => x.id === 'A').ltSource) && m.rows.find(x => x.id === 'B').lt === 12 && m.links.fromProductList === 1, 'RL4 a lead time measured from purchase orders always wins; the product-list link only fills a gap (B)');
  const none = RS.analyse(res, po, {}); ok(() => JSON.stringify(none.rows) === JSON.stringify(h.rows), 'RL5 without supplier links every result is exactly as before (the approved behaviour is unchanged)');
  const ps = RS.productSuppliers([{ SKU: 'B', 'Supplier code': 'S1', Name: 'x' }, { SKU: 'C', 'Supplier code': '' }], 'SKU'), no = RS.productSuppliers([{ SKU: 'B', 'Supplied by': 'S1' }], 'SKU');
  ok(() => ps.column === 'Supplier code' && ps.rows.length === 1 && ps.rows[0].Supplier === 'S1' && no === null, 'RL6 only a clearly named supplier column is used ("Supplier code" yes, "Supplied by" no); blank cells are skipped'); }

// ---- 2. the examples, as the portal prepares them -------------------------------------------------------------------------
function combine(files) {
  const wb = X.utils.book_new(), multi = files.length > 1, used = new Set();
  for (const f of files) { const csv = /\.csv$/i.test(f.name), w = csv ? I.readCsv(f.buf.toString('utf8')) : X.read(f.buf, { cellDates: true }), names = w.SheetNames.filter(n => n !== 'Read me'), base = f.name.replace(/\.[^.]+$/, '');
    for (const sn of names) { let nm = (multi && names.length > 1 ? `${base.slice(0, 14)} - ${sn}` : multi ? base : sn).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31); while (used.has(nm)) nm = nm.slice(0, 29) + '_2'; used.add(nm); X.utils.book_append_sheet(wb, w.Sheets[sn], nm); } }
  return X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
}
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
const sig = e => { ctx.__setR(e.result); const F = SH.findingsModel(); return JSON.stringify({ fg: e.result.fg.map(x => [x.id, x.sev, x.cat, x.cls, x.av, x.ssU]), f: F.rows.map(r => r.id + ':' + r.tier), t: F.totals }); };
const out = {};
for (const b of GEN.build().filter(x => ['pet-shop', 'builders-merchant'].includes(x.id))) { // the two shops with purchase orders checked below (13 Dec 2026: the new gift shop has none)
  const files = GEN.toBuffers(X, b), wb = combine(files), plan = L.initialPlan(wb); I.propose(wb, plan);
  plan.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const o = Object.assign({ gbp: true }, b.matching), poP = plan.find(p => p.sheet === 'Purchase Orders'), engPlan = plan.map(p => p === poP ? Object.assign({}, p, { src: L.SKIP }) : p);
  const split = RS.split(L.prepare(wb, plan, o).sheets), plain = L.build(wb, engPlan, o), withSheet = L.build(wb, engPlan, o);
  X.utils.book_append_sheet(withSheet, X.utils.json_to_sheet(split.rows, { header: split.header, cellDates: true }), RS.SHEET);
  const book = rt(withSheet), e = E.runEngine({ workbook: book }), e0 = E.runEngine({ workbook: rt(plain) });
  const sup = X.utils.sheet_to_json(book.Sheets.Suppliers, { defval: null }), sl = {}, sn = {}; sup.forEach(r => { sl[r.Supplier_ID] = r.Standard_Lead_Time_Days; sn[r.Supplier_ID] = r.Supplier_Name; });
  out[b.id] = { b, a: RS.analyse(e.result, X.utils.sheet_to_json(book.Sheets[RS.SHEET], { defval: null }), { supplierLead: sl, supplierNames: sn }), same: sig(e) === sig(e0), split };
}
const ps = out['pet-shop'].a, bm = out['builders-merchant'].a, row = (a, id) => a.rows.find(r => r.id === id), fd = (a, id) => a.findings.find(f => f.id === id);
ok(() => out['pet-shop'].same && out['builders-merchant'].same, 'RS10 the engine\'s results and findings are identical with and without the reseller sheet (it never reads it)');
ok(() => out['pet-shop'].split.rows.length === 154 && out['pet-shop'].split.header.includes('SKU') && ps.linesUnmatched === 0, 'RS11 pet shop: all 154 purchase-order lines reach the reseller analysis, every one for a known product');
ok(() => row(ps, 'PS-1003').status === 'Act now' && /measured from \d+ of your orders/.test(row(ps, 'PS-1003').ltSource) && row(ps, 'PS-1003').qty > 0 && row(ps, 'PS-1003').costFrom === 'latest purchase price', 'RS12 pet shop: grain-free dog food to reorder now, lead time measured from its own orders, valued at the latest purchase price', row(ps, 'PS-1003'));
ok(() => fd(ps, 'RS-OVERDUE') && ps.overdue.length === 1 && ps.overdue[0].id === 'PS-1010' && ps.overdue[0].daysOverdue === 23 && ps.overdue[0].supplier === 'BPW', 'RS13 pet shop: the training-treats order from Brightpaw is 23 days overdue', ps.overdue);
ok(() => fd(ps, 'RS-ORDER-INTO-EXCESS') && ps.intoExcess.length === 1 && ps.intoExcess[0].id === 'PS-1019', 'RS14 pet shop: the open order for dog raincoats adds to excess stock', ps.intoExcess);
ok(() => fd(ps, 'RS-ONORDER-RECON') && ps.recon.length === 1 && ps.recon[0].id === 'PS-1014' && ps.recon[0].stockList === 20 && ps.recon[0].openOrders === 0, 'RS15 pet shop: rabbit nuggets on order in the stock count with no purchase order behind them', ps.recon);
ok(() => { const f = fd(ps, 'RS-SUPPLIER-LATE'); return f && f.items.length === 1 && f.items[0].id === 'BPW'; }, 'RS16 pet shop: Brightpaw (planted late on 40% of orders) is the one supplier flagged as late', ps.suppliers.map(s => s.id + ':' + s.late3Pct));
ok(() => row(bm, 'RBS00066').status === 'Act now' && row(bm, 'RBS00066').wording === 'At risk: order now', 'RS17 merchant: general purpose cement to reorder now (at risk)');
ok(() => bm.intoExcess.length === 1 && bm.intoExcess[0].id === 'RBS00207' && bm.overdue.some(x => x.id === 'RBS00219'), 'RS18 merchant: the hand-tool order adds to excess; the open order from Global Tool Imports is overdue');
ok(() => bm.rows.filter(r => r.status === 'Not assessed').every(r => r.why) && bm.rows.every(r => r.valueGBP === null || r.valueGBP >= 0) && ps.rows.every(r => !r.ltAssumed), 'RS19 every product not assessed has its reason; no negative value; no assumed lead times where orders exist');
ok(() => { const s = RS.reportHtml(ps, 6) + RS.reportHtml(bm, 6); return !/undefined|NaN/.test(s) && /Brightpaw Wholesale/.test(s); }, 'RS20 both report sections read cleanly and name suppliers');
console.log(`\nresale ordering: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
