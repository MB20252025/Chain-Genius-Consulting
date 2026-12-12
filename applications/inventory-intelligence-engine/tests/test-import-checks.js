// Import checks found by the public dataset library (12 Dec 2026). Customer workbooks built in memory from the fictional
// Northstar data, taken through the matching screen's own logic and the engine.
//   1. Stock at several locations where the system repeats an item-level reorder point and safety stock on every row
//      (AdventureWorks does this). By default these are still added up like stock (unchanged); matching now warns, and a new
//      option, chosen by the consultant, uses such a figure once. Figures that differ between locations are still added up.
//   2. Purchase-order and production-order status words SCIE does not recognise (for example "Deleted") are read as still open;
//      matching now says so. Recognised words raise no warning (Rejected and Void are cancelled from 12 Dec 2026).
//   3. An "Active (Y/N)" column matched to a column named like "Discontinued" (opposite meaning) is warned about, and matching
//      says how the active flag is used (from 12 Dec 2026: N or No leaves a product out of the critical-risk findings).
// No calculation changes: every check here is a matching message or an option that is off unless chosen.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-import-checks.js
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
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
vm.runInContext(read('js/import/customer-matching.js'), ctx, { filename: 'customer-matching.js' });
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S, L = ctx.CGMap.logic;
const NS = path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const load = () => X.read(fs.readFileSync(NS), { cellDates: true });
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
const rows = (wb, n) => X.utils.sheet_to_json(wb.Sheets[n], { defval: null, raw: true });
const setSheet = (wb, n, rs) => { wb.Sheets[n] = X.utils.json_to_sheet(rs, { cellDates: true }); if (!wb.SheetNames.includes(n)) wb.SheetNames.push(n); };
const run = wb => { const e = E.runEngine({ workbook: rt(wb) }); ctx.__setR(e.result); const mr = ctx.__mrp(); return { e, mr, F: SH.findingsModel() }; };
const sig = r => JSON.stringify({ mrp: r.mr.map(x => [x.x.id, x.st, x.qty, x.by]), fg: r.e.result.fg.map(x => [x.id, x.sev, x.cat]), rm: r.e.result.rm.map(x => [x.id, x.sev, x.cat]), f: r.F.rows.map(x => x.id + ':' + x.title) });
const invOf = (b, id) => b.Inventory.rows.find(r => String(r.Item_ID) === id);

// --- 1. stock at two locations, item-level reorder point and safety stock repeated on both rows ---------------------------
const base = load(), inv = rows(base, 'Inventory'), a = inv[0], b = inv[1];
const split = (r, dup) => { const h1 = Math.floor(r.On_Hand_Qty / 2); return [Object.assign({}, r, { On_Hand_Qty: h1, Location: 'Site A' }), Object.assign({}, r, { On_Hand_Qty: r.On_Hand_Qty - h1, Location: 'Site B', On_Order_Qty: 0, Allocated_Qty: 0 }, dup ? {} : { Reorder_Point_Qty: r.Reorder_Point_Qty + 7, Safety_Stock_Qty: r.Safety_Stock_Qty + 3 })]; };
const multi = load(); setSheet(multi, 'Inventory', [...split(a, true), ...split(b, false), ...inv.slice(2).map(r => Object.assign({}, r, { Location: 'Site A' }))]);
const plan = L.initialPlan(multi), O = { gbp: true, sumLocations: true };
const v1 = L.validate(multi, plan, O), w1 = v1.warnings.find(w => /exactly the same reorder point and safety stock on every location row/.test(w));
ok(v1.ok && w1 && /1 of the 2 items held at several locations/.test(w1) && w1.includes(String(a.Item_ID)), 'repeated item-level reorder point and safety stock: matching warns (1 of the 2 multi-location items, names the item)');
const p0 = L.prepare(multi, plan, O).sheets;
ok(invOf(p0, String(a.Item_ID)).Safety_Stock_Qty === 2 * a.Safety_Stock_Qty && invOf(p0, String(a.Item_ID)).Reorder_Point_Qty === 2 * a.Reorder_Point_Qty, 'without the new option the figures are still added up across locations (behaviour unchanged by default)');
const OI = Object.assign({}, O, { itemPolicy: true }), v2 = L.validate(multi, plan, OI), p1 = L.prepare(multi, plan, OI);
ok(v2.ok && !v2.warnings.some(w => /exactly the same reorder point/.test(w)) && v2.info.some(i => /1 item has a different safety stock and reorder point|1 item has a different reorder point and safety stock/.test(i)), 'with the option ticked: no warning, and an item whose figures differ by location is reported as added up');
ok(invOf(p1.sheets, String(a.Item_ID)).Safety_Stock_Qty === a.Safety_Stock_Qty && invOf(p1.sheets, String(a.Item_ID)).Reorder_Point_Qty === a.Reorder_Point_Qty, 'with the option ticked: a figure repeated on every location row is used once');
ok(invOf(p1.sheets, String(b.Item_ID)).Safety_Stock_Qty === 2 * b.Safety_Stock_Qty + 3 && invOf(p1.sheets, String(b.Item_ID)).Reorder_Point_Qty === 2 * b.Reorder_Point_Qty + 7, 'with the option ticked: figures that differ between locations are still added up');
ok(invOf(p1.sheets, String(a.Item_ID)).On_Hand_Qty === a.On_Hand_Qty && p1.notes.some(n => /used once/.test(n)), 'stock itself is still added up, and the preparation note says what was used once');
// an item whose stock is in one row at each of two sites, with the item-level figure once, analyses like the single-row original
const one = load(); setSheet(one, 'Inventory', [...split(a, true), ...inv.slice(1).map(r => Object.assign({}, r, { Location: 'Site A' }))]);
const orig = load(); setSheet(orig, 'Inventory', inv.map(r => Object.assign({}, r, { Location: 'Site A' })));
ok(sig(run(L.build(one, L.initialPlan(one), OI))) === sig(run(L.build(orig, L.initialPlan(orig), { gbp: true }))), 'with the option, stock split over two sites with the figure repeated gives exactly the results of the one-row original');
ok(() => { const it = r => [...r.e.result.fg, ...r.e.result.rm].find(x => String(x.id) === String(a.Item_ID)); const d = it(run(L.build(one, L.initialPlan(one), O))), s = it(run(L.build(orig, L.initialPlan(orig), { gbp: true }))); return a.Safety_Stock_Qty > 0 && d.ss === 2 * s.ss && d.rop === 2 * s.rop; }, 'without the option the analysis receives double the safety stock and reorder point (what the warning protects against)');
ok(sig(run(L.build(orig, L.initialPlan(orig), Object.assign({ gbp: true }, { itemPolicy: true })))) === sig(run(L.build(orig, L.initialPlan(orig), { gbp: true }))), 'the option changes nothing for a workbook with one row per item');

// --- 2. status words -----------------------------------------------------------------------------------------------------
const st = load(), po = rows(st, 'Purchase Orders'), pr = rows(st, 'Production Orders');
ok(L.validate(st, L.initialPlan(st), { gbp: true }).warnings.every(w => !/read as still open/.test(w)), 'Northstar statuses are all recognised: no status warning');
setSheet(st, 'Purchase Orders', po.map((r, i) => i === 0 ? Object.assign({}, r, { PO_Status: 'Deleted' }) : i === 1 ? Object.assign({}, r, { PO_Status: 'Withdrawn' }) : i === 3 ? Object.assign({}, r, { PO_Status: 'Rejected' }) : i === 4 ? Object.assign({}, r, { PO_Status: ' void ' }) : i === 2 ? Object.assign({}, r, { PO_Status: 'Partially received' }) : r));
setSheet(st, 'Production Orders', pr.map((r, i) => i === 0 ? Object.assign({}, r, { Order_Status: 'Scrapped' }) : r));
const v3 = L.validate(st, L.initialPlan(st), { gbp: true }), wp = v3.warnings.find(w => /^Purchase Orders: the status/.test(w)), wq = v3.warnings.find(w => /^Production Orders: the status/.test(w));
ok(wp && /"Deleted"/.test(wp) && /"Withdrawn"/.test(wp) && /\(2 rows\)/.test(wp) && /count as stock on order/.test(wp) && !/Partially received|Rejected|void/i.test(wp.split('. SCIE')[0]), 'purchase orders: "Deleted" and "Withdrawn" are named as read as open (2 rows); "Partially received", "Rejected" and "Void" are recognised');
ok(wq && /"Scrapped"/.test(wq) && /\(1 rows\)/.test(wq), 'production orders: an unrecognised status is named');
ok(v3.ok, 'status messages are warnings only: the workbook can still be analysed');

// --- 3. an "Active" column that means the opposite ------------------------------------------------------------------------
const ac = load(), prod = rows(ac, 'Products');
setSheet(ac, 'Products', prod.map(r => { const x = Object.assign({}, r); delete x.Active_YN; x.Discontinued = 'N'; return x; }));
const pa = L.initialPlan(ac); pa.find(q => q.sheet === 'Products').cols.find(c => c.name === 'Active_YN').src = 'Discontinued';
const v4 = L.validate(ac, pa, { gbp: true });
ok(v4.warnings.some(w => /"Discontinued" is matched to "Active \(Y\/N\)", but its name suggests the opposite meaning/.test(w)), 'a column named "Discontinued" matched to Active (Y/N) is warned about');
ok(v4.info.some(i => /^Products: products marked N \(or No\) in "Active \(Y\/N\)" are treated as discontinued/.test(i) && /A blank or any other value counts as still sold/.test(i)), 'matching says how the active flag is used (N or No = discontinued; anything else = still sold)');
const v5 = L.validate(load(), L.initialPlan(load()), { gbp: true });
ok(!v5.warnings.some(w => /opposite meaning/.test(w)), 'a column named "Active_YN" raises no opposite-meaning warning');

console.log(`\nimport checks: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
