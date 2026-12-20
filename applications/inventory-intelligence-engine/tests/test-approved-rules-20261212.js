// Owner-approved rule changes of 12 Dec 2026, found by the public dataset library. Workbooks built in memory from the fictional
// Northstar data and run through the engine.
//   1. Explicitly discontinued finished products (Products Active_YN "N" or "No") are left out of the critical-risk finding and
//      listed in their own finding. A blank or unclear status is never read as discontinued. Risk classes, figures, material
//      findings and genuine product risks are unchanged.
//   2. The on-order check is raised only for a genuine, measurable difference. With no purchase orders, or no recorded inventory
//      on-order quantity, it says the check could not be made (not zero, not agreement). The wording of a positive difference is
//      unchanged; a negative difference is worded the right way round.
//   3. Purchase orders whose status is exactly "Rejected" or "Void" are cancelled: not outstanding supply. Near-misses are not.
//   4. The no-demand class keeps its name internally; what customers read is "No demand recorded in the supplied period", or
//      "No demand in the last N months" when the item sold earlier and N months of data cover the window (12 by default).
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-approved-rules-20261212.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..'), FIX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const ok = (c, m) => { let v = false, why = '';
  try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message ? e.message : String(e)) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};globalThis.__mrp=()=>mrp();', ctx, { filename: 'engine' });
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S, CDate = vm.runInContext('Date', ctx);
const NS = path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const load = () => X.read(fs.readFileSync(NS), { cellDates: true });
const rows = (wb, n) => X.utils.sheet_to_json(wb.Sheets[n], { defval: null, raw: true });
const setSheet = (wb, n, rs, hdr) => { wb.Sheets[n] = rs.length ? X.utils.json_to_sheet(rs, { cellDates: true }) : X.utils.aoa_to_sheet([hdr]); };
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
const run = (wb, settings) => { const e = E.runEngine({ workbook: rt(wb), settings }); ctx.__setR(e.result); return { e, R: e.result, F: SH.findingsModel(), S: SH.summaryModel(), M: ctx.__mrp(), K: SH.recheckRecord().kpis }; };
const find = (r, id) => r.F.rows.find(x => x.id === id);
/* the quarterly-review headline counts are left out of this signature: from the owner's second instruction of 12 Dec 2026 they
   count discontinued items separately (tested in test-discontinued-reviews.js) */
const sig = r => JSON.stringify({ fg: r.R.fg.map(x => [x.id, x.sev, x.cat, x.score, x.cls]), rm: r.R.rm.map(x => [x.id, x.sev, x.cat, x.score, x.cls]), mrp: r.M.map(m => [m.x.id, m.st, m.qty, m.by]) });
const withActive = (map) => { const wb = load(); setSheet(wb, 'Products', rows(wb, 'Products').map(p => (p.SKU in map ? Object.assign({}, p, { Active_YN: map[p.SKU] }) : p))); return wb; };

const base = run(load());
const crit0 = find(base, 'FG-CRITICAL');
ok(crit0 && /FG003/.test(crit0.affected) && /FG027/.test(crit0.affected) && !find(base, 'DISCONTINUED-EXCLUDED'), 'Northstar (every product active): FG003 and FG027 are critical and no product is left out');

// --- 1. discontinued products ---------------------------------------------------------------------------------------------
const d1 = run(withActive({ FG003: 'N' })), c1 = find(d1, 'FG-CRITICAL'), x1 = find(d1, 'DISCONTINUED-EXCLUDED');
ok(c1 && /^1 finished product is at critical risk/.test(c1.title) && /FG027/.test(c1.affected) && !/FG003/.test(c1.affected), 'FG003 discontinued (N): left out of the critical finding; FG027, still sold, stays in it');
ok(x1 && x1.tier === 'Monitor' && /^1 discontinued product at critical risk left out of the risk findings/.test(x1.title) && /FG003/.test(x1.affected) && x1.products.join() === 'FG003', 'the discontinued product is named in its own finding, so nothing disappears silently');
ok(sig(d1) === sig(base), 'risk classes, health scores and ordering advice are unchanged (only the findings list differs)');
ok(JSON.stringify(d1.F.rows.filter(r => r.kind === 'Supply').map(r => [r.id, r.title, r.affected])) === JSON.stringify(base.F.rows.filter(r => r.kind === 'Supply').map(r => [r.id, r.title, r.affected])), 'material (supply) findings are unchanged: genuine material risks are not suppressed');
ok(['No', ' n ', 'no'].every(v => { const r = run(withActive({ FG003: v })); return !/FG003/.test(find(r, 'FG-CRITICAL').affected) && find(r, 'DISCONTINUED-EXCLUDED'); }), '"No", " n " and "no" are explicit discontinued values');
ok([null, '', '  ', '?', 'Inactive', 'Discontinued', '0', 'TBC', 'Y'].every(v => { const r = run(withActive({ FG003: v })); return /FG003/.test(find(r, 'FG-CRITICAL').affected) && !find(r, 'DISCONTINUED-EXCLUDED'); }), 'a blank, unclear or other status (blank, "?", "Inactive", "Discontinued", "0", "TBC", "Y") is never read as discontinued');
const d2 = run(withActive({ FG003: 'N', FG027: 'N' }));
ok(!find(d2, 'FG-CRITICAL') && find(d2, 'DISCONTINUED-EXCLUDED').itemCount === 2 && sig(d2) === sig(base), 'both critical products discontinued: no critical finding, both listed as left out, nothing else changes');
ok(() => { const others = base.R.fg.filter(x => x.sev !== 3).slice(0, 5).map(x => x.id), m = {}; others.forEach(k => { m[k] = 'N'; }); const r = run(withActive(m)); return find(r, 'FG-CRITICAL').affected === crit0.affected && !find(r, 'DISCONTINUED-EXCLUDED'); }, 'discontinued products that are not at critical risk change nothing in the findings');
const noAct = load(); setSheet(noAct, 'Products', rows(noAct, 'Products').map(p => { const q = Object.assign({}, p); delete q.Active_YN; return q; }));
ok(() => { const r = run(noAct); return find(r, 'FG-CRITICAL').affected === crit0.affected && !find(r, 'DISCONTINUED-EXCLUDED'); }, 'a product list without an Active column leaves every product in the findings');

// --- 2. on-order check ------------------------------------------------------------------------------------------------------
const oo = find(base, 'DATA-ONORDER'), P = base.R.po;
ok(oo && P.gap > 0 && oo.affected === 'Your stock records show ' + Number(P.invRM).toLocaleString('en-GB') + ' units of materials on order, ' + Number(P.gap).toLocaleString('en-GB') + ' more than the ' + Number(P.snap).toLocaleString('en-GB') + ' units on purchase orders still open at the snapshot.', 'Northstar: a genuine positive difference is raised, in plain words with both figures (wording simplified 12 Dec 2026, final review)');
const noPO = load(); setSheet(noPO, 'Purchase Orders', [], Object.keys(rows(load(), 'Purchase Orders')[0]));
const r2 = run(noPO), rec2 = r2.S.rec.find(r => /on-order/i.test(r[0]));
ok(!find(r2, 'DATA-ONORDER') && rec2 && rec2[0] === 'On-order quantities not checked' && /No purchase orders were supplied/.test(rec2[1]) && /not evidence that they agree/.test(rec2[1]), 'no purchase orders: no discrepancy finding, and the summary says the check could not be made (not zero, not agreement)');
const noOO = load(); setSheet(noOO, 'Inventory', rows(noOO, 'Inventory').map(r => (r.Item_Type === 'Raw_Material' ? Object.assign({}, r, { On_Order_Qty: null }) : r)));
ok(() => { const r = run(noOO), rc = r.S.rec.find(q => /on-order/i.test(q[0])); return !find(r, 'DATA-ONORDER') && rc[0] === 'On-order quantities not checked' && /No inventory on-order quantities were supplied/.test(rc[1]); }, 'no inventory on-order quantity recorded for any material: not checked, never compared as zero');
const snap = base.R.snap, poRows = rows(load(), 'Purchase Orders');
const agree = load(); setSheet(agree, 'Purchase Orders', poRows.map(r => Object.assign({}, r, { Received_Date: r.Received_Date instanceof CDate && r.Received_Date > snap ? r.Order_Date : r.Received_Date })));
setSheet(agree, 'Inventory', rows(agree, 'Inventory').map(r => (r.Item_Type === 'Raw_Material' ? Object.assign({}, r, { On_Order_Qty: 0 }) : r)));
ok(() => { const r = run(agree), rc = r.S.rec.find(q => /on-order/i.test(q[0])); return r.R.po.gap === 0 && r.R.po.mis === 0 && !find(r, 'DATA-ONORDER') && rc[0] === 'On-order quantities agree with purchase orders'; }, 'inventory on-order equal to outstanding purchase orders: no finding, and the summary says they agree');
const neg = load(); setSheet(neg, 'Inventory', rows(neg, 'Inventory').map(r => (r.Item_Type === 'Raw_Material' ? Object.assign({}, r, { On_Order_Qty: 0 }) : r)));
ok(() => { const r = run(neg), f = find(r, 'DATA-ONORDER'); return r.R.po.gap < 0 && f && f.affected === 'Purchase orders still open at the snapshot cover ' + Number(r.R.po.snap).toLocaleString('en-GB') + ' units of materials, ' + Number(-r.R.po.gap).toLocaleString('en-GB') + ' more than the ' + Number(r.R.po.invRM).toLocaleString('en-GB') + ' units your stock records show on order.'; }, 'purchase orders above inventory on-order: raised, worded the right way round (no negative "exceeds")');

// --- 3. Rejected and Void ----------------------------------------------------------------------------------------------------
// an open order placed before the snapshot and not yet received: outstanding supply, unless its status says it was cancelled
const testPO = st => { const wb = load(); setSheet(wb, 'Purchase Orders', [...poRows, Object.assign({}, poRows[0], { PO_ID: 'PO-TEST', PO_Status: st, Order_Date: new CDate(snap.getFullYear(), snap.getMonth(), snap.getDate() - 10), Promised_Date: new CDate(snap.getFullYear(), snap.getMonth(), snap.getDate() + 20), Received_Date: null, Received_Qty: null, Ordered_Qty: 777 })]); return run(wb); };
const open = testPO('Open');
ok(open.R.po.snap === P.snap + 777 && open.R.po.now === 777, 'control: the test order with status Open is outstanding supply (777 units)');
const mrpSig = r => JSON.stringify(r.M.map(m => [m.x.id, m.st, m.qty, m.by]));
ok(['Rejected', 'Void', ' void ', 'REJECTED'].every(st => { const r = testPO(st); return r.R.po.snap === P.snap && r.R.po.now === 0 && r.R.po.PC.can.q === 777 && mrpSig(r) === mrpSig(base); }), 'status exactly Rejected or Void (any capitals, spaces trimmed): counted as cancelled, not outstanding, and ordering advice is as if the order did not exist');
ok(['Rejected by QA', 'Voided', 'Pre-rejected', 'Void pending'].every(st => { const r = testPO(st); return r.R.po.snap === P.snap + 777 && r.R.po.PC.can.q === 0; }), 'near-misses ("Rejected by QA", "Voided", "Pre-rejected", "Void pending") stay outstanding, as before');
ok(testPO('Cancelled').R.po.PC.can.q === 777 && mrpSig(testPO('Cancelled')) === mrpSig(base), 'Cancelled is still cancelled, as before');

// --- 4. no-demand wording ----------------------------------------------------------------------------------------------------
const dh = rows(load(), 'Demand History'), first = dh.reduce((a, r) => (r.Month_Start < a ? r.Month_Start : a), dh[0].Month_Start);
const prior = new CDate(first.getFullYear(), first.getMonth() - 1, 1), ids = base.R.fg.filter(x => x.oh > 0 && x.sev !== 3).map(x => x.id), A = ids[0], B = ids[1];
const nd = load(); setSheet(nd, 'Demand History', [...dh.map(r => (r.SKU === A || r.SKU === B ? Object.assign({}, r, { Units_Sold: 0 }) : r)), Object.assign({}, dh.find(r => r.SKU === A), { Month_Start: prior, Units_Sold: 40 })]);
const r4 = run(nd), xa = r4.R.fg.find(x => x.id === A), xb = r4.R.fg.find(x => x.id === B);
ok(xa.cls === 'No recorded demand' && xb.cls === 'No recorded demand', 'the class itself keeps its name (no class or rule change)');
ok(SH.clsText(xa) === 'No demand in the last 12 months', `${A} sold 13 months ago and not in the 12 months since (12 months of data): "No demand in the last 12 months"`);
ok(SH.clsText(xb) === 'No demand recorded in the supplied period', `${B} never sold in the supplied data: "No demand recorded in the supplied period"`);
ok(() => { vm.runInContext('CFG.basis=6', ctx); try { const r = run(nd), y = r.R.fg.find(x => x.id === A); return y.cls === 'No recorded demand' && SH.clsText(y) === 'No demand in the last 6 months'; } finally { vm.runInContext('CFG.basis=12', ctx); } }, 'with the demand basis set to 6 months the wording says 6 months, the window the class really used');
ok(() => { const short = load(); setSheet(short, 'Demand History', dh.map(r => (r.SKU === A ? Object.assign({}, r, { Units_Sold: 0 }) : r))); const r = run(short), y = r.R.fg.find(x => x.id === A); return SH.clsText(y) === 'No demand recorded in the supplied period'; }, 'with only the 12 supplied months and no sale in them: the general wording, never "12 months" by assumption');
ok(SH.clsText(r4.R.fg.find(x => x.cls === 'Active')) === 'Active' && SH.clsText(null) === '', 'other classes are shown as before');
ok(() => { ctx.__setR(r4.R); const ex = SH.excessModel().a.find(x => x.id === A); return ex && SH.clsText(ex) === 'No demand in the last 12 months'; }, 'the Excess & dead stock listing carries the new wording');

// --- 5. the Inventory area's stock-class chart and item table (view layer) -------------------------------------------------
['views/contract', 'views/areas'].forEach(n => vm.runInContext(read('js/' + n + '.js'), ctx, { filename: n }));
ctx.__setR(r4.R);
const vms = vm.runInContext('CGVM.BUILDERS', ctx)['Excess & dead stock'](vm.runInContext('CGVM.source()', ctx)), chart = vms.find(v => v.id === 'ex-classes'), table = vms.find(v => v.id === 'ex-items');
const listed = SH.excessModel().a, count = c => listed.filter(x => x.cls === c).length;
ok(chart.labels.join('|') === 'Excess stock|Slow-moving|Obsolete|No demand|Not Assessed' && JSON.stringify(chart.series[0].data) === JSON.stringify(['Excess stock', 'Slow-moving', 'Potentially obsolete', 'No recorded demand', 'Not Assessed'].map(count)), 'stock-class chart: every bar counts its engine class (the Obsolete and No demand bars used to filter on names the engine never uses, so they always showed 0)');
ok(count('No recorded demand') >= 1 && chart.series[0].data[3] === count('No recorded demand'), 'stock-class chart: the No demand bar is no longer stuck at 0 (' + count('No recorded demand') + ' items)');
ok(() => { const row = table.rows.map(r => r.ref || r).find(r => r.id === A); return row && row.clsText === 'No demand in the last 12 months' && table.columns.some(c => c.field === 'clsText' && c.label === 'Class'); }, 'the Inventory area item table shows the new no-demand wording in its Class column');
// behavioural since 20 Dec 2026 (was a source-text check): the Excel export is produced by SCIE's own export function (the
// download is intercepted, nothing is written), and its StockClass column says what the customer reads on screen
ok(() => { ctx.__setR(r4.R); ctx.__wbForExport = rt(nd); let got = null; const keep = ctx.XLSX.writeFile; ctx.XLSX.writeFile = w => { got = w; };
  const el = () => ({ textContent: '', innerHTML: '', value: '', style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, appendChild() {}, addEventListener() {} });
  const hadDoc = 'document' in ctx; if (!hadDoc) ctx.document = { querySelector: el, getElementById: el, createElement: el, querySelectorAll: () => [], body: el() }; // a stand-in page: the export only writes status text
  try { vm.runInContext('WB = __wbForExport; exportWorkbook();', ctx); } finally { ctx.XLSX.writeFile = keep; if (!hadDoc) delete ctx.document; }
  const sh = got && got.SheetNames.map(n => X.utils.sheet_to_json(got.Sheets[n], { defval: null })).find(r => r.length && 'StockClass' in r[0]);
  const ra = sh && sh.find(r => r.Item === A), rb = sh && sh.find(r => r.Item === B);
  return ra && rb && ra.StockClass === 'No demand in the last 12 months' && rb.StockClass === 'No demand recorded in the supplied period' && !sh.some(r => r.StockClass === 'No recorded demand'); },
  'the Excel export, made by the export function, shows the customer wording in StockClass (never the internal class name)');

console.log(`\napproved rules (12 Dec 2026): ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
