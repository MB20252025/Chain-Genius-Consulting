#!/usr/bin/env node
/* Priority findings (product completion, 7 Dec 2026; tiers and ranking revised the same day). CGShared.findingsModel builds the
 * weekly action list ONLY from results the engine has already calculated. These checks test behaviour and arithmetic, not screens.
 * On every fixture:
 *  - building the findings changes no engine result (MRP rows identical before and after);
 *  - every finding explains what, affected, why, impact, action, evidence, confidence and limitations (no blanks, NaN or undefined);
 *  - TIERS come only from the MRP act-by days: Act now = today or passed, Act this week = 1-7 days, Monitor = 8-14 days; every
 *    material needing action within 2 weeks is in exactly one supply finding (no double counting, none dropped);
 *  - each listed material's money is recomputed here: products' monthly sales from R.fgm and the BOM; purchasing value = quantity ×
 *    recorded unit cost; each finding's spend is the sum of its new-order lines;
 *  - RANKING: tier, then confidence band (High/Medium before Low/Not rated), then the ranking money (for supply, the largest single
 *    material's products' sales), then most overdue; ranks run 1..n and the Overview shows the first five;
 *  - TOTALS: sales exposure counts each product once (recomputed independently) and never exceeds the sum over findings; its share
 *    of total monthly sales is consistent; new-order spend and excess equal the engine's own lines and totals.
 * On the fictional Northstar workbook the three headline figures are also rebuilt from the RAW workbook rows (Demand History,
 * Products, BOM, Inventory) with this file's own arithmetic. Fixtures are read only.
 * Run from tests/: NODE_PATH=<pinned node_modules> node test-findings.js
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..'), FIX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const ok = (c, m) => { let v = false, why = '';
  try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message ? e.message : String(e)) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why); };
const near = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};globalThis.__mrp=()=>mrp();', ctx, { filename: 'engine' });
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S;
const fixtures = [];
for (const d of ['northstar', 'suppliers', 'edge', 'structure']) for (const f of fs.readdirSync(path.join(FIX, d)).filter(f => /\.xlsx$/.test(f)).sort()) fixtures.push(d + '/' + f);
const TEXT = ['title', 'affected', 'why', 'impact', 'action', 'evidence', 'confidence', 'limits'], TIER = { 'Act now': 0, 'Act this week': 1, 'Monitor': 2 };
const urgent = s => s === 'ORDER NOW' || s === 'Order soon', tierOf = d => d <= 0 ? 'Act now' : d <= 7 ? 'Act this week' : 'Monitor';
const CB = c => (c === 'High' || c === 'Medium' ? 0 : 1), num = v => typeof v === 'number' && isFinite(v);
const sig = M => JSON.stringify(M.map(r => [r.x.id, r.st, r.qty, r.val, r.by, r.act, r.obDays]));
let ran = 0;
for (const fx of fixtures) {
  let e; try { e = E.runEngine({ workbook: X.read(fs.readFileSync(path.join(FIX, fx)), { cellDates: true }) }); } catch (err) { continue; }
  if (!e || !e.result || !e.result.rm) continue; ran++;
  ctx.__setR(e.result); const R = e.result, before = sig(ctx.__mrp());
  let F = null; ok(() => (F = SH.findingsModel()) && Array.isArray(F.rows), `${fx}: findings built`); if (!F) continue;
  const M = ctx.__mrp();
  ok(sig(M) === before, `${fx}: building the findings changes no MRP result`);
  const bad = F.rows.flatMap(r => TEXT.filter(k => typeof r[k] !== 'string' || !r[k].trim() || /NaN|undefined|Infinity/.test(r[k])).map(k => r.id + '.' + k));
  ok(!bad.length, `${fx}: every finding is fully explained (${F.rows.length} findings)${bad.length ? ' — missing ' + bad.slice(0, 4).join(', ') : ''}`);
  // tiers and completeness of the material lists
  const sup = F.rows.filter(r => r.kind === 'Supply'), items = sup.flatMap(r => r.items.map(i => ({ i, t: r.tier })));
  const urg = M.filter(r => urgent(r.st) && num(r.obDays)), ids = items.map(x => x.i.id);
  ok(ids.length === urg.length && new Set(ids).size === ids.length && urg.every(r => ids.includes(r.x.id)), `${fx}: each of the ${urg.length} materials needing action within 2 weeks is in exactly one supply finding`);
  ok(items.every(({ i, t }) => t === tierOf(i.obDays) && M.find(r => r.x.id === i.id).obDays === i.obDays) && sup.every(r => r.itemCount === r.items.length), `${fx}: tiers follow the MRP act-by days (today or passed / 1-7 / 8-14)`);
  // money per material and per finding, recomputed
  const fgm = R.fgm || {}, sales = k => { const p = fgm[k]; return p && num(p.m) && num(p.price) ? p.m * p.price : 0; };
  const itemOk = items.every(({ i }) => { const r = M.find(q => q.x.id === i.id), ps = [...new Set((R.bom[i.id] || []).map(b => b.SKU))];
    return near(i.salesGBP, ps.reduce((a, k) => a + sales(k), 0)) && (i.valGBP === null ? !num(r.val) : near(i.valGBP, r.qty * r.x.cost)) && i.act === r.act && i.sup === (r.x.sup || ''); });
  ok(itemOk, `${fx}: each material's products' sales, purchasing value (qty × unit cost), action and supplier match the engine`);
  ok(sup.every(r => near(r.rankGBP, Math.max(...r.items.map(i => i.salesGBP))) && (r.spendGBP === null || near(r.spendGBP, r.items.filter(i => i.act === 'Place a new order').reduce((a, i) => a + i.valGBP, 0)))), `${fx}: supply ranking money is the largest single material; finding spend is the sum of its new orders`);
  ok(F.rows.filter(r => r.kind === 'Supply' || r.kind === 'Stock').every(r => { const ps = r.kind === 'Supply' ? [...new Set(r.items.flatMap(i => i.products))] : r.products; return near(r.stakeGBP, ps.reduce((a, k) => a + sales(k), 0)) && r.products.length === ps.length; }), `${fx}: within each finding a product shared by several materials is counted once`);
  // ranking
  const key = r => [TIER[r.tier], CB(r.confidence), -(num(r.rankGBP) ? r.rankGBP : -1)];
  ok(F.rows.every((r, i) => { if (!i) return true; const a = key(F.rows[i - 1]), b = key(r); for (let k = 0; k < 3; k++) { if (a[k] < b[k]) return true; if (a[k] > b[k]) return false; } return true; }) && F.rows.every((r, i) => r.rank === i + 1), `${fx}: ordered by tier, confidence band, then money; ranked 1..n`);
  ok(F.top.length === Math.min(5, F.rows.length) && F.top.every((r, i) => r === F.rows[i]), `${fx}: Overview shows the first five findings`);
  // totals
  const union = new Set(); urg.forEach(r => (R.bom[r.x.id] || []).forEach(b => union.add(b.SKU))); R.fg.filter(x => x.sev === 3).forEach(x => union.add(x.id));
  const exp = [...union].reduce((a, k) => a + sales(k), 0), per = F.rows.filter(r => r.kind === 'Supply' || r.kind === 'Stock').reduce((a, r) => a + (num(r.stakeGBP) ? r.stakeGBP : 0), 0);
  ok(near(F.totals.uniqueSalesGBP, exp) && F.totals.uniqueProducts === union.size && F.totals.uniqueSalesGBP <= per + 1e-6, `${fx}: sales exposure counts each of ${union.size} products once (£${Math.round(exp)} ≤ £${Math.round(per)} summed by finding)`);
  const all = Object.keys(fgm).reduce((a, k) => a + sales(k), 0);
  ok(near(F.totals.totalSalesGBP, all) && (all > 0 ? near(F.totals.salesSharePct, 100 * exp / all) : F.totals.salesSharePct === null), `${fx}: share of total monthly sales is consistent`);
  ok(near(F.totals.newOrderSpendGBP, urg.filter(r => r.act === 'Place a new order').reduce((a, r) => a + (num(r.val) ? r.val : 0), 0)), `${fx}: new-order spend equals the engine's urgent new-order lines`);
  ok(F.totals.excessGBP === null ? !(R.exV > 0) : near(F.totals.excessGBP, [...R.fg, ...R.rm].reduce((a, x) => a + (num(x.exVal) ? x.exVal : 0), 0)), `${fx}: excess equals the sum of item excess values`);
  ok(F.rows.every(r => r.stakeGBP === null || (num(r.stakeGBP) && r.stakeKind)), `${fx}: every money figure states its kind`);
}
ok(ran >= 4, `findings checked on ${ran} fixtures`);
// Northstar (fictional): the three headline figures rebuilt from the RAW workbook rows with this file's own arithmetic
{
  const WB = path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx'), wb = X.read(fs.readFileSync(WB), { cellDates: true }), sh = n => X.utils.sheet_to_json(wb.Sheets[n], { defval: null });
  const e = E.runEngine({ workbook: X.read(fs.readFileSync(WB), { cellDates: true }) }); ctx.__setR(e.result); const F = SH.findingsModel(), M = ctx.__mrp();
  const P = sh('Products'), D = sh('Demand History'), I = sh('Inventory'), B = sh('BOM');
  const snap = new Date(Math.max(...I.map(r => +new Date(r.Snapshot_Date)))), ym = d => { d = new Date(d); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }, sY = ym(snap);
  const mU = {}; for (const p of P) { const rs = D.filter(r => r.SKU === p.SKU && ym(r.Month_Start) > sY - 12 && ym(r.Month_Start) <= sY && r.Units_Sold != null); mU[p.SKU] = rs.length ? rs.reduce((a, r) => a + r.Units_Sold, 0) / rs.length : null; }
  const price = Object.fromEntries(P.map(p => [p.SKU, p.Selling_Price_GBP])), urgIds = new Set(M.filter(r => urgent(r.st)).map(r => r.x.id));
  const prods = new Set(B.filter(b => urgIds.has(b.Material_ID)).map(b => b.SKU)); e.result.fg.filter(x => x.sev === 3).forEach(x => prods.add(x.id));
  const expo = [...prods].reduce((a, k) => a + (mU[k] || 0) * (price[k] || 0), 0);
  ok(near(F.totals.uniqueSalesGBP, expo) && Math.round(expo) === 1010247, `Northstar raw rows: monthly sales of products affected £${Math.round(expo)} (12 calendar months to ${snap.toISOString().slice(0, 10)}, units × selling price, each product once)`);
  const cost = Object.fromEntries(I.map(r => [r.Item_ID, r.Unit_Cost_GBP])), spend = M.filter(r => urgent(r.st) && r.act === 'Place a new order').reduce((a, r) => a + r.qty * cost[r.x.id], 0);
  ok(near(F.totals.newOrderSpendGBP, spend) && Math.round(spend) === 1988107, `Northstar raw rows: suggested purchasing value £${Math.round(spend)} (quantity × Inventory unit cost)`);
  const DPM = 365 / 12, bomBy = {}; B.forEach(b => (bomBy[b.Material_ID] = bomBy[b.Material_ID] || []).push(b)); let ex = 0;
  for (const r of I) { const av = (r.Usable_On_Hand_Qty ?? r.On_Hand_Qty) - r.Allocated_Qty; let m;
    if (price[r.Item_ID] !== undefined) m = mU[r.Item_ID]; else { const bl = bomBy[r.Item_ID] || []; m = bl.some(b => mU[b.SKU] == null) ? null : bl.reduce((a, b) => a + mU[b.SKU] * b.Qty_Per_Finished_Unit * (1 + (b.Scrap_Factor_Pct || 0)), 0); }
    if (m == null || !isFinite(av)) continue; const d = m / DPM; ex += (d > 0 ? Math.max(0, av - 90 * d) : Math.max(0, av)) * r.Unit_Cost_GBP; }
  ok(near(F.totals.excessGBP, ex) && Math.round(ex) === 106934, `Northstar raw rows: potential excess stock value £${Math.round(ex)} (available above 90 days of average demand × unit cost)`);
}
// wording
ok(!/results change with the supply source setting/.test(read('js/app.js')), 'the retired supply-source wording is gone (order timing always uses dated PO lines)');
ok(/customer-recorded safety stock is blank \(not treated as zero\)/.test(read('js/calculations.js')) && !/\['SS wb'|\['SS calc'|'Safety \(workbook\)'/.test(read('js/app.js')) && !/label: 'SS \(|Safety stock \(workbook\)|Safety stock \(calculated\)/.test(read('js/views/areas.js')), 'safety-stock figures are labelled customer-recorded or SCIE-calculated; a blank is never shown as zero');
console.log(`\nfindings: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
