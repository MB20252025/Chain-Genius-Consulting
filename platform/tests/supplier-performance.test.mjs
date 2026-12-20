// portal: none
// Supplier performance from purchase orders and goods received (19 Dec 2026): four findings in the reseller section, each
// only when it changes what the business should do. The reorder calculation itself is not changed (its own test stays green).
// Fictional data worked by hand.
import fs from 'node:fs'; import vm from 'node:vm';
const APP = new URL('../../applications/inventory-intelligence-engine/', import.meta.url).pathname, read = f => fs.readFileSync(APP + f, 'utf8');
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const ctx = vm.createContext({ console, Date }); ctx.globalThis = ctx; vm.runInContext(read('js/resale/resale-ordering.js'), ctx); const RS = ctx.CGResale;
const DAY = 864e5, T0 = Date.UTC(2026, 10, 30), at = d => new Date(T0 + d * DAY);
const prod = (id, o) => Object.assign({ id, name: 'Product ' + id, d: 2, m: 60.8, av: 200, ssU: 10, lt: 7, ltSrc: 'Assumed (default setting)', cost: 5, conf: 'High', sev: 0, cat: 'Healthy', cls: 'Active' }, o);
const recv = (po, sup, sku, orderDay, lead, o) => Object.assign({ PO_ID: po, Supplier_ID: sup, SKU: sku, Order_Date: at(orderDay), Promised_Date: at(orderDay + 10), Received_Date: at(orderDay + lead), Ordered_Qty: 50, Received_Qty: 50, Unit_Cost_GBP: 5, PO_Status: 'Received' }, o);
const ids = r => r.findings.map(f => f.id), f = (r, id) => r.findings.find(x => x.id === id);

// 1. stated lead time not met: supplier S1 states 10 days but delivers in 20 (6 deliveries of product A); product N is linked
// to S1 by the product list, has never been ordered, so it is planned on the stated 10 days. N: 100 units, 2 a day, safety 10:
// reaches safety stock on day 45, act by 45 - 10 = 35; on the measured 20 days, act by 25: not within a week, so Monitor.
{ const res = { snap: new Date(T0), fg: [prod('A'), prod('N', { av: 100 })] }, po = [0, 1, 2, 3, 4, 5].map(i => recv('P' + i, 'S1', 'A', -300 + i * 40, 20));
  const opts = { supplierLead: { S1: 10 }, supplierNames: { S1: 'Supplier One' }, productSupplier: { N: 'S1' } };
  const r = RS.analyse(res, po, opts), N = r.rows.find(x => x.id === 'N'), x = f(r, 'RS-LEADTIME-STATED');
  ok(N && N.lt === 10 && /stated lead time/.test(N.ltSource) && N.actByDays === 35, 'SP1 by hand: the never-ordered product is planned on the stated 10 days, act by 35 (unchanged calculation)', N && [N.lt, N.ltSource, N.actByDays]);
  ok(x && x.tier === 'Monitor' && x.items[0].measuredDays === 20 && x.items[0].actByIfMeasured === 25 && /stated 10 days, measured median 20 days over 6 deliveries/.test(x.evidence), 'SP2 the stated lead time is shown not to be met: on the measured 20 days it would be act by 25 (Monitor: not within a week)', x);
  const r2 = RS.analyse(Object.assign({}, res, { fg: [prod('A'), prod('N', { av: 50 })] }), po, opts), x2 = f(r2, 'RS-LEADTIME-STATED');
  ok(x2 && x2.tier === 'Act this week' && x2.items[0].actByIfMeasured === 0, 'SP3 when the measured lead time would bring ordering within a week, it is Act this week (act by 20 - 10 = 10 stated, 0 measured)', x2 && x2.items);
  const r3 = RS.analyse(res, po, Object.assign({}, opts, { supplierLead: { S1: 19 } }));
  ok(!f(r3, 'RS-LEADTIME-STATED'), 'SP4 silent when the stated lead time is close to the measured one (19 against 20)'); }

// 2. lead times rising: S2's last 90 days take 25 days, the 9 months before took 12. Product R is planned on the 12-month median
// (12 of 4 + 4 = median 18.5 -> as measured), and with 100 units would act by 45 - 18.5 = 26.5; at 25 days, 26.5 - 6.5 = 20: not within a week.
{ const po = [...[-330, -290, -250, -210].map((d, i) => recv('Q' + i, 'S2', 'R', d, 12)), ...[-80, -60, -45, -30].map((d, i) => recv('Q' + (i + 4), 'S2', 'R', d, 25))];
  const r = RS.analyse({ snap: new Date(T0), fg: [prod('R', { av: 100 })] }, po, {}), x = f(r, 'RS-LEADTIME-RISING'), R = r.rows.find(y => y.id === 'R');
  ok(x && x.tier === 'Monitor' && x.items[0].recent === 25 && x.items[0].before === 12 && !x.items[0].products.length, 'SP5 a supplier taking longer than before is reported (25 days recently against 12); no product needs ordering within a week yet, so Monitor', [x, R && [R.lt, R.actByDays]]);
  const r2 = RS.analyse({ snap: new Date(T0), fg: [prod('R', { av: 60 })] }, po, {}), x2 = f(r2, 'RS-LEADTIME-RISING');
  ok(x2 && x2.tier === 'Act this week' && x2.items[0].products[0] === 'R', 'SP6 a product that would need ordering within a week at the recent lead time makes it Act this week', x2);
  const steady = [...[-330, -290, -250, -210].map((d, i) => recv('Q' + i, 'S2', 'R', d, 12)), ...[-80, -60, -45, -30].map((d, i) => recv('Q' + (i + 4), 'S2', 'R', d, 14))];
  ok(!f(RS.analyse({ snap: new Date(T0), fg: [prod('R', { av: 60 })] }, steady, {}), 'RS-LEADTIME-RISING'), 'SP7 silent for a small change (14 against 12 days)'); }

// 3. short deliveries: S3 delivers 40 of 50 on 2 of 6 lines (33%)
{ const po = [0, 1, 2, 3, 4, 5].map(i => recv('S' + i, 'S3', 'A', -300 + i * 40, 10, i < 2 ? { Received_Qty: 40 } : {}));
  const x = f(RS.analyse({ snap: new Date(T0), fg: [prod('A')] }, po, {}), 'RS-SUPPLIER-SHORT');
  ok(x && x.tier === 'Monitor' && /2 of 6 received order lines short/.test(x.evidence), 'SP8 short deliveries are reported with their count', x && x.evidence);
  const po2 = po.map((l, i) => i === 1 ? Object.assign({}, l, { Received_Qty: 50 }) : l);
  ok(!f(RS.analyse({ snap: new Date(T0), fg: [prod('A')] }, po2, {}), 'RS-SUPPLIER-SHORT'), 'SP9 silent at 1 in 6 (below 1 in 5)'); }

// 4. widely varying lead times, only where a product of that supplier already needs watching, with enough deliveries to judge
// (12 or more), and not repeated for a supplier the late-delivery finding already reports
{ const leads = [10, 10, 11, 10, 12, 10, 11, 10, 10, 11, 30, 32], ontime = { Promised_Date: null };
  const po = leads.map((l, i) => recv('V' + i, 'S4', 'W', -340 + i * 25, l, { Promised_Date: at(-340 + i * 25 + 40) }));
  const near = RS.analyse({ snap: new Date(T0), fg: [prod('W', { av: 45 })] }, po, {}), x = f(near, 'RS-LEADTIME-VARIABLE');
  ok(x && x.tier === 'Monitor' && /typically 10\.5 days, 1 delivery in 10 takes 30 or more/.test(x.impact) && !f(near, 'RS-SUPPLIER-LATE'), 'SP10 a supplier with a long tail of slow deliveries is reported for a product already close to reordering', x && x.impact);
  ok(!f(RS.analyse({ snap: new Date(T0), fg: [prod('W', { av: 400 })] }, po, {}), 'RS-LEADTIME-VARIABLE'), 'SP11 silent when none of its products needs watching (nothing to act on)');
  ok(!f(RS.analyse({ snap: new Date(T0), fg: [prod('W', { av: 45 })] }, po.slice(4), {}), 'RS-LEADTIME-VARIABLE'), 'SP11b silent with fewer than 12 deliveries: the slowest 1 in 10 would be a single delivery');
  const late = leads.map((l, i) => recv('V' + i, 'S4', 'W', -340 + i * 25, l, { Promised_Date: at(-340 + i * 25 + 8) })), rl = RS.analyse({ snap: new Date(T0), fg: [prod('W', { av: 45 })] }, late, {});
  ok(f(rl, 'RS-SUPPLIER-LATE') && !f(rl, 'RS-LEADTIME-VARIABLE') && /slowest 1 in 10: 30 or more/.test(f(rl, 'RS-SUPPLIER-LATE').evidence), 'SP11c a supplier already reported as late is not repeated: its spread is shown in the late finding', f(rl, 'RS-SUPPLIER-LATE') && f(rl, 'RS-SUPPLIER-LATE').evidence); }

// 4b. overdue lines: a few weeks late are chased (Act now); months late are checked first (they are counted as arriving now)
{ const po = [recv('A1', 'S5', 'A', -100, 10), recv('A2', 'S5', 'A', -90, 10), recv('A3', 'S5', 'A', -80, 10),
    { PO_ID: 'OPEN-RECENT', Supplier_ID: 'S5', SKU: 'A', Order_Date: at(-30), Promised_Date: at(-10), Received_Date: null, Ordered_Qty: 40, Received_Qty: 0, Unit_Cost_GBP: 5, PO_Status: 'Open' },
    { PO_ID: 'OPEN-OLD', Supplier_ID: 'S5', SKU: 'B', Order_Date: at(-400), Promised_Date: at(-380), Received_Date: null, Ordered_Qty: 60, Received_Qty: 0, Unit_Cost_GBP: 5, PO_Status: 'Open' }];
  const r = RS.analyse({ snap: new Date(T0), fg: [prod('A'), prod('B')] }, po, {}), ov = f(r, 'RS-OVERDUE'), old = f(r, 'RS-OVERDUE-OLD');
  ok(ov && ov.tier === 'Act now' && ov.items.length === 1 && ov.items[0].po === 'OPEN-RECENT', 'SP13 a line 10 days late is chased now', ov && ov.items);
  ok(old && old.tier === 'Act this week' && old.status === 'Verify first' && old.items[0].po === 'OPEN-OLD' && /380 days past due/.test(old.evidence) && /not money at risk/.test(old.limits), 'SP14 a line 380 days late is not "chase the supplier": it is checked first, because the reorder dates count it as arriving', old); }

// 5. order: Act now, then Act this week, then Monitor
{ const po = [...[-330, -290, -250, -210].map((d, i) => recv('Q' + i, 'S2', 'R', d, 12)), ...[-80, -60, -45, -30].map((d, i) => recv('Q' + (i + 4), 'S2', 'R', d, 25)),
    ...[0, 1, 2, 3, 4, 5].map(i => recv('S' + i, 'S3', 'Z', -300 + i * 40, 10, i < 3 ? { Received_Qty: 40 } : {}))];
  const r = RS.analyse({ snap: new Date(T0), fg: [prod('R', { av: 60 }), prod('Z', { av: 15 })] }, po, {}), tiers = r.findings.map(x => x.tier), rank = { 'Act now': 0, 'Act this week': 1, Monitor: 2 };
  ok(tiers.length >= 3 && tiers.every((t, i) => !i || rank[tiers[i - 1]] <= rank[t]), 'SP12 findings are listed Act now, then Act this week, then Monitor', ids(r).map((id, i) => id + ':' + tiers[i])); }
// 4c. "reorder now" says how many need a new order and how many depend on open orders; old overdue lines are not repeated as excess
{ const po = [recv('A1', 'S5', 'A', -100, 10), recv('A2', 'S5', 'A', -90, 10), recv('A3', 'S5', 'A', -80, 10),
    { PO_ID: 'OLD-X', Supplier_ID: 'S5', SKU: 'X', Order_Date: at(-400), Promised_Date: at(-380), Received_Date: null, Ordered_Qty: 60, Received_Qty: 0, Unit_Cost_GBP: 5, PO_Status: 'Open' },
    { PO_ID: 'NEW-X', Supplier_ID: 'S5', SKU: 'X', Order_Date: at(-5), Promised_Date: at(20), Received_Date: null, Ordered_Qty: 60, Received_Qty: 0, Unit_Cost_GBP: 5, PO_Status: 'Open' }];
  const r = RS.analyse({ snap: new Date(T0), fg: [prod('A', { av: 12 }), prod('X', { cls: 'Excess stock', av: 900 })] }, po, {}), ex = f(r, 'RS-ORDER-INTO-EXCESS'), rn = f(r, 'RS-REORDER-NOW');
  ok(ex && ex.items.length === 1 && ex.items[0].po === 'NEW-X' && /1 more line for products in excess is more than 60 days past due/.test(ex.limits) && f(r, 'RS-OVERDUE-OLD'), 'SP17 an old overdue line is reported once (to check), not again as an order into excess', ex);
  ok(rn && /^Reorder now: 1 product/.test(rn.title), 'SP18 a product that needs a new order is "Reorder now"', rn && rn.title); }

// 7. stock-out before replenishment. Supplier S6 always on time, lead time 20 days measured on 3 deliveries of G.
// G: 20 available, 2 a day (60.8 a month), an open order of 100 due in 15 days. Day by day: stock lasts 10 days (days 0-9),
// days 10-14 without stock (5 days, 10 units lost, £50 at £5 selling price), the order arrives on day 15.
{ const hist = [0, 1, 2].map(i => recv('G' + i, 'S6', 'G', -200 + i * 40, 20, { Promised_Date: at(-200 + i * 40 + 20) }));
  const open = { PO_ID: 'G-OPEN', Supplier_ID: 'S6', SKU: 'G', Order_Date: at(-5), Promised_Date: at(15), Received_Date: null, Ordered_Qty: 100, Received_Qty: 0, Unit_Cost_GBP: 2, PO_Status: 'Open' };
  const r = RS.analyse({ snap: new Date(T0), fg: [prod('G', { av: 20, price: 5, ssU: 0 })] }, [...hist, open], {}), x = f(r, 'RS-STOCKOUT-GAP'), it = x && x.items[0];
  ok(x && x.tier === 'Act now' && it.firstDay === 10 && it.days === 5 && it.units === 10 && it.salesGBP === 50 && it.nextArrivalDay === 15, 'SP19 by hand: runs out on day 10, 5 days without stock before the order due on day 15, 10 units (£50) of sales lost', it);
  ok(/open order is due, but after the stock runs out/.test(x.why) && /bring the open orders forward/.test(x.action), 'SP20 the action is to bring the open order forward (a new order cannot arrive in time)', x && x.action);
  const early = Object.assign({}, open, { Promised_Date: at(8) }), r2 = RS.analyse({ snap: new Date(T0), fg: [prod('G', { av: 20, price: 5, ssU: 0 })] }, [...hist, early], {});
  ok(!f(r2, 'RS-STOCKOUT-GAP'), 'SP21 silent when the open order arrives before the stock runs out (due day 8, stock lasts to day 10)');
  const r3 = RS.analyse({ snap: new Date(T0), fg: [prod('G', { av: 20, price: 5, ssU: 0 })] }, hist, {}), it3 = f(r3, 'RS-STOCKOUT-GAP').items[0];
  ok(it3.days === 10 && it3.units === 20 && it3.nextArrivalDay == null, 'SP22 nothing on order: 10 days without stock within the 20-day lead time (days 10-19), 20 units', it3);
  const r4 = RS.analyse({ snap: new Date(T0), fg: [prod('G', { av: 20, price: 5, ssU: 0, sev: 3 })] }, [...hist, early], {}), c4 = f(r4, 'RS-CRITICAL-COVERED');
  ok(!f(r4, 'RS-STOCKOUT-GAP') && c4 && /1 of the 1 products reported as critical have an open order arriving before they run out/.test(c4.title), 'SP23 a product the stock-health section calls critical is not repeated; when an open order rescues it, that is said instead', c4 && c4.title);
  const r5 = RS.analyse({ snap: new Date(T0), fg: [prod('G', { av: 20, price: 5, ssU: 0, sev: 3 })] }, hist, {});
  ok(!f(r5, 'RS-STOCKOUT-GAP') && !f(r5, 'RS-CRITICAL-COVERED'), 'SP24 a critical product with no rescue is left to the stock-health section (no duplicate)'); }
// 7b. rising demand projects the gap at the recent rate: plan 60.8 a month on paper, recent months 100+
{ const hist = [0, 1, 2].map(i => recv('G' + i, 'S6', 'G', -200 + i * 40, 20, { Promised_Date: at(-200 + i * 40 + 20) }));
  const h = [...Array(9).fill(50), 100, 110, 120], m = h.reduce((a, b) => a + b, 0) / 12;
  const x = f(RS.analyse({ snap: new Date(T0), fg: [prod('G', { av: 60, price: 5, ssU: 0, h, m, d: m / 30.4 })] }, hist, {}), 'RS-STOCKOUT-GAP');
  ok(x && x.items[0].rate === 'recent' && /recent rate/.test(x.evidence) && x.items[0].firstDay === 16, 'SP25 sustained rising sales: projected at the recent 110 a month (3.6 a day): 60 units last 16 days, not 29 at the plan', x && x.items);
}

// 8. supplier dependency: H is bought only from S7, which is late (over 3 days) on 6 of 12 orders, with slow deliveries far beyond its
// typical lead time; H needs ordering now. K needs ordering too but has two suppliers. Neither is reported when S7 is punctual.
{ const leads = [20, 20, 21, 20, 22, 20, 20, 21, 20, 20, 34, 36], lateIdx = new Set([1, 3, 5, 7, 10, 11]);
  const hist = leads.map((l, i) => recv('H' + i, 'S7', 'H', -340 + i * 25, l, { Promised_Date: at(-340 + i * 25 + (lateIdx.has(i) ? l - 5 : l)) }));
  const k2 = [recv('K1', 'S7', 'K', -100, 20), recv('K2', 'S8', 'K', -60, 20), recv('K3', 'S8', 'K', -30, 20)];
  const r = RS.analyse({ snap: new Date(T0), fg: [prod('H', { av: 30, price: 10 }), prod('K', { av: 30, price: 10 })] }, [...hist, ...k2], {}), x = f(r, 'RS-DEPENDENCY-RISK');
  ok(x && x.tier === 'Act this week' && x.items.map(i => i.id).join() === 'H' && x.items[0].extraDays === 14 && x.items[0].salesYearGBP === Math.round(60.8 * 12 * 10), 'SP26 by hand: H, to order now, comes only from S7 (6 of 12 orders over 3 days late; typical 20.5 days, slowest 1 in 10: 34): allow about 14 more days; K has a second supplier and is not listed', x && x.items);
  const late = f(r, 'RS-SUPPLIER-LATE'); ok(late && /the only source for 1 product \(£7,296 a year of sales\)/.test(late.evidence) && /% of purchase spend/.test(late.evidence), 'SP27 the late-supplier finding states what depends on that supplier and its share of purchase spend (not a separate list)', late && late.evidence);
  const punctual = leads.map((l, i) => recv('H' + i, 'S7', 'H', -340 + i * 25, l, { Promised_Date: at(-340 + i * 25 + 40) }));
  ok(!f(RS.analyse({ snap: new Date(T0), fg: [prod('H', { av: 30, price: 10 })] }, punctual, {}), 'RS-DEPENDENCY-RISK'), 'SP28 a single supplier that delivers on time is not a dependency risk'); }

// 6. stock at several locations is recognised (one row per product and location), real duplicates are not
{ const c = vm.createContext({ console, Date, TextDecoder, Uint8Array, ArrayBuffer }); c.globalThis = c; c.window = c; c.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
  for (const g of ['assets/xlsx.mini.min.js', 'js/import/customer-matching.js', 'js/import/data-intel.js']) vm.runInContext(read(g), c, { filename: g });
  const X = c.XLSX, L = c.CGMap.logic, mk = rows => { const w = X.utils.book_new(); X.utils.book_append_sheet(w, X.utils.json_to_sheet([{ SKU: 'A', Product_Description: 'x' }, { SKU: 'B', Product_Description: 'y' }]), 'Products'); X.utils.book_append_sheet(w, X.utils.json_to_sheet(rows), 'Inventory'); const pl = L.initialPlan(w); c.CGIntel.propose(w, pl); return L.multiLocation(w, pl); };
  const m = mk([{ SKU: 'A', Warehouse_ID: 'W1', Stock_On_Hand_Units: 5 }, { SKU: 'A', Warehouse_ID: 'W2', Stock_On_Hand_Units: 3 }, { SKU: 'B', Warehouse_ID: 'W1', Stock_On_Hand_Units: 2 }]);
  ok(m && m.pure && m.items === 2 && m.multi === 1 && m.locations === 2, 'SP15 a stock list with one row per product and warehouse is recognised as stock at several locations', m);
  const d = mk([{ SKU: 'A', Warehouse_ID: 'W1', Stock_On_Hand_Units: 5 }, { SKU: 'A', Warehouse_ID: 'W1', Stock_On_Hand_Units: 3 }, { SKU: 'A', Warehouse_ID: 'W2', Stock_On_Hand_Units: 3 }]);
  ok(d && !d.pure, 'SP16 two rows for the same product at the same warehouse are not treated as locations (left to the duplicates warning)', d); }
console.log(`\nsupplier-performance: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
