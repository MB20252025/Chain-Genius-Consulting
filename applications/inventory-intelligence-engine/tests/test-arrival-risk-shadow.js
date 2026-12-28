// SHADOW arrival-risk tests (28 Dec 2026): js/shadow/arrival-risk-shadow.js. Will incoming stock arrive before stock runs out,
// judged from the supplier's last 10 deliveries? Fictional data with known answers; synthetic checks of the rules, not real-world
// validation. Includes the negative cases: a single late delivery, too little history, a healthy business.
// Run: node test-arrival-risk-shadow.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m, d) => { let v = false, why = ''; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message || e) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
ok(!/arrival-risk-shadow/.test(read('index.html')) && !fs.readdirSync(path.join(APP, 'js')).filter(f => f.endsWith('.js')).some(f => /arrival-risk-shadow/.test(read('js/' + f))), 'AR1 the shadow is not loaded by index.html or any engine file');
const ctx = vm.createContext({ console }); ctx.globalThis = ctx; vm.runInContext(read('js/shadow/arrival-risk-shadow.js'), ctx);
const run = (fg, po, o) => ctx.SCIE_SHADOW.arrivalRiskShadow(fg, po, Object.assign({ snapshot: T0 }, o));

const T0 = Date.UTC(2026, 10, 30), iso = t => new Date(t).toISOString().slice(0, 10), D = n => iso(T0 + n * 864e5);
// past deliveries for a supplier: lateness in days, latest last; one every 14 days before the stock date
const hist = (sup, sku, lates) => lates.map((late, i) => { const pd = T0 - (lates.length - i) * 14 * 864e5; return { Supplier_ID: sup, SKU: sku, Order_Date: iso(pd - 20 * 864e5), Promised_Date: iso(pd), Received_Date: iso(pd + late * 864e5), Ordered_Qty: 50, Received_Qty: 50, PO_Status: 'Received' }; });
const openPO = (sup, sku, dueIn, q) => ({ Supplier_ID: sup, SKU: sku, Order_Date: D(-5), Promised_Date: D(dueIn), Ordered_Qty: q, PO_Status: 'Open' });
const P = o => Object.assign({ id: 'P', name: 'Product', d: 2, av: 20, lt: 14, price: 10 }, o);
const find = (o, id) => o.items.find(x => x.id === id);

// reliable supplier: stock lasts 10 days, order due in 5, the supplier is never more than 2 days late
{ const o = run([P({ av: 20 })], [...hist('S1', 'P', [0, 1, 0, 2, 0, 0, 1, 0, 0, 0]), openPO('S1', 'P', 5, 30)]), it = find(o, 'P');
  ok(it && it.verdict === 'likely in time' && it.inTimeOf === '10 of 10' && it.confidence === 'High' && !it.covered, 'AR2 reliable supplier, order due 5 days before stock runs out: likely in time (10 of 10), not yet covered beyond the lead time', it); }
{ const o = run([P({ av: 20 })], [...hist('S1', 'P', [0, 1, 0, 2, 0, 0, 1, 0, 0, 0]), openPO('S1', 'P', 5, 200)]), it = find(o, 'P');
  ok(it && it.covered && /no further order is needed/.test(it.why), 'AR3 the same with 200 on order: covered, so this check suggests no further order', it); }
// deteriorating supplier: was on time, last 5 deliveries 9-12 days late; order due 5 days before run-out
{ const lates = [0, 0, 1, 0, 0, 9, 10, 12, 11, 10], o = run([P({ av: 20 })], [...hist('S2', 'P', lates), openPO('S2', 'P', 5, 30)]), it = find(o, 'P');
  ok(it && it.verdict === 'unlikely in time' && it.judgedOnRecent && it.inTimeOf === '0 of 5' && it.confidence === 'Medium' && /clearly worse/.test(it.why), 'AR4 supplier that has started slipping (last 5 deliveries 9-12 days late): judged on the latest 5 (0 of 5), unlikely in time; 5 of 10 over all ten would have hidden it', it);
  ok(it && it.recentMedianDaysLate === 10 && it.expectedArrival === D(15) && it.gapDays === 5 && it.salesAtRiskGBP === 100, 'AR5 expected 10 days late (recent median), 5 days after run-out: £100 of sales at risk (5 days x 2 a day x £10)', it); }
{ const o = run([P({ av: 20, price: null })], [...hist('S2', 'P', [0, 0, 1, 0, 0, 9, 10, 12, 11, 10]), openPO('S2', 'P', 5, 30)]), it = find(o, 'P');
  ok(it && it.verdict === 'unlikely in time' && it.salesAtRiskGBP === null && /no selling price recorded/.test(it.why), 'AR6 no selling price: the gap is stated, no sales figure is invented', it); }
// mixed record: 6 of 10 within the slack
{ const o = run([P()], [...hist('S3', 'P', [0, 8, 1, 9, 0, 7, 2, 0, 9, 3]), openPO('S3', 'P', 5, 30)]), it = find(o, 'P');
  ok(it && it.verdict === 'uncertain' && it.inTimeOf === '6 of 10', 'AR7 a supplier late beyond the slack on 4 of 10 deliveries: uncertain', it); }
{ const o = run([P()], [...hist('S7', 'P', [9, 10, 12, 11, 10, 0, 0, 1, 0, 0]), openPO('S7', 'P', 5, 30)]), it = find(o, 'P');
  ok(it && it.verdict === 'uncertain' && !it.judgedOnRecent && it.inTimeOf === '5 of 10', 'AR7b a recovering supplier (latest 5 on time after a late spell) is still judged on all 10: improvement is not taken on trust', it); }
// negative: one late delivery among ten
{ const o = run([P()], [...hist('S4', 'P', [0, 0, 0, 0, 14, 0, 0, 0, 0, 0]), openPO('S4', 'P', 5, 30)]), it = find(o, 'P');
  ok(it && it.verdict === 'likely in time' && it.inTimeOf === '9 of 10', 'AR8 NEGATIVE: one very late delivery among ten does not make the order unlikely (9 of 10)', it); }
// negative: too little history
{ const o = run([P()], [...hist('S5', 'P', [12, 15, 11]), openPO('S5', 'P', 5, 30)]), it = find(o, 'P');
  ok(it && it.verdict === 'insufficient history' && it.confidence === null && !('salesAtRiskGBP' in it), 'AR9 NEGATIVE: three late deliveries are too few to judge; no figure, no confidence', it); }
// order promised after the run-out date
{ const o = run([P({ av: 10 })], [...hist('S1', 'P', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), openPO('S1', 'P', 12, 30)]), it = find(o, 'P');
  ok(it && it.verdict === 'unlikely in time' && it.slackDays === -7 && /after stock runs out/.test(it.why) && it.gapDays === 7, 'AR10 order promised 7 days after stock runs out: unlikely in time even from a punctual supplier', it); }
// an order already past its promised date
{ const o = run([P({ av: 60 })], [...hist('S1', 'P', [0, 1, 0, 0, 2, 0, 0, 1, 0, 0]), openPO('S1', 'P', -23, 100)]), it = find(o, 'P');
  ok(it && it.verdict === 'overdue, check' && it.overdueDays === 23 && !it.covered && it.confidence === null && /still coming/.test(it.why), 'AR10b an order 23 days overdue from a supplier never more than 2 days late: "overdue, check", not counted as cover', it); }
{ const o = run([P({ av: 60 })], [...hist('S8', 'P', [0, 6, 8, 7, 0, 9, 6, 0, 7, 8]), openPO('S8', 'P', -5, 100)]), it = find(o, 'P');
  ok(it && it.verdict === 'likely in time' && it.overdueDays === 5 && it.inTimeOf === '7 of 7' && /comparably late/.test(it.why), 'AR10c 5 days overdue from a supplier often 6-9 days late: judged on its 7 comparably late deliveries, all of which arrived within the slack', it); }
// nothing on order
{ const o = run([P({ id: 'N', av: 10, lt: 14 }), P({ id: 'OK', av: 100, lt: 14 })], []);
  ok(find(o, 'N') && find(o, 'N').verdict === 'nothing on order' && !find(o, 'OK') && o.notes.some(n => /No purchase-order lines/.test(n)), 'AR11 runs out within the lead time with nothing on order: listed; a well-stocked product is not'); }
// history is only what was received by the stock date; cancelled orders ignored; no stock date
{ const late = hist('S6', 'P', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).concat([{ Supplier_ID: 'S6', SKU: 'P', Order_Date: D(-10), Promised_Date: D(-2), Received_Date: D(3), Ordered_Qty: 9, Received_Qty: 9, PO_Status: 'Received' }]);
  const o = run([P()], [...late, openPO('S6', 'P', 5, 30), Object.assign(openPO('S6', 'P', 1, 99), { PO_Status: 'Cancelled' })]), it = find(o, 'P');
  ok(it && it.firstPromised === D(5) && it.incoming === 30 && it.inTimeOf === '10 of 10', 'AR12 deliveries after the stock date and cancelled orders are left out');
  ok(run([P()], late, { snapshot: null }).notes.some(n => /No stock date/.test(n)), 'AR13 no stock date: not assessed (never counted from today or 1970)'); }
// a healthy fictional retailer: 30 products, reliable suppliers, ordinary noise, orders placed in good time
{ const fg = [], po = []; for (let i = 0; i < 30; i++) { const id = 'H' + i, sup = 'HS' + (i % 4), d = 1 + (i % 5); fg.push(P({ id, d, av: d * (25 + (i % 7)), lt: 10, price: 5 + i }));
    po.push(...hist(sup, id, [0, 1, 0, 0, 2, 0, 1, 0, 0, (i % 6 === 0) ? 6 : 0]), openPO(sup, id, 8 + (i % 4), d * 40)); }
  const o = run(fg, po), bad = o.items.filter(x => /unlikely|nothing|uncertain|already/.test(x.verdict));
  ok(bad.length === 0 && o.items.length === 30 && o.items.every(x => x.covered), `AR14 healthy retailer, 30 products: no false alarms (${bad.length}); every product covered by reliable incoming orders`, bad.slice(0, 3)); }
// a mixed fictional wholesaler with known answers
{ const fg = [P({ id: 'W-OK', av: 30 }), P({ id: 'W-SLIP', av: 20 }), P({ id: 'W-NEW', av: 20 }), P({ id: 'W-NONE', av: 8, lt: 21 }), P({ id: 'W-ONEOFF', av: 20 })];
  const po = [...hist('A', 'W-OK', [0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), openPO('A', 'W-OK', 7, 100), ...hist('B', 'W-SLIP', [0, 0, 0, 1, 0, 8, 10, 9, 12, 10]), openPO('B', 'W-SLIP', 6, 40),
    ...hist('C', 'W-NEW', [9, 9]), openPO('C', 'W-NEW', 6, 40), ...hist('E', 'W-ONEOFF', [0, 0, 0, 0, 0, 0, 0, 0, 0, 15]), openPO('E', 'W-ONEOFF', 6, 40)];
  const o = run(fg, po), v = id => (find(o, id) || {}).verdict, got = ['W-OK', 'W-SLIP', 'W-NEW', 'W-NONE', 'W-ONEOFF'].map(id => id + ':' + v(id)).join(' ');
  const want = 'W-OK:likely in time W-SLIP:unlikely in time W-NEW:insufficient history W-NONE:nothing on order W-ONEOFF:likely in time';
  ok(got === want, `AR15 fictional wholesaler: 5 of 5 classified as expected (true positives 2: W-SLIP, W-NONE; false positives 0; W-NEW suppressed for evidence; W-ONEOFF not condemned for one late delivery) [${got}]`); }

// demand outrunning cover: incoming stock is not guaranteed
{ const outrun = [{ id: 'X', coveredByIncoming: true, confidence: 'Low', why: 'Each of the last 3 months sold above average.' }, { id: 'Y', coveredByIncoming: true, confidence: 'Low', why: 'w' }, { id: 'Z', coveredByIncoming: false, confidence: 'High', why: 'z' }];
  const r = ctx.SCIE_SHADOW.reconcileOutrun(outrun, [{ id: 'X', verdict: 'unlikely in time', inTimeOf: '0 of 5' }, { id: 'Y', verdict: 'likely in time', inTimeOf: '10 of 10' }, { id: 'Z', verdict: 'unlikely in time' }]);
  ok(!r[0].coveredByIncoming && r[0].confidence === 'Medium' && r[0].incomingDoubtful === 'unlikely in time' && /not counted as cover/.test(r[0].why) && r[1].coveredByIncoming && r[1].confidence === 'Low' && r[2] === outrun[2] && outrun[0].coveredByIncoming,
    'AR16 demand outrunning cover: an order unlikely to arrive in time is no longer counted as cover; a reliable one still is; the input is not changed', r); }
// changing demand
{ const po = [...hist('S1', 'P', [0, 2, 1, 2, 0, 3, 2, 1, 2, 3]), openPO('S1', 'P', 6, 30)], base = run([P({ av: 20, d: 1.5 })], po), up = run([P({ av: 20, d: 1.5 })], po, { recentRate: { P: { daily: 3, trend: 'increasing' } } });
  const a = find(base, 'P'), b = find(up, 'P');
  ok(a.verdict === 'likely in time' && a.demandBasis === 'average' && b.verdict === 'unlikely in time' && b.demandBasis === 'recent 3 months (increasing)' && b.dailyDemand === 3 && b.salesAtRiskGBP > 0,
    'AR17 growing demand: at the average rate the order arrives in time, but at the recent (doubled) rate stock runs out first: unlikely in time, and the basis is stated', [a, b]); }
// manufacturing materials
{ const rm = [{ id: 'M1', name: 'Steel', d: 2, av: 20, lt: 14, cost: 3 }, { id: 'M2', name: 'Paint', d: 1, av: 200, lt: 14 }, { id: 'M3', name: 'Bolts', d: 5, av: 10, lt: 21 }];
  const po = [...hist('S2', 'M1', [0, 0, 1, 0, 0, 9, 10, 12, 11, 10]).map(r => Object.assign({}, r, { SKU: undefined, Material_ID: 'M1' })), Object.assign(openPO('S2', 'M1', 5, 30), { SKU: undefined, Material_ID: 'M1' })];
  const o = ctx.SCIE_SHADOW.materialArrivalRisk(rm, po, { FG1: [{ Material_ID: 'M1' }, { Material_ID: 'M3' }], FG2: [{ Material_ID: 'M1' }] }, { snapshot: T0 }), m1 = find(o, 'M1'), m3 = find(o, 'M3');
  ok(m1 && m1.verdict === 'unlikely in time' && m1.usedInCount === 2 && /production using it could stop/.test(m1.why) && /Used in 2 products: FG1, FG2/.test(m1.why) && !('salesAtRiskGBP' in m1) && !/£/.test(m1.why) && m3 && m3.verdict === 'nothing on order' && /The material lasts/.test(m3.why) && !find(o, 'M2'),
    'AR18 materials: a deteriorating supplier\'s order is unlikely before steel runs out, naming the 2 products whose production could stop; no money figure; bolts with nothing on order listed; well-stocked paint not', o.items); }
console.log(`\narrival-risk-shadow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
