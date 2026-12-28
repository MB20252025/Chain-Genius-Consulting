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

// 2b. fictional business scenarios (28 Dec 2026), including ones where the right answer is no warning
{ const rep = (pat, n) => Array.from({ length: n }, (_, i) => pat[i % pat.length]);
  // months run oldest to newest and the latest month is September: a Christmas range sells Oct-Dec only
  const xmas = rep([0, 0, 0, 0, 0, 0, 0, 0, 0, 30, 60, 90], 21).slice(0, 21); // Jan Y1 .. Sep Y2 (21 months): last 6 (Apr-Sep) quiet; a year earlier (Apr-Sep Y1) quiet too
  let o = SH([P({ id: 'X1', name: 'Christmas lights', h: xmas, av: 40, cost: 4 })], [{ SKU: 'X1', Order_Date: iso(30), Ordered_Qty: 120 }, { SKU: 'X1', Order_Date: iso(60), Ordered_Qty: 60 }], { snapshot: t0 });
  ok(o.dead.length === 1 && o.dead[0].possiblySeasonal && o.dead[0].confidence === 'Low' && /ahead of a season/.test(o.dead[0].why), 'SC1 Christmas range bought in late summer: raised only as possibly seasonal, Low confidence');
  const gone = [...rep([22, 25, 20, 24], 16), 0, 0, 0, 0, 0, 0, 0, 0];
  o = SH([P({ id: 'X2', name: 'Discontinued line', h: gone, av: 60, cost: 5 })], [{ SKU: 'X2', Order_Date: iso(20), Ordered_Qty: 30 }, { SKU: 'X2', Order_Date: iso(80), Ordered_Qty: 30 }], { snapshot: t0 });
  ok(o.dead.length === 1 && !o.dead[0].possiblySeasonal && o.dead[0].confidence === 'High' && o.dead[0].valueGBP === 300, 'SC2 a line that stopped selling 8 months ago and is still bought: High confidence, £300 of orders');
  const flat = rep([20, 21, 19, 20, 22, 18], 18);
  o = SH([P({ id: 'X3', h: flat, m: 20, av: 20, lt: 14, cost: 3 })], [{ SKU: 'X3', Order_Date: iso(25), Ordered_Qty: 40, Unit_Cost_GBP: 3.1 }, { SKU: 'X3', Order_Date: iso(55), Ordered_Qty: 40, Unit_Cost_GBP: 2.9 }], { snapshot: t0 });
  ok(!o.dead.length && !o.outrun.length && !o.price.length && !o.spike.length, 'SC3 a steady, normally stocked product: no warning of any kind');
  const garden = [5, 5, 6, 20, 24, 26, 8, 6, 5, 5, 5, 6, 5, 6, 5, 21, 25, 27]; // Apr-Jun peaks both years; latest month is June Y2
  o = SH([P({ id: 'X4', name: 'Garden hose', h: garden, m: 10.8, av: 20, lt: 21 })], [], { snapshot: t0 });
  ok(o.outrun.length === 1 && o.outrun[0].possiblySeasonal && o.outrun[0].confidence === 'Low', 'SC4 a summer peak seen last year too: possibly seasonal, Low confidence');
  const growth = [10, 10, 11, 10, 9, 10, 10, 11, 10, 10, 10, 10, 10, 11, 10, 16, 17, 18];
  o = SH([P({ id: 'X5', h: growth, m: 11.3, av: 25, lt: 21 })], [], { snapshot: t0 });
  ok(o.outrun.length === 1 && !o.outrun[0].possiblySeasonal && o.outrun[0].confidence === 'High', 'SC5 genuine new growth not seen last year: High confidence');
  ok(!SH([P({ id: 'X6', h: [0, 0, 0, 0, 0, 0, 0, 0], av: 0 })], [{ SKU: 'X6', Order_Date: iso(10), Ordered_Qty: 5 }], { snapshot: t0 }).dead.length, 'SC6 a sold-out discontinued product (no stock): no warning');
  const promo = SH([P({ id: 'X7', h: [8, 9, 8, 10, 9, 70, 8, 9, 10] })], [], { snapshot: t0 }).spike[0];
  ok(promo && promo.confidence === 'Medium' && !promo.latest, 'SC7 a past promotion month: raised as a data check (Medium), not a demand finding');
  ok(SH([P({ id: 'X8', cost: 2 })], [{ SKU: 'X8', Order_Date: iso(30), Unit_Cost_GBP: 24 }, { SKU: 'X8', Order_Date: iso(60), Unit_Cost_GBP: 24 }]).price[0].confidence === 'Low'
    && SH([P({ id: 'X8', cost: 2 })], [1, 2, 3].map(k => ({ SKU: 'X8', Order_Date: iso(30 * k), Unit_Cost_GBP: 24 })), { snapshot: t0 }).price[0].confidence === 'Medium', 'SC8 price check: Low confidence on 2 order lines, Medium on 3 or more');
  // a healthy 50-product business with ordinary month-to-month noise: the right answer is silence
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const shop = Array.from({ length: 50 }, (_, i) => { const base = 5 + Math.floor(rnd() * 40), h = Array.from({ length: 18 }, () => Math.max(0, Math.round(base * (0.8 + rnd() * 0.4))));
    return P({ id: 'H' + i, h, m: h.reduce((a, v) => a + v, 0) / h.length, av: Math.round(base * 1.5), lt: 14, cost: 2 + (i % 7) }); });
  const lines = shop.flatMap(x => [1, 2, 3].map(k => ({ SKU: x.id, Order_Date: iso(30 * k), Ordered_Qty: 20, Unit_Cost_GBP: x.cost * (0.9 + rnd() * 0.2) })));
  o = SH(shop, lines, { snapshot: t0 });
  ok(!o.dead.length && !o.outrun.length && !o.price.length && !o.spike.length, `SC9 a healthy 50-product business with normal noise raises nothing (false positives: ${o.dead.length + o.outrun.length + o.price.length + o.spike.length})`); }

// demand outrunning cover: further scenarios (28 Dec 2026, owner: keep internal, keep improving)
{ const T = Date.UTC(2026, 11, 1), grow = P({ id: 'G', h: [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 15, 16, 17], m: 10, av: 20, lt: 14 });
  const o1 = SH([grow], [], { snapshot: T }), it = o1.outrun[0];
  ok(it && it.confidence === 'High' && !it.coveredByIncoming && it.incoming === 0, 'SC10 sustained growth with too little stock: raised, High, nothing on order');
  const o2 = SH([grow], [{ SKU: 'G', Order_Date: '2026-11-20', Ordered_Qty: 40, PO_Status: 'Open' }], { snapshot: T });
  ok(o2.outrun[0] && o2.outrun[0].coveredByIncoming && o2.outrun[0].confidence === 'Low' && /would cover/.test(o2.outrun[0].why), 'SC11 the same product with 40 on order: incoming stock closes the gap, marked covered and Low');
  const o3 = SH([grow], [{ SKU: 'G', Order_Date: '2026-11-20', Ordered_Qty: 2, PO_Status: 'Open' }, { SKU: 'G', Order_Date: '2026-10-01', Ordered_Qty: 50, Received_Date: '2026-10-15', Received_Qty: 50, PO_Status: 'Received' }], { snapshot: T });
  ok(o3.outrun[0] && !o3.outrun[0].coveredByIncoming && o3.outrun[0].incoming === 2 && o3.outrun[0].confidence === 'High', 'SC12 only 2 on order (received orders not counted): still a shortfall, High');
  const spike = SH([P({ id: 'T', h: [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 9, 40], m: 12, av: 20 })], [], { snapshot: T });
  const irregular = SH([P({ id: 'I', h: [0, 30, 0, 25, 0, 30, 0, 28, 0, 30, 0, 32], m: 15, av: 20 })], [], { snapshot: T });
  const short = SH([P({ id: 'S', h: [10, 20, 22, 25, 30], m: 21, av: 10 })], [], { snapshot: T });
  ok(!spike.outrun.length && !irregular.outrun.length && !short.outrun.length, 'SC13 NEGATIVE: a one-month spike, irregular on-off demand and 5 months of history are not raised as demand outrunning cover'); }

// 3. real engine results
ok(Array.isArray(nsOut.dead) && !nsOut.dead.length && !nsOut.price.length && nsOut.notes.length === 1, 'IS13 Northstar (no purchase orders for products): the purchase checks are not run and say so');
ok(nsOut.outrun.every(x => x.daysAtRecent < x.leadTimeDays + 30 && x.daysAtAverage >= x.leadTimeDays + 30 && x.upPct >= 30) && nsOut.spike.every(x => x.times >= 5 && x.units >= 10),
  'IS14 Northstar: every item raised meets its rule as recorded on the item');
if (process.env.SHADOW_REPORT) console.log('\nNorthstar shadow output:\n' + JSON.stringify(nsOut, null, 1));
console.log(`\ninsights-shadow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
