// SHADOW calculation tests (11 Dec 2026): buy-by dates for bought-in finished products (proposal P1, owner approval "for a
// shadow run only"). Proves that the shadow is not part of the app, changes no approved result and adds no finding; checks it
// on Northstar (a manufacturer: nothing in scope) and on a finished-products-only copy of Northstar (a retailer); and works
// eight examples by hand. SHADOW_REPORT=1 prints the retailer comparison for the owner's review. Nothing is written to disk.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-fg-buyby-shadow.js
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


// shadow module, loaded only here
vm.runInContext(read('js/shadow/fg-buyby-shadow.js'), ctx, { filename: 'fg-buyby-shadow.js' });
const SH_ = ctx.SCIE_SHADOW, shadow = r => SH_.fgBuyByShadow(r.e.result, { hor: 12 });

// 1. it is not part of the app: no page or screen loads or mentions it
const idx = read('index.html'), uiSrc = ['js/app.js', 'js/ui/shell.js', 'js/ui/screens.js', 'js/ui/components.js', 'js/views/areas.js', 'js/views/contract.js', 'js/engine/engine-api.js'].map(read).join('\n');
ok(!/shadow/i.test(idx) && !/fgBuyByShadow|SCIE_SHADOW|js\/shadow/.test(uiSrc), 'the shadow calculation is not loaded or referenced by the app, screens, reports or engine');

// 2. Northstar (a manufacturer): every product has a bill of materials, so none is in scope; approved results unchanged
{ const r0 = run(load()), before = sig(r0), rows = shadow(r0), after = sig(r0);
  ok(rows.length === 0, 'Northstar: no product is bought in (all have a bill of materials), so the shadow covers none');
  ok(before === after && !r0.F.rows.some(x => /BUYBY|SHADOW/i.test(x.id)), 'running the shadow changes no approved result and adds no finding'); }

// 3. a retailer: the Northstar products with no bill of materials or materials (finished products only)
const retail = () => { const wb = load(); const keep = new Set(['Products', 'Demand History', 'Inventory', 'Suppliers']); wb.SheetNames.filter(n => !keep.has(n)).forEach(n => delete wb.Sheets[n]); wb.SheetNames = wb.SheetNames.filter(n => keep.has(n));
  setSheet(wb, 'Inventory', rows(wb, 'Inventory').filter(r => r.Item_Type === 'Finished_Good')); const plan = planFor(wb); ['Materials', 'BOM', 'Production Orders', 'Purchase Orders'].forEach(n => { plan.find(p => p.sheet === n).src = L.SKIP; });
  return L.build(wb, plan, Object.assign({}, G, { productOnly: true })); };
// the optional product lead-time column: read from the customer's product list ('Lead time (days)'), never invented
const leadTimesFrom = wb => { const o = {}; for (const r of rows(wb, 'Products')) { const v = r['Lead time (days)']; if (typeof v === 'number' && isFinite(v)) o[r.SKU] = v; } return o; };
{ const wb = load(); setSheet(wb, 'Products', rows(wb, 'Products').map((r, i) => Object.assign({}, r, i % 2 ? {} : { 'Lead time (days)': 14 })));
  const lt = leadTimesFrom(wb); ok(Object.keys(lt).length === 25 && lt.FG001 === 14 && !('FG002' in lt), 'product lead-time column: 25 products with a value are read; blanks are left to the engine', Object.keys(lt).length);
  const r = run(retail()), rs = SH_.fgBuyByShadow(r.e.result, { hor: 12 }, { leadTimes: lt }), a = rs.find(x => x.id === 'FG001'), b = rs.find(x => x.id === 'FG002');
  ok(a.lt === 14 && /Supplied/.test(a.ltSource) && !a.ltAssumed && b.ltAssumed && /Assumed/.test(b.ltSource), 'retailer: supplied lead times are used and the rest are marked as assumed'); }
{ const r = run(retail()), before = sig(r), rs = shadow(r);
  ok(rs.length === 50, 'retailer: all 50 bought-in products are covered', rs.length);
  ok(sig(r) === before && !r.F.rows.some(x => /BUYBY|SHADOW/i.test(x.id)), 'retailer: approved results and findings unchanged by the shadow');
  const as = rs.filter(x => x.status !== 'Not Assessed');
  ok(as.every(x => Number.isInteger(x.qty) && x.qty >= 0 && (x.status === 'ORDER NOW' ? x.actByDays <= 0 : x.status === 'Order soon' ? x.actByDays > 0 && x.actByDays <= 14 : x.actByDays > 14)), 'retailer: every status follows its act-by days and every quantity is a whole number');
  ok(as.every(x => x.tier === (x.actByDays <= 0 ? 'Act now' : x.actByDays <= 7 ? 'Act this week' : x.actByDays <= 14 ? 'Monitor' : null)), 'retailer: urgency tiers use the material thresholds (today or passed / 1-7 / 8-14 days)');
  const crit = r.e.result.fg.filter(x => x.sev === 3).map(x => x.id), now = new Set(rs.filter(x => x.status === 'ORDER NOW').map(x => x.id));
  ok(crit.every(id => now.has(id)), 'retailer: every product the engine rates Critical is ORDER NOW in the shadow (no contradiction)', { crit, now: [...now] });
  globalThis.__RETAIL = rs; }

// 4. hand-worked examples (one product, daily demand 10, monthly 300, safety stock 20, lead time 5 days, horizon 12 months)
const one = o => SH_.fgBuyByShadow({ snap: new CDate(Date.UTC(2026, 9, 31)), bom: o.bom || {}, sched: {}, slip: {}, fg: [Object.assign({ id: 'P1', name: 'Product', d: 10, m: 300, av: 100, ssU: 20, lt: 5, ooI: 0, cost: 2 }, o.x)] }, { hor: 12 })[0];
{ const a = one({}); ok(a.actByDays === 3 && a.status === 'Order soon' && a.tier === 'Act this week' && a.qty === 220 && a.valueGBP === 440 && a.reviewMonths === 1, 'example (revision 2): 100 in stock reaches safety stock 20 in 8 days, minus 5 days lead time = act in 3 days; order one month: 300 + 20 - 100 = 220 (£440)', a); }
{ const a = SH_.fgBuyByShadow({ snap: new CDate(Date.UTC(2026, 9, 31)), bom: {}, sched: {}, slip: {}, fg: [{ id: 'P1', d: 10, m: 300, av: 100, ssU: 20, lt: 5, ooI: 0, cost: 2 }] }, { hor: 12, reviewMonths: 3 })[0]; ok(a.qty === 820, 'example: a 3-month review period orders 900 + 20 - 100 = 820', a); }
{ const a = one({ x: { av: 20 } }); ok(a.actByDays === -5 && a.status === 'ORDER NOW' && a.tier === 'Act now', 'example: stock already at safety stock = act-by passed 5 days ago (ORDER NOW)', a); }
{ const a = one({ x: { ooI: 200 } }); ok(a.actByDays === 23 && a.status === 'Plan' && a.qty === 20 && /assumed one lead time away/.test(a.receipts), 'example: 200 on order, assumed to arrive after the 5-day lead time, moves the act-by to 23 days; order 300 + 20 - 100 - 200 = 20', a); }
{ const a = one({ x: { d: 0, m: 0 } }); ok(a.status === 'Not Assessed' && /no demand rate/.test(a.why) && a.qty === null, 'example: no demand = Not Assessed with the reason, nothing estimated', a); }
{ const a = one({ x: { lt: null } }); ok(a.status === 'Not Assessed' && /no lead time/.test(a.why), 'example: no lead time = Not Assessed with the reason', a); }
{ const a = one({ x: { cost: null } }); ok(a.qty === 220 && a.valueGBP === null, 'example: no unit cost = value null, never £0', a); }
{ const a = one({ x: { moq: 500 } }); ok(a.qty === 500, 'example: a minimum order quantity of 500 rounds 220 up to 500', a); }
// revision 2: supplied product lead times, assumed lead times and wording
{ const one2 = (x, lts) => SH_.fgBuyByShadow({ snap: new CDate(Date.UTC(2026, 9, 31)), bom: {}, sched: {}, slip: {}, fg: [Object.assign({ id: 'P1', d: 10, m: 300, av: 100, ssU: 20, lt: 5, ooI: 0, cost: 2, conf: 'High', ltSrc: 'Assumed', sev: 0 }, x)] }, { hor: 12 }, { leadTimes: lts || {} })[0];
  const s1 = one2({}, { P1: 2 }); ok(s1.lt === 2 && s1.actByDays === 6 && /Supplied/.test(s1.ltSource) && !s1.ltAssumed && s1.conf === 'High', 'example: a supplied product lead time (2 days) is used: act in 8 - 2 = 6 days, confidence unchanged', s1);
  const s2 = one2({}); ok(s2.ltAssumed && s2.conf === 'Medium', 'example: an assumed lead time caps confidence at Medium', s2);
  const s3 = one2({ av: 20, sev: 0 }), s4 = one2({ av: 20, sev: 3 }); ok(s3.wording === 'Reorder now to stay above safety stock' && s4.wording === 'At risk: order now', 'example: ORDER NOW on a low-risk product is worded as a reorder, on a critical product as a risk', [s3.wording, s4.wording]); }
{ const a = SH_.fgBuyByShadow({ snap: new CDate(Date.UTC(2026, 9, 31)), bom: { M1: [{ SKU: 'P1' }] }, sched: {}, slip: {}, fg: [{ id: 'P1', d: 10, m: 300, av: 100, ssU: 20, lt: 5 }] }, { hor: 12 }); ok(a.length === 0, 'example: a product with a bill of materials is made, not bought, and is left out'); }

// shadow comparison for the owner's review (printed, not written to the repository)
if (process.env.SHADOW_REPORT) { const rs = globalThis.__RETAIL, by = k => rs.filter(x => x.status === k).length;
  console.log(`\nSHADOW retailer: ORDER NOW ${by('ORDER NOW')}, Order soon ${by('Order soon')}, Plan ${by('Plan')}, Covered ${by('Covered')}, Not Assessed ${by('Not Assessed')}`);
  rs.filter(x => x.tier).sort((p, q) => p.actByDays - q.actByDays).forEach(x => console.log(`SHADOW ${x.id} ${x.status} ${x.tier} act-by ${x.actByDays}d (${x.actByDate}) qty ${x.qty} value ${x.valueGBP == null ? 'n/a' : Math.round(x.valueGBP)} lt ${x.lt && x.lt.toFixed(1)} (${x.ltSource}) risk ${x.riskClass} receipts: ${x.receipts}`)); }
console.log(`\nfg-buyby-shadow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
