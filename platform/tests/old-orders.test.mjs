// portal: none
// Old open purchase orders (19 Dec 2026): the customer is asked whether lines far past their due date are still coming; nothing
// changes until they answer; the answer is applied to the analysed copy only and the report says how many. Fictional data.
import fs from 'node:fs'; import vm from 'node:vm';
const APP = new URL('../../applications/inventory-intelligence-engine/', import.meta.url).pathname, PUB = new URL('../public/js/', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (c, s, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + s + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const ctx = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, console, Date }); ctx.globalThis = ctx; ctx.window = ctx; ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of [APP + 'assets/xlsx.mini.min.js', APP + 'js/import/customer-matching.js', APP + 'js/import/data-intel.js', APP + 'js/resale/resale-ordering.js', PUB + 'common.js', PUB + 'intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
const X = ctx.XLSX, L = ctx.CGMap.logic, IN = ctx.CGIntake, RS = ctx.CGResale, D = s => new Date(s + 'T00:00:00');
const book = () => { const w = X.utils.book_new();
  X.utils.book_append_sheet(w, X.utils.json_to_sheet([{ SKU: 'A', Product_Description: 'Fictional A', Unit_Cost_GBP: 2 }, { SKU: 'B', Product_Description: 'Fictional B', Unit_Cost_GBP: 3 }]), 'Products');
  X.utils.book_append_sheet(w, X.utils.json_to_sheet([{ SKU: 'A', Stock_On_Hand_Units: 50, Snapshot_Date: D('2026-11-30') }, { SKU: 'B', Stock_On_Hand_Units: 40, Snapshot_Date: D('2026-11-30') }], { cellDates: true }), 'Inventory');
  X.utils.book_append_sheet(w, X.utils.json_to_sheet([
    { Purchase_Order_ID: 'PO-1', SKU: 'A', Supplier_ID: 'S1', Order_Date: D('2025-01-02'), Promised_Delivery_Date: D('2025-01-20'), Ordered_Units: 100, PO_Status: 'Open' },        // 679 days late
    { Purchase_Order_ID: 'PO-2', SKU: 'B', Supplier_ID: 'S1', Order_Date: D('2026-08-01'), Promised_Delivery_Date: D('2026-09-01'), Ordered_Units: 60, PO_Status: 'Overdue' },      // 90 days late
    { Purchase_Order_ID: 'PO-3', SKU: 'A', Supplier_ID: 'S1', Order_Date: D('2026-10-20'), Promised_Delivery_Date: D('2026-11-10'), Ordered_Units: 30, PO_Status: 'Open' },         // 20 days late: chase, not asked
    { Purchase_Order_ID: 'PO-4', SKU: 'B', Supplier_ID: 'S1', Order_Date: D('2025-02-01'), Promised_Delivery_Date: D('2025-03-01'), Ordered_Units: 10, PO_Status: 'Closed', Receipt_Date: D('2025-03-02'), Received_Units: 10 },
    { Purchase_Order_ID: 'PO-5', SKU: 'B', Supplier_ID: 'S1', Order_Date: D('2025-02-01'), Promised_Delivery_Date: D('2025-03-01'), Ordered_Units: 10, PO_Status: 'Cancelled' }], { cellDates: true }), 'Purchase Orders');
  return w; };
const plan = w => { const pl = IN.plan(w, null, null, 'diagnostic-stock').plan; pl.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; }); }); return pl; };
const w = book(), pl = plan(w), info = L.oldOpenLines(w, pl, {});
ok(info && info.asOf === '2026-11-30' && info.asOfFrom === 'stock date' && info.canRecord, 'OO1 judged against the stock date (30 Nov 2026), with the status column matched so an answer can be recorded', info && [info.asOf, info.asOfFrom, info.canRecord]);
ok(info.lines.length === 2 && info.lines[0].po === 'PO-1' && info.lines[0].daysOverdue === 679 && info.lines[1].po === 'PO-2' && info.lines[1].daysOverdue === 90 && info.lines[0].outstanding === 100, 'OO2 by hand: the two open lines over 60 days late are listed, oldest first (679 and 90 days); 20 days late, closed and cancelled lines are not', info.lines);
// no answer: nothing changes
const before = L.prepare(w, pl, {}).sheets['Purchase Orders'].rows.map(r => r.PO_Status);
ok(before.join() === 'Open,Overdue,Open,Closed,Cancelled', 'OO3 without an answer, every status is as in the file');
// answer: PO-1 not coming, PO-2 still coming
const o = { oldLines: { decided: true, notComing: [info.lines[0].key], total: 2, at: '2026-12-19' } }, prep = L.prepare(w, pl, o), st = prep.sheets['Purchase Orders'].rows.map(r => r.PO_Status);
ok(st[0] === L.NOT_COMING && st[1] === 'Overdue' && st.slice(2).join() === 'Open,Closed,Cancelled', 'OO4 the line confirmed as not coming is treated as cancelled; the others are unchanged', st);
ok(prep.notes.some(n => /your answers on old open orders are applied to this analysis \(1 not coming, treated as cancelled\)\. Your file is not changed\./.test(n)), 'OO5 the preparation notes say what was done', prep.notes);
ok(X.utils.sheet_to_json(w.Sheets['Purchase Orders'])[0].PO_Status === 'Open', 'OO6 the uploaded workbook itself is not changed');
ok(L.oldOpenLines(w, pl, o).lines.length === 2, 'OO7 the list still shows both lines afterwards, so the answer can be changed');
// the report: confirmed lines left out and counted
const rows = prep.sheets['Purchase Orders'].rows.map(r => Object.assign({}, r)), rs = RS.analyse({ snap: D('2026-11-30'), fg: [{ id: 'A', name: 'A', d: 1, m: 30.4, av: 50, ssU: 5, lt: 14, ltSrc: 'Assumed', cost: 2, conf: 'High', sev: 0, cls: 'Active' }, { id: 'B', name: 'B', d: 1, m: 30.4, av: 40, ssU: 5, lt: 14, ltSrc: 'Assumed', cost: 3, conf: 'High', sev: 0, cls: 'Active' }] }, rows, {});
const old = rs.findings.find(f => f.id === 'RS-OVERDUE-OLD');
ok(rs.confirmedNotComing === 1 && old && old.items.length === 1 && old.items[0].po === 'PO-2' && /You confirmed 1 other old line as not coming; it is left out\./.test(old.limits), 'OO8 the analysis leaves the confirmed line out, keeps asking about the other, and says so', old && [old.items.map(x => x.po), old.limits]);
{ const rs0 = RS.analyse({ snap: D('2026-11-30'), fg: [{ id: 'A', name: 'A', d: 5, m: 152, av: 20, ssU: 0, lt: 14, ltSrc: 'Assumed', cost: 2, conf: 'High', sev: 0, cls: 'Active' }] }, L.prepare(w, pl, {}).sheets['Purchase Orders'].rows.map(r => Object.assign({}, r)), {}), f0 = rs0.findings.find(f => f.id === 'RS-OVERDUE-OLD');
  ok(f0 && /if they are not coming, 1 of them would run out within the lead time/.test(f0.impact) && !rs0.findings.some(f => f.id === 'RS-STOCKOUT-GAP'), 'OO8b by hand: A (20 in stock + 30 on its 20-day-late order, 5 a day, lead time 14) lasts 10 days without its 679-day-old order of 100, 30 days with it: the finding says what is at stake', f0 && f0.impact); }
ok(/1 old line you confirmed as not coming is treated as cancelled/.test(RS.reportHtml(rs, 6)), 'OO9 the report section states how many lines the customer confirmed');
// the three answers: unsure stays on order and is listed to investigate; still coming moves to "chase"; not coming is left out
{ const ks = info.lines.map(l => l.key), o3 = { oldLines: { answers: { [ks[0]]: 'unsure', [ks[1]]: 'coming' }, unsure: [ks[0]], coming: [ks[1]], notComing: [], decided: true } };
  const pr = L.prepare(w, pl, o3), st3 = pr.sheets['Purchase Orders'].rows.map(r => r.PO_Status);
  ok(st3[0] === 'Open ' + L.OLD_UNSURE && st3[1] === 'Overdue ' + L.OLD_COMING && /1 still coming; 1 unsure, kept as on order and marked to investigate/.test(pr.notes.join(' ')), 'OO11 unsure and still-coming lines stay open in the analysis, marked, and the notes say so', [st3, pr.notes]);
  const fgAB = [{ id: 'A', name: 'A', d: 1, m: 30.4, av: 50, ssU: 5, lt: 14, ltSrc: 'Assumed', cost: 2, conf: 'High', sev: 0, cls: 'Active' }, { id: 'B', name: 'B', d: 1, m: 30.4, av: 40, ssU: 5, lt: 14, ltSrc: 'Assumed', cost: 3, conf: 'High', sev: 0, cls: 'Active' }];
  const a3 = RS.analyse({ snap: D('2026-11-30'), fg: fgAB }, pr.sheets['Purchase Orders'].rows.map(r => Object.assign({}, r)), {}), old3 = a3.findings.find(f => f.id === 'RS-OVERDUE-OLD'), ch3 = a3.findings.find(f => f.id === 'RS-OVERDUE');
  ok(old3 && old3.items.map(x => x.po).join() === 'PO-1' && /you are unsure about/.test(old3.title) && /You marked these as unsure, so SCIE keeps it as stock on the way/.test(old3.why), 'OO12 the unsure line is listed to investigate, saying the results depend on it arriving', old3 && [old3.title, old3.why.slice(0, 160)]);
  ok(ch3 && ch3.items.map(x => x.po).sort().join() === 'PO-2,PO-3' && /90 days late; you confirmed it is still coming/.test(ch3.evidence), 'OO13 the line confirmed as still coming (90 days late) joins the lines to chase for a delivery date', ch3 && ch3.evidence); }
// without a status column the customer is told how to record an answer
{ const w2 = book(); const rows2 = X.utils.sheet_to_json(w2.Sheets['Purchase Orders']).map(({ PO_Status, ...r }) => r); w2.Sheets['Purchase Orders'] = X.utils.json_to_sheet(rows2, { cellDates: true });
  const i2 = L.oldOpenLines(w2, plan(w2), {}); ok(i2 && !i2.canRecord, 'OO10 without a status column the lines are still found, and the screen asks for the status column so an answer can be recorded', i2 && i2.canRecord); }
console.log(`\nold-orders: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
