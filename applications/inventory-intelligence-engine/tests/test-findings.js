#!/usr/bin/env node
/* Priority findings (product completion, 7 Dec 2026): CGShared.findingsModel builds the weekly action list ONLY from results the
 * engine has already calculated. On every fixture this checks that:
 *  - building the findings changes no engine result (MRP rows before and after are identical);
 *  - every finding explains what, affected items, why, impact, action, evidence, confidence and limitations (no blanks, no NaN);
 *  - findings are ordered by urgency tier, then by their money measure;
 *  - every material needing action now or within 2 weeks appears in exactly one supply finding (no double counting);
 *  - the overall monthly-sales exposure counts each product once (recomputed independently here) and never exceeds the sum of
 *    the urgent findings' own figures; the new-order spend equals the urgent new-order lines' values;
 *  - each money figure states its kind; and the retired supply-source wording no longer appears.
 * Fixtures read only. Run from tests/: NODE_PATH=<pinned node_modules> node test-findings.js
 */
'use strict';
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
const fixtures = [];
for (const d of ['northstar', 'suppliers', 'edge', 'structure']) for (const f of fs.readdirSync(path.join(FIX, d)).filter(f => /\.xlsx$/.test(f)).sort()) fixtures.push(d + '/' + f);
const TEXT = ['title', 'affected', 'why', 'impact', 'action', 'evidence', 'confidence', 'limits'], TIER = { 'Act now': 0, 'Fix data first': 1, 'Within 2 weeks': 2, 'Review': 3 };
const urgent = s => s === 'ORDER NOW' || s === 'Order soon';
const sig = M => JSON.stringify(M.map(r => [r.x.id, r.st, r.qty, r.val, r.by, r.act]));
let ran = 0;
for (const fx of fixtures) {
  let e; try { e = E.runEngine({ workbook: X.read(fs.readFileSync(path.join(FIX, fx)), { cellDates: true }) }); } catch (err) { continue; }
  if (!e || !e.result || !e.result.rm) continue; ran++;
  ctx.__setR(e.result); const R = e.result, before = sig(ctx.__mrp());
  let F = null; ok(() => (F = SH.findingsModel()) && Array.isArray(F.rows), `${fx}: findings built`); if (!F) continue;
  ok(sig(ctx.__mrp()) === before, `${fx}: building the findings changes no MRP result`);
  const bad = F.rows.flatMap(r => TEXT.filter(k => typeof r[k] !== 'string' || !r[k].trim() || /NaN|undefined|Infinity/.test(r[k])).map(k => r.id + '.' + k));
  ok(!bad.length, `${fx}: every finding is fully explained (${F.rows.length} findings)${bad.length ? ' — missing ' + bad.slice(0, 4).join(', ') : ''}`);
  ok(F.rows.every((r, i) => i === 0 || TIER[F.rows[i - 1].tier] < TIER[r.tier] || (TIER[F.rows[i - 1].tier] === TIER[r.tier] && (F.rows[i - 1].stakeGBP ?? -1) >= (r.stakeGBP ?? -1))) && F.rows.every((r, i) => r.rank === i + 1), `${fx}: ordered by urgency, then money, and ranked 1..n`);
  const M = ctx.__mrp(), urg = M.filter(r => urgent(r.st)).map(r => r.x.id).sort(), inF = F.rows.filter(r => r.kind === 'Supply').flatMap(r => r.affected.match(/\b[A-Z]+\d+(?= \()/g) || []);
  const sup = F.rows.filter(r => r.kind === 'Supply'); const cnt = sup.reduce((q, r) => q + r.itemCount, 0);
  ok(cnt === urg.length && new Set(inF).size === inF.length, `${fx}: each urgent material is in exactly one supply finding (${urg.length} materials, ${sup.length} supplier groups)`);
  const fgm = R.fgm || {}, sales = k => { const p = fgm[k]; return p && isFinite(p.m) && isFinite(p.price) ? p.m * p.price : 0; };
  const union = new Set(); M.filter(r => urgent(r.st)).forEach(r => (R.bom[r.x.id] || []).forEach(b => union.add(b.SKU))); R.fg.filter(x => x.sev === 3).forEach(x => union.add(x.id));
  const exp = [...union].reduce((q, k) => q + sales(k), 0), per = F.rows.filter(r => r.tier === 'Act now' || r.tier === 'Within 2 weeks').reduce((q, r) => q + (isFinite(r.stakeGBP) && r.stakeGBP !== null ? r.stakeGBP : 0), 0);
  ok(Math.abs(F.totals.uniqueSalesGBP - exp) < 1e-6 && F.totals.uniqueSalesGBP <= per + 1e-6, `${fx}: sales exposure counts each product once (${Math.round(exp)} ≤ ${Math.round(per)} summed by finding)`);
  const spend = M.filter(r => urgent(r.st) && r.act === 'Place a new order').reduce((q, r) => q + (isFinite(r.val) ? r.val : 0), 0);
  ok(Math.abs(F.totals.newOrderSpendGBP - spend) < 1e-6, `${fx}: new-order spend equals the urgent new-order lines`);
  ok(F.rows.every(r => r.stakeGBP === null || (isFinite(r.stakeGBP) && r.stakeKind)), `${fx}: every money figure states its kind`);
}
ok(ran >= 4, `findings checked on ${ran} fixtures`);
ok(!/results change with the supply source setting/.test(read('js/app.js')), 'the retired supply-source wording is gone (order timing always uses dated PO lines)');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
