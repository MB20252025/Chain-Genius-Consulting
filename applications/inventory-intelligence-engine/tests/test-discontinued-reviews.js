// Owner instruction 12 Dec 2026 (second batch), written before the change and run against the previous engine first:
//   A. Quarterly reviews: explicitly discontinued items are left out of the high/critical headline counts and counted separately.
//      Comparisons stay like-for-like: an item discontinued in either analysis is left out of BOTH sides of the risk comparison
//      and listed separately, and an earlier record made before this change is compared on the same items, so the counting
//      change itself never shows as an improvement or a deterioration.
//   B. Materials: only an explicit inactive status (Materials Active_YN "N" or "No") counts. An inactive material still used by
//      a product that is not explicitly discontinued is a supply risk: it is reported in its own finding with its urgency, never
//      dropped. An inactive material used only by discontinued products (or by none) leaves the ordering findings and is listed.
// Fictional Northstar data, in memory. Run: NODE_PATH=<node_modules with the pinned test packages> node test-discontinued-reviews.js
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
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S;
const NS = path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const load = () => X.read(fs.readFileSync(NS), { cellDates: true });
const rows = (wb, n) => X.utils.sheet_to_json(wb.Sheets[n], { defval: null, raw: true });
const setSheet = (wb, n, rs) => { wb.Sheets[n] = X.utils.json_to_sheet(rs, { cellDates: true }); };
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
const J = o => JSON.parse(JSON.stringify(o)); // a record as saved to a file
const run = wb => { const e = E.runEngine({ workbook: rt(wb) }); ctx.__setR(e.result); return { R: e.result, F: SH.findingsModel(), M: ctx.__mrp(), rec: J(SH.recheckRecord()) }; };
const find = (r, id) => r.F.rows.find(x => x.id === id);
const wbWith = (prod, mat) => { const wb = load();
  setSheet(wb, 'Products', rows(wb, 'Products').map(p => (prod && p.SKU in prod ? Object.assign({}, p, { Active_YN: prod[p.SKU] }) : p)));
  setSheet(wb, 'Materials', rows(wb, 'Materials').map(m => (mat && m.Material_ID in mat ? Object.assign({}, m, { Active_YN: mat[m.Material_ID] }) : m))); return wb; };
const supplyIds = r => r.F.rows.filter(x => /^SUPPLY-/.test(x.id)).flatMap(x => (x.items || []).map(i => i.id)).sort();
const k = (c, key) => c.kpis.find(x => x.key === key);

const base = run(load());
const allHC = base.R.fg.concat(base.R.rm).filter(x => x.sev >= 2).length, allC = base.R.fg.concat(base.R.rm).filter(x => x.sev === 3).length;

// ---- A. quarterly review records and comparisons ----------------------------------------------------------------------------
ok(base.rec.countBasis === 'discontinued-separate' && base.rec.kpis.discontinued === 0 && base.rec.kpis.highOrCritical === allHC && base.rec.kpis.critical === allC, 'every product and material active: the record says how it counts, 0 discontinued, and the risk counts are as before');
const d = run(wbWith({ FG003: 'N' }));
ok(d.rec.kpis.highOrCritical === allHC - 1 && d.rec.kpis.critical === allC - 1, 'FG003 discontinued (it is critical): it leaves the high/critical and critical counts');
ok(d.rec.kpis.discontinued === 1 && d.rec.kpis.discontinuedAtRisk === 1 && d.rec.items.find(x => x.id === 'FG003').disc === true, 'it is counted separately (1 discontinued, 1 of them at high or critical risk) and flagged on its item, so it is not hidden');
ok(d.rec.kpis.highOrCriticalAll === allHC && d.rec.kpis.criticalAll === allC, 'the record also keeps the counts with discontinued items, for comparison with earlier records');
ok(SH.recheckValid(d.rec) && SH.recheckValid(base.rec), 'records with the new fields are valid records');
// an earlier record made before this change: no countBasis, no discontinued counts, no item flags
const old = J(base.rec); delete old.countBasis; ['discontinued', 'discontinuedAtRisk', 'highOrCriticalAll', 'criticalAll', 'materialsOrderNowAll'].forEach(f => delete old.kpis[f]); old.items.forEach(x => delete x.disc);
ok(SH.recheckValid(old), 'an earlier-format record is still accepted');
const c1 = SH.recheckCompare(old, d.rec);
ok(k(c1, 'highOrCritical').change === 0 && k(c1, 'critical').change === 0 && k(c1, 'highOrCritical').direction === 'same', 'earlier record from before the change, same data with FG003 now discontinued: high/critical and critical counts show no change (no false improvement)');
ok(k(c1, 'highOrCritical').prev === allHC - 1 && k(c1, 'highOrCritical').cur === allHC - 1, 'both sides are counted on the same items (FG003 left out of both)');
ok(!c1.items.riskResolved.some(x => x.id === 'FG003') && !c1.items.improved.some(x => x.id === 'FG003') && c1.items.discontinued.some(x => x.id === 'FG003'), 'FG003 is not reported as improved or no longer at risk; it is listed under discontinued items');
ok(c1.notes.some(n => /earlier record was made before discontinued items were counted separately/.test(n)) && c1.notes.some(n => /left out of the risk comparison on both sides/.test(n)), 'the comparison explains both points in its notes');
ok(k(c1, 'discontinued') && k(c1, 'discontinued').prev === null && k(c1, 'discontinued').cur === 1 && k(c1, 'discontinued').direction === null, 'a separate "discontinued items" measure is shown, with no direction (neither better nor worse)');
const c2 = SH.recheckCompare(base.rec, d.rec);
ok(k(c2, 'highOrCritical').change === 0 && !c2.items.riskResolved.some(x => x.id === 'FG003') && c2.items.discontinued.some(x => x.id === 'FG003'), 'two new records, FG003 discontinued between them: no change in the risk counts, and FG003 listed as discontinued, not as resolved');
const c3 = SH.recheckCompare(d.rec, base.rec);
ok(k(c3, 'highOrCritical').change === 0 && !c3.items.newRisk.some(x => x.id === 'FG003'), 'and the other way round (re-activated): FG003 is not reported as a new risk');
const c4 = SH.recheckCompare(old, base.rec);
ok(c4.kpis.every(x => x.change === 0 || x.change === null) && c4.items.discontinued.length === 0 && !c4.notes.some(n => /left out of the risk comparison/.test(n)), 'nothing discontinued: an earlier-format record and a new one of the same data compare as identical');
ok(() => { const w = wbWith({ FG003: 'N' }), inv = rows(w, 'Inventory').map(r => (r.Item_ID === 'FG027' ? Object.assign({}, r, { On_Hand_Qty: 100000 }) : r)); setSheet(w, 'Inventory', inv); const r = run(w), c = SH.recheckCompare(old, r.rec); return c.items.riskResolved.some(x => x.id === 'FG027') && k(c, 'critical').change === -1; }, 'a genuine improvement is still reported (FG027 restocked: out of critical risk, critical count down by 1)');

// ---- B. inactive materials --------------------------------------------------------------------------------------------------
const rm1 = base.M.find(m => m.x.id === 'RM001');
ok(rm1 && rm1.st === 'ORDER NOW' && supplyIds(base).includes('RM001') && [...new Set(base.R.bom.RM001.map(b => b.SKU))].sort().join() === 'FG001,FG038', 'Northstar: RM001 needs ordering now and is used by FG001 and FG038');
const m1 = run(wbWith(null, { RM001: 'N' })), need = find(m1, 'INACTIVE-MATERIAL-NEEDED');
ok(need && need.tier === 'Act now' && /RM001/.test(need.affected) && /FG001/.test(need.affected) && /FG038/.test(need.affected), 'RM001 inactive but still used by active products: its own Act-now finding names it and the products that need it');
ok(!supplyIds(m1).includes('RM001') && supplyIds(m1).length === supplyIds(base).length - 1, 'it moves from the ordering finding to the dependency finding (not counted twice, not dropped)');
ok(m1.rec.kpis.materialsOrderNow === base.rec.kpis.materialsOrderNow && m1.rec.kpis.highOrCritical === base.rec.kpis.highOrCritical, 'a material still needed stays in the headline counts');
ok(!find(m1, 'DISCONTINUED-EXCLUDED') || !/RM001/.test(find(m1, 'DISCONTINUED-EXCLUDED').affected), 'a material still needed is not listed as left out');
const m2 = run(wbWith({ FG001: 'N', FG038: 'N' }, { RM001: 'N' }));
ok(!find(m2, 'INACTIVE-MATERIAL-NEEDED') && !supplyIds(m2).includes('RM001') && /RM001/.test(find(m2, 'DISCONTINUED-EXCLUDED').affected), 'RM001 inactive and used only by discontinued products: out of the ordering findings and listed as left out');
ok(m2.rec.kpis.materialsOrderNow === base.rec.kpis.materialsOrderNow - 1 && m2.rec.kpis.materialsOrderNowAll === base.rec.kpis.materialsOrderNow && m2.rec.items.find(x => x.id === 'RM001').disc === true, 'it leaves the materials-to-order count and is flagged in the record; the count with it is kept for comparisons');
const m3 = run(wbWith({ FG001: 'N', FG038: '' }, { RM001: 'N' }));
ok(find(m3, 'INACTIVE-MATERIAL-NEEDED') && /FG038/.test(find(m3, 'INACTIVE-MATERIAL-NEEDED').affected) && !/FG001/.test(find(m3, 'INACTIVE-MATERIAL-NEEDED').affected), 'FG001 discontinued but FG038 with a blank status: FG038 counts as active, so RM001 is still reported as needed (by FG038)');
ok(['Inactive', '?', '', 'Discontinued', 'Obsolete', '0'].every(v => { const r = run(wbWith(null, { RM001: v })); return supplyIds(r).includes('RM001') && !find(r, 'INACTIVE-MATERIAL-NEEDED'); }), 'a blank or unclear material status ("Inactive", "?", blank, "Discontinued", "Obsolete", "0") never excludes it');
ok(['No', ' n '].every(v => !supplyIds(run(wbWith(null, { RM001: v }))).includes('RM001')), '"No" and " n " are explicit inactive values');
ok(() => { const r = run(wbWith({ FG001: 'N', FG038: 'N' }, { RM001: 'N' })), keep = supplyIds(base).filter(i => i !== 'RM001'); return JSON.stringify(supplyIds(r)) === JSON.stringify(keep); }, 'every other material keeps its ordering finding (genuine supply risks are not suppressed)');
ok(() => { const r = run(wbWith(null, { RM001: 'N' })); return r.M.find(m => m.x.id === 'RM001').st === 'ORDER NOW' && r.M.find(m => m.x.id === 'RM001').qty === rm1.qty; }, 'ordering calculations are unchanged: RM001 still shows its order quantity and status');
ok(() => { const r = run(wbWith({ FG001: 'N', FG038: 'N' }, { RM001: 'N' })), t = r.F.totals.newOrderSpendGBP, t0 = base.F.totals.newOrderSpendGBP; return rm1.act === 'Place a new order' ? Math.abs(t - (t0 - rm1.val)) < 0.01 : t === t0; }, 'suggested purchasing leaves out the inactive material that no active product needs');

console.log(`\ndiscontinued in reviews and materials: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
