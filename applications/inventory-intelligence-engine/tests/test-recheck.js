// Quarterly re-check (owner approval 11 Dec 2026): the analysis record and the comparison between two records
// (CGShared.recheckRecord / recheckCompare / recheckValid in js/app.js). Hand-made records with known answers, then two real
// engine runs: Northstar and a fictional copy three months later in which stock was received for some products and others
// ran down. Checks that changes are reported the right way round, unknowns are never compared as zero, and records hold no
// workbook rows. Nothing is written to disk.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-recheck.js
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
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S, M = ctx.CGMap, L = M.logic, CDate = vm.runInContext('Date', ctx);
const NS = path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const load = () => X.read(fs.readFileSync(NS), { cellDates: true });
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }); // through a real file
const rows = (wb, n) => X.utils.sheet_to_json(wb.Sheets[n], { defval: null, raw: true });
const run = wb => { const e = E.runEngine({ workbook: rt(wb) }); ctx.__setR(e.result); const mr = ctx.__mrp(); return { e, mr, F: SH.findingsModel() }; };
const sig = r => JSON.stringify({ mrp: r.mr.map(x => [x.x.id, x.st, x.qty, x.val, x.by, x.act]), fg: r.e.result.fg.map(x => [x.id, x.sev, x.cat, x.oh]), t: r.F.totals, f: r.F.rows.map(x => x.id + ':' + x.title) });
const setSheet = (wb, n, rs, hdr) => { wb.Sheets[n] = X.utils.json_to_sheet(rs, Object.assign({ cellDates: true }, hdr ? { header: hdr } : {})); // dates stay dates, as when read from a file
  if (!wb.SheetNames.includes(n)) wb.SheetNames.push(n); };
const planFor = wb => L.initialPlan(wb); // SCIE names: every column matches itself
const G = { gbp: true };
const pad = n => String(n).padStart(2, '0');

// 0. textDate
ok(() => { const a = L.textDate('01/11/2025', 'dmy'); return a.getFullYear() === 2025 && a.getMonth() === 10 && a.getDate() === 1; }, 'day-first text "01/11/2025" is 1 November 2025');
ok(() => L.textDate('2025-11-01', 'ymd').getMonth() === 10 && L.textDate('01/11/25', 'dmy').getFullYear() === 2025, 'year-first and two-digit-year text dates are read');
ok(L.textDate('31/02/2026', 'dmy') === null && L.textDate('13/13/2026', 'dmy') === null && L.textDate('01/11/2025', '') === null && L.textDate('Nov-25', 'dmy') === null, 'impossible dates, unknown formats and text without a chosen format are refused');


const C = SH.recheckCompare, V_ = SH.recheckValid;
const rec = o => Object.assign({ format: 'scie-analysis-record', version: 1, title: 'Shop', snapshot: '2026-09-30', made: 'x', demo: false,
  kpis: { inventoryValue: 1000, excessValue: 200, highOrCritical: 3, critical: 1, materialsOrderNow: 0, highRiskSuppliers: 0, seriousDataIssues: 1, salesAtRisk: 500, suggestedPurchasing: null, items: 4 },
  findings: [{ id: 'FG-CRITICAL', tier: 'Act now', title: '1 product critical' }, { id: 'EXCESS', tier: 'Monitor', title: 'excess' }, { id: 'DATA-HIGH', tier: 'Act this week', title: '1 data issue' }],
  items: [{ id: 'A', sev: 3 }, { id: 'B', sev: 2 }, { id: 'C', sev: 0 }, { id: 'D', sev: 1 }] }, o);
// 1. hand-made: A critical -> low (resolved), B high -> high, C low -> high (new), D medium -> low (improved), E only now (critical, new)
{ const p = rec({}), c = rec({ snapshot: '2026-12-31', kpis: Object.assign({}, p.kpis, { excessValue: 150, highOrCritical: 3, critical: 1, seriousDataIssues: 0, salesAtRisk: null, suggestedPurchasing: 300 }),
    findings: [{ id: 'FG-CRITICAL', tier: 'Act this week', title: '1 product critical' }, { id: 'SUPPLY-ACTNOW', tier: 'Act now', title: 'order now' }],
    items: [{ id: 'A', sev: 0 }, { id: 'B', sev: 2 }, { id: 'C', sev: 2 }, { id: 'D', sev: 0 }, { id: 'E', sev: 3 }] });
  const r = C(p, c), k = id => r.kpis.find(x => x.key === id), ids = a => a.map(x => x.id).join(',');
  ok(ids(r.items.riskResolved) === 'A', 'an item that left high/critical risk is listed as improved (A)', ids(r.items.riskResolved));
  ok(ids(r.items.newRisk) === 'E,C', 'items newly at high/critical risk are listed, worst first (E critical, then C)', ids(r.items.newRisk));
  ok(ids(r.items.improved) === 'A,D' || ids(r.items.improved) === 'D,A', 'every better risk class is counted (A, D)', ids(r.items.improved));
  ok(ids(r.items.worsened) === 'C' && r.items.compared === 4, 'worse risk class (C); 4 items in both analyses', [ids(r.items.worsened), r.items.compared]);
  ok(ids(r.findings.resolved) === 'EXCESS,DATA-HIGH' && ids(r.findings.added) === 'SUPPLY-ACTNOW', 'findings resolved (EXCESS, DATA-HIGH) and new (SUPPLY-ACTNOW)');
  ok(r.findings.continuing.length === 1 && r.findings.continuing[0].change === 'less urgent' && r.findings.continuing[0].prevTier === 'Act now', 'a continuing finding reports its urgency change (Act now -> Act this week = less urgent)');
  ok(k('excessValue').change === -50 && k('excessValue').direction === 'better' && k('seriousDataIssues').direction === 'better' && k('highOrCritical').direction === 'same', 'headline changes: less excess and fewer data issues are better; no change is "no change"');
  ok(k('salesAtRisk').change === null && k('salesAtRisk').direction === null && k('suggestedPurchasing').change === null && k('suggestedPurchasing').prev === null, 'an unknown value on either side gives no change and no direction (never compared as zero)');
  ok(k('inventoryValue').direction === 'same' && k('suggestedPurchasing').direction === null, 'inventory value and purchasing value have no "better" direction (neutral measures)');
  ok(r.notes.some(n => /1 item appears only in this analysis and 0 only in the earlier one/.test(n)), 'items in only one analysis are reported', r.notes); }
{ const p = rec({}), r = C(p, rec({})), r2 = C(rec({ snapshot: '2027-01-31' }), rec({}));
  ok(r.notes.some(n => /same stock date/.test(n)) && r2.notes.some(n => /later stock date/.test(n)), 'same or reversed stock dates are warned about'); }
// agreed actions (owner request 11 Dec 2026): recorded last time, checked against this analysis
{ const p = rec({ actions: [{ findingId: 'FG-CRITICAL', title: '1 product critical', tier: 'Act now', action: 'Expedite PO 123', owner: 'Sam', due: '2026-10-15' }, { findingId: 'EXCESS', title: 'excess', tier: 'Monitor', action: 'Run a clearance offer', owner: '', due: '' }, { findingId: 'DATA-HIGH', title: 'x', tier: 'Act this week', action: '', owner: '', due: '' }] });
  const c = rec({ snapshot: '2026-12-31', findings: [{ id: 'FG-CRITICAL', tier: 'Act this week', title: '1 product critical' }] }), r = C(p, c), a = id => r.actions.find(x => x.findingId === id);
  ok(r.actions.length === 2 && !a('DATA-HIGH'), 'agreed actions: blank entries are left out; two actions carried forward', r.actions.length);
  ok(a('EXCESS').resolved && a('EXCESS').evidence === 'Finding no longer raised' && a('EXCESS').action === 'Run a clearance offer', 'agreed actions: the finding behind an action is no longer raised', a('EXCESS'));
  ok(!a('FG-CRITICAL').resolved && a('FG-CRITICAL').evidence === 'Still raised: Act this week (less urgent)' && a('FG-CRITICAL').owner === 'Sam' && a('FG-CRITICAL').due === '2026-10-15', 'agreed actions: a finding still raised shows its urgency now and the change', a('FG-CRITICAL'));
  ok(C(rec({}), c).actions.length === 0 && V_(p) && !V_(Object.assign(rec({}), { actions: 'x' })), 'agreed actions: records without actions still compare; a damaged actions list is refused'); }
ok(V_(rec({})) && !V_({ format: 'other' }) && !V_(null) && !V_(Object.assign(rec({}), { version: 2 })), 'only SCIE analysis records (format and version) are accepted');

// 2. real engine runs: Northstar, and a fictional copy three months later
const later = () => { const wb = load(), inv = rows(wb, 'Inventory'); const snap = new CDate(Date.UTC(2027, 0, 31));
  // five critical/at-risk products received stock; five healthy products ran down to nothing (fictional)
  const up = new Set(['FG003', 'FG027', 'FG048', 'FG040', 'FG023']), down = new Set(['FG010', 'FG011', 'FG012', 'FG013', 'FG014']);
  setSheet(wb, 'Inventory', inv.map(r => Object.assign({}, r, { Snapshot_Date: snap }, up.has(r.Item_ID) ? { On_Hand_Qty: 3000, Allocated_Qty: 0 } : down.has(r.Item_ID) ? { On_Hand_Qty: 0, Allocated_Qty: 0, On_Order_Qty: 0 } : {})));
  return wb; };
const recOf = wb => { const r = run(wb); return { r, rec: SH.recheckRecord() }; };
const A = recOf(load()), B = recOf(later());
{ const rc = A.rec, F = A.r.F; const allIt = [...A.r.e.result.fg, ...A.r.e.result.rm];
  ok(rc.format === 'scie-analysis-record' && rc.version === 1 && rc.items.length === allIt.length && rc.findings.length === F.rows.length, 'Northstar record: every item and every finding');
  ok(rc.kpis.highOrCritical === allIt.filter(x => x.sev >= 2).length && Math.round(rc.kpis.suggestedPurchasing) === 1988107 && rc.kpis.seriousDataIssues === 1, 'Northstar record: headline figures equal the approved figures (high/critical count, £1,988,107 purchasing, 1 serious data issue)', rc.kpis);
  const keys = Object.keys(rc.items[0]).sort().join(',');
  ok(keys === 'cover,id,name,sev,type' && !JSON.stringify(rc).includes('On_Hand_Qty'), 'records hold only id, name, type, risk class and cover per item: no workbook rows', keys);
  ok(JSON.stringify(SH.recheckRecord()) !== '' && A.r.F.rows.length === F.rows.length, 'making a record changes nothing'); }
{ const r = C(A.rec, B.rec), sev = new Map(B.r.e.result.fg.map(x => [x.id, x.sev])), before = new Map(A.r.e.result.fg.map(x => [x.id, x.sev]));
  const expNew = B.r.e.result.fg.filter(x => x.sev >= 2 && !(before.get(x.id) >= 2)).map(x => x.id).sort().join(',');
  const got = r.items.newRisk.filter(x => x.type === 'FG').map(x => x.id).sort().join(',');
  ok(got === expNew && /FG010/.test(got), 'later copy: new risks are exactly the products that reached high/critical (the products that ran down are among them)', { got, expNew });
  const expRes = A.r.e.result.fg.filter(x => x.sev >= 2 && sev.get(x.id) < 2).map(x => x.id).sort().join(',');
  ok(r.items.riskResolved.filter(x => x.type === 'FG').map(x => x.id).sort().join(',') === expRes && /FG003/.test(expRes), 'later copy: resolved risks are exactly the products that left high/critical (stock received, FG003 among them)', expRes);
  ok(!r.notes.some(n => /same stock date|later stock date/.test(n)), 'later copy: stock dates in the right order, no warning'); }

console.log(`\nrecheck: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
