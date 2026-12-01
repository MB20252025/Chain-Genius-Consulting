// Missing-data review warning (Round 5, 29 Nov 2026; owner decision 4 "Missing data warning — APPROVED"). SHADOW ONLY. SYNTHETIC.
// The warning states how many consecutive months at the end of the workbook have no data for a product. Owner rules tested here:
//   (1) the count is exact, and it CLEARS as soon as a month with data arrives (data resumes);
//   (2) missing months are never treated as zero demand: a product whose rows stop is not marked Fading, while the same product with
//       those months recorded as 0 is (control), so the distinction is real;
//   (3) the warning changes no calculation: every approved row, profile and shadow result is byte-identical to the same engine with
//       the warning code removed from the source;
//   (4) a recorded 0 and an excluded duplicate month both count as data having arrived; blanks, text, negative and non-finite values do not;
//   (5) the count is read from the raw history, so the customer's "blanks mean zero" answer does not hide it; Round 6 (30 Nov 2026):
//       months after the last recorded month are always unknown under every answer, and the wording says so;
//   (6) blank months between recorded months are zero only under the customer's deliberate answer; (7) recovery when data resumes;
//   (8) forecast-history scoring follows the same rule.
// NOT YET ACCEPTED: registered as PENDING.
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.join(__dirname, '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8'), W = require('./stage3c/make-library-workbook.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const strip = s => { const t = s.split(',dataReview:dataReview(r)').join(''); return t; };
function engine(store, patched) {
  const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const ctx = vm.createContext({ XLSX, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, localStorage: ls, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  const api = js('engine/engine-api.js');
  if (patched) { const n = api.split(',dataReview:dataReview(r)').length - 1; if (n !== 2) throw new Error('expected 2 dataReview hooks, found ' + n); }
  vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), patched ? strip(api) : api].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__E=CGEngine;this.__P=CGProfile;', ctx);
  return ctx;
}
const A = engine({}), B = engine({}, true), P = A.__P;

/* (4) unit checks on CGProfile.noData */
const nd = (h, o) => P.noData(h, o);
ok(nd([]).months === 0 && !nd([]).active && nd([]).never === false, 'an empty history: no warning');
ok(nd([5, 5, 5]).months === 0 && !nd([5, 5, 5]).active, 'complete history: no warning');
ok(nd([5, 5, 0, 0]).months === 0, 'recorded zeros are data that arrived: no warning');
ok(nd([5, 5, null, null, null]).months === 3 && nd([5, 5, null, null, null]).lastWithData === 1, 'three trailing blank months: 3, last month with data is index 1');
ok(nd([5, null, null, 5]).months === 0, 'a gap in the middle that has ended: no warning (data resumed)');
ok(nd([5, 5, null, null], { excluded: [3] }).months === 0, 'an excluded duplicate month counts as data having arrived');
ok(nd([5, 5, null, null], { excluded: [2] }).months === 1, 'an excluded month earlier in the run stops the count at it');
ok(nd([5, 'x', -1, NaN, Infinity, undefined]).months === 5, 'text, negative, NaN, infinite and undefined values are not data');
ok(nd([null, null]).never === true && nd([null, null]).lastWithData === null && nd([null, null]).months === 2, 'no data in any month: flagged as never received');
{ const h = [5, 5, null]; const before = JSON.stringify(h); nd(h, { excluded: [0] }); ok(JSON.stringify(h) === before, 'noData does not change the history it reads'); }

/* engine scenarios: cuts 24..36 */
const rep = (v, n) => new Array(n).fill(v);
const S = [
  ['MD01', 'rows stop after month 30 (6 missing at 36)', rep(25, 30).concat(rep(null, 6))],
  ['MD02', 'rows stop after month 26, resume at month 31', rep(25, 26).concat(rep(null, 4), rep(25, 6))],
  ['MD03', 'control: same as MD01 but the 6 months are recorded as 0', rep(25, 30).concat(rep(0, 6))],
  ['MD04', 'complete history', rep(25, 36)],
  ['MD05', 'zeros then rows stop', rep(25, 28).concat(rep(0, 4), rep(null, 4))],
  ['MD06', 'intermittent, rows stop after month 33', Array.from({ length: 33 }, (_, i) => (i % 3 === 0 ? 30 : 0)).concat(rep(null, 3))],
];
const list = S.map(([id, name, values]) => ({ id, name, pattern: 'missing', values }));
const expect = (vals, m) => { let n = 0; for (let i = m - 1; i >= 0 && vals[i] === null; i--) n++; return n; };
let warnCuts = 0, clearSeen = false, fadingFromMissing = 0, controlFading = 0, sameCalc = true, sameMsg = '';
for (let m = 24; m <= 36; m++) {
  const wb = () => W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 'missing data ' + m });
  const R = A.__go(wb()), S1 = A.__E.shadow(0.95), pr = A.__E.profiles(), rev = Object.fromEntries(S1.dataReview.list.map(d => [d.id, d]));
  list.forEach(s => { const e = expect(s.values, m), got = rev[s.id] ? rev[s.id].months : 0;
    ok(got === e, `${m} months, ${s.id}: warning count ${got}, expected ${e}`);
    if (e) warnCuts++;
    if (s.id === 'MD02' && m >= 31) { ok(!rev.MD02, `${m} months, MD02: the warning has cleared after data resumed`); clearSeen = true; }
    if (rev[s.id]) ok(/not treated as zero demand/.test(rev[s.id].text) && new RegExp(`for ${e} consecutive month`).test(rev[s.id].text), `${m} months, ${s.id}: the wording states the count and that missing is not zero`);
    if (['MD01', 'MD06'].includes(s.id) && e && pr.products[s.id].segment === 'Fading') fadingFromMissing++;
    if (s.id === 'MD03' && pr.products[s.id].segment === 'Fading') controlFading++; });
  ok(S1.dataReview.count === S1.dataReview.list.length, `${m} months: count matches the list`);
  // (3) identical calculations without the warning code
  const RB = B.__go(wb()), SB = B.__E.shadow(0.95), strip2 = o => { const c = Object.assign({}, o); delete c.dataReview; return JSON.stringify(c); };
  ok(SB.dataReview === undefined, `${m} months: the comparison engine has no warning code`);
  const same = JSON.stringify({ fg: R.fg, rm: R.rm }) === JSON.stringify({ fg: RB.fg, rm: RB.rm }) && strip2(S1) === strip2(SB) && JSON.stringify(pr) === JSON.stringify(B.__E.profiles());
  if (!same) { sameCalc = false; sameMsg += ' ' + m; }
}
ok(sameCalc, 'every cut: approved rows, profiles and shadow results are identical with and without the warning code' + sameMsg);
ok(fadingFromMissing === 0, `products whose rows stop are never marked Fading because of the missing months (${fadingFromMissing} cut(s) marked)`);
ok(controlFading > 0, `control: the same product with the months recorded as 0 is marked Fading (${controlFading} cut(s)), so the distinction is real`);
ok(warnCuts > 0 && clearSeen, `the scenarios exercise the warning (${warnCuts} warned product-cuts) and its clearing`);

/* (5) Round 6 (owner instruction 30 Nov 2026): months after the last recorded month are ALWAYS unknown, whatever the blank-month
   answer; the "blanks mean zero" answer applies only to blank months between recorded months. Under that answer the warning is
   unchanged in count, keeps the standard statement and adds that the answer does not apply to these months. */
{ const store = {}, C = engine(store); C.__go(W.workbook(list, { title: 'missing data 36' })); const before = C.__E.shadow(0.95).dataReview.list.map(d => d.id + ':' + d.months).join(), segBefore = JSON.stringify(C.__E.profiles());
  C.__E.blanks.answer('zero'); const after = C.__E.shadow(0.95).dataReview.list.map(d => d.id + ':' + d.months).join();
  ok(before && after === before, `under "blanks mean zero" the warning count is unchanged (${after})`);
  const L = C.__E.shadow(0.95).dataReview.list, md1 = L.find(d => d.id === 'MD01'), pr = C.__E.profiles();
  ok(md1 && md1.blankAnswer === 'zero' && /not treated as zero demand/.test(md1.text) && /applies only to blank months between recorded months/.test(md1.text), 'under "blanks mean zero" the wording keeps "not treated as zero demand" and explains the answer covers only months between recorded months');
  ok(pr.products.MD01.segment !== 'Fading' && pr.products.MD01.blankAsZero === 0 && pr.products.MD06.blankAsZero === 0, 'under "blanks mean zero", rows that stopped are NOT counted as zero and do not make the product Fading');
  const sb = JSON.parse(segBefore), others = Object.keys(pr.products).filter(k => k !== 'MD02');
  ok(others.every(k => JSON.stringify(pr.products[k]) === JSON.stringify(sb.products[k])) && pr.products.MD02.blankAsZero === 4, 'products with only trailing missing months have identical profiles under both answers; only MD02 (a gap between recorded months) changes, by its 4 months');
  C.__E.blanks.override('MD01', 'unknown'); const md1u = C.__E.shadow(0.95).dataReview.list.find(d => d.id === 'MD01');
  ok(md1u && md1u.blankAnswer === 'unknown' && /not treated as zero demand/.test(md1u.text) && !/applies only to blank months/.test(md1u.text), 'a per-product "unknown" override gives the standard wording'); }

/* (6) blank months BETWEEN recorded months: zero only where the customer deliberately chose that; unknown otherwise */
{ const h = rep(20, 18).concat([null, null, null], rep(20, 15)), pU = P.profile(h), pZ = P.profile(h, { blank: 'zero' });
  ok(pU.U === 24 - 3 && pU.blankAsZero === 0, 'interior blanks without the answer: unknown (not usable months), never zero');
  ok(pZ.U === 24 && pZ.blankAsZero === 3, 'interior blanks under the deliberate "zero" answer: counted as zero (3)');
  const t = rep(20, 30).concat([null, null, null, null, null, null]), tZ = P.profile(t, { blank: 'zero' }), tU = P.profile(t);
  ok(tZ.blankAsZero === 0 && JSON.stringify(tZ) === JSON.stringify(tU), 'trailing blanks under the "zero" answer: never counted; the profile is identical to the unknown answer');
  ok(tZ.segment !== 'Fading' && P.profile(rep(20, 30).concat(rep(0, 6))).segment === 'Fading', 'trailing missing never triggers Fading under either answer; recorded zeros do (control)');
  const m = rep(20, 18).concat([null, null], rep(20, 10), rep(null, 6)), mZ = P.profile(m, { blank: 'zero' });
  ok(mZ.blankAsZero === 2 && mZ.trailingMissing === 6 && mZ.segment !== 'Fading', 'interior and trailing blanks together: only the 2 interior months become zero; the 6 trailing stay unknown');
  const ex = P.profile(rep(20, 30).concat([null, null, 20, null, null, null]), { blank: 'zero', excluded: [32] });
  ok(ex.blankAsZero === 0, 'an excluded duplicate is not a recorded month: blanks before it at the end stay unknown'); }

/* (7) recovery: rows stop, then resume. While stopped, unknown under every answer and the warning shows; once data resumes, the gap
   is between recorded months: the warning clears, and only a deliberate "zero" answer counts the gap as zero */
{ const full = { id: 'RC01', name: 'recovers', pattern: 'missing', values: rep(30, 26).concat(rep(null, 5), rep(30, 5)) }, pad = list.filter(s => s.id === 'MD04');
  [['unknown', 0], ['zero', 5]].forEach(([ans, zeroAfter]) => { const C = engine({});
    for (const m of [29, 31, 32, 36]) { C.__go(W.workbook([full].concat(pad).map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 'recovery ' + m })); if (ans === 'zero' && !C.__E.blanks.status().answer && C.__E.blanks.status().products) C.__E.blanks.answer('zero');
      const w = C.__E.shadow(0.95).dataReview.list.find(d => d.id === 'RC01'), pr = C.__E.profiles().products.RC01, stopped = m <= 31;
      if (stopped) ok(w && w.months === m - 26 && pr.blankAsZero === 0 && pr.segment !== 'Fading', `${ans}, ${m} months: rows stopped ${m - 26} month(s): warning ${w && w.months}, not zero, not Fading`);
      else ok(!w && pr.blankAsZero === zeroAfter, `${ans}, ${m} months: data resumed: warning cleared; the gap counts as zero ${zeroAfter} time(s) (${pr.blankAsZero})`); } }); }

/* (8) history scoring: a month after the last recorded month is "missing" even under the "zero" answer; when data resumes it lies
   between recorded months, and only then is it scored 0 (a new record supersedes, with the reason) */
{ const prods = list.filter(s => ['MD04'].includes(s.id)).concat([{ id: 'RC02', name: 'stops then resumes', pattern: 'missing', values: rep(30, 26).concat(rep(null, 4), rep(30, 6)) }]);
  const bk = k => W.workbook(prods.map(s => Object.assign({}, s, { values: s.values.slice(0, k) })), { title: 'history', months: k });
  const C = engine({}); C.__go(bk(24)); const f = C.__E.history.capture(null).file; C.__go(bk(30)); C.__E.blanks.answer('zero'); C.__E.history.evaluate(f);
  const D = Object.values(f.datasets)[0].evaluations, at = (mo, live) => D.evaluationId.map((x, i) => i).filter(i => D.product[i] === 'RC02' && D.month[i] === mo && D.series[i] === 'current' && D.horizon[i] === 5 && (!live || D.supersededBy[i] === null));
  const mo = '2026-03'; // month index 28, horizon 5 from the 2025-10 boundary (rows stopped at index 26 = 2026-01)
  ok(at(mo, true).length === 1 && D.status[at(mo, true)[0]] === 'missing' && D.actual[at(mo, true)[0]] === null, 'history: under "zero", a month after the last recorded month is recorded as missing, not 0');
  C.__go(bk(33)); C.__E.history.evaluate(f); const k = at(mo, true)[0];
  ok(k !== undefined && D.status[k] === 'recorded' && D.actual[k] === 0 && /customer answer/.test(D.reason[k]) && D.supersedes[k] !== null, 'history: after data resumes the month lies between recorded months and is scored 0 under "zero", superseding the missing record');
  const C2 = engine({}); C2.__go(bk(24)); const f2 = C2.__E.history.capture(null).file; C2.__go(bk(33)); C2.__E.history.evaluate(f2); const D2 = Object.values(f2.datasets)[0].evaluations;
  const k2 = D2.evaluationId.map((x, i) => i).filter(i => D2.product[i] === 'RC02' && D2.month[i] === mo && D2.series[i] === 'current' && D2.horizon[i] === 5);
  ok(k2.length === 1 && D2.status[k2[0]] === 'missing', 'history: without the answer, the same month stays missing after data resumes'); }

console.log(`test-stage3c-missing-data: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
