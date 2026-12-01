// Stage 3C Phase 1 C and D (stage3-design/stage3c/ROADMAP.md, frozen 28 Nov 2026): demand profiles and the blank-month answer.
// SYNTHETIC DATA ONLY (tests/stage3c/demand-library.js; Northstar master data).
// Expected results are built independently of the profiler:
//  - arithmetic: this test recomputes the window, U, D, ADI, CV2 (with and without the outlier months the profiler reports),
//    coverage, longest gap and blank months in the last 6 with its own plain loops, for every series in the library (100%);
//  - hand cases: small series whose expected figures are written out here by hand;
//  - accuracy: segment, level-shift and seasonality results against the generator's ground truth, on the HELD-OUT seed (thresholds
//    were tuned on the other seed only), against the frozen Phase 1 exit criteria;
//  - shadow only: an analysis gives exactly the same results whether or not profiles were asked for, and the answer to the
//    blank-month question changes profiles only.
const fs = require('fs'), path = require('path'), vm = require('vm');
const XLSX = require('xlsx');
const APP = path.join(__dirname, '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const L = require('./stage3c/demand-library.js'), WB = require('./stage3c/make-library-workbook.js');
let pass = 0, fail = 0; const report = [];
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const near = (a, b, e) => a === b || (a !== null && b !== null && Math.abs(a - b) <= (e || 1e-9) * Math.max(1, Math.abs(b)));

function engine(store, opts) {
  opts = opts || {};
  const ls = store === null ? undefined : { getItem: k => (opts.throwing ? (() => { throw new Error('blocked'); })() : (k in store ? store[k] : null)), setItem: (k, v) => { if (opts.throwing) throw new Error('blocked'); store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, localStorage: ls, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  if (store === null) delete ctx.localStorage;
  vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n'), ctx);
  vm.runInContext('this.__go=wb=>{WB=wb;R=analyse();return R};this.__fc=()=>fcAll();this.__R=()=>R;this.__P=CGProfile;this.__E=CGEngine;', ctx);
  return ctx;
}
const E0 = engine({}), P = E0.__P;

/* ---------- 1. independent arithmetic ---------- */
function indep(hc, out, o) {
  o = o || {}; const M = hc.length, ex = new Set(o.excluded || []), v = [];
  for (let i = 0; i < M; i++) v.push(ex.has(i) || hc[i] === null || hc[i] === undefined ? null : hc[i]);
  let first = -1; for (let i = 0; i < M; i++) if (v[i] !== null && v[i] > 0) { first = i; break; }
  // Round 6 (owner instruction 30 Nov 2026): the "zero" answer applies only between recorded months; blanks after the last one stay unknown
  let last = -1; for (let i = M - 1; i >= 0; i--) if (v[i] !== null) { last = i; break; }
  if (o.blank === 'zero' && first >= 0) for (let i = first + 1; i < last; i++) if (v[i] === null && !ex.has(i)) v[i] = 0;
  let w0 = first < 0 ? Math.max(0, M - 24) : Math.max(first, M - 24), U = 0, D = 0, nz = [], nzAll = [], gap = 0, longest = 0, miss6 = 0;
  for (let i = w0; i < M; i++) {
    if (v[i] === null) { gap += 1; if (gap > longest) longest = gap; } else { gap = 0; U += 1; if (v[i] > 0) { D += 1; nzAll.push(v[i]); if (out.indexOf(i) < 0) nz.push(v[i]); } }
  }
  for (let i = Math.max(0, M - 6); i < M; i++) if (v[i] === null) miss6 += 1;
  const cv2 = a => { if (a.length < 2) return null; let s = 0; for (const x of a) s += x; const m = s / a.length; let q = 0; for (const x of a) q += (x - m) * (x - m); const sd = Math.sqrt(q / (a.length - 1)); return m ? (sd / m) * (sd / m) : null; };
  return { first, w0, U, D, adi: D ? U / D : null, cv2: cv2(nz), cv2raw: cv2(nzAll), coverage: (M - w0) ? U / (M - w0) : 0, longest, miss6 };
}
const libB = L.build(L.SEEDS.evaluate), libA = L.build(L.SEEDS.tune);
{
  let n = 0, bad = 0;
  [libA, libB].forEach(lib => lib.series.forEach(s => {
    [{}, { blank: 'zero' }].forEach(o => {
      const p = P.profile(s.values, o), q = indep(s.values, p.outliers, o); n++;
      const same = p.first === q.first && p.window.from === q.w0 && p.U === q.U && p.D === q.D && near(p.adi, q.adi) && near(p.cv2, q.cv2) && near(p.cv2raw, q.cv2raw) && near(p.coverage, q.coverage) && p.longestGap === q.longest && p.missLast6 === q.miss6;
      if (!same) { bad++; if (bad <= 3) console.log('  arithmetic differs', s.id, s.variant, JSON.stringify(o), JSON.stringify({ p: [p.first, p.window.from, p.U, p.D, p.adi, p.cv2, p.cv2raw], q })); }
    });
  }));
  ok(bad === 0, `profile arithmetic equals the independent calculation on all ${n} series and answers (${bad} differ)`);
  report.push(`Arithmetic: ${n - bad}/${n} series x answers identical (100% required)`);
}

/* ---------- 2. hand cases ---------- */
{
  const z = n => new Array(n).fill(0);
  // 24 months alternating 10,0: U 24, D 12, ADI 2, CV2 0 -> intermittent -> Occasional
  let p = P.profile([...Array(24)].map((_, i) => (i % 2 ? 0 : 10)));
  ok(p.U === 24 && p.D === 12 && p.adi === 2 && p.cv2 === 0 && p.pattern === 'intermittent' && p.segment === 'Occasional', 'hand: 10,0 alternating is intermittent (ADI 2, CV2 0)');
  // 12 months of 10 and 20 alternating: mean 15, sd sqrt(300/11)... CV2 = (300/11)/225 = 0.121212...
  p = P.profile([...Array(12)].map((_, i) => (i % 2 ? 20 : 10)));
  ok(p.U === 12 && p.D === 12 && p.adi === 1 && near(p.cv2, 300 / 11 / 225) && p.segment === 'Fast & steady', 'hand: 10/20 alternating, 12 months: ADI 1, CV2 0.1212 (smooth)');
  // pre-launch zeros are not counted: 20 zeros then 16 months of 10 -> window from month 20, U 16
  p = P.profile(z(20).concat(new Array(16).fill(10)));
  ok(p.first === 20 && p.window.from === 20 && p.U === 16 && p.D === 16 && p.segment === 'Fast & steady', 'hand: leading zeros before the first sale are outside the window');
  // trailing zeros count: 30 months of 10 then 6 recorded zeros -> Fading
  p = P.profile(new Array(30).fill(10).concat(z(6)));
  ok(p.segment === 'Fading' && p.U === 24 && p.D === 18, 'hand: 6 trailing recorded zeros after steady demand are counted and give Fading');
  // the window is at most 24 months
  p = P.profile(new Array(36).fill(7));
  ok(p.window.from === 12 && p.window.months === 24 && p.U === 24, 'hand: the window is the last 24 months');
  // too little history is never forced into a pattern
  p = P.profile(new Array(11).fill(10)); ok(p.segment === 'Too little history' && p.pattern === null && p.reliability === 'insufficient', 'hand: 11 months -> Too little history, no pattern');
  p = P.profile([5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0]); ok(p.segment === 'Too little history' && p.D === 3, 'hand: only 3 months with demand -> Too little history');
  p = P.profile(new Array(24).fill(null)); ok(p.segment === 'Too little history' && p.first === -1, 'hand: no demand at all -> Too little history');
  // New: first sale in the last 6 months, whatever came before (blank or zero)
  ok(P.profile(new Array(31).fill(null).concat([4, 5, 6, 5, 4])).segment === 'New' && P.profile(z(32).concat([4, 5, 6, 5])).segment === 'New', 'hand: first sale within the last 6 months -> New (blank or zero before)');
  // blank months are unknown: not in U, never zero; the customer's "zero" answer counts them for profiles only
  const g = new Array(24).fill(10); g[5] = null; g[6] = null; g[23] = null;
  p = P.profile(g); ok(p.U === 21 && p.D === 21 && p.longestGap === 2 && p.missLast6 === 1 && p.trailingMissing === 1 && near(p.coverage, 21 / 24) && p.reliability === 'reliable', 'hand: 3 blank months: U 21, longest gap 2, 1 blank in the last 6, reliable');
  p = P.profile(g, { blank: 'zero' }); ok(p.U === 23 && p.D === 21 && p.blankAsZero === 2 && p.trailingMissing === 1 && p.adi === 23 / 21, 'hand: "blank means zero" counts the 2 blanks between recorded months as zeros; the blank after the last recorded month stays unknown (U 23, D 21; Round 6)');
  // an excluded duplicate month is never a zero, even under the "zero" answer
  p = P.profile(new Array(24).fill(10), { excluded: [4], blank: 'zero' }); ok(p.U === 23 && p.excluded === 1 && p.blankAsZero === 0, 'hand: an excluded month is not usable and never becomes zero');
  // reliability: 4 blanks in 24 (coverage 83%) but a 3-month gap -> caution
  const c = new Array(24).fill(10); c[8] = c[9] = c[10] = null; c[15] = null; p = P.profile(c);
  ok(p.reliability === 'caution' && p.longestGap === 3, 'hand: a 3-month gap gives reliability "caution"');
  // calendar-aware outliers: a spike on each side of a blank month are two outliers, not a run (P-009 is not repeated here)
  const s = new Array(36).fill(100).map((x, i) => x + (i % 3) * 3); s[17] = 600; s[18] = null; s[19] = 620;
  p = P.profile(s); ok(p.outliers.join() === '17,19' && p.flags.includes('outliers'), 'hand: spikes either side of a blank month are two outliers (calendar positions), got ' + p.outliers.join());
  const r = new Array(36).fill(100).map((x, i) => x + (i % 3) * 3); r[17] = 600; r[18] = 620;
  ok(P.profile(r).outliers.length === 0, 'hand: two spikes in adjacent calendar months are a run, not outliers');
  // CV2 leaves out isolated outliers but keeps them in cv2raw
  p = P.profile(s); const q = indep(s, [17, 19]); ok(near(p.cv2, q.cv2) && p.cv2raw > p.cv2, 'hand: CV2 leaves out outlier months; cv2raw keeps them');
  // version is recorded
  ok(P.ALG === 'stage3c-p1-v1' && p.alg === P.ALG, 'profile algorithm version stage3c-p1-v1 recorded on every profile');
  // invalid values are never used: negative, text, NaN, Infinity
  p = P.profile([10, -5, 'x', NaN, Infinity, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10]); ok(p.U === 12, 'hand: negative, text, NaN and infinite values are not usable months');
}

/* ---------- 3. accuracy on the held-out seed (frozen exit criteria) ---------- */
{
  const lib = libB.series.filter(s => s.set === 'library'), res = {};
  lib.forEach(s => { const p = P.profile(s.values), k = s.variant; const r = res[k] || (res[k] = { n: 0, ok: 0, by: {} }), b = r.by[s.pattern] || (r.by[s.pattern] = { n: 0, ok: 0 }); r.n++; b.n++; if (p.segment === s.truth.segment) { r.ok++; b.ok++; } });
  const pc = (a, b) => (100 * a / b);
  ['full', 'cut24', 'cut18', 'cut12', 'miss10', 'missEnd'].forEach(k => { const r = res[k]; report.push(`Segment ${k}: ${pc(r.ok, r.n).toFixed(1)}% (${r.ok}/${r.n}); lowest pattern ${Object.entries(r.by).map(([p, b]) => [p, pc(b.ok, b.n)]).sort((a, b) => a[1] - b[1])[0].map(x => typeof x === 'number' ? x.toFixed(1) + '%' : x).join(' ')}`); });
  const full = res.full, minP = Math.min(...Object.values(full.by).map(b => pc(b.ok, b.n)));
  ok(pc(full.ok, full.n) >= 95 && minP >= 90, `36 months: segment correct ${pc(full.ok, full.n).toFixed(1)}% overall (>= 95), lowest pattern ${minP.toFixed(1)}% (>= 90)`);
  ok(pc(res.cut24.ok, res.cut24.n) >= 90, `24-month cut: segment correct ${pc(res.cut24.ok, res.cut24.n).toFixed(1)}% (>= 90)`);
  const set = n => libB.series.filter(s => s.set === n);
  const found = set('shift').filter(s => { const p = P.profile(s.values); return p.shift && p.shift.detected && Math.abs(p.shift.at - s.truth.shiftAt) <= 2 && (p.shift.change > 0) === (s.truth.shiftDir === 'up'); }).length;
  const fa = set('noShift').filter(s => { const p = P.profile(s.values); return p.shift && p.shift.detected; }).length;
  ok(found / 120 >= .9 && fa / 200 <= .05, `level shifts: ${found}/120 found within 2 months in the right direction (>= 90%), ${fa}/200 false alarms (<= 5%)`);
  const sf = set('seasonal').filter(s => { const p = P.profile(s.values); return p.seasonal && p.seasonal.detected; }).length;
  const sa = set('noSeasonal').filter(s => { const p = P.profile(s.values); return p.seasonal && p.seasonal.detected; }).length;
  ok(sf / 80 >= .9 && sa / 200 <= .1, `seasonality: ${sf}/80 found (>= 90%), ${sa}/200 false alarms (<= 10%)`);
  report.push(`Level shifts: ${found}/120 found, ${fa}/200 false alarms; seasonality: ${sf}/80 found, ${sa}/200 false alarms`);
  const bl = set('borderline'), bs = {}; bl.forEach(s => { const p = P.profile(s.values); bs[p.segment] = (bs[p.segment] || 0) + 1; });
  report.push(`Borderline set (report only, n=${bl.length}): ${JSON.stringify(bs)}`);
}

/* ---------- 4. reproducibility ---------- */
{
  const crypto = require('crypto'), h = o => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');
  ok(h(L.build(L.SEEDS.evaluate)) === h(libB), 'the library is reproducible (same seed, same series)');
  /* pins the generator: if this digest changes, the library changed and the accuracy results above are no longer comparable */
  ok(h(libB).slice(0, 16) === '1152412a0c437f18', 'library digest for seed ' + L.SEEDS.evaluate + ' is ' + h(libB).slice(0, 16));
  const s = libB.series[100].values; ok(JSON.stringify(P.profile(s)) === JSON.stringify(P.profile(s)), 'a profile is deterministic');
}

/* ---------- 5. in the application: shadow only, per-product answers, storage ---------- */
const NS = path.join(APP, 'tests/fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const LIBWB = path.join(APP, 'tests/fixtures/stage3c/stage3c-library-480x36.xlsx');
const snap = ctx => JSON.stringify({ R: ctx.__R(), F: ctx.__fc() }, (k, v) => (typeof v === 'number' && !isFinite(v) ? String(v) : v));
{
  /* the library workbook matches the generator (seed B, variant full) and gives the same profiles through the application */
  const store = {}, a = engine(store), R = a.__go(XLSX.readFile(LIBWB, { cellDates: true })), before = snap(a), pr = a.__E.profiles();
  const lib = libB.series.filter(s => s.set === 'library' && s.variant === 'full');
  ok(R.fg.length === 480 && R.months.length === 36, 'library workbook: 480 finished goods, 36 months');
  ok(lib.every(s => JSON.stringify(R.fg.find(x => x.id === s.id).hc) === JSON.stringify(s.values)), 'library workbook: every product history equals its library series (blank = missing row)');
  ok(lib.every(s => JSON.stringify(pr.products[s.id]) === JSON.stringify(P.profile(s.values))), 'CGEngine.profiles() equals CGProfile.profile on each history');
  ok(snap(a) === before, 'asking for profiles changes no analysis result or forecast (shadow only)');
  ok(a.__E.profiles() === pr, 'profiles are memoised for the same result and answers');
  const segOK = lib.filter(s => pr.products[s.id].segment === s.truth.segment).length; report.push(`Library workbook through the application: ${segOK}/480 segments correct`);
  /* the blank-month answer: products with blanks, general answer, per-product override, clear; analysis unchanged throughout */
  const s0 = a.__E.blanks.status(); ok(s0.answer === null && s0.products === 0, 'library workbook full variant: no blank months to ask about');
  const b = engine(store), wbm = WB.workbook(libB.series.filter(s => s.set === 'library' && s.variant === 'miss10').map(s => Object.assign({}, s)), { title: 'miss10' }); b.__go(wbm);
  const st = b.__E.blanks.status(), base = snap(b), p0 = b.__E.profiles();
  ok(st.products > 400 && st.blankMonths >= st.products && st.answer === null, `miss10 workbook: ${st.products} products with ${st.blankMonths} blank months; not answered`);
  const one = st.list.find(x => x.interior > 0).id;
  ok(b.__E.blanks.answer('zero').saved === true, 'answer "zero" is saved in browser storage');
  const p1 = b.__E.profiles();
  ok(p1 !== p0 && p1.products[one].blankAsZero > 0 && p1.products[one].U > p0.products[one].U, 'after "zero", profiles count the blanks as zero');
  ok(snap(b) === base, 'the answer changes no approved result or forecast');
  b.__E.blanks.override(one, 'unknown');
  const p2 = b.__E.profiles(); ok(p2.products[one].blankAsZero === 0 && JSON.stringify(p2.products[one]) === JSON.stringify(p0.products[one]), 'a per-product "unknown" override restores that product\'s profile');
  const other = st.list.find(x => x.id !== one).id; ok(p2.products[other].blankAsZero > 0, 'other products keep the general answer');
  const c = engine(store); c.__go(wbm); ok(c.__E.blanks.status().answer === 'zero' && c.__E.blanks.status().overrides.length === 1, 'answers survive a page reload (same browser storage)');
  const d = engine(store); d.__go(XLSX.readFile(NS, { cellDates: true })); ok(d.__E.blanks.status().answer === null, 'another dataset is not affected by this dataset\'s answer');
  const text = c.__E.blanks.exportText(), e = engine({}); e.__go(wbm); const imp = e.__E.blanks.importText(text);
  ok(imp.added >= 1 && e.__E.blanks.status().answer === 'zero', 'answers can be downloaded and loaded in another browser');
  let threw = 0; ['', '{', '{"format":"other","version":1}', JSON.stringify({ format: 'scie-blank-month-answers', version: 2 })].forEach(t => { try { e.__E.blanks.importText(t); } catch (err) { threw++; } });
  ok(threw === 4, 'a malformed or foreign answers file is refused and changes nothing');
  const tampered = engine({ 'scie.blankMonthPolicy.v1': JSON.stringify({ version: 1, sets: { x: { c: 'maybe' }, y: { c: 'zero', o: { A: { c: 'bad' } } } } }) }); tampered.__go(wbm);
  ok(tampered.__E.blanks.status().answer === null, 'a damaged store entry is ignored');
  let bad = 0; try { c.__E.blanks.answer('yes'); } catch (err) { bad++; } try { c.__E.blanks.override('NOPE', 'zero'); } catch (err) { bad++; } ok(bad === 2, 'invalid answers and unknown products are refused');
  c.__E.blanks.override(one, null); c.__E.blanks.answer(null); ok(c.__E.blanks.status().answer === null && !store['scie.blankMonthPolicy.v1'].includes(c.__R().dsId), 'clearing the answer and the override removes this dataset\'s entry');
  const nb = engine(null); nb.__go(wbm); ok(nb.__E.blanks.storageOK() === false && nb.__E.blanks.answer('zero').saved === false && nb.__E.blanks.status().answer === 'zero', 'without browser storage the answer lasts for the session only, and says so');
  const th = engine({}, { throwing: true }); th.__go(wbm); ok(th.__E.blanks.answer('zero').saved === false, 'storage that throws does not break the answer');

  ok(typeof c.__E.profiles === 'function' && c.__E.profiles().alg === 'stage3c-p1-v1', 'profiles carry the algorithm version');
}
{
  /* answers survive a product-list change: the earlier dataset's answers are offered, never applied silently, never deleted */
  const store = {}, a = engine(store), all = libB.series.filter(s => s.set === 'library' && s.variant === 'miss10');
  const wb1 = WB.workbook(all.slice(0, 80), { title: 'v1' }), wb2 = WB.workbook(all.slice(1, 81), { title: 'v2' });
  a.__go(wb1); const ds1 = a.__R().dsId, one = a.__E.blanks.status().list.find(x => x.id !== all[0].id).id; a.__E.blanks.answer('zero'); a.__E.blanks.override(one, 'unknown'); a.__E.blanks.override(all[0].id, 'unknown');
  const b = engine(store); b.__go(wb2); const st = b.__E.blanks.status(), rel = b.__E.blanks.related();
  ok(b.__R().dsId !== ds1 && st.answer === null && rel.length === 1 && rel[0].dataset === ds1 && rel[0].answer === 'zero' && rel[0].overrides === 2 && rel[0].matching === 1, 'a changed product list: earlier answers are offered (1 of 2 product answers match), not applied');
  b.__E.blanks.override(one, 'zero');
  const r = b.__E.blanks.adopt(ds1), st2 = b.__E.blanks.status();
  ok(r.general && r.overrides === 0 && st2.answer === 'zero' && st2.overrides.length === 1 && st2.overrides[0].c === 'zero', 'adopting copies the general answer; an answer already given here is kept');
  ok(JSON.parse(store['scie.blankMonthPolicy.v1']).sets[ds1].o[one].c === 'unknown', 'the earlier dataset\'s answers are kept unchanged');
  let t = 0; try { b.__E.blanks.adopt('nope'); } catch (e) { t++; } try { b.__E.blanks.adopt(b.__R().dsId); } catch (e) { t++; } ok(t === 2, 'adopting from an unknown dataset or from itself is refused');
}
{
  /* an excluded duplicate month reaches the profile as excluded and never becomes zero, even under the "blanks mean zero" answer */
  const store = {}, a = engine(store), wb = () => XLSX.readFile(path.join(APP, 'tests/fixtures/phase3/phase3-duplicates.xlsx'), { cellDates: true });
  let R = a.__go(wb()); const g = R.dups[0]; a.__E.duplicates.decide(g.key, 'exclude'); a.__E.blanks.answer('zero');
  const b = engine(store); R = b.__go(wb()); const p = b.__E.profiles().products[g.sku], i = R.months.findIndex(t => +t === +g.month);
  ok(R.dups.find(x => x.key === g.key).status === 'excluded' && R.fg.find(x => x.id === g.sku).hc[i] === null && p.excluded === 1 && p.blankAsZero === 0, 'an excluded duplicate month is excluded from the profile and not turned into zero');
}
{
  /* Northstar: profiles exist, the analysis is unchanged, 12 months gives labels */
  const a = engine({}); a.__go(XLSX.readFile(NS, { cellDates: true })); const before = snap(a), p = a.__E.profiles();
  ok(p.count === 50 && snap(a) === before, 'Northstar: 50 profiles, analysis unchanged');
}
report.forEach(l => console.log('  ' + l));
console.log(`test-stage3c-profile: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
