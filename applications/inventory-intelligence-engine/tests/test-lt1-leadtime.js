#!/usr/bin/env node
/* LT-1 regression test (owner approval 6 Dec 2026, integration approved 7 Dec 2026).
 *
 * LT-1: a material's lead time is the mean of its own actual order-to-receipt times (Received_Date - Order_Date) over purchase
 * orders received in the 12 months before the snapshot, 0 to 365 days after the order, when there are at least 4. Otherwise the
 * previous rule (stated lead time, else supplier standard, plus average supplier lateness) is used. Setting ltMat (settings
 * screen, "Supply and lead times") switches it: 1 on (default), 0 off = the previous rule exactly.
 * Checks:
 *  A  the setting is on the settings screen (0/1, whole numbers) and is a valid engine setting;
 *  B  with ltMat 0, no material uses the new rule and forecast confidence, confidence areas and client questions equal the
 *     approved Tag-11 confidence snapshot (v0.7-confidence-20261121T075533Z.json) for every fixture: nothing partly active;
 *  C  with ltMat 1, every material with at least 4 qualifying deliveries uses their mean (recomputed here from the Purchase
 *     Orders sheet; tolerance 0.05 day for date reading across time zones) and every other material keeps its ltMat-0 value;
 *  D  a run with ltMat 0 does not leave the setting off for the next run.
 * Engine-level; fixtures read only. Run from tests/:  NODE_PATH=<pinned test node_modules> node test-lt1-leadtime.js
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..'), DAY = 864e5, FIX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const ok = (c, m) => { let v = false, why = '';
  try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message ? e.message : String(e)) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + (typeof m === 'function' ? m() : m) + why); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') + ';globalThis.__E=CGEngine;globalThis.__S=SETDEF;globalThis.__C=CFG;', ctx, { filename: 'engine' });
const X = ctx.XLSX, E = ctx.__E;
const SNAP = JSON.parse(fs.readFileSync(path.join(__dirname, 'snapshots', 'v0.7-confidence-20261121T075533Z.json'), 'utf8'));
const norm = v => JSON.stringify(JSON.parse(JSON.stringify(v)));
const wb = r => X.read(fs.readFileSync(path.join(FIX, r)), { cellDates: true });
const isD = v => v instanceof Date || (v && typeof v.getTime === 'function' && isFinite(v.getTime()));

// A: settings screen and engine setting
const def = ctx.__S.find(d => d[0] === 'ltMat');
ok(def && def[2] === 0 && def[3] === 1 && def[4] === 1 && def[5] === 'Supply and lead times', 'settings screen: "ltMat" listed under Supply and lead times, range 0 to 1, step 1');
ok(/'late','ltMat','fcMinN'/.test(read('js/app.js')), 'settings screen: ltMat is rounded to a whole number when applied');
ok(ctx.__C.ltMat === 1, 'default: LT-1 on (ltMat 1)');
ok(() => { E.runEngine({ workbook: wb('edge/scenario-combined.xlsx'), settings: { ltMat: 0 } }); return true; }, 'engine accepts ltMat as a setting');

let switched = 0;
for (const r of Object.keys(SNAP.fixtures)) {
  const off = E.runEngine({ workbook: wb(r), settings: { ltMat: 0 } }), on = E.runEngine({ workbook: wb(r) });
  // B: off = previous rule, nothing partly active
  ok(off.result.rm.every(x => !/material delivery history/.test(x.ltInfo.label) && !('prev' in x.ltInfo) && !('nMat' in x.ltInfo) && x.lt === x.ltInfo.value),
    `${r}: ltMat 0, no material uses the new rule`);
  const d = SNAP.sections.filter(s => norm(off[s]) !== norm(SNAP.fixtures[r][s]));
  ok(d.length === 0, `${r}: ltMat 0, confidence sections equal the approved snapshot (${d.join(', ') || 'all 3 identical'})`);
  // C: on = mean of qualifying deliveries, else unchanged
  const w = wb(r), po = w.Sheets['Purchase Orders'] ? X.utils.sheet_to_json(w.Sheets['Purchase Orders'], { raw: true }) : [], S = +on.result.snap, by = {};
  for (const p of po) { if (!isD(p.Order_Date) || !isD(p.Received_Date)) continue; const o = +p.Order_Date, rc = +p.Received_Date;
    if (rc > S || rc < S - 365 * DAY) continue; const dd = (rc - o) / DAY; if (dd < 0 || dd > 365) continue; (by[p.Material_ID] = by[p.Material_ID] || []).push(dd); }
  const offLt = Object.fromEntries(off.result.rm.map(x => [x.id, x.lt]));
  const bad = on.result.rm.filter(x => { const a = by[x.id] || []; if (a.length >= 4) { switched++; const m = a.reduce((s, v) => s + v, 0) / a.length;
      return !(Math.abs(x.lt - m) <= 0.05 && x.ltInfo.label === 'Calculated (material delivery history)' && x.ltInfo.nMat === a.length && x.ltInfo.prev === offLt[x.id]); }
    return !(x.lt === offLt[x.id] || (Number.isNaN(x.lt) && Number.isNaN(offLt[x.id]))) || /material delivery history/.test(x.ltInfo.label); }).map(x => x.id);
  ok(bad.length === 0, `${r}: ltMat 1, qualifying materials use their delivery mean and the rest are unchanged (${bad.slice(0, 5).join(', ') || 'none differ'})`);
}
ok(switched > 0, `the fixtures exercise the new rule (${switched} material-fixture cases with at least 4 deliveries)`);
// D: no leakage of the override
ok(ctx.__C.ltMat === 1 && E.runEngine({ workbook: wb('edge/scenario-combined.xlsx') }).result.rm.some(x => /material delivery history/.test(x.ltInfo.label)),
  'after a run with ltMat 0, the next default run uses LT-1 again (setting restored)');

console.log(`\nlt1-leadtime: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
