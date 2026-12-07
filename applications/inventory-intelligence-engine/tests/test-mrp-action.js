#!/usr/bin/env node
/* MRP action wording (owner approval 7 Dec 2026): every MRP line carries a plain-English action DERIVED from its status, suggested
 * quantity and dated open orders, without changing any status, date, quantity or value.
 *  - urgent (ORDER NOW / Order soon) with a suggested quantity  -> "Place a new order" (the quantity is quoted);
 *  - urgent with no suggested quantity and an open order expected after stock reaches the safety buffer
 *                                                                -> "Bring forward an existing order" (that order is named);
 *  - urgent with no suggested quantity and no late open order   -> "Review: no new quantity calculated";
 *  - Covered -> "Existing supply sufficient"; Plan -> "No action yet"; Not Assessed -> "Not Assessed".
 * Checked on every fixture, on a Northstar variant with one late open order added in memory, on the classic MRP tab and on the
 * service-level panel wording (raw materials). Fixtures read only. Run from tests/: NODE_PATH=<pinned node_modules> node test-mrp-action.js
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..'), FIX = path.join(__dirname, 'fixtures'), DAY = 864e5;
let pass = 0, fail = 0;
const ok = (c, m) => { let v = false, why = '';
  try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message ? e.message : String(e)) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + (typeof m === 'function' ? m() : m) + why); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__V=views;globalThis.__setR=r=>{R=r};', ctx, { filename: 'engine' });
const X = ctx.XLSX, E = ctx.__E, V = ctx.__V, CDate = vm.runInContext('Date', ctx);   // dates must come from the engine's realm
const urgent = s => s === 'ORDER NOW' || s === 'Order soon';
const expected = r => !urgent(r.st) ? ({ Covered: 'Existing supply sufficient', Plan: 'No action yet' })[r.st] || 'Not Assessed'
  : r.qty > 0 ? 'Place a new order' : null;
const fixtures = [];
for (const d of ['northstar', 'suppliers', 'edge', 'structure']) for (const f of fs.readdirSync(path.join(FIX, d)).filter(f => /\.xlsx$/.test(f)).sort()) fixtures.push(d + '/' + f);

// A: every fixture, every line: the action matches status and quantity; nothing else is touched
let lines = 0, bad = [];
for (const r0 of fixtures) {
  const e = E.runEngine({ workbook: X.read(fs.readFileSync(path.join(FIX, r0)), { cellDates: true }) });
  for (const r of e.mrp) { lines++; const want = expected(r);
    const okAct = want ? r.act === want : (r.act === 'Bring forward an existing order' || r.act === 'Review: no new quantity calculated');
    if (!okAct || typeof r.actWhy !== 'string' || !r.actWhy) bad.push(r0 + ':' + r.x.id + ' ' + r.st + '/' + r.qty + ' -> ' + r.act); }
}
ok(lines > 0 && bad.length === 0, `all ${fixtures.length} fixtures (${lines} MRP lines): action matches status and suggested quantity (${bad.slice(0, 3).join('; ') || 'none wrong'})`);

// B: Northstar with one open order for RM001 that covers the quantity but is promised 60 days out
const NS = fs.readFileSync(path.join(FIX, 'northstar', 'Chain_Genius_Project_001_Northstar_Dataset_1.xlsx'));
const base = E.runEngine({ workbook: X.read(NS, { cellDates: true }) }), b1 = base.mrp.find(r => r.x.id === 'RM001');
ok(b1 && b1.st === 'ORDER NOW' && b1.qty > 0 && b1.act === 'Place a new order' && b1.actWhy.includes(Math.round(b1.qty).toLocaleString('en-GB')), 'Northstar RM001: ORDER NOW with a suggested quantity -> "Place a new order", quantity quoted');
const w = X.read(NS, { cellDates: true }), snap = +base.result.snap, po = X.utils.sheet_to_json(w.Sheets['Purchase Orders'], { raw: true });
po.push({ PO_ID: 'POTEST-LATE', Supplier_ID: b1.x.sup, Material_ID: 'RM001', Order_Date: new CDate(snap - 10 * DAY), Promised_Date: new CDate(snap + 60 * DAY),
  Ordered_Qty: Math.ceil(b1.gross * 10), Received_Qty: 0, Unit_Cost_GBP: b1.x.cost, PO_Status: 'Open' });
w.Sheets['Purchase Orders'] = X.utils.json_to_sheet(po);
const wb2 = X.read(X.write(w, { type: 'array', bookType: 'xlsx', cellDates: true }), { cellDates: true });
const e2 = E.runEngine({ workbook: wb2 }), r2 = e2.mrp.find(r => r.x.id === 'RM001');
ok(r2.st === 'ORDER NOW' && r2.qty === 0, `variant: RM001 still ORDER NOW (act-by ${r2.by}) with no new quantity (${r2.qty}) because the open order covers it`);
ok(r2.act === 'Bring forward an existing order' && r2.actWhy.includes('POTEST-LATE') && /deliver earlier/.test(r2.actWhy) && /has not calculated/.test(r2.actWhy), 'variant: action "Bring forward an existing order", names POTEST-LATE, says to ask for earlier delivery and that a bridging quantity is not calculated');
ok(r2.obDays + r2.x.lt < 60 + (r2.slipDays || 0), 'variant: the named order is expected after the date stock reaches the safety buffer');
const others = e2.mrp.filter(r => r.x.id !== 'RM001'), same = others.every(r => { const o = base.mrp.find(q => q.x.id === r.x.id); return o.st === r.st && o.qty === r.qty && o.by === r.by && o.act === r.act; });
ok(same, 'variant: every other material keeps its status, quantity, act-by and action');

// C: classic MRP tab shows the action and the split of the order-now count
ctx.__setR(e2.result);
const html = V.MRP(), txt = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
ok(/>Action</.test(html) && txt.includes('Bring forward an existing order') && txt.includes('Place a new order'), 'MRP tab: Action column shows "Bring forward an existing order" and "Place a new order"');
ok(/need a new order, 1 an existing order brought forward/.test(txt), 'MRP tab: the Order now card says how many need a new order and how many an existing order brought forward');
ok(!/stock-out date minus risk-adjusted lead time/.test(txt) && /stock is still above the safety buffer when it arrives/.test(txt), 'MRP tab: the method note describes the safety-stock act-by rule');

// D: service-level panel speaks of raw materials and says finished goods are not included
ctx.__setR(base.result);
const p = V.Settings.panel(1.28).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
ok(/raw-material safety buffer now £319,252/.test(p) && /Raw materials included 100/.test(p) && /finished-goods safety stock, which these totals do not include/.test(p), 'service-level panel: raw-material wording and the finished-goods note');

console.log(`\nmrp-action: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
