// Fading Stage 1, T5: the two EXISTING detection routes (CGProfile.profile, unchanged), boundaries, missing months, returning demand,
// precedence and the automatic exits. Expected segments are worked out BY HAND from the rules in forecasting.js lines 158-170
// (TH: fadeMin 5, fadeAdi 4, collapse 0.25, adi 1.32, cv2 0.49, minU 12, minD 4, win 24, newM 6), not from the code's output.
// Usage: node run-t5-detection.js > out.json   (exit 1 if any case differs)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(process.env.SCIE_APP || path.join(__dirname, '../../../../..')), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const ctx = vm.createContext({ console, Math, Date, JSON, Intl, WeakMap, Set }); vm.runInContext(js('calculations.js') + '\n;' + js('forecasting.js') + '\n;this.__P=CGProfile;', ctx);
const rep = (v, n) => new Array(n).fill(v), alt = (a, b, n) => Array.from({ length: n }, (_, i) => i % 2 ? b : a);
const C = [
  // zero route, regular demand before (ADI before = 1, threshold max(5, ceil(4 x 1)) = 5)
  ['Z1 regular, 4 trailing zeros (one short)', rep(10, 24).concat(rep(0, 4)), {}, 'Fast & steady', null],
  ['Z2 regular, 5 trailing zeros (boundary)', rep(10, 24).concat(rep(0, 5)), {}, 'Fading', /last 5 recorded months are all zero/],
  // zero route, intermittent before (alternating, ADI before = 2, threshold max(5, 8) = 8); the collapse route does not apply (pr ADI 2 > 1.32)
  ['Z3 intermittent, 7 trailing zeros (one short)', alt(10, 0, 23).concat(rep(0, 7)), {}, 'Occasional', null],
  ['Z4 intermittent, 8 trailing zeros (boundary)', alt(10, 0, 23).concat(rep(0, 8)), {}, 'Fading', /last 8 recorded months/],
  // missing months: nulls are skipped (neither break nor extend the run)
  ['M1 regular, zeros with a blank inside the run (5 recorded zeros)', rep(10, 24).concat([0, 0, null, 0, 0, 0]), {}, 'Fading', /last 5 recorded/],
  ['M2 regular, 5 zeros then a trailing blank', rep(10, 24).concat(rep(0, 5), [null]), {}, 'Fading', /last 5 recorded/],
  ['M3 regular, 4 recorded zeros among blanks', rep(10, 24).concat([0, 0, null, null, 0, 0]), {}, 'Fast & steady', null],
  // M4 changed in Round 6 (owner instruction 30 Nov 2026): blanks after the last recorded month stay unknown under every answer, so the
  // 2 trailing blanks are no longer zeros and the product is not Fading (was 'Fading' in spec v3 and impl-t5-detection.json, kept).
  ['M4 regular, 3 zeros + 2 trailing blanks, blank-month answer "zero" (Round 6: trailing blanks stay unknown)', rep(10, 24).concat([0, 0, 0, null, null]), { blank: 'zero' }, 'Fast & steady', null],
  ['M4b regular, 3 zeros + 2 blanks + 1 zero, blank-month answer "zero" (blanks between recorded months: zero by the answer)', rep(10, 24).concat([0, 0, 0, null, null, 0]), { blank: 'zero' }, 'Fading', /last 6 recorded/],
  ['M5 the same without the answer', rep(10, 24).concat([0, 0, 0, null, null]), {}, 'Fast & steady', null],
  // returning demand: one sale after the run ends the suspicion at once
  // (first hand expectation for R1 was Fast & steady; it was WRONG: the collapse route still holds, last 6 = 0,0,0,0,0,10 -> average
  //  1.67 <= 25% of 10. Corrected by hand from the rule, not from the output. Exit needs the 6-month average back above 25%.)
  ['R1 regular, 5 zeros then ONE sale: still Fading via the collapse route', rep(10, 24).concat(rep(0, 5), [10]), {}, 'Fading', /averages 17% of the typical month/],
  ['R1b regular, 4 zeros then TWO sales: exits (last 6 average 3.33 > 2.5)', rep(10, 24).concat(rep(0, 4), [10, 10]), {}, 'Fast & steady', null],
  ['R1c regular, 5 zeros then two sales: exits', rep(10, 24).concat(rep(0, 5), [10, 10]), {}, 'Fast & steady', null],
  ['R2 intermittent, 8 zeros then a sale', alt(10, 0, 23).concat(rep(0, 8), [10]), {}, 'Occasional', null],
  // collapse route (last 6 recorded months <= 25% of the median of the 18 before; requires >= 8 before and ADI before <= 1.32)
  ['C1 collapse to exactly 25% (boundary)', rep(20, 18).concat(rep(5, 6)), {}, 'Fading', /averages 25% of the typical month/],
  ['C2 collapse to 25.5% (just above)', rep(20, 18).concat(rep(5.1, 6)), {}, 'Fast & steady', null],
  ['C3 irregular demand before (ADI 2): collapse rule does not apply', alt(20, 0, 18).concat(rep(1, 6)), {}, 'Occasional', null],
  ['C4 too few months before (6 < 8)', rep(20, 6).concat(rep(2, 6)), {}, 'Variable', null],
  // precedence and automatic exits
  ['P1 New takes precedence (first sale within 6 months)', rep(null, 30).concat([10, 0, 0, 0, 0, 0]), {}, 'New', null],
  ['P2 three early sales then 30 zeros: too little history, not Fading (24-month no-demand case)', [10, 10, 10].concat(rep(0, 30)), {}, 'Too little history', null],
  ['P3 regular then 20 zeros: still Fading (4 sales left in the 24-month window)', rep(10, 22).concat(rep(0, 20)), {}, 'Fading', /last 20 recorded/],
  ['P4 regular then 21 zeros: leaves Fading for too little history (3 sales left in the window)', rep(10, 22).concat(rep(0, 21)), {}, 'Too little history', null]
];
let bad = 0; const out = C.map(([name, hc, o, want, why]) => { const P = ctx.__P.profile(hc, o), ok = P.segment === want && (!why || why.test(P.why)); if (!ok) bad++; return { case: name, expected: want, got: P.segment, why: P.why, pass: ok }; });
console.log(JSON.stringify({ cases: out.length, passed: out.length - bad, failed: bad, results: out }, null, 1)); process.exit(bad ? 1 : 0);
