// Paused versus discontinued: can the demand history alone tell them apart? SYNTHETIC. Writes only to stdout.
// For every library smooth/erratic series (80 per seed, 3 seeds), the discontinued-to-zero construction (longFade, fade month 22, k = 0)
// and the paused construction (gapReturn, zeros from month 22 to 30, i.e. a 9-month gap) share the same base series. Their demand
// histories are compared month by month, and their profiles (the UNCHANGED CGProfile.profile, i.e. today's detection) at every cut up to
// the month before the paused product's demand returns. If the histories are identical, NO rule that looks only at past demand can
// separate them before demand returns, whatever its thresholds. Depends on: common.js groups(), js/ (read only).
// Usage: node paused-vs-discontinued-history.js > ../../fading-stage1/pvd-history-identity.json
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), C = require('./common.js');
const js = n => fs.readFileSync(path.join(C.APP, 'js', n), 'utf8'), ctx = vm.createContext({ console, Math, Date, JSON, Intl, WeakMap, Set });
vm.runInContext(js('calculations.js') + '\n;' + js('forecasting.js') + '\n;this.__P=CGProfile;', ctx);
const out = { what: 'pairs (same base series) of a discontinued-to-zero product (fade from month 22) and a paused product (9-month gap, months 22-30, demand returns in month 31)', seeds: {} };
let pairs = 0, identicalHistory = 0, identicalProfiles = 0, cuts = 0, suspectedBoth = 0;
for (const seed of C.SEEDS) {
  const G = C.groups(seed), base = {}; G.longFade.forEach(s => { if (s.fadeFrom === 22 && s.values.slice(22).every(v => v === null || v === 0)) base[s.id.slice(0, -1)] = s; });
  let p = 0, ih = 0, ip = 0, sb = 0, nc = 0;
  G.gapReturn.forEach(g => { if (g.gap !== 9) return; const d = base[g.id.slice(0, -1)]; if (!d) return; p++;
    const same = g.values.slice(0, 31).every((v, t) => v === d.values[t]); if (same) ih++;
    let allSame = true; for (let m = 22; m <= 31; m++) { nc++; const a = ctx.__P.profile(g.values.slice(0, m)), b = ctx.__P.profile(d.values.slice(0, m)); if (JSON.stringify(a) !== JSON.stringify(b)) allSame = false; if (a.segment === 'Fading' && b.segment === 'Fading') sb++; }
    if (allSame) ip++; });
  out.seeds[seed] = { pairs: p, identicalHistoryThroughMonth30: ih, identicalProfilesAtEveryCut22to31: ip, cutsCompared: nc, cutsSuspectedInBoth: sb };
  pairs += p; identicalHistory += ih; identicalProfiles += ip; cuts += nc; suspectedBoth += sb;
}
out.total = { pairs, identicalHistory, identicalProfiles, cuts, suspectedBoth };
out.conclusion = identicalHistory === pairs ? 'every pair has an identical demand history up to the month before the paused product returns: a history-only rule cannot separate paused from discontinued in these cases' : 'some pairs differ';
console.log(JSON.stringify(out, null, 1));
