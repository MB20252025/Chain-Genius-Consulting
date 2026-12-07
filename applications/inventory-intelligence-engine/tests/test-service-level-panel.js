#!/usr/bin/env node
/* Service-level decision panel (owner approval 7 Dec 2026): the figures it shows before a service-level change is applied.
 * Northstar, calculated safety buffer at unit cost: z 1.65 (about 95%) £319,252; z 1.28 (about 90%) £247,663; z 2.05 (about 98%)
 * £396,647, each also recomputed here by running the engine at that z (the buffer scales exactly with z). Lowering shows the trade-off,
 * real materials from the data and the confirmation buttons when a confirmation is pending; raising shows no "less protection" list;
 * the note says which safety stock drives order dates. The confirmation itself (a lower setting is never applied without it) is a
 * browser behaviour, recorded in V07-TEST-RECORD.md. Engine and panel only; fixture read only.
 * Run from tests/:  NODE_PATH=<pinned test node_modules> node test-service-level-panel.js
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { let v = false, why = '';
  try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message ? e.message : String(e)) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + (typeof m === 'function' ? m() : m) + why); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__V=views;globalThis.__C=CFG;globalThis.__setR=r=>{R=r};', ctx, { filename: 'engine' });
const X = ctx.XLSX, E = ctx.__E, V = ctx.__V, C = ctx.__C;
const wb = () => X.read(fs.readFileSync(path.join(__dirname, 'fixtures', 'northstar', 'Chain_Genius_Project_001_Northstar_Dataset_1.xlsx')), { cellDates: true });
const buf = z => E.runEngine({ workbook: wb(), settings: { z } }).result.rm.reduce((a, x) => a + (isFinite(x.ssR) && isFinite(x.cost) ? x.ssR * x.cost : 0), 0);
const gbp = n => '£' + Math.round(n).toLocaleString('en-GB');
const plain = h => h.replace(/<[^>]+>/g, ' ').replace(/&rarr;/g, '→').replace(/\s+/g, ' ');

ok(C.z === 1.65 && C.pol === 0, 'defaults: z 1.65, policy driving risk 0');
const b95 = buf(1.65), b90 = buf(1.28), b98 = buf(2.05);
ok(gbp(b95) === '£319,252' && gbp(b90) === '£247,663' && gbp(b98) === '£396,647', `Northstar buffers by recalculation: ${gbp(b90)}, ${gbp(b95)}, ${gbp(b98)}`);
ctx.__setR(E.runEngine({ workbook: wb() }).result);
const low = plain(V.Settings.panel(1.28)), lowPend = plain(V.Settings.panel(1.28, 'rc')), high = plain(V.Settings.panel(2.05)), same = V.Settings.panel(1.65);
ok(low.includes('z 1.65 (about 95%) → z 1.28 (about 90%)'), 'lowering: current and proposed setting shown with approximate %');
ok(low.includes('Calculated raw-material safety buffer now £319,252') && low.includes('at the proposed setting £247,663'), 'lowering: current and new buffer equal the recalculated values');
ok(low.includes('Difference −£71,590 (−22%)'), 'lowering: difference in £ and %');
ok(low.includes('Raw materials included 100') && low.includes('buffer cannot be calculated 0'), 'lowering: raw materials included and not calculable (wording corrected 7 Dec 2026: totals are raw materials only)');
ok(/less protection/.test(low) && /does not guarantee/.test(low) && /not savings/.test(low), 'lowering: trade-off, no guarantee, not savings');
ok(/Where you would have less protection/.test(low) && /RM\d+ .*-day lead time/.test(low), 'lowering: real materials from the data with lead times');
ok(/workbook/.test(low) && /Policy driving risk/.test(low), 'policy 0: says order timing uses the workbook safety stock');
ok(!/slc/.test(V.Settings.panel(1.28)) && /id="slc"/.test(V.Settings.panel(1.28, 'rc')) && /Confirm lower service level/.test(lowPend), 'confirmation buttons appear only when a lower setting is pending');
ok(high.includes('£396,647') && !/Where you would have less protection/.test(high), 'raising: new buffer shown, no less-protection list');
ok(same === '', 'unchanged setting: no panel');

console.log(`\nservice-level-panel: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
