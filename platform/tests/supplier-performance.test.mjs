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

// 4. widely varying lead times, only where a product of that supplier already needs watching
{ const leads = [10, 10, 11, 10, 12, 10, 11, 10, 30, 32];
  const po = leads.map((l, i) => recv('V' + i, 'S4', 'W', -340 + i * 25, l));
  const near = RS.analyse({ snap: new Date(T0), fg: [prod('W', { av: 45 })] }, po, {}), x = f(near, 'RS-LEADTIME-VARIABLE');
  ok(x && x.tier === 'Monitor' && /typically 10\.5 days, 1 delivery in 10 takes 30 or more/.test(x.impact), 'SP10 a supplier with a long tail of slow deliveries is reported for a product already close to reordering', x && x.impact);
  ok(!f(RS.analyse({ snap: new Date(T0), fg: [prod('W', { av: 400 })] }, po, {}), 'RS-LEADTIME-VARIABLE'), 'SP11 silent when none of its products needs watching (nothing to act on)'); }

// 5. order: Act now, then Act this week, then Monitor
{ const po = [...[-330, -290, -250, -210].map((d, i) => recv('Q' + i, 'S2', 'R', d, 12)), ...[-80, -60, -45, -30].map((d, i) => recv('Q' + (i + 4), 'S2', 'R', d, 25)),
    ...[0, 1, 2, 3, 4, 5].map(i => recv('S' + i, 'S3', 'Z', -300 + i * 40, 10, i < 3 ? { Received_Qty: 40 } : {}))];
  const r = RS.analyse({ snap: new Date(T0), fg: [prod('R', { av: 60 }), prod('Z', { av: 15 })] }, po, {}), tiers = r.findings.map(x => x.tier), rank = { 'Act now': 0, 'Act this week': 1, Monitor: 2 };
  ok(tiers.length >= 3 && tiers.every((t, i) => !i || rank[tiers[i - 1]] <= rank[t]), 'SP12 findings are listed Act now, then Act this week, then Monitor', ids(r).map((id, i) => id + ':' + tiers[i])); }
console.log(`\nsupplier-performance: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
