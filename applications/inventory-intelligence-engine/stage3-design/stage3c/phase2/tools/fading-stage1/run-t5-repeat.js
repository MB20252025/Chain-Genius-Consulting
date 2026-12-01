// Fading Stage 1 v3, T5 addition: repeated-gap series through the UNCHANGED CGProfile.profile. SYNTHETIC. Writes only to stdout.
// Series (constant demand, so CV2 = 0 and no outliers; the segment then depends on the lifecycle rules and ADI only):
//   R4-r: 20 months at rate r, then 4 cycles of (6 zero months, 1 month at r)  -> 48 months
//   R2-r: 34 months at rate r, then 2 cycles                                    -> 48 months      r = 10 and 100
// For every cut from the first zero month to the end, the engine's segment and reason are recorded. The expected segment is NOT
// produced here: t5-repeat-oracle.py derives it independently from the rule text and compares. Depends on: js/ (read only).
// Usage: node run-t5-repeat.js > ../../fading-stage1/v3-t5-repeat-engine.json
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(process.env.SCIE_APP || path.join(__dirname, '../../../../..')), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const ctx = vm.createContext({ console, Math, Date, JSON, Intl, WeakMap, Set }); vm.runInContext(js('calculations.js') + '\n;' + js('forecasting.js') + '\n;this.__P=CGProfile;', ctx);
const mk = (reg, cyc, r) => { const v = new Array(reg).fill(r); for (let c = 0; c < cyc; c++) { for (let i = 0; i < 6; i++) v.push(0); v.push(r); } return v; };
const out = [];
for (const [name, reg, cyc] of [['R4', 20, 4], ['R2', 34, 2]]) for (const r of [10, 100]) { const v = mk(reg, cyc, r);
  for (let n = reg + 1; n <= v.length; n++) { const P = ctx.__P.profile(v.slice(0, n)); out.push({ series: name + '-' + r, months: n, lastMonth: n - 1, lastValue: v[n - 1], segment: P.segment, why: P.why, values: v.slice(0, n) }); } }
console.log(JSON.stringify(out));
