#!/usr/bin/env node
/* Onboarding preparation options in the matching screen (11 Dec 2026): js/import/customer-matching.js, options chosen by the
 * customer. Each option is proved against the original fictional Northstar workbook: the prepared workbook must give EXACTLY the
 * engine results of the equivalent workbook prepared by hand.
 *  - sales lines (one row per sale) added up by product and month, a month without lines counting as zero sales;
 *  - stock for the same item at several locations added up (and refused when counted on different dates);
 *  - several customer sheets with the same columns combined into one SCIE sheet;
 *  - text dates written day-first or year-first converted only when the customer says how they are written; impossible dates refused;
 *  - "finished products only": Materials and BOM may be left out, the analysis runs, and the findings list them as not supplied
 *    instead of serious data issues (Northstar's own findings are unchanged);
 *  - without the GBP confirmation, the check reminds that all money is treated as pounds sterling.
 * Fixtures are read only. Run from tests/: NODE_PATH=<pinned node_modules> node test-onboarding-prep.js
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

// 1. sales lines -> monthly demand (baseline: Northstar without the forecast column, which cannot be added up from lines)
const base = load(); setSheet(base, 'Demand History', rows(base, 'Demand History').map(r => { const o = { ...r }; delete o.Forecast_Units; return o; }));
const A = run(base);
{ const wb = load(), lines = [];
  for (const r of rows(wb, 'Demand History')) { const d = new CDate(Math.round(r.Month_Start.getTime() / 864e5) * 864e5), y = d.getUTCFullYear(), m = d.getUTCMonth(); const u = r.Units_Sold, o = r.Customer_Orders, u1 = Math.floor(u / 3), o1 = Math.floor(o / 3);
    [[3, u1, o1], [14, u1, o1], [27, u - 2 * u1, o - 2 * o1]].forEach(([day, q, oo]) => lines.push({ 'Sale Date': `${pad(day)}/${pad(m + 1)}/${y}`, Product: r.SKU, Qty: q, Orders: oo })); }
  setSheet(wb, 'Sales Lines', lines); wb.SheetNames = wb.SheetNames.filter(n => n !== 'Demand History'); delete wb.Sheets['Demand History'];
  const plan = planFor(wb), dh = plan.find(p => p.sheet === 'Demand History'); dh.src = 'Sales Lines'; dh.cols.forEach(c => { c.src = { Month_Start: 'Sale Date', SKU: 'Product', Units_Sold: 'Qty', Customer_Orders: 'Orders' }[c.name] || null; });
  const opts = Object.assign({}, G, { salesLines: true, dates: 'dmy' }), v = L.validate(wb, plan, opts);
  ok(v.ok && v.info.some(x => /600 product-months/.test(x) && /counts as zero sales/.test(x)), `${lines.length} day-first sales lines pass the checks and will become 600 product-months`);
  const B = run(L.build(wb, plan, opts));
  ok(sig(A) === sig(B), 'sales lines added up by month give exactly the results of the monthly sheet');
  // a product with no sales lines in one month: that month counts as zero, it is not left missing
  const wb2 = load(); setSheet(wb2, 'Sales Lines', lines.filter(l => !(l.Product === 'FG001' && /\/03\/2026$/.test(l['Sale Date'])))); delete wb2.Sheets['Demand History']; wb2.SheetNames = wb2.SheetNames.filter(n => n !== 'Demand History');
  const pr = L.prepare(wb2, plan, opts).sheets['Demand History'].rows, z = pr.find(r => r.SKU === 'FG001' && r.Month_Start.getMonth() === 2 && r.Month_Start.getFullYear() === 2026);
  ok(z && z.Units_Sold === 0 && pr.length === 600, 'a month with no sales lines for a product is a zero-sales month (all 600 product-months present)');
  const plan3 = JSON.parse(JSON.stringify(plan)); plan3.find(p => p.sheet === 'Demand History').cols.find(c => c.name === 'Forecast_Units').src = 'Qty';
  ok(!L.validate(wb, plan3, opts).ok, 'a forecast column cannot be used with sales lines (refused with an explanation)');
  const wb4 = load(); setSheet(wb4, 'Sales Lines', lines.filter(l => !/\/10\/2026$/.test(l['Sale Date']) || +l['Sale Date'].slice(0, 2) < 20)); delete wb4.Sheets['Demand History']; wb4.SheetNames = wb4.SheetNames.filter(n => n !== 'Demand History');
  ok(L.validate(wb4, plan, opts).warnings.some(x => /may be incomplete/.test(x)), 'when the latest sale is early in a month, the screen warns that the month may be incomplete'); }

// 2. stock at several locations, and several sheets combined
const NA = run(load());
{ const wb = load(), inv = rows(wb, 'Inventory'), split = [], hdr = Object.keys(inv[0]);
  inv.forEach(r => { const a = { ...r }, b = { ...r }; for (const f of ['On_Hand_Qty', 'Allocated_Qty', 'On_Order_Qty', 'Reorder_Point_Qty', 'Safety_Stock_Qty']) { a[f] = Math.floor(r[f] / 2); b[f] = r[f] - a[f]; } b.Location = 'Site B'; split.push(a, b); });
  setSheet(wb, 'Inventory', split, hdr); const plan = planFor(wb);
  ok(L.validate(wb, plan, G).warnings.some(x => /appear more than once/.test(x) && /Add up stock held at several locations/.test(x)), 'repeated item codes are explained, with the option to add them up');
  const opts = Object.assign({}, G, { sumLocations: true }), v = L.validate(wb, plan, opts), B = run(L.build(wb, plan, opts));
  ok(v.ok && sig(NA) === sig(B), 'stock at two locations added up gives exactly the results of the single-location sheet');
  const wbd = load(), sd = split.map((r, i) => (i === 1 ? Object.assign({}, r, { Snapshot_Date: new CDate(2026, 9, 30) }) : r)); setSheet(wbd, 'Inventory', sd, hdr);
  ok(!L.validate(wbd, planFor(wbd), opts).ok, 'stock counted on different dates at different locations is not added up (refused with an explanation)');
  // purchase orders split over two sheets with the same columns
  const w3 = load(), po = rows(w3, 'Purchase Orders'), ph = Object.keys(po[0]);
  setSheet(w3, 'Purchase Orders', po.slice(0, 150), ph); setSheet(w3, 'PO archive', po.slice(150), ph);
  const p3 = planFor(w3); p3.find(p => p.sheet === 'Purchase Orders').extra = ['PO archive'];
  const v3 = L.validate(w3, p3, G); ok(v3.ok && v3.info.some(x => /2 of your sheets combined/.test(x) && /300 rows/.test(x)), 'two purchase-order sheets are combined (300 rows)');
  ok(sig(NA) === sig(run(L.build(w3, p3, G))), 'combined sheets give exactly the results of the single sheet');
  const w4 = load(); setSheet(w4, 'Purchase Orders', po.slice(0, 150), ph); setSheet(w4, 'PO archive', po.slice(150).map(r => { const o = { ...r }; delete o.Received_Date; return o; }));
  const p4 = planFor(w4); p4.find(p => p.sheet === 'Purchase Orders').extra = ['PO archive'];
  ok(L.validate(w4, p4, G).errors.some(x => /has no column "Received_Date"/.test(x)), 'an extra sheet lacking a matched column is refused, naming the column'); }

// 3. text dates throughout
{ const wb = load(), po = rows(wb, 'Purchase Orders'), ph = Object.keys(po[0]), fmt = d0 => { if (!(d0 instanceof CDate)) return d0; const d = new CDate(Math.round(d0.getTime() / 864e5) * 864e5); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
  setSheet(wb, 'Purchase Orders', po.map(r => Object.assign({}, r, { Order_Date: fmt(r.Order_Date), Promised_Date: fmt(r.Promised_Date), Received_Date: fmt(r.Received_Date) })), ph);
  const plan = planFor(wb);
  ok(L.validate(wb, plan, G).warnings.some(x => /text, not an Excel date/.test(x)), 'without a chosen format, text dates are explained and not converted');
  const opts = Object.assign({}, G, { dates: 'dmy' }); ok(L.validate(wb, plan, opts).ok && sig(NA) === sig(run(L.build(wb, plan, opts))), 'day-first text dates, once chosen, give exactly the results of real dates'); }

// 4. finished products only
{ const wb = load(); const keep = new Set(['Products', 'Demand History', 'Inventory', 'Suppliers', 'Purchase Orders']); wb.SheetNames.filter(n => !keep.has(n)).forEach(n => delete wb.Sheets[n]); wb.SheetNames = wb.SheetNames.filter(n => keep.has(n));
  setSheet(wb, 'Inventory', rows(wb, 'Inventory').filter(r => r.Item_Type === 'Finished_Good')); setSheet(wb, 'Purchase Orders', []);
  const plan = planFor(wb); ['Materials', 'BOM', 'Production Orders', 'Purchase Orders'].forEach(n => { plan.find(p => p.sheet === n).src = L.SKIP; });
  ok(L.validate(wb, plan, G).errors.some(x => /Materials: SCIE needs this sheet unless you tick "We buy and sell finished products only"/.test(x)), 'leaving out materials is refused unless "finished products only" is ticked');
  const opts = Object.assign({}, G, { productOnly: true }), v = L.validate(wb, plan, opts);
  ok(v.ok && v.info.some(x => /Materials: not supplied/.test(x)), 'with "finished products only", Materials and BOM may be left out');
  const r = run(L.build(wb, plan, opts)), ns = r.F.rows.find(x => x.id === 'DATA-NOTSUPPLIED'), hi = r.F.rows.find(x => x.id === 'DATA-HIGH');
  ok(r.e.result.fg.length === 50 && r.e.result.fg.every(x => x.sev != null), 'a product-only workbook is analysed: all 50 products have a risk class');
  ok(ns && ns.tier === 'Monitor' && /Materials, BOM/.test(ns.title) && !(hi && /Sheet is empty/.test(hi.affected)), 'empty sheets are listed as "not supplied" (Monitor), not as serious data issues');
  ok(r.e.result.dq.filter(x => x.sev === 'High' && /Sheet is empty/.test(x.msg)).length === 4, "the engine's own data-quality list is unchanged (the four empty sheets are still recorded)");
  // an export with no item-type column: with "finished products only" every item is a finished product, with the same results
  const inv = plan.find(p => p.sheet === 'Inventory'), it = inv.cols.find(c => c.name === 'Item_Type'); it.src = null;
  const v2 = L.validate(wb, plan, opts), r2 = run(L.build(wb, plan, opts));
  ok(v2.ok && !v2.warnings.some(x => /Item type/.test(x)) && sig(r2) === sig(r), 'with "finished products only", a missing item-type column is filled as finished products: no warning, identical results'); }
ok((L.suggestCol(M.SPEC.find(s => s.sheet === 'Demand History').cols.find(c => c.name === 'Month_Start'), ['Sale Date', 'Product Code', 'Qty Sold']) || {}).suggest === 'Sale Date', 'a "Sale Date" column is suggested for the month');

// 5. Northstar's findings are unchanged by the not-supplied split; GBP confirmation
ok(!NA.F.rows.some(x => x.id === 'DATA-NOTSUPPLIED') && NA.F.rows.filter(x => x.id === 'DATA-HIGH').length === 0 && NA.F.rows.some(x => x.id === 'DATA-ONORDER') && NA.F.rows.length === 8, 'Northstar: 8 findings (since 12 Dec 2026 the on-order difference is no longer repeated as a serious data issue), no "not supplied" finding');
{ const wb = load(), plan = planFor(wb); ok(L.validate(wb, plan, {}).warnings.some(x => /pounds sterling \(GBP\)/.test(x)) && !L.validate(wb, plan, G).warnings.some(x => /pounds sterling/.test(x)), 'without the GBP confirmation the check reminds that all money is treated as pounds sterling'); }
// 6. P2 (owner, 11 Dec 2026): unknown values are never presented as zero
{ const T = NA.F.totals; ok(Math.round(T.newOrderSpendGBP) === 1988107 && T.newOrderValuedN === T.newOrderN && T.newOrderN > 0, 'P2: with every cost recorded the suggested purchasing value is unchanged (£1,988,107)', T.newOrderSpendGBP);
  const wb = load(); setSheet(wb, 'Inventory', rows(wb, 'Inventory').map(r => Object.assign({}, r, { Unit_Cost_GBP: null }))); setSheet(wb, 'Materials', rows(wb, 'Materials').map(r => Object.assign({}, r, { Standard_Cost_GBP: null })));
  const r = run(wb), t = r.F.totals, sup = r.F.rows.filter(x => x.kind === 'Supply');
  ok(t.newOrderN > 0 && t.newOrderValuedN === 0 && t.newOrderSpendGBP === null, 'P2: with no unit costs the suggested purchasing value is unknown (null), not £0', [t.newOrderN, t.newOrderValuedN, t.newOrderSpendGBP]);
  ok(sup.length && sup.every(x => !/(Suggested new orders|Indicative new orders, to verify first): £0/.test(x.impact)) && sup.some(x => /(Suggested new orders|Indicative new orders, to verify first): value not available/.test(x.impact)) /* 'Indicative …' since 12 Dec 2026 where on-order figures disagree */, 'P2: supply findings say the order value is not available instead of £0'); }
// 7. found by the public-data programme (11 Dec 2026): selling prices missing, product names missing, no supplier list
{ const base = NA.F.totals.uniqueSalesGBP; ok(Math.round(base) === 1010247, 'Northstar monthly sales of products affected unchanged (£1,010,247)', base);
  const wb = load(); setSheet(wb, 'Products', rows(wb, 'Products').map(r => Object.assign({}, r, { Selling_Price_GBP: null, Product_Name: null })));
  const r = run(wb), t = r.F.totals, txt = JSON.stringify(r.F.rows);
  ok(t.uniqueSalesGBP === null && t.totalSalesGBP === null, 'no selling prices: the sales value is unknown (null), not £0', [t.uniqueSalesGBP, t.totalSalesGBP]);
  ok(/have no recorded selling price, so their sales value is not available/.test(txt) && !/sell about £0 /.test(txt), 'no selling prices: findings say the sales value is not available instead of £0');
  ok(!/ undefined\b/.test(txt), 'no product names: findings never print "undefined"'); }
{ const wb = load(), plan = planFor(wb); plan.find(p => p.sheet === 'Suppliers').src = L.SKIP; const v = L.validate(wb, plan, G);
  ok(v.ok && v.info.some(x => /Suppliers: not supplied/.test(x)), 'a workbook without a supplier list can be analysed (Suppliers may be left out, with the consequence stated)', v.errors); }
// 8. missing ordering advice is said, not silently dropped (11 Dec 2026)
ok(!NA.F.rows.some(x => x.id === 'DATA-NOORDERING'), 'Northstar: every material has ordering advice, so no "no ordering advice" finding');
{ const wb = load(); setSheet(wb, 'Inventory', rows(wb, 'Inventory').map(r => Object.assign({}, r, { Safety_Stock_Qty: null })));
  const r = run(wb), f = r.F.rows.find(x => x.id === 'DATA-NOORDERING'), nx = r.mr.filter(m => m.st === 'Not Assessed').length;
  ok(f && f.tier === 'Act this week' && nx === 100 && f.itemCount === 100 && /No ordering advice for 100 materials: no safety stock recorded/.test(f.title) && /does not treat a blank as zero/.test(f.why), 'no safety stock recorded: the findings say ordering advice is missing for the 100 materials, and why', f && f.title);
  ok(!/NaN|undefined/.test(JSON.stringify(f)), 'the finding contains no NaN or undefined'); }
console.log(`\nonboarding-prep: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
