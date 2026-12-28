// SHADOW supplier behaviour tests (28 Dec 2026): js/shadow/supplier-behaviour-shadow.js, the detections behind the Supplier
// Behaviour Knowledge Library (knowledge/supplier-behaviours.json). Fictional suppliers only: these are synthetic checks of the
// rules, not real-world validation. Covers each behaviour, the negative cases the owner asked for (one late delivery, the
// business's own ordering change, a one-off price, too little history) and a reliable supplier raising nothing.
// Run: node test-supplier-behaviour-shadow.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { let v = false, why = ''; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message || e) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');

ok(!/supplier-behaviour-shadow/.test(read('index.html')) && !fs.readdirSync(path.join(APP, 'js')).filter(f => f.endsWith('.js')).some(f => /supplier-behaviour-shadow/.test(read('js/' + f))),
  'SB1 the shadow is not loaded by index.html or any engine file');
const ctx = vm.createContext({ console }); ctx.globalThis = ctx;
vm.runInContext(read('js/shadow/supplier-behaviour-shadow.js'), ctx);
const run = (rows, o) => ctx.SCIE_SHADOW.supplierBehaviourShadow(rows, o);

// builder: n lines, one every 14 days from 1 Jan 2025; f(i) gives per-line overrides
const D = i => new Date(Date.UTC(2025, 0, 1) + i * 14 * 864e5), iso = d => d.toISOString().slice(0, 10), add = (d, n) => new Date(d.getTime() + n * 864e5);
function lines(sup, n, f) { return Array.from({ length: n }, (_, i) => { const o = Object.assign({ sku: 'P1', lead: 10, late: 0, q: 100, rq: null, cost: 5 }, f ? f(i) : {}), od = D(i), pd = add(od, o.lead);
  return { Supplier_ID: sup, Supplier_Name: 'Supplier ' + sup, SKU: o.sku, Order_Date: iso(od), Promised_Date: iso(pd), Received_Date: iso(add(pd, o.late)), Ordered_Qty: o.q, Received_Qty: o.rq == null ? o.q : o.rq, Unit_Cost_GBP: o.cost, PO_Status: o.st || 'Received' }; }); }
const codes = o => o.behaviours.map(b => b.code).sort().join();

// reliable supplier: nothing
{ const o = run(lines('R', 20, i => ({ late: i === 7 ? 3 : 0, cost: 5 + (i % 3) * 0.1 }))); ok(o.behaviours.length === 0, 'SB2 a reliable supplier with one late delivery among 20 and normal price noise raises nothing'); }
// a single late delivery
{ const o = run(lines('S', 10, i => ({ late: i === 9 ? 12 : 0 }))); ok(!o.behaviours.some(b => b.code === 'SB-ONTIME-DROP'), 'SB3 NEGATIVE: one late delivery (the latest) does not establish deterioration'); }
// on-time drop
{ const o = run(lines('A', 16, i => ({ late: i >= 8 && i % 4 !== 0 ? 6 : 0, sku: i % 2 ? 'P1' : 'P2' })), { atRisk: ['P2'] }), b = o.behaviours.find(x => x.code === 'SB-ONTIME-DROP');
  ok(b && b.earlierOnTimePct === 100 && b.recentOnTimePct === 25 && b.confidence === 'High' && !b.orderingChanged && b.productsAtRisk.join() === 'P2' && /100%/.test(b.why),
    'SB4 on time 100% then 25%: deterioration raised, High with 16 lines, connected to the product already at critical risk', b); }
{ const o = run(lines('A', 8, i => ({ late: i >= 4 && i !== 7 ? 6 : 0 }))), b = o.behaviours.find(x => x.code === 'SB-ONTIME-DROP'); ok(b && b.confidence === 'Medium', 'SB5 the same pattern on 8 lines is Medium confidence'); }
// the business's own ordering changed
{ const o = run(lines('B', 16, i => i < 8 ? {} : { q: 400, lead: 18, late: i % 4 ? 5 : 0 })), b = o.behaviours.find(x => x.code === 'SB-ONTIME-DROP');
  ok(b && b.orderingChanged && b.confidence === 'Low' && /size of orders/.test(b.why), 'SB6 NEGATIVE: lateness that began when orders became 4x larger is flagged as possibly the business\'s own ordering, Low confidence'); }
{ const o = run(lines('Q', 20, i => ({ late: i % 5 < 3 ? 6 : 0 }))); ok(!o.behaviours.some(b => /ONTIME-DROP|RECOVERY/.test(b.code)), 'SB5b NEGATIVE: a consistently poor supplier (late on 60% of deliveries throughout) is not described as deteriorating or recovering; the existing late-supplier finding covers it'); }
// recovery
{ const o = run(lines('C', 12, i => ({ late: i < 6 && i % 2 === 0 ? 5 : i < 6 && i === 1 ? 5 : 0 }))); ok(o.behaviours.some(b => b.code === 'SB-RECOVERY' && b.recentOnTimePct === 100), 'SB7 a supplier back to on time after a poor spell is recorded as improving'); }
// rising shortages
{ const o = run(lines('D', 12, i => ({ rq: i >= 6 && i % 2 === 0 ? 80 : null }))), b = o.behaviours.find(x => x.code === 'SB-SHORT-RISING'); ok(b && b.earlierShortPct === 0 && b.recentShortPct === 50, 'SB8 short deliveries rising from 0% to 50% are raised'); }
// early deliveries
{ const o = run(lines('E', 10, i => ({ late: i % 2 ? -10 : 0 }))), b = o.behaviours.find(x => x.code === 'SB-EARLY'); ok(b && b.earlyPct === 50, 'SB9 half of deliveries arriving 10 days early are raised as early'); }
// gradual and sudden price rise, fall, one-off
{ const o = run(lines('F', 10, i => ({ cost: +(5 * (1 + 0.025 * i)).toFixed(2) }))), b = o.behaviours.find(x => x.code === 'SB-PRICE-RISE');
  ok(b && b.pattern === 'gradual' && b.changePct === 17 && b.confidence === 'High', 'SB10 a 2.5% rise per order over 10 orders (126 days) is a gradual price rise of 17%', b); }
{ const o = run(lines('G', 10, i => ({ cost: i < 5 ? 5 : 6.5 }))), b = o.behaviours.find(x => x.code === 'SB-PRICE-RISE'); ok(b && b.pattern === 'sudden' && b.changePct === 30, 'SB11 a 30% step that holds is a sudden price rise'); }
{ const o = run(lines('H', 10, i => ({ cost: i < 5 ? 5 : 4 }))); ok(o.behaviours.some(b => b.code === 'SB-PRICE-FALL' && b.changePct === -20), 'SB12 a 20% lower price is recorded as a fall'); }
{ const o = run(lines('I', 10, i => ({ cost: i === 8 ? 9 : 5 }))); ok(!o.behaviours.some(b => /PRICE/.test(b.code)), 'SB13 NEGATIVE: a one-off high price on a single order is not a supplier price change'); }
{ const o = run(lines('J', 6, i => ({ cost: i < 3 ? 5 : 6.5 })).map((r, i) => Object.assign(r, { Order_Date: iso(add(new Date('2025-01-01'), i * 10)) }))); ok(!o.behaviours.some(b => /PRICE/.test(b.code)), 'SB14 a price change inside 60 days of history is not judged (needs 120+ days)'); }
{ const rows = lines('G', 10, i => ({ cost: i < 5 ? 5 : 6.5 })).concat(lines('G2', 10, i => ({ sku: 'NP', cost: i < 5 ? 5 : 6.5 })));
  const o = run(rows, { products: [{ id: 'P1', price: 10, d: 2 }, { id: 'NP', price: null, d: 2 }] }), b = o.behaviours.find(x => x.code === 'SB-PRICE-RISE' && x.product === 'P1'), n = o.behaviours.find(x => x.code === 'SB-PRICE-RISE' && x.product === 'NP');
  ok(b && b.margin && b.margin.beforePct === 50 && b.margin.afterPct === 35 && b.margin.extraCostPerYearGBP === 1095 && /margin moves from 50% to 35%/.test(b.why) && n && n.margin === null && !/margin/.test(n.why),
    'SB11b price rise to margin: £5 to £6.50 on a £10 product selling 2 a day moves margin 50% to 35%, about £1,095 more a year if it holds; nothing estimated without a selling price', { b, n }); }
// product-specific lateness
{ const o = run(lines('K', 14, i => ({ sku: i % 3 === 0 ? 'SLOW' : 'P' + i, late: i % 3 === 0 && i !== 9 ? 7 : 0 }))), b = o.behaviours.find(x => x.code === 'SB-PRODUCT-LATE');
  ok(b && b.product === 'SLOW' && b.otherLatePct === 0 && !o.behaviours.some(x => x.code === 'SB-ONTIME-DROP'), 'SB15 one product usually late while the rest arrive on time is a product problem, not the supplier generally'); }
// insufficient history
{ const o = run(lines('L', 5, i => ({ late: i > 1 ? 9 : 0 }))); ok(!o.behaviours.length && o.insufficient.some(x => x.supplier === 'L' && x.receivedLines === 5), 'SB16 NEGATIVE: 5 deliveries (3 late) are listed as insufficient evidence, not judged'); }
// cancelled and open lines ignored, missing columns tolerated
{ const rows = lines('M', 10, i => ({ late: i >= 5 ? 6 : 0, st: i >= 5 ? 'Cancelled' : 'Received' })); ok(!run(rows).behaviours.length, 'SB17 cancelled order lines are ignored');
  ok(run([{ Supplier: 'N', SKU: 'X' }, {}]).behaviours.length === 0 && run(null).behaviours.length === 0, 'SB18 missing dates, columns or input give no finding and no error'); }

// a mixed fictional wholesaler: 6 suppliers, expected labels known in advance
{ const rows = [].concat(lines('W1', 20), lines('W2', 16, i => ({ late: i >= 8 && i % 4 ? 7 : 0 })), lines('W3', 12, i => ({ cost: i < 6 ? 3 : 3.6 })), lines('W4', 4, () => ({ late: 10 })),
    lines('W5', 16, i => i < 8 ? {} : { q: 500, lead: 20, late: i % 3 ? 6 : 0 }), lines('W6', 12, i => ({ late: i === 3 ? 4 : 0, cost: i === 5 ? 7 : 3 })));
  const o = run(rows), got = o.behaviours.map(b => b.supplier + ':' + b.code + (b.orderingChanged ? '(own ordering)' : '')).sort().join(' ');
  const want = 'W2:SB-ONTIME-DROP W3:SB-PRICE-RISE W5:SB-ONTIME-DROP(own ordering)';
  const tp = ['W2', 'W3'].filter(s => o.behaviours.some(b => b.supplier === s)).length, fp = o.behaviours.filter(b => !['W2', 'W3', 'W5'].includes(b.supplier)).length;
  ok(got === want && o.insufficient.some(x => x.supplier === 'W4'), `SB19 fictional wholesaler: true positives ${tp}/2, false positives ${fp}, W5 put down to its own ordering, W4 too little evidence, W1 and W6 (one-off late, one-off price) correctly quiet [${got}]`); }

console.log(`\nsupplier-behaviour-shadow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
