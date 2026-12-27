// SHADOW indicator tests (28 Dec 2026): combined indicators proposed for the owner's review (js/shadow/insights-shadow.js).
// Proves the shadow is not part of the app and changes no engine result; works each rule by hand, including missing data; runs it
// on the real engine results for Northstar. SHADOW_REPORT=1 prints the Northstar output for review. Nothing is written to disk.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-insights-shadow.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..'), FIX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const ok = (c, m) => { let v = false, why = ''; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message || e) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');

// 1. not part of the app
ok(!/insights-shadow/.test(read('index.html')) && !fs.readdirSync(path.join(APP, 'js')).filter(f => f.endsWith('.js')).some(f => /insights-shadow/.test(read('js/' + f))),
  'IS1 the shadow is not loaded by index.html or any engine file');

const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') + ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
const X = ctx.XLSX, E = ctx.__E;
const wb = () => X.read(fs.readFileSync(path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx')), { cellDates: true });
const run = () => { const e = E.runEngine({ workbook: wb() }); ctx.__setR(e.result); return e.result; };
const r1 = run(), sigOf = r => JSON.stringify(r.fg.map(x => [x.id, x.sev, x.cat, x.oh, x.av, x.m]));
const before = sigOf(r1);
vm.runInContext(read('js/shadow/insights-shadow.js'), ctx, { filename: 'insights-shadow.js' });
const SH = ctx.SCIE_SHADOW.insightsShadow;
const nsOut = SH(r1.fg, [], { snapshot: Date.UTC(2026, 0, 1) });
ok(sigOf(run()) === before, 'IS2 running the shadow changes no engine result (Northstar finished products identical)');

// 2. hand-worked rules (t0 = 1 Dec 2026)
const t0 = Date.UTC(2026, 11, 1), D = 864e5, iso = d => new Date(t0 - d * D).toISOString().slice(0, 10);
const P = (o) => Object.assign({ id: 'P', name: 'Product', h: [10, 10, 10, 10, 10, 10, 10, 10, 10], m: 10, av: 50, d: 10 / 30.4, cost: 5, lt: 14 }, o);
// dead stock still bought
let o = SH([P({ id: 'D1', h: [8, 6, 0, 0, 0, 0, 0, 0], m: 2, av: 40, cost: 3 })], [{ SKU: 'D1', Order_Date: iso(40), Ordered_Qty: 20, Unit_Cost_GBP: 2.5 }, { SKU: 'D1', Order_Date: iso(300), Ordered_Qty: 50 }], { snapshot: t0 });
ok(o.dead.length === 1 && o.dead[0].orders === 1 && o.dead[0].orderedQty === 20 && o.dead[0].valueGBP === 50 && o.dead[0].lastOrder === iso(40), 'IS3 dead stock still bought: 6 months without sales, stock on hand, one order in the last 182 days valued at its own unit cost (20 x £2.50)');
o = SH([P({ id: 'D2', h: [3, 0, 0, 0, 0, 0, 0], av: 5, cost: null })], [{ SKU: 'D2', Order_Date: iso(10), Ordered_Qty: 4 }], { snapshot: t0 });
ok(o.dead.length === 1 && o.dead[0].valueGBP === null, 'IS4 no unit cost anywhere: listed with no amount (never £0)');
o = SH([P({ id: 'D3', h: [3, 0, 0, 0, 0, 0, 0], av: 5 })], [{ SKU: 'D3', Order_Date: iso(10), Ordered_Qty: 4, PO_Status: 'Cancelled' }], { snapshot: t0 });
const o2 = SH([P({ id: 'D4', h: [0, 0, 0, 0, 0], av: 5 })], [{ SKU: 'D4', Order_Date: iso(10), Ordered_Qty: 4 }], { snapshot: t0 }), o3 = SH([P({ id: 'D5', h: [3, 0, 0, 0, 0, 0, 0], av: 0 })], [{ SKU: 'D5', Order_Date: iso(10), Ordered_Qty: 4 }], { snapshot: t0 });
ok(!o.dead.length && !o2.dead.length && !o3.dead.length, 'IS5 silent for a cancelled order, under 6 months of history, or no stock on hand');
ok(SH([P({ id: 'D6', h: [0, 0, 0, 0, 0, 0] })], [], { snapshot: t0 }).notes.some(n => /were not run/.test(n)), 'IS6 without purchase-order lines it says the purchase checks were not run');
ok(!SH([P({ id: 'D7', h: [0, 0, 0, 0, 0, 0, 0, 0], av: 30 })], [{ SKU: 'D7', Order_Date: iso(20), Ordered_Qty: 30 }], { snapshot: t0 }).dead.length, 'IS6b a product that has never sold (newly listed, being stocked) is not called dead stock');
ok(/no sales in any of the last 6 months; 40 still in stock; 1 order/.test(SH([P({ id: 'D1', h: [8, 6, 0, 0, 0, 0, 0, 0], m: 2, av: 40, cost: 3 })], [{ SKU: 'D1', Order_Date: iso(40), Ordered_Qty: 20, Unit_Cost_GBP: 2.5 }], { snapshot: t0 }).dead[0].why)
  && /latest month, so it may be a real change/.test(SH([P({ id: 'S4', h: [4, 5, 4, 6, 5, 4, 5, 60] })], [], { snapshot: t0 }).spike[0].why), 'IS6c each item explains why it was raised; a spike in the latest month is flagged as possibly a real change');
// demand outrunning cover: average 10/month, last 3 months 15, 15, 16 (+53%), 18 units on hand, lead time 14 days
o = SH([P({ id: 'O1', h: [10, 10, 10, 10, 10, 10, 15, 15, 16], m: 10, av: 18, lt: 14 })], [], { snapshot: t0 });
ok(o.outrun.length === 1 && o.outrun[0].upPct === 53 && o.outrun[0].daysAtRecent === 36 && o.outrun[0].daysAtAverage === 55 && o.outrun[0].leadTimeDays === 14,
  'IS7 demand outrunning cover: +53%, 36 days at the recent rate (under 14 + 30) against 55 at the average');
ok(!SH([P({ id: 'O2', h: [10, 10, 10, 10, 10, 10, 15, 9, 16], m: 10, av: 18 })], [], { snapshot: t0 }).outrun.length && !SH([P({ id: 'O3', h: [10, 10, 10, 10, 10, 10, 15, 15, 16], m: 10, av: 5 })], [], { snapshot: t0 }).outrun.length
  && !SH([P({ id: 'O4', h: [10, 10, 10, 10, 10, 10, 15, 15, 16], m: 10, av: 18, lt: null })], [], { snapshot: t0 }).outrun.length,
  'IS8 silent when one recent month is below average, when stock is short at either rate (other findings cover it), or with no lead time');
// price check
o = SH([P({ id: 'C1', cost: 2 })], [{ SKU: 'C1', Order_Date: iso(30), Unit_Cost_GBP: 24, Ordered_Qty: 1 }, { SKU: 'C1', Order_Date: iso(90), Unit_Cost_GBP: 24, Ordered_Qty: 1 }], { snapshot: t0 });
ok(o.price.length === 1 && o.price[0].ratio === 12 && o.price[0].lines === 2, 'IS9 price check: order cost £24 against recorded £2 (12x: likely a pack of 12)');
ok(!SH([P({ id: 'C2', cost: 2 })], [{ SKU: 'C2', Order_Date: iso(30), Unit_Cost_GBP: 24 }], { snapshot: t0 }).price.length && !SH([P({ id: 'C3', cost: 2 })], [{ SKU: 'C3', Order_Date: iso(30), Unit_Cost_GBP: 3 }, { SKU: 'C3', Order_Date: iso(60), Unit_Cost_GBP: 3 }], { snapshot: t0 }).price.length,
  'IS10 silent with a single order line, or a normal price difference (1.5x)');
// spike
o = SH([P({ id: 'S1', h: [4, 5, 4, 6, 5, 4, 60, 5] })], [], { snapshot: t0 });
ok(o.spike.length === 1 && o.spike[0].units === 60 && o.spike[0].medianOther === 5 && o.spike[0].month === -2, 'IS11 spike: 60 units in one month against a median of 5 elsewhere, two months before the latest');
ok(!SH([P({ id: 'S2', h: [4, 5, 4, 6, 60, 5] })], [], { snapshot: t0 }).spike.length && !SH([P({ id: 'S3', h: [1, 1, 1, 1, 1, 1, 8] })], [], { snapshot: t0 }).spike.length,
  'IS12 silent with fewer than 6 other months with sales, or a spike under 10 units');

// 3. real engine results
ok(Array.isArray(nsOut.dead) && !nsOut.dead.length && !nsOut.price.length && nsOut.notes.length === 1, 'IS13 Northstar (no purchase orders for products): the purchase checks are not run and say so');
ok(nsOut.outrun.every(x => x.daysAtRecent < x.leadTimeDays + 30 && x.daysAtAverage >= x.leadTimeDays + 30 && x.upPct >= 30) && nsOut.spike.every(x => x.times >= 5 && x.units >= 10),
  'IS14 Northstar: every item raised meets its rule as recorded on the item');
if (process.env.SHADOW_REPORT) console.log('\nNorthstar shadow output:\n' + JSON.stringify(nsOut, null, 1));
console.log(`\ninsights-shadow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
