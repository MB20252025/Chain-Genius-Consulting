// Old (v3 replay, common approved opening: round4/impl-replay-opening-approved-lt*.json, the governing method since Round 5) against
// new (v4 replay, missing months unknown: round8/impl-replay-v4-lt*.json). Round 8, 30 Nov 2026. SYNTHETIC. Reads recorded outputs
// only; writes a comparison JSON to stdout. Usage: node compare-replay-v3-v4.js [leadDays=30]
'use strict';
const path = require('path'), C = require('./common-v3.js'), LT = +(process.argv[2] || 30);
const O = require(path.join(__dirname, `../../fading-stage1/round4/impl-replay-opening-approved-lt${LT}.json`)), N = require(path.join(__dirname, `../../fading-stage1/round8/impl-replay-v4-lt${LT}.json`));
const POL = ['approved', 'current', 'c24'], LABEL = { approved: 'approved', current: 'shadow v4 (no Stage 1)', c24: 'Stage 1 (implementation)' };
const out = { leadDays: LT, old: 'v3 replay (missing months as zero demand), common approved opening', new: N.replay + ' (missing months unknown), common approved opening', synthetic: true, seeds: Object.keys(N.seeds) };
/* 1. decisions: classification, Fading detection and every T1/T2 check are identical (decisions do not depend on the replay) */
out.decisionsIdentical = Object.keys(N.seeds).every(sd => ['checks', 'repeatChecksCuts34to47', 'repeat4ChecksCuts20to33'].every(k => JSON.stringify(O.seeds[sd][k]) === JSON.stringify(N.seeds[sd][k])));
/* 2. per product: affected = any unknown demand day in v4; unaffected products must give exactly the v3 numbers */
const pat = {}; Object.keys(N.seeds).forEach(sd => { const G = C.groups(+sd), RG = C.repeatGroups(+sd); [].concat(...Object.values(G).filter(Array.isArray), RG.repeat4, RG.repeat2).forEach(s => { pat[s.id] = { pattern: s.pattern, lead: s.values.findIndex(v => v !== null), trailing: (() => { let n = 0; for (let i = s.values.length - 1; i >= 0 && s.values[i] === null; i--) n++; return n; })(), interior: (() => { const a = s.values.findIndex(v => v !== null); let b = -1; s.values.forEach((v, i) => { if (v !== null) b = i; }); return a < 0 ? 0 : s.values.slice(a, b + 1).filter(v => v === null).length; })() }; }); });
let unaffected = 0, unaffectedDiffer = 0, affected = 0; const kinds = { leading: 0, interior: 0, trailing: 0 };
const agg = {}, add = (key, p, o, n) => { const A = (agg[key] = agg[key] || {})[p] = (agg[key] || {})[p] || { products: 0, old: { served: 0, want: 0, outs: 0, days: 0, stockAvg: 0, excessAvg: 0 }, new: { served: 0, want: 0, outs: 0, knownDays: 0, stockAvg: 0, excessAvg: 0, unknownDays: 0 } };
  A.products++; A.old.served += o[0]; A.old.want += o[1]; A.old.outs += o[2]; A.old.days += o[4]; if (o[4]) { A.old.stockAvg += o[5] / o[4]; A.old.excessAvg += o[6] / o[4]; }
  A.new.served += n[0]; A.new.want += n[1]; A.new.outs += n[2]; A.new.knownDays += n[4] - n[9]; A.new.unknownDays += n[9]; if (n[4]) A.new.stockAvg += n[5] / n[4]; if (n[10]) A.new.excessAvg += n[6] / n[10]; };
Object.keys(N.seeds).forEach(sd => Object.entries(N.seeds[sd].perProduct).forEach(([id, n]) => { const o = O.seeds[sd].perProduct[id]; if (!n.cost || !o || !o.cost) return;
  const hit = POL.some(p => n.p[p][9] > 0); if (hit) { affected++; const m = pat[id] || {}; if (m.lead > 0) kinds.leading++; if (m.interior > 0) kinds.interior++; if (m.trailing > 0) kinds.trailing++; }
  else { unaffected++; if (POL.some(p => JSON.stringify(o.p[p]) !== JSON.stringify(n.p[p].slice(0, 9)))) unaffectedDiffer++; }
  POL.forEach(p => { add('group:' + n.g, p, o.p[p], n.p[p]); add('pattern:' + ((pat[id] || {}).pattern || '?'), p, o.p[p], n.p[p]); if (hit) add('affected products only', p, o.p[p], n.p[p]); add('all', p, o.p[p], n.p[p]); }); }));
out.products = { affected, unaffected, unaffectedThatDiffer: unaffectedDiffer, affectedBySeriesShape: kinds, note: 'affected = at least one replayed day of unknown demand in v4; unaffected products must equal v3 exactly' };
const fin = A => { const y = A.old.days / 365, yk = A.new.knownDays / 365; return { products: A.products,
  demandServed: { old: A.old.want ? +(A.old.served / A.old.want).toFixed(5) : null, new: A.new.want ? +(A.new.served / A.new.want).toFixed(5) : null },
  unitsWanted: { old: Math.round(A.old.want), new: Math.round(A.new.want) }, unitsNotServed: { old: Math.round(A.old.want - A.old.served), new: Math.round(A.new.want - A.new.served) },
  stockoutEventsPerProductYear: { old: y ? +(A.old.outs / y * 1).toFixed(4) : null, new: yk ? +(A.new.outs / yk).toFixed(4) : null },
  avgStockGBP: { old: Math.round(A.old.stockAvg), new: Math.round(A.new.stockAvg) }, avgExcessGBP: { old: Math.round(A.old.excessAvg), new: Math.round(A.new.excessAvg) }, unknownDemandDays: A.new.unknownDays }; };
out.results = {}; Object.keys(agg).sort().forEach(k => { out.results[k] = {}; POL.forEach(p => { out.results[k][LABEL[p]] = fin(agg[k][p]); }); });
/* 3. the T3 / T4 verdicts recomputed under both replays (same definitions as the recorded reports) */
const v = (k, p, w) => out.results[k] && out.results[k][LABEL[p]] ? out.results[k][LABEL[p]][w] : null;
const verdicts = ver => { const r = {}; ['genuine', 'longFade', 'intermittent', 'lumpy', 'gapReturn', 'other', 'repeat4', 'repeat2'].forEach(g => { const k = 'group:' + g; if (!out.results[k]) return;
  const ds = p => v(k, p, 'demandServed')[ver], ex = p => v(k, p, 'avgExcessGBP')[ver], so = p => v(k, p, 'stockoutEventsPerProductYear')[ver];
  r[g] = { T3_served_ge_approved_minus_2pts: ds('c24') >= ds('approved') - 0.02, excessRatioStage1ToApproved: ex('approved') ? +(ex('c24') / ex('approved')).toFixed(3) : null, stockoutsStage1LeApproved: so('c24') <= so('approved') + 1e-9 }; });
  r.T4a_genuineFades_excess_le_1_05 = { genuine: r.genuine && r.genuine.excessRatioStage1ToApproved <= 1.05, longFade: r.longFade && r.longFade.excessRatioStage1ToApproved <= 1.05 };
  r.T4b_gapReturn_stockouts_le_approved = r.gapReturn && r.gapReturn.stockoutsStage1LeApproved; return r; };
out.verdicts = { old: verdicts('old'), new: verdicts('new') };
out.verdictsChanged = JSON.stringify(out.verdicts.old) !== JSON.stringify(out.verdicts.new);
console.log(JSON.stringify(out, null, 1));
