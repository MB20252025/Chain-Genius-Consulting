// portal: none
// Alternative suppliers (20 Dec 2026) and one order line counted once (the 20 Dec live check found 25 past-due lines for products in
// excess counted both as "past due" and as "orders into excess"). Fictional data worked by hand. The reorder dates and quantities
// are not changed by either (checked here, and by the reseller ordering test).
import fs from 'node:fs'; import vm from 'node:vm';
import { loadScie, analyseWorkbook } from '../scripts/lib-analyse.mjs'; import { build } from './fixtures/representative-wholesaler.mjs';
const APP = new URL('../../applications/inventory-intelligence-engine/', import.meta.url).pathname, read = f => fs.readFileSync(APP + f, 'utf8');
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const ctx = vm.createContext({ console, Date, TextDecoder, Uint8Array, ArrayBuffer }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx); vm.runInContext(read('js/resale/resale-ordering.js'), ctx); vm.runInContext(read('js/analysis/exposure.js'), ctx);
const RS = ctx.CGResale, EX = ctx.CGExposure, X = ctx.XLSX;
const DAY = 864e5, T0 = Date.UTC(2026, 10, 30), at = d => new Date(T0 + d * DAY);
const prod = (id, o) => Object.assign({ id, name: 'Product ' + id, d: 2, m: 60.8, av: 30, ssU: 10, lt: 7, ltSrc: 'Assumed (default setting)', cost: 5, price: 10, conf: 'High', sev: 0, cat: 'Healthy', cls: 'Active' }, o);
const recv = (po, sup, sku, orderDay, lead, o) => Object.assign({ PO_ID: po, Supplier_ID: sup, SKU: sku, Order_Date: at(orderDay), Promised_Date: at(orderDay + 10), Received_Date: at(orderDay + lead), Ordered_Qty: 50, Received_Qty: 50, Unit_Cost_GBP: 5, PO_Status: 'Received' }, o);
const f = (r, id) => r.findings.find(x => x.id === id);

// 1. reading the customer's files: nothing is asked; clearly named columns are picked up
{ const ps = RS.productSuppliers([{ SKU: 'H', 'Supplier code': 'S7', 'Alternative supplier': 'S8; S9', 'Supplier 2': 'S8' }, { SKU: 'K', 'Supplier code': 'S8', 'Alternative supplier': null, 'Supplier 2': null }], 'SKU');
  ok(ps && ps.column === 'Supplier code' && ps.alternatives.join() === 'Alternative supplier,Supplier 2' && ps.rows[0].Alternatives === 'S8; S9' && ps.rows[1].Alternatives === '',
    'AS1 the product list\'s alternative-supplier columns are found ("Alternative supplier", "Supplier 2"); several codes in a cell are split, repeats removed', ps);
  const plain = RS.productSuppliers([{ SKU: 'H', Supplier: 'S7' }], 'SKU');
  ok(plain && plain.alternatives.length === 0 && !('Alternatives' in plain.rows[0]) && plain.rows[0].Supplier === 'S7', 'AS2 a product list without such columns gives exactly what it gave before');
  ok(!RS.productSuppliers([{ SKU: 'H', 'Supplier notes': 'call first', Supplier_Name_Old: 'x' }], 'SKU'), 'AS3 a column that only mentions suppliers is not taken as a supplier link');
  const ap = RS.supplierApprovals([{ Code: 'S7', Approved: 'Yes' }, { Code: 'S8', Approved: 'N' }, { Code: 'S9', Approved: 'pending review' }, { Code: 'S10', Approved: 'Suspended' }], 'Code');
  ok(ap && ap.column === 'Approved' && JSON.stringify(ap.rows) === JSON.stringify([{ Supplier: 'S7', Approved: 'Y' }, { Supplier: 'S8', Approved: 'N' }, { Supplier: 'S10', Approved: 'N' }]),
    'AS4 the supplier list\'s approval column: yes and no read; "pending review" left out (unknown), never guessed; "Suspended" is not approved', ap); }

// 2. judging each alternative. H is bought only from S7, which is late on 6 of 12 orders with slow deliveries (as in the
//    supplier test SP26): H needs ordering now and is a dependency risk unless an approved alternative exists.
const leads = [20, 20, 21, 20, 22, 20, 20, 21, 20, 20, 34, 36], lateIdx = new Set([1, 3, 5, 7, 10, 11]);
const hist = leads.map((l, i) => recv('H' + i, 'S7', 'H', -340 + i * 25, l, { Promised_Date: at(-340 + i * 25 + (lateIdx.has(i) ? l - 5 : l)) }));
const res = { snap: new Date(T0), fg: [prod('H'), prod('B')] }, s8 = [0, 1, 2, 3, 4].map(i => recv('B' + i, 'S8', 'B', -300 + i * 50, 10)); // S8 supplies B on time
const base = RS.analyse(res, [...hist, ...s8], {}), H0 = base.rows.find(r => r.id === 'H');
{ ok(f(base, 'RS-DEPENDENCY-RISK') && H0.alternatives.length === 0, 'AS5 without alternatives: H is a dependency risk, as before');
  const run = o => RS.analyse(res, [...hist, ...s8], Object.assign({ supplierNames: { S7: 'Seven Ltd', S8: 'Eight Ltd', S9: 'Nine Ltd', S10: 'Ten Ltd' } }, o));
  const st = (r, id) => (r.rows.find(x => x.id === 'H').alternatives.find(q => q.id === id) || {}).status;
  const a = run({ productAlternatives: { H: ['S8'] }, supplierApproved: { S8: true } });
  ok(st(a, 'S8') === 'approved' && !f(a, 'RS-DEPENDENCY-RISK'), 'AS6 S8 listed and approved in the supplier list: an approved alternative, so H is no longer reported as depending on S7 alone', a.rows.find(x => x.id === 'H').alternatives);
  const late = f(a, 'RS-SUPPLIER-LATE'); ok(late && /the only source for 1 product .*1 of them with an approved alternative/.test(late.evidence), 'AS7 the late-supplier finding says how many of the products it alone supplies have an approved alternative', late && late.evidence);
  const u = run({ productAlternatives: { H: ['S8'] } }), dep = f(u, 'RS-DEPENDENCY-RISK');
  ok(st(u, 'S8') === 'unconfirmed' && dep && /Eight Ltd \(not confirmed as approved\)/.test(dep.evidence) && /check it is approved and can supply/.test(dep.action),
    'AS8 S8 listed but approval not recorded and it has never supplied H: unconfirmed; H stays in the dependency finding, which names the alternative and says to check it', dep && [dep.evidence, dep.action]);
  const used = RS.analyse(res, [...hist, ...s8, recv('HX', 'S8', 'H', -700, 12)], { productAlternatives: { H: ['S8'] } });
  ok(st(used, 'S8') === 'approved' && /has supplied this product before/.test(used.rows.find(x => x.id === 'H').alternatives[0].reason), 'AS9 listed AND has supplied H before (700 days ago): counted as approved by practice');
  const histOnly = RS.analyse(res, [...hist, ...s8, recv('HX', 'S8', 'H', -700, 12)], {});
  ok(st(histOnly, 'S8') === 'unconfirmed' && f(histOnly, 'RS-DEPENDENCY-RISK'), 'AS10 supplied H more than 12 months ago but not listed or approved: shown as a possible alternative (unconfirmed), not relied on');
  const n = run({ productAlternatives: { H: ['S8'] }, supplierApproved: { S8: false } }); ok(st(n, 'S8') === 'not usable' && f(n, 'RS-DEPENDENCY-RISK'), 'AS11 listed but "not approved" in the supplier list: not usable');
  const i = run({ productAlternatives: { H: ['S8'] }, supplierApproved: { S8: true }, supplierActive: { S8: false } }); ok(st(i, 'S8') === 'not usable' && /inactive/.test(i.rows.find(x => x.id === 'H').alternatives[0].reason), 'AS12 approved but marked inactive: not usable (inactive wins)');
  const z = run({ productAlternatives: { H: ['S99'] } }); ok(st(z, 'S99') === 'not usable' && /not found/.test(z.rows.find(x => x.id === 'H').alternatives[0].reason), 'AS13 a code SCIE cannot find anywhere: not usable, with the reason');
  const byName = run({ productAlternatives: { H: ['eight ltd'] }, supplierApproved: { S8: true } }); ok(st(byName, 'S8') === 'approved', 'AS14 an alternative given by name (any capitals) is matched to its code');
  const self = run({ productAlternatives: { H: ['S7'] } }); ok(self.rows.find(x => x.id === 'H').alternatives.length === 0, 'AS15 the main supplier listed again as its own alternative is ignored');
  const lateAlt = leads.map((l, k) => recv('L' + k, 'S9', 'B', -340 + k * 25, l, { Promised_Date: at(-340 + k * 25 + (lateIdx.has(k) ? l - 5 : l)) }));
  const la = RS.analyse(res, [...hist, ...lateAlt], { productAlternatives: { H: ['S9'] }, supplierApproved: { S9: true } });
  ok(st(la, 'S9') === 'not usable' && /also often late/.test(la.rows.find(x => x.id === 'H').alternatives[0].reason) && f(la, 'RS-DEPENDENCY-RISK'), 'AS16 an approved alternative that is itself often late does not remove the risk');
  const chk = f(z, 'RS-ALT-CHECK');
  ok(chk && chk.tier === 'Monitor' && /S99 \(not found in your supplier list or orders\)/.test(chk.evidence) && /no other approved supplier/.test(chk.impact), 'AS17 a listed back-up that cannot be relied on is reported on its own (Monitor), with the reason', chk);
  ok(!f(a, 'RS-ALT-CHECK') && !f(u, 'RS-ALT-CHECK'), 'AS18 approved or merely unconfirmed alternatives do not raise that finding');
  const same = ['actByDays', 'qty', 'status', 'lt'].every(k => JSON.stringify(a.rows.map(r => r[k])) === JSON.stringify(base.rows.map(r => r[k])));
  ok(same, 'AS19 reorder dates, quantities, statuses and lead times are identical with or without alternatives');
  const e1 = EX.summarise({ engine: res, resale: base }), e2 = EX.summarise({ engine: res, resale: a }), d1 = e1.items.find(x => x.key === 'dependency'), d2 = e2.items.find(x => x.key === 'dependency');
  ok(d1 && d1.products === 1 && !d2, 'AS20 exposure summary: H\'s sales no longer count as depending on a single late supplier once an approved alternative exists', [d1, d2]); }

// 3. one order line, one item: a line a few weeks past due for a product already in excess is listed under the orders into excess
//    (reduce or cancel), not also under the past-due orders (chase)
{ const r0 = { snap: new Date(T0), fg: [prod('E', { av: 900, cls: 'Excess', cat: 'Excess' }), prod('N', { av: 25 })] };
  const po = [recv('E1', 'S8', 'E', -50, null, { Promised_Date: at(-20), Received_Date: null, Received_Qty: null, PO_Status: 'Open' }), recv('N1', 'S8', 'N', -40, null, { Promised_Date: at(-10), Received_Date: null, Received_Qty: null, PO_Status: 'Open' })];
  const r = RS.analyse(r0, po, {}), ov = f(r, 'RS-OVERDUE'), ix = f(r, 'RS-ORDER-INTO-EXCESS');
  ok(ov && ov.items.map(x => x.po).join() === 'N1' && /1 more past-due line is for products already holding excess stock/.test(ov.limits), 'AS21 the past-due finding chases N1 only and says the excess product\'s line is listed elsewhere', ov && [ov.items.map(x => x.po), ov.limits]);
  ok(ix && ix.items.map(x => x.po).join() === 'E1' && /20 days past due/.test(ix.evidence) && /do not chase them/.test(ix.action), 'AS22 the orders-into-excess finding lists E1 as 20 days past due, with the advice not to chase it', ix && [ix.evidence, ix.action]);
  const s = EX.summarise({ engine: r0, resale: r }), o = s.items.find(x => x.key === 'overdue'), oi = s.items.find(x => x.key === 'orders-into-excess');
  ok(o && oi && o.value === 250 && oi.value === 250 && o.products === 1 && oi.products === 1, 'AS23 exposure summary: £250 past due (N1) and £250 into excess (E1); the line is not counted twice', [o && o.value, oi && oi.value]);
  ok(/No order line or amount is counted in two rows/.test(EX.reportHtml(s)), 'AS24 the summary says products can appear in more than one row but no amount is counted twice'); }

// 4. end to end on the representative business: an alternative-supplier column and an approval column in the customer's files
//    are picked up by the matching, written to the prepared workbook, and used by the analysis
{ const C = loadScie(), mk = (alt, approved) => { const { wb } = build(C.XLSX), J = n => C.XLSX.utils.sheet_to_json(wb.Sheets[n], { defval: null });
    wb.Sheets.Products = C.XLSX.utils.json_to_sheet(J('Products').map(p => Object.assign(p, { 'Alternative supplier': alt[p.SKU] || null })));
    wb.Sheets.Suppliers = C.XLSX.utils.json_to_sheet(J('Suppliers').map(s => Object.assign(s, { Approved: approved[s.Supplier_ID] || null }))); return wb; };
  const before = analyseWorkbook(C, build(C.XLSX).wb), dep0 = before.exposure.items.find(i => i.key === 'dependency');
  const r = analyseWorkbook(C, mk({ G03: 'SUP-A' }, { 'SUP-A': 'Y', 'SUP-B': 'Y', 'SUP-C': 'Y' })), G = r.resale.rows.find(x => x.id === 'G03'), dep = r.exposure.items.find(i => i.key === 'dependency');
  ok(G && G.altApproved === 1 && G.alternatives[0].id === 'SUP-A' && r.resale.alternatives.productsListed === 1 && r.resale.alternatives.approvalRecorded === 3,
    'AS25 end to end: the customer\'s "Alternative supplier" and "Approved" columns reach the analysis; G03\'s alternative SUP-A is approved', G && G.alternatives);
  ok(dep0 && dep0.products === 1 && !dep, 'AS26 end to end: G03 no longer counts in the single-supplier exposure', [dep0 && dep0.products, dep && dep.products]);
  const r2 = analyseWorkbook(C, mk({ G03: 'Larch Ltd' }, {})), chk = f(r2.resale, 'RS-ALT-CHECK'), dep2 = r2.exposure.items.find(i => i.key === 'dependency');
  ok(chk && /Larch Ltd \(not found/.test(chk.evidence) && dep2 && dep2.products === 1, 'AS27 end to end: an alternative the supplier list does not have is flagged, and the exposure stays', chk && chk.evidence);
  ok(JSON.stringify(r.engine.fg.map(x => [x.id, x.sev, x.exVal])) === JSON.stringify(before.engine.fg.map(x => [x.id, x.sev, x.exVal])), 'AS28 end to end: SCIE\'s own results are identical with the extra columns'); }

console.log(`alternative-suppliers: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
