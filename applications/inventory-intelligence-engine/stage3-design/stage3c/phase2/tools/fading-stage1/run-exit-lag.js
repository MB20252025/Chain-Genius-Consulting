// Fading Stage 1: how fast does the suspected state end when demand returns? SYNTHETIC; CGProfile.profile unchanged.
// Gap-return series (common.js groups: a gap of 6/9/12/15 recorded zero months ending at month 30, demand back from month 31):
// share still classified Fading at cuts 30 (end of the gap) .. 35, by gap length and seed. Usage: node run-exit-lag.js > out.json
'use strict';
const C = require('./common.js'), vm = require('vm'), fs = require('fs'), path = require('path');
const ctx = vm.createContext({ console, Math, Date, JSON, Intl, WeakMap, Set }); vm.runInContext(['calculations.js', 'forecasting.js'].map(n => fs.readFileSync(path.join(C.APP, 'js', n), 'utf8')).join('\n;\n') + '\n;this.__P=CGProfile;', ctx);
const out = {};
for (const seed of C.SEEDS) { const G = C.groups(seed).gapReturn, r = out[seed] = {};
  G.forEach(s => { const k = 'gap ' + s.gap, q = r[k] = r[k] || { products: 0, fadingAtCut: {} }; q.products++;
    for (let b = 30; b <= 35; b++) { const P = ctx.__P.profile(s.values.slice(0, b + 1)), key = 'month ' + b + (b === 30 ? ' (gap end)' : ' (+' + (b - 30) + ' after return)'); q.fadingAtCut[key] = (q.fadingAtCut[key] || 0) + (P.segment === 'Fading' ? 1 : 0); } }); }
console.log(JSON.stringify(out, null, 1));
