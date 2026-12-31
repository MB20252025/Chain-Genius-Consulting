// SCIE Monitor change explainer (owner brief 31 Dec 2026): js/analysis/change-explain.js. It traces why figures and findings moved
// between two reports from small stored snapshots, without running the engine again. These checks close the gaps the brief names:
// causes invented without records, totals that do not reconcile, restricted calculations (calculated safety stock and reorder points)
// kept or shown, and reports that cannot be compared like for like. Synthetic checks of the rules, not real-world validation.
// Run: node test-change-explain.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = vm.createContext({ console, Date }); ctx.globalThis = ctx;
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'analysis', 'change-explain.js'), 'utf8'), ctx, { filename: 'change-explain.js' });
const C = ctx.CGChange;
let pass = 0, fail = 0; const ok = (c, m, d) => { let v = false; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { d = String(e && e.stack || e).slice(0, 300); }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };

// engine-shaped results for one month: months are first-of-month dates, h is monthly sales (the last entry is the snapshot month)
const MONTHS = n => Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(2026, n - 5 + i, 1)));
const item = (id, o) => Object.assign({ id, name: 'Product ' + id, cost: 10, m: 10, h: [10, 10, 10, 10, 10, 10], ooI: 0, sev: 1, ssR: 777.77, ropR: 888.88, ropGap: 99.99, why: 'calculated ROP is 888.88' }, o);
const R = (month, fg, extra) => Object.assign({ snap: new Date(Date.UTC(2026, month + 1, 0)), months: MONTHS(month), cov: { valued: fg.length }, dq: [], fg: fg.map(x => Object.assign({ val: x.oh * x.cost, exVal: x.exVal || 0 }, x)) }, extra);
const A = (rows, suppliers) => ({ rows: rows || [], suppliers: suppliers || [] });

// October (month 9) → November (month 10)
const oct = R(9, [item('A', { oh: 100, ooI: 50 }), item('B', { oh: 40 }), item('C', { oh: 30, ooI: 20 }), item('D', { oh: 5 }), item('E', { oh: 20, ooI: 0 }), item('F', { oh: 60, ooI: 30 }), item('G', { oh: 50 }), item('H', { oh: 25, exVal: 0 })]);
const nov = R(10, [
  item('A', { oh: 140, ooI: 0, h: [10, 10, 10, 10, 10, 10] }),        // 50 delivered against an open order, 10 sold
  item('B', { oh: 10, h: [10, 10, 10, 10, 10, 30] }),                 // sold 30 against a usual 10: demand
  item('C', { oh: 25, ooI: 20, h: [10, 10, 10, 10, 10, 5] }),         // the expected order has not arrived
  item('D', { oh: 0, h: [10, 10, 10, 10, 10, 5] }),                   // nothing ordered, stock fell
  item('E', { oh: 50, ooI: 0, h: [10, 10, 10, 10, 10, 10] }),         // 40 more appeared with no order recorded: data
  item('F', { oh: 80, ooI: 0, h: [10, 10, 10, 10, 10, 10] }),         // a delivery arrived (30) but stock is still listed
  item('G', { oh: 45, cost: 12, h: [10, 10, 10, 10, 10, 5] }),        // unit cost changed from 10 to 12
  item('H', { oh: 25, exVal: 120, m: 4, h: [10, 10, 10, 10, 10, 0] }) // sold nothing; its usual month fell, which moves the 90-day line
]);
const sOct = C.snapshot(oct, A([], [{ id: 'S1', name: 'Acme Supplies', orders: 12, onTimePct: 90 }, { id: 'S2', name: 'Tiny Ltd', orders: 3, onTimePct: 100 }]), {});
const sNov = C.snapshot(nov, A([], [{ id: 'S1', name: 'Acme Supplies', orders: 14, onTimePct: 70 }, { id: 'S2', name: 'Tiny Ltd', orders: 4, onTimePct: 50 }]), {});
const rows = [{ id: 'FG-CRITICAL', title: 'Products at critical risk', tier: 'Act now', change: 'continuing', productsAdded: ['B', 'C', 'D', 'F'], productsGone: ['A'] }];
const X = C.explain(sOct, sNov, rows), all = JSON.stringify(X), figure = k => X.figures.find(f => f.key === k), dr = (k, c) => figure(k).drivers.filter(d => d.cause === c);

console.log('-- 1. The snapshot keeps no restricted figures');
ok(() => !/777\.77|888\.88|99\.99|calculated ROP/i.test(JSON.stringify(sNov)), 'no calculated safety stock, reorder point, gap or "why" text in the stored snapshot', JSON.stringify(sNov).slice(0, 300));
ok(() => sNov.items.every(a => a.length === 11), 'each product keeps exactly the 11 listed fields');
ok(() => !/777\.77|888\.88|99\.99|calculated ROP/i.test(all + C.html(X)), 'nor anything in the explanation or its report section');
ok(() => JSON.stringify(C.snapshot(R(10, Array.from({ length: 400 }, (_, i) => item('P' + i, { oh: 10 + i }))), A(), {})).length < 16000, 'a 400-product business stores a snapshot under 16,000 characters (summary limit 60,000)');
ok(() => { const big = C.snapshot(R(10, Array.from({ length: 400 }, (_, i) => item('P' + i, { oh: i }))), A(), { findings: [{ products: ['P1'] }] }); return big.kept === 120 && big.items.some(a => a[0] === 'P1'); }, 'a product named in a finding is always kept, even when small');

console.log('-- 2. Stock value: the causes reconcile with the change');
const sv = figure('stockValue');
ok(() => sv.change === Math.round(sNov.items.reduce((t, a) => t + a[5], 0) - sOct.items.reduce((t, a) => t + a[5], 0)), 'the change is the difference of the two reports\' stock values', sv.change);
ok(() => Math.abs(sv.drivers.reduce((t, d) => t + d.value, 0) - sv.change) <= 50, 'the listed causes add up to the change (within the smallest amount shown)', sv);
ok(() => dr('stockValue', 'demand')[0].value === -(10 + 30 + 5 + 5 + 10 + 10 + 5 + 0) * 10, 'stock sold is valued at the earlier unit cost', dr('stockValue', 'demand'));
ok(() => /deliveries received against your open orders: £800/.test(all), 'deliveries matched to open orders: A 50 + F 30 at £10', sv);
ok(() => dr('stockValue', 'data').some(d => /no open order recorded/.test(d.text) && d.value === 400), 'stock that rose with no order recorded is a data question, not a delivery', sv);
ok(() => dr('stockValue', 'data').some(d => /changed unit costs: up £90/.test(d.text)), 'a changed unit cost is named on its own (45 × £2)', sv);
ok(() => !/usual month/.test(dr('stockValue', 'demand')[0].text), 'total sales equal to the usual month (750 against 80 units a month at £10, less H\'s fall) make no claim of higher or lower sales', dr('stockValue', 'demand'));
{ const hi = C.explain(sOct, C.snapshot(R(10, nov.fg.map(x => Object.assign({}, x, { h: [10, 10, 10, 10, 10, 20] }))), A(), {}), []);
  ok(() => /stock sold: £1,600 at cost, 116% more than in a usual month/.test(JSON.stringify(hi.figures)), 'sales well above the usual month are said to be', hi.figures[0]); }

console.log('-- 3. Findings: each product\'s reason comes from its own records');
const why = id => (X.findings[0].reasons.find(r => r.text.startsWith('Product ' + id)) || {});
ok(() => why('B').cause === 'demand' && /sold 30 units, more than its usual 10/.test(why('B').text), 'B: higher sales', why('B'));
ok(() => why('C').cause === 'supply' && /has not arrived/.test(why('C').text), 'C: the expected delivery has not arrived', why('C'));
ok(() => why('D').cause === 'on-order' && /no order has been placed/.test(why('D').text), 'D: nothing ordered', why('D'));
ok(() => why('F').cause === 'on-order' && /a delivery arrived, but 10 were sold and stock is 80 with nothing on order/.test(why('F').text), 'F: a delivery arrived and it is still listed', why('F'));
ok(() => why('A').cause === 'on-order' && /no longer listed: a delivery arrived/.test(why('A').text), 'A: left because a delivery arrived', why('A'));
ok(() => !/fixed|resolved/i.test(JSON.stringify(X.findings)), 'a product that left a finding is never claimed as fixed');
{ const x = C.explain(sOct, sNov, [{ id: 'FG-CRITICAL', title: 'T', tier: 'Act now', change: 'continuing', productsAdded: [], productsGone: ['E'] }]);
  ok(() => /the records do not show why/.test(JSON.stringify(x.findings)), 'with no recorded reason it says so instead of guessing', x.findings); }
{ const x = C.explain(sOct, sNov, [{ id: 'FG-CRITICAL', title: 'T', tier: 'Act now', change: 'continuing', products: ['F', 'C', 'B'], productsAdded: [], productsGone: [] }]), t = JSON.stringify(x.findings);
  ok(() => /Product F: still listed: a delivery arrived, but 10 were sold and stock is 80/.test(t) && /Product C: still listed: the order expected since the last report has not arrived/.test(t), 'a product still listed is explained only from what happened to it', x.findings);
  ok(() => /Product B: still listed: no order has been placed since the last report/.test(t), 'B: nothing was on order in either report', x.findings);
  ok(() => x.findings[0].reasons.length === 3, 'at most three products still listed are explained per finding'); }
ok(() => C.explain(sOct, sNov, [{ id: 'EXCESS', title: 'Excess', tier: 'Monitor', change: 'continuing', productsAdded: ['B'], productsGone: [] }]).findings.length === 0, 'findings that are not urgent are not traced product by product');
ok(() => C.explain(sOct, sNov, [{ id: 'FG-CRITICAL', title: 'T', tier: 'Act now', change: 'new', productsAdded: ['B'], productsGone: [] }]).findings.length === 0, 'a new finding is left to "Since your last report" (no product-by-product claim)');

console.log('-- 4. Stock above 90 days');
ok(() => /Product H: up £120, its usual monthly sales fell \(from 10 to 4 a month\)/.test(all), 'H: the 90-day line moved because its usual month fell', figure('excess'));
ok(() => figure('excess').change === 120 && figure('excess').note, 'the total is over every product, the list the largest movers');

console.log('-- 5. Suppliers and data');
ok(() => X.suppliers.length === 1 && /Acme Supplies: on time on 70% of orders, down from 90%/.test(X.suppliers[0].text), 'a supplier is named only with 5+ orders in both reports and a 10-point move', X.suppliers);
{ const n2 = R(10, nov.fg.slice(0, 6)); n2.cov.valued = 5; n2.dq = [{ sev: 'High' }]; const x = C.explain(sOct, C.snapshot(n2, A(), {}), []);
  ok(() => /2 products fewer in this report's data \(8 to 6\)/.test(JSON.stringify(x.data)) && /item fewer with a stock value|items fewer with a stock value/.test(JSON.stringify(x.data)), 'fewer products and valued items are reported as not like for like', x.data);
  ok(() => /serious data issues up from 0 to 1/.test(JSON.stringify(x.data)), 'a change in serious data issues is reported', x.data);
  ok(() => x.compared === 6, 'only products in both reports are traced'); }
{ const same = C.explain(sNov, C.snapshot(nov, A(), {}), []);
  ok(() => same.figures.every(f => f.key !== 'stockValue') && /no sales for the months since/.test(JSON.stringify(same.data)), 'two reports of the same month are not traced to sales or deliveries', same); }
ok(() => C.explain(Object.assign({}, sOct, { v: 0 }), sNov, []) === null, 'a snapshot from another version is not compared');
ok(() => C.explain(null, sNov, []) === null && C.snapshot(null) === null, 'no snapshot, no explanation');

console.log('-- 6. Report section');
{ const h = C.html(X); ok(() => /<h3>Why it changed<\/h3>/.test(h) && /Stock value \(the products in both reports\): (up|down) £/.test(h), 'the section heads each figure with its change', h.slice(0, 200));
  const evil = JSON.parse(JSON.stringify(X)); evil.findings[0].reasons[0].text = '<img src=x onerror=alert(1)>'; ok(() => !/<img/.test(C.html(evil)), 'text is escaped');
  ok(() => C.html({ figures: [], findings: [], suppliers: [], data: [] }) === '', 'nothing to say, no section'); }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
