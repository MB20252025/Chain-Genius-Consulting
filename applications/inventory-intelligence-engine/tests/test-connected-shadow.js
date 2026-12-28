// CONNECTED supplier-chain tests (28 Dec 2026, owner-only shadows): supplier behaviour -> delivery reliability -> incoming stock ->
// stock availability -> exposure, over three successive monthly stock dates. One fictional wholesaler, 4 suppliers, 24 products, with
// the right answer known in advance at each date. Synthetic: evidence that the rules connect as designed, not real-world validation.
// Run: node test-connected-shadow.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m, d) => { let v = false, why = ''; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message || e) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 600))); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ console }); ctx.globalThis = ctx;
vm.runInContext(read('js/shadow/supplier-behaviour-shadow.js'), ctx); vm.runInContext(read('js/shadow/arrival-risk-shadow.js'), ctx);
const S = ctx.SCIE_SHADOW, DAY = 864e5, iso = t => new Date(t).toISOString().slice(0, 10);

// The wholesaler: suppliers A, B, C reliable; D on time until August, then later each month. 6 products per supplier, each ordered every
// 14 days (alternating products) from 1 Jan 2026; lead time 10 days; selling price £12; 2 sold a day.
const SUP = ['A', 'B', 'C', 'D'], start = Date.UTC(2026, 0, 1), lateness = (sup, t) => sup !== 'D' ? ((t / DAY) % 9 === 0 ? 1 : 0) : t < Date.UTC(2026, 7, 1) ? 0 : t < Date.UTC(2026, 8, 15) ? 4 : t < Date.UTC(2026, 9, 15) ? 9 : 14;
const PO = []; for (const sup of SUP) for (let k = 0; k < 24; k++) { const od = start + k * 14 * DAY, pd = od + 10 * DAY, sku = sup + (k % 6);
  PO.push({ Supplier_ID: sup, Supplier_Name: 'Supplier ' + sup, SKU: sku, Order_Date: iso(od), Promised_Date: iso(pd), Received_Date: iso(pd + lateness(sup, pd) * DAY), Ordered_Qty: 40, Received_Qty: 40, Unit_Cost_GBP: 6, PO_Status: 'Received' }); }
// at each stock date: what was received by then is history; the rest is open; every product has an order due 6 days after the stock date
// and 12 days of stock (24 units at 2 a day), so an order more than 6 days late misses
function at(snap) { const rows = PO.filter(r => Date.parse(r.Order_Date) <= snap).map(r => Date.parse(r.Received_Date) <= snap ? r : Object.assign({}, r, { Received_Date: null, Received_Qty: 0, PO_Status: 'Open' }));
  for (const sup of SUP) for (let i = 0; i < 6; i++) rows.push({ Supplier_ID: sup, Supplier_Name: 'Supplier ' + sup, SKU: sup + i, Order_Date: iso(snap - 4 * DAY), Promised_Date: iso(snap + 6 * DAY), Ordered_Qty: 40, PO_Status: 'Open' });
  const fg = SUP.flatMap(sup => [0, 1, 2, 3, 4, 5].map(i => ({ id: sup + i, name: 'Product ' + sup + i, d: 2, av: 24, lt: 10, price: 12 })));
  const ar = S.arrivalRiskShadow(fg, rows, { snapshot: snap }), risk = ar.items.filter(x => /unlikely|already|overdue/.test(x.verdict)).map(x => x.id);
  return { ar, sb: S.supplierBehaviourShadow(rows.filter(r => r.Received_Date), { atRisk: risk, products: fg }), risk }; }
const JUL = at(Date.UTC(2026, 6, 31)), SEP = at(Date.UTC(2026, 8, 30)), NOV = at(Date.UTC(2026, 10, 30));
const dRisk = r => r.risk.filter(id => /^D/.test(id)), others = r => r.risk.filter(id => !/^D/.test(id)), drop = r => r.sb.behaviours.find(b => b.code === 'SB-ONTIME-DROP' && b.supplier === 'D');

ok(JUL.risk.length === 0 && !JUL.sb.behaviours.length, 'CN1 31 Jul (D still punctual): no arrival risk and no supplier behaviour anywhere', { risk: JUL.risk, beh: JUL.sb.behaviours.map(b => b.code) });
ok(others(SEP).length === 0 && others(NOV).length === 0 && !SEP.sb.behaviours.concat(NOV.sb.behaviours).some(b => b.supplier !== 'D' && !/RECOVERY|EARLY|PRICE-FALL/.test(b.code)), 'CN2 reliable suppliers A, B and C stay quiet at every date (false positives 0)', { sep: others(SEP), nov: others(NOV) });
ok(['D0', 'D1', 'D2', 'D3', 'D4'].every(id => (NOV.ar.items.find(x => x.id === id) || {}).verdict === 'unlikely in time' && NOV.ar.items.find(x => x.id === id).salesAtRiskGBP > 0) && (NOV.ar.items.find(x => x.id === 'D5') || {}).verdict !== 'likely in time', 'CN3 30 Nov (D now 14 days late): D0-D4 unlikely to arrive before they run out (true positives 5 of 5); D5, whose earlier order is only 1 day overdue, is not called likely either', NOV.ar.items.filter(x => /^D/.test(x.id)).map(x => x.id + ':' + x.verdict));
{ const b = drop(NOV); ok(b && ['D0', 'D1', 'D2', 'D3', 'D4'].every(id => b.productsAtRisk.includes(id)) && b.productsAtRisk.every(id => /^D/.test(id)) && b.confidence !== 'Low', 'CN4 the supplier behaviour (on-time getting worse) names the same products at risk: the two checks connect', b); }
{ const ex = NOV.ar.items.filter(x => x.salesAtRiskGBP != null), ids = ex.map(x => x.id);
  ok(new Set(ids).size === ids.length && ex.every(x => x.salesAtRiskGBP === Math.round(x.gapDays * 2 * 12)), 'CN5 sales at risk counted once per product, gap days x 2 a day x £12, no double counting', ex.map(x => [x.id, x.gapDays, x.salesAtRiskGBP])); }
ok(dRisk(SEP).length <= dRisk(NOV).length && NOV.ar.items.filter(x => /^D/.test(x.id))[0].recentMedianDaysLate > (SEP.ar.items.filter(x => /^D/.test(x.id))[0].recentMedianDaysLate || 0), 'CN6 over successive months D\'s recent lateness grows and the products at risk do not shrink: the situation is tracked as getting worse');

console.log(`\nconnected-shadow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
