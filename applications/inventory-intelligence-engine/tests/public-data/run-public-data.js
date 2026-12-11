#!/usr/bin/env node
/* Public-data testing programme (owner instruction 11 Dec 2026): run SCIE against realistic public datasets without the owner
 * downloading anything. Sources, licences and what is real or derived are in sources.json beside this file.
 *
 * The data is NEVER written into the repository. Each source is fetched at its pinned version into a cache folder outside the
 * repository (PUBLIC_DATA_DIR, default <system temp>/scie-public-data), converted into a customer-style export (the customer's
 * own column names, one row per day's sales, ISO text dates), prepared through the matching screen's own logic, and analysed
 * by the engine. The checks are about robustness and honesty on real data, not about expected figures: nothing crashes, no
 * NaN or Infinity reaches a figure, every product is classified or Not Assessed with a reason, missing inputs are reported
 * and never shown as zero, findings are produced, the re-check works between two real periods, and the shadow calculation
 * behaves. A source that cannot be reached is reported as BLOCKED, never as PASS.
 *
 * Run: NODE_PATH=<pinned test node_modules> node tests/public-data/run-public-data.js   (needs git and network the first time)
 * Exit: 0 all reachable sources passed; 1 a check failed; 3 nothing could be run (all sources blocked).
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os'), cp = require('child_process');
const APP = path.resolve(__dirname, '..', '..'), SRC = JSON.parse(fs.readFileSync(path.join(__dirname, 'sources.json'), 'utf8')).sources;
const CACHE = process.env.PUBLIC_DATA_DIR || path.join(os.tmpdir(), 'scie-public-data');
if (path.resolve(CACHE).startsWith(path.resolve(APP, '..', '..'))) { console.log('ERROR: the cache folder must be outside the repository'); process.exit(2); }
let pass = 0, fail = 0, blocked = 0; const summary = [];
const ok = (c, m, d) => { let v = false, why = ''; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message || e) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 300))); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');

// the engine, matching logic, findings, re-check and shadow, as the other node tests load them
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};globalThis.__mrp=()=>mrp();', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
vm.runInContext(read('js/import/customer-matching.js'), ctx, { filename: 'customer-matching.js' });
vm.runInContext(read('js/shadow/fg-buyby-shadow.js'), ctx, { filename: 'fg-buyby-shadow.js' });
vm.runInContext(read('js/shadow/ss-calc-shadow.js'), ctx, { filename: 'ss-calc-shadow.js' });
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S, L = ctx.CGMap.logic, SHADOW = ctx.SCIE_SHADOW;
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
const run = (wb, settings) => { const e = E.runEngine(settings ? { workbook: rt(wb), settings } : { workbook: rt(wb) }); ctx.__setR(e.result); return { e, mr: ctx.__mrp(), F: SH.findingsModel(), rec: SH.recheckRecord() }; };
const fin = v => typeof v === 'number' && isFinite(v);
const csv = f => fs.readFileSync(f, 'utf8').trim().split(/\r?\n/).map(l => l.split(','));

// ---- fetch (pinned) --------------------------------------------------------------------------------------------------------
function fetchGit(s) {
  const dir = path.join(CACHE, s.id);
  try {
    if (!fs.existsSync(path.join(dir, '.git'))) { fs.mkdirSync(CACHE, { recursive: true }); cp.execFileSync('git', ['clone', '-q', '--depth', '50', s.repository, dir], { stdio: 'pipe', timeout: 600000, env: Object.assign({}, process.env, { GIT_LFS_SKIP_SMUDGE: '1' }) }); }
    cp.execFileSync('git', ['-C', dir, 'checkout', '-q', s.commit], { stdio: 'pipe' });
    return dir;
  } catch (e) { return null; }
}

// ---- SupplyGraph: a customer-style export ------------------------------------------------------------------------------------
function supplyGraphExport(dir, untilISO) {
  const base = path.join(dir, 'Raw Dataset', 'Homogenoeus'), T = n => csv(path.join(base, 'Temporal Data', 'Unit', n));
  const so = T('Sales Order.csv'), pr = T('Production .csv'), fi = T('Factory Issue.csv'), groups = csv(path.join(base, 'Nodes', 'Node Types (Product Group and Subgroup).csv'));
  const codes = so[0].slice(1), grp = new Map(groups.slice(1).map(r => [r[0], r[2] || r[1]]));
  const keep = r => !untilISO || r[0].slice(0, 10) <= untilISO, days = so.slice(1).filter(keep);
  const lines = []; // one row per product per day with a sale (as an order-line export would have)
  for (const r of days) codes.forEach((c, i) => { const q = Number(r[i + 1]); if (q > 0) lines.push({ 'Order Date': r[0].slice(0, 10), 'Material No': c, 'Order Qty': Math.round(q) }); });
  const flow = (t, i) => t.slice(1).filter(keep).reduce((q, r) => q + (Number(r[i + 1]) || 0), 0);
  const asAt = days[days.length - 1][0].slice(0, 10);
  const stock = codes.map((c, i) => ({ 'Stock Date': asAt, 'Material No': c, 'Unrestricted Stock': Math.max(0, Math.round(flow(pr, i) - flow(fi, i))), 'Reserved': 0 }));
  const wb = X.utils.book_new(), add = (n, a) => X.utils.book_append_sheet(wb, X.utils.json_to_sheet(a), n);
  add('Material Master', codes.map(c => ({ 'Material No': c, 'Product Group': grp.get(c.replace(/\.\d+$/, '')) || '' })));
  add('Sales Orders', lines); add('Stock', stock);
  return { wb, products: codes.length, lines: lines.length, days: days.length, asAt, zeroStock: stock.filter(s => s['Unrestricted Stock'] === 0).length };
}
function supplyGraphPlan(wb) {
  const plan = L.initialPlan(wb), P = n => plan.find(p => p.sheet === n), col = (p, name, src) => { p.cols.find(c => c.name === name).src = src; };
  const pr = P('Products'); pr.src = 'Material Master'; col(pr, 'SKU', 'Material No'); col(pr, 'Product_Family', 'Product Group');
  const dh = P('Demand History'); dh.src = 'Sales Orders'; col(dh, 'Month_Start', 'Order Date'); col(dh, 'SKU', 'Material No'); col(dh, 'Units_Sold', 'Order Qty');
  const iv = P('Inventory'); iv.src = 'Stock'; col(iv, 'Snapshot_Date', 'Stock Date'); col(iv, 'Item_ID', 'Material No'); col(iv, 'On_Hand_Qty', 'Unrestricted Stock'); col(iv, 'Allocated_Qty', 'Reserved');
  ['Materials', 'BOM', 'Suppliers', 'Purchase Orders', 'Production Orders'].forEach(n => { P(n).src = L.SKIP; });
  return plan;
}
const OPTS = { gbp: true, productOnly: true, salesLines: true, dates: 'ymd' };

// ---- checks on one analysis -------------------------------------------------------------------------------------------------
function checkRun(label, r, exp) {
  const R0 = r.e.result, fg = R0.fg;
  ok(fg.length === exp.products, `${label}: every product is analysed (${exp.products})`, fg.length);
  // stock values without a unit cost are held by the engine as not-a-number (an approved calculation, not changed here); what
  // matters to the customer is that every figure SHOWN is a number or "not available": the record and totals are checked below
  const bad = []; for (const x of fg) for (const k of ['sev', 'cover', 'pcover', 'd', 'm', 'av', 'score']) { const v = x[k]; if (typeof v === 'number' && !isFinite(v)) bad.push(x.id + '.' + k); }
  ok(!bad.length, `${label}: no NaN or Infinity in risk, cover, demand, available stock or health score`, bad.slice(0, 8));
  const k = r.rec.kpis; ok(Object.values(k).every(v => v === null || fin(v)), `${label}: every headline figure is a number or unknown (null), never NaN`, k);
  ok(r.F.rows.every(x => !/ undefined\b/.test(x.affected || '')), `${label}: findings never print "undefined" for a missing product name`);
  const unclassed = fg.filter(x => x.sev == null && !(x.naWhy || (x.na && x.na.length) || x.assess === 'Not Assessed'));
  ok(!unclassed.length, `${label}: every product has a risk class, or is Not Assessed with its reason`, unclassed.map(x => x.id).slice(0, 8));
  const text = JSON.stringify(r.F.rows);
  ok(r.F.rows.length > 0 && !/NaN|undefined|Infinity/.test(text), `${label}: findings are produced and contain no NaN, undefined or Infinity`, r.F.rows.map(x => x.id));
  ok(!/£0 at recorded unit cost|Suggested new orders: £0\b|sell about £0 /.test(text) && !(r.F.totals.newOrderN > 0 && r.F.totals.newOrderSpendGBP === 0) && r.F.totals.uniqueSalesGBP !== 0, `${label}: with no costs or prices, no money figure is shown as £0`, { spend: r.F.totals.newOrderSpendGBP, sales: r.F.totals.uniqueSalesGBP });
  ok(r.rec.kpis.inventoryValue === null || fin(r.rec.kpis.inventoryValue), `${label}: inventory value is a figure or unknown (null), never NaN`, r.rec.kpis.inventoryValue);
  ok(SH.recheckValid(r.rec) && r.rec.items.length === exp.products, `${label}: the analysis record is valid`);
  const dqText = JSON.stringify(R0.dq || []);
  ok(/safety|reorder|cost|price/i.test(dqText), `${label}: missing safety stock, reorder points, costs or prices are reported in data quality`, (R0.dq || []).slice(0, 3));
  return { label, products: fg.length, critical: fg.filter(x => x.sev === 3).length, highOrCritical: fg.filter(x => x.sev >= 2).length, notAssessed: fg.filter(x => x.sev == null).length,
    findings: r.F.rows.map(x => `${x.tier}: ${x.title}`), dataIssues: (R0.dq || []).filter(q => q.sev === 'High').length };
}

// ---- SupplyGraph ------------------------------------------------------------------------------------------------------------
{ const s = SRC.find(x => x.id === 'supplygraph'), dir = fetchGit(s);
  if (!dir) { blocked++; console.log(`BLOCKED: ${s.id}: could not fetch ${s.repository} at ${s.commit} (network or git unavailable)`); }
  else {
    console.log(`\n== ${s.name}\n   ${s.business}; licence ${s.licence}; commit ${s.commit.slice(0, 7)}`);
    const full = supplyGraphExport(dir), plan = supplyGraphPlan(full.wb), v = L.validate(full.wb, plan, OPTS);
    ok(v.ok, 'SupplyGraph: the customer-style export passes the matching checks (sales lines, ISO dates, products only)', v.errors);
    ok(v.warnings.some(w => /may be incomplete/.test(w)), 'SupplyGraph: the incomplete last month (data ends 9 Aug 2023) is warned about', v.warnings);
    const r = run(L.build(full.wb, plan, OPTS)), sum = checkRun('SupplyGraph Jan-Aug 2023', r, { products: full.products });
    Object.assign(sum, { salesLines: full.lines, days: full.days, stockDate: full.asAt, productsWithNoDerivedStock: full.zeroStock }); summary.push(sum);
    // a real re-check: the same business analysed at the end of May, then in August
    const may = supplyGraphExport(dir, '2023-05-31'), rm = run(L.build(may.wb, supplyGraphPlan(may.wb), OPTS)), r2 = run(L.build(full.wb, plan, OPTS));
    const c = SH.recheckCompare(rm.rec, r2.rec), sev = new Map(r2.e.result.fg.map(x => [x.id, x.sev])), was = new Map(rm.e.result.fg.map(x => [x.id, x.sev]));
    const expNew = r2.e.result.fg.filter(x => fin(x.sev) && x.sev >= 2 && !(fin(was.get(x.id)) && was.get(x.id) >= 2)).length;
    ok(c.items.compared === full.products && c.items.newRisk.length === expNew && !c.notes.some(n => /later stock date|same stock date/.test(n)), 'SupplyGraph re-check (May vs August 2023): items compared, new risks counted correctly, dates in order', { compared: c.items.compared, newRisk: c.items.newRisk.length, expNew, notes: c.notes });
    ok(c.kpis.every(k => k.change === null || fin(k.change)) && ['inventoryValue', 'excessValue', 'salesAtRisk'].every(id => c.kpis.find(k => k.key === id).change === null), 'SupplyGraph re-check: unknown money figures (no costs or prices in this data) are not compared', c.kpis.filter(k => k.unit === '£'));
    summary.push({ label: 'SupplyGraph re-check May -> Aug 2023', newRisk: c.items.newRisk.length, riskResolved: c.items.riskResolved.length, findingsResolved: c.findings.resolved.length, findingsNew: c.findings.added.length });
    // shadow (P1 revision 2): no safety stock in this data, so every product must be Not Assessed with that reason
    const sh = SHADOW.fgBuyByShadow(r.e.result, { hor: 12, reviewMonths: 1 });
    ok(sh.length === full.products && sh.every(x => x.status !== 'Not Assessed' || /safety stock|demand|lead time|available/.test(x.why)), 'SupplyGraph shadow: every product is covered; any Not Assessed row gives its reason', sh.filter(x => x.status === 'Not Assessed').slice(0, 3));
    // measurement for the safety-stock proposal (not customer-facing): the same data with SCIE-calculated safety stock
    { const rc = run(L.build(full.wb, plan, OPTS), { pol: 1 }), fg = rc.e.result.fg, sh1 = SHADOW.fgBuyByShadow(rc.e.result, { hor: 12, reviewMonths: 1 });
      ok(fg.every(x => x.sev != null || x.naWhy) && fg.filter(x => fin(x.ssU)).length >= fg.filter(x => fin(x.d) && x.d > 0).length, 'SupplyGraph with SCIE-calculated safety stock: every product with demand gets a safety stock; nothing crashes');
      // option B shadow (owner approval 11 Dec 2026, shadow only): calculated only where the data supports it
      const ob = SHADOW.ssCalcShadow(r.e.result, rc.e.result, r.mr, rc.mr), useN = k => ob.filter(x => x.use === k).length;
      ok(ob.length === full.products && useN('recorded') === 0 && ob.every(x => x.use !== 'not calculated' || x.why), 'SupplyGraph option B shadow: no safety stock recorded; each product is calculated, or not calculated with its reason', { calculated: useN('calculated'), not: useN('not calculated') });
      summary.push({ label: 'SupplyGraph option B shadow (calculate only where the data supports it)', calculated: useN('calculated'), notCalculated: useN('not calculated'), reasons: [...new Set(ob.filter(x => x.use === 'not calculated').map(x => x.why.replace(/\d+/g, 'N')))],
        caps: ob.filter(x => x.cap).reduce((o, x) => (o[x.cap] = (o[x.cap] || 0) + 1, o), {}), criticalBefore: ob.filter(x => x.sevBefore === 3).length, criticalAfter: ob.filter(x => x.sevAfter === 3).length, highOrCriticalAfter: ob.filter(x => x.sevAfter >= 2).length });
      summary.push({ label: 'SupplyGraph with SCIE-calculated safety stock (measurement for the proposal)', critical: fg.filter(x => x.sev === 3).length, highOrCritical: fg.filter(x => x.sev >= 2).length, withSafetyStock: fg.filter(x => fin(x.ssU)).length,
        findings: rc.F.rows.map(x => `${x.tier}: ${x.title}`), shadowStatuses: sh1.reduce((o, x) => (o[x.status] = (o[x.status] || 0) + 1, o), {}) }); }
    summary.push({ label: 'SupplyGraph shadow buy-by (revision 2)', statuses: sh.reduce((o, x) => (o[x.status] = (o[x.status] || 0) + 1, o), {}), reasons: [...new Set(sh.filter(x => x.why).map(x => x.why))] });
  } }
// ---- messy-export scenario from the same real data: a duplicated product code (the dataset has "POP001L12P" and
// "POP001L12P.1"; a real export would show the same code twice). SCIE must flag the duplicate, not silently merge it.
{ const s = SRC.find(x => x.id === 'supplygraph'), dir = path.join(CACHE, s.id);
  if (fs.existsSync(path.join(dir, '.git'))) {
    const ex = supplyGraphExport(dir), wb = ex.wb, strip = v => String(v).replace(/\.\d+$/, '');
    for (const n of ['Material Master', 'Sales Orders', 'Stock']) { const rows = X.utils.sheet_to_json(wb.Sheets[n], { defval: null, raw: true }).map(r => Object.assign({}, r, { 'Material No': strip(r['Material No']) })); wb.Sheets[n] = X.utils.json_to_sheet(rows); }
    const plan = supplyGraphPlan(wb), v = L.validate(wb, plan, Object.assign({}, OPTS, { sumLocations: false }));
    ok(v.warnings.some(w => /POP001L12P/.test(w) || /more than one row|duplicate/i.test(w)), 'messy export (one product code twice): the check warns about the duplicate before analysis', v.warnings.filter(w => /dup|more than one/i.test(w)));
    const r = run(L.build(wb, plan, OPTS)), dq = JSON.stringify(r.e.result.dq || []);
    ok(/POP001L12P/.test(dq) && /[Dd]uplicate/.test(dq), 'messy export: the duplicate product is reported in data quality after analysis', (r.e.result.dq || []).filter(q => /uplicate/.test(q.msg)).slice(0, 2));
    summary.push({ label: 'SupplyGraph messy export (duplicated product code)', warned: v.warnings.filter(w => /dup|more than one/i.test(w)), products: r.e.result.fg.length });
  } }
for (const s of SRC.filter(x => /^BLOCKED/.test(x.status || ''))) { blocked++; console.log(`BLOCKED: ${s.id}: ${s.status}`); }

console.log('\nSUMMARY ' + JSON.stringify(summary, null, 1));
console.log(`\npublic-data: ${pass} passed, ${fail} failed, ${blocked} source(s) blocked`);
process.exit(fail ? 1 : pass ? 0 : 3);
