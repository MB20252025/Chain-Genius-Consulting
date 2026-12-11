// SHADOW tests (11 Dec 2026): SCIE-calculated safety stock where the customer has none ("option B", owner approval for
// development and shadow testing only). Proves the shadow is not part of the app; that customer-entered safety stock is never
// replaced (recorded items keep exactly their own results); that items without one get a calculated figure only when the data
// supports it (6+ months, demand in at least half of them, a lead time), labelled, with confidence capped; that very irregular
// demand is excluded with its reason; and that ordering advice missing today is restored. SS_REPORT=1 prints the measurements.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-ss-calc-shadow.js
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


vm.runInContext(read('js/shadow/ss-calc-shadow.js'), ctx, { filename: 'ss-calc-shadow.js' });
const S2 = ctx.SCIE_SHADOW;
const both = wb => { const a = {}, out = {}; for (const pol of [0, 1]) { const e = E.runEngine({ workbook: rt(wb), settings: { pol } }); ctx.__setR(e.result); out[pol] = { res: e.result, mrp: ctx.__mrp() }; }
  return { r0: out[0], r1: out[1], rows: S2.ssCalcShadow(out[0].res, out[1].res, out[0].mrp, out[1].mrp) }; };
const count = (a, f) => a.filter(f).length;

// 1. not part of the app
const idx = read('index.html'), uiSrc = ['js/app.js', 'js/ui/shell.js', 'js/ui/screens.js', 'js/ui/components.js', 'js/views/areas.js', 'js/views/contract.js', 'js/engine/engine-api.js'].map(read).join('\n');
ok(!/shadow/i.test(idx) && !/ssCalcShadow|SCIE_SHADOW|js\/shadow/.test(uiSrc), 'the safety-stock shadow is not loaded or referenced by the app, screens, reports or engine');

// 2. Northstar as supplied: every safety stock is recorded, so nothing changes
const base = both(load());
{ const rs = base.rows; ok(rs.length === 150 && rs.every(x => x.use === 'recorded' && x.sevAfter === x.sevBefore && x.orderAfter === x.orderBefore && x.confAfter === x.confBefore), 'Northstar: all 150 safety stocks are recorded by the business and every result is unchanged'); }

// 3. half the safety stocks blank: recorded items keep exactly their own results; blank items are calculated, labelled, capped
const sevOf = new Map(base.rows.map(x => [x.id, x])), blankIds = new Set();
{ const wb = load(); setSheet(wb, 'Inventory', rows(wb, 'Inventory').map((r, i) => { if (i % 2) { blankIds.add(r.Item_ID); return Object.assign({}, r, { Safety_Stock_Qty: null }); } return r; }));
  const rs = both(wb).rows, rec = rs.filter(x => !blankIds.has(x.id)), cal = rs.filter(x => blankIds.has(x.id));
  ok(rec.length === 75 && rec.every(x => x.use === 'recorded' && x.sevAfter === sevOf.get(x.id).sevAfter && x.orderAfter === sevOf.get(x.id).orderAfter && x.safetyStock === sevOf.get(x.id).safetyStock), 'half blank: the 75 items with a recorded safety stock keep exactly the results they have with all figures supplied (customer figures never replaced)');
  ok(cal.every(x => x.use === 'calculated' && x.label === 'SCIE-calculated (none recorded)' && x.safetyStock > 0 && /calculated from \d+ months/.test(x.why)), 'half blank: every item without one gets a labelled SCIE-calculated safety stock (Northstar demand is regular)', cal.filter(x => x.use !== 'calculated').slice(0, 3));
  ok(cal.every(x => x.confAfter == null || ({ High: 3, Medium: 2, Low: 1 })[x.confAfter] <= ({ High: 3, Medium: 2, Low: 1 })[x.cap]), 'half blank: confidence never exceeds the cap'); }

// 4. no safety stock recorded at all: the ordering advice missing today is restored for the materials the data supports
{ const wb = load(); setSheet(wb, 'Inventory', rows(wb, 'Inventory').map(r => Object.assign({}, r, { Safety_Stock_Qty: null })));
  const b = both(wb), rs = b.rows, mats = rs.filter(x => x.type === 'RM');
  ok(count(mats, x => x.orderBefore === 'Not Assessed') === 100 && count(mats, x => x.orderAfter === 'Not Assessed') === 0, 'none recorded: no material has ordering advice today; with the shadow every material does', [count(mats, x => x.orderBefore === 'Not Assessed'), count(mats, x => x.orderAfter === 'Not Assessed')]);
  ok(count(mats, x => x.orderAfter === 'ORDER NOW') === count(b.r1.mrp, r => r.st === 'ORDER NOW'), 'none recorded: the restored ordering statuses are the approved engine\'s own under its calculated-safety-stock setting'); }

// 5. hand-made items: the support rules
const it = o => Object.assign({ id: 'X', type: 'FG', ss: null, h: [10, 12, 9, 11, 10, 13, 12, 9, 11, 10, 12, 11], lt: 14, ltInfo: { source: 'Supplied', n: 0 }, conf: 'High', sev: 1, ssR: 20 }, o);
const one = o => S2.ssCalcShadow({ fg: [it(o)] }, { fg: [Object.assign(it(o), { sev: 2, conf: 'High' })] })[0];
{ const a = one({}); ok(a.use === 'calculated' && a.cap === 'High' && a.confAfter === 'High' && a.sevAfter === 2, 'example: 12 months of steady demand and a supplied lead time = calculated, confidence up to High', a); }
{ const a = one({ h: [0, 0, 30, 0, 0, 0, 25, 0, 0, 0, 0, 40] }); ok(a.use === 'not calculated' && /demand too irregular to calculate \(sales in 3 of 12 months\)/.test(a.why) && a.sevAfter === a.sevBefore, 'example: sales in 3 of 12 months = too irregular, not calculated, result unchanged', a); }
{ const a = one({ h: [10, 12, 9, 11] }); ok(a.use === 'not calculated' && /only 4 months/.test(a.why), 'example: 4 months of history = not calculated', a); }
{ const a = one({ ltInfo: { source: 'Assumed' } }); ok(a.use === 'calculated' && a.cap === 'Low' && a.confAfter === 'Low', 'example: an assumed lead time = calculated, confidence capped at Low', a); }
{ const a = one({ h: [10, 12, 0, 11, 10, 0, 12, 9], ltInfo: { source: 'Estimated', n: 3 } }); ok(a.use === 'calculated' && a.cap === 'Medium' && a.confAfter === 'Medium', 'example: 8 months with an estimated lead time = Medium', a); }
{ const a = one({ ss: 0 }); ok(a.use === 'recorded' && a.safetyStock === 0, 'example: a recorded safety stock of 0 is the business\'s figure and is kept', a); }
{ const a = one({ lt: null }); ok(a.use === 'not calculated' && /no lead time/.test(a.why), 'example: no lead time = not calculated', a); }

// 6. a retailer (lead times assumed for every product) without safety stock: calculated, all capped at Low
{ const wb = load(); const keep = new Set(['Products', 'Demand History', 'Inventory', 'Suppliers']); wb.SheetNames.filter(n => !keep.has(n)).forEach(n => delete wb.Sheets[n]); wb.SheetNames = wb.SheetNames.filter(n => keep.has(n));
  setSheet(wb, 'Inventory', rows(wb, 'Inventory').filter(r => r.Item_Type === 'Finished_Good').map(r => Object.assign({}, r, { Safety_Stock_Qty: null }))); const plan = planFor(wb); ['Materials', 'BOM', 'Production Orders', 'Purchase Orders'].forEach(n => { plan.find(p => p.sheet === n).src = L.SKIP; });
  const rs = both(L.build(wb, plan, Object.assign({}, G, { productOnly: true }))).rows;
  ok(rs.length === 50 && rs.every(x => x.use === 'calculated' && x.cap === 'Low'), 'retailer with assumed lead times: every product calculated, confidence capped at Low', rs.filter(x => x.cap !== 'Low').slice(0, 2));
  if (process.env.SS_REPORT) console.log('SSREPORT retailer ' + JSON.stringify({ calculated: count(rs, x => x.use === 'calculated'), criticalBefore: count(rs, x => x.sevBefore === 3), criticalAfter: count(rs, x => x.sevAfter === 3), highOrCriticalAfter: count(rs, x => x.sevAfter >= 2) })); }
if (process.env.SS_REPORT) console.log('SSREPORT northstar-half-blank recorded unchanged; see test output');

console.log(`\nss-calc-shadow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
