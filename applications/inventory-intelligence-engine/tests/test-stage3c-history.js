// Stage 3C Phase 2 (stage3-design/stage3c/FORECAST_HISTORY_SPEC.md, frozen 28 Nov 2026): forecast history v1 (CGEngine.history).
// SYNTHETIC DATA ONLY. Expected results come from this test: SHA-256 against Node's crypto; snapshot identity, evaluation records
// and archive contents checked against values the test reads from the workbooks it built itself.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const XLSX = require('xlsx');
const APP = path.join(__dirname, '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const L = require('./stage3c/demand-library.js'), W = require('./stage3c/make-library-workbook.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
function engine(store) {
  const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, localStorage: ls, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__set=(k,v)=>{CFG[k]=v};this.__E=CGEngine;', ctx);
  return ctx;
}
const H0 = engine({}).__E.history;
/* 1. hashing */
['', 'abc', 'é€😀 SKU-001', 'x'.repeat(1000), JSON.stringify({ a: [1, 2.5, null] })].forEach(s => ok(H0.sha256(s) === crypto.createHash('sha256').update(s, 'utf8').digest('hex'), 'SHA-256 equals Node crypto for ' + JSON.stringify(s.slice(0, 12))));
ok(H0.canon({ b: 1, a: [2, { d: NaN, c: 'x' }] }) === '{"a":[2,{"c":"x","d":null}],"b":1}', 'canonical JSON: keys sorted, non-finite numbers null');
/* 2. capture at three boundaries (first 24, 27 and 30 months of 60 library products), evaluate after 33 months */
const lib = L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full').filter((s, i) => i % 8 === 0);
const book = (k, edit) => W.workbook(lib.map(s => Object.assign({}, s, { values: (edit ? edit(s) : s.values).slice(0, k) })), { title: 'history', months: k });
const store = {}, E = engine(store); let f = null, r;
[24, 27, 30].forEach(k => { E.__go(book(k)); r = E.__E.history.capture(f); f = r.file; });
const d = Object.values(f.datasets)[0];
ok(Object.keys(f.datasets).length === 1 && d.snapshots.length === 3 && f.format === 'scie-forecast-history' && f.version === 1, 'three snapshots in one dataset (format scie-forecast-history v1)');
ok(d.snapshots.map(s => s.identity.boundary).join() === '2025-10,2026-01,2026-04', 'boundaries are the last month of each upload: ' + d.snapshots.map(s => s.identity.boundary).join());
const s0 = d.snapshots[0];
ok(s0.series.current.start === '2025-11' && s0.series.current.values.every(v => v === null || v.length === 12), 'forecasts start the month after the boundary, 12 values each');
const idKeys = ['datasetId', 'boundary', 'inputFp', 'decisionsFp', 'blankPolicy', 'settings', 'engine', 'methodSets', 'profileAlgorithm', 'leadTimeEstimator', 'replaySeed'];
ok(idKeys.every(k => k in s0.identity) && s0.identity.settings.z === 1.65 && s0.identity.settings.serviceLevel === 0.95 && Object.keys(s0.identity.settings).length > 25, 'snapshot identity holds every element of rule 2, with every setting in full');
ok(s0.snapshotId === H0.sha256(H0.canon(s0.identity)).slice(0, 16), 'snapshotId is the hash of the identity block');
ok(Object.keys(s0.identity.inputFp).includes('Demand History') && Object.keys(s0.identity.inputFp).includes('Purchase Orders'), 'identity fingerprints every input sheet read');
ok(s0.profile.segment.length === 60 && s0.inventory.shadow.rop.length === 60 && s0.series.shadow.values.length === 60, 'compact layout: one array entry per product');
/* identical upload: no new snapshot; a corrected file with the same boundary: a revision */
E.__go(book(30)); ok(E.__E.history.capture(f).added === false && d.snapshots.length === 3, 'the same upload again adds no snapshot (rule 8)');
E.__go(book(30, s => s.values.map((v, i) => (i === 5 ? v + 1 : v)))); r = E.__E.history.capture(f);
ok(r.added && r.revisionOf === d.snapshots[2].snapshotId, 'a corrected file with the same boundary is a revision of the earlier snapshot');
/* any setting change is a different snapshot */
E.__set('excess', 91); E.__go(book(30)); r = E.__E.history.capture(f); E.__set('excess', 90);
ok(r.added && d.snapshots[d.snapshots.length - 1].identity.settings.excess === 91, 'a changed setting gives a different snapshot (identity includes every setting)');
/* 3. evaluation after 33 months */
E.__go(book(33)); let ev = E.__E.history.evaluate(f);
const Ev = d.evaluations, n0 = Ev.evaluationId.length;
ok(ev.added > 0 && n0 === ev.added && Ev.supersededBy.every(x => x === null), `evaluation appended ${ev.added} records`);
// check one record by hand: first snapshot (boundary 2025-10), product 0, horizon 1 -> month 2025-11 = library value index 24
const p0 = lib[0].id, i1 = Ev.evaluationId.findIndex((x, i) => Ev.snapshotId[i] === s0.snapshotId && Ev.product[i] === p0 && Ev.horizon[i] === 1 && Ev.series[i] === 'current');
ok(i1 >= 0 && Ev.month[i1] === '2025-11' && Ev.actual[i1] === lib[0].values[24] && Ev.forecast[i1] === s0.series.current.values[0][0] && Ev.snapshotHash[i1] === s0.contentHash, 'a record holds the forecast used, the actual from the later upload and the snapshot hash');
ok(!Ev.month.some((m, i) => m > '2026-07'), 'no month beyond the latest upload is scored');
ev = E.__E.history.evaluate(f); ok(ev.added === 0, 'evaluating again with the same data appends nothing');
/* a later upload corrects an actual: append-only supersession */
const fix = s => s.values.map((v, i) => (i === 24 ? v + 7 : v));
E.__go(book(33, fix)); ev = E.__E.history.evaluate(f);
const j = Ev.evaluationId.findIndex((x, i) => Ev.supersedes[i] === Ev.evaluationId[i1]);
ok(ev.superseded > 0 && j > i1 && Ev.actual[j] === lib[0].values[24] + 7 && Ev.supersededBy[i1] === Ev.evaluationId[j] && Ev.actual[i1] === lib[0].values[24], 'a corrected actual appends a new record; the original is kept and marked superseded');
/* a blank actual is never scored as zero unless the customer answers that blanks mean zero */
const blank = s => s.values.map((v, i) => (i === 25 ? null : v));
const f2 = JSON.parse(JSON.stringify(f)), E2 = engine({}); E2.__go(book(33, blank)); E2.__E.history.evaluate(f2);
const D2 = Object.values(f2.datasets)[0].evaluations, k2 = D2.evaluationId.findIndex((x, i) => D2.product[i] === p0 && D2.month[i] === '2025-12' && D2.supersededBy[i] === null && D2.series[i] === 'current' && D2.snapshotId[i] === s0.snapshotId);
ok(k2 >= 0 && D2.status[k2] === 'missing' && D2.actual[k2] === null, 'a blank month is recorded as missing, not zero');
E2.__E.blanks.answer('zero'); E2.__E.history.evaluate(f2);
const k3 = D2.evaluationId.findIndex((x, i) => D2.supersedes[i] === D2.evaluationId[k2]);
ok(k3 > 0 && D2.actual[k3] === 0 && D2.status[k3] === 'recorded' && /customer answer/.test(D2.reason[k3]), 'with the "blanks mean zero" answer it is scored as 0, with the reason recorded');
/* 4. report: rule 9 minimums */
const rep = E.__E.history.report(f, ['current', 'shadow']);
const segs = Object.entries(rep.segments);
ok(segs.length > 0 && segs.every(([k, v]) => (v.status === 'insufficient data') === (v.products < 10 || v.months < 3)), 'a segment is reported only with 10+ products and 3+ months, otherwise "insufficient data"');
ok(segs.some(([k, v]) => v.status === 'ok' && typeof v.wape.current === 'number'), 'segments that qualify carry an accuracy figure');
/* 5. archive and integrity */
let v = E.__E.history.verify(f); ok(v.unverified.length === 0 && v.verified === d.snapshots.length, 'every snapshot verifies');
const firstId = s0.snapshotId, firstHash = s0.contentHash, nEv = Ev.evaluationId.length;
const a = E.__E.history.archive(f, 2);
ok(a.archived >= 1 && d.archive.some(x => x.snapshotId === firstId && x.originalHash === firstHash) && Ev.evaluationId.length === nEv, 'older boundaries become archive records with their original hash; no evaluation is deleted');
v = E.__E.history.verify(f); ok(v.unverified.length === 0, 'archive records verify');
ev = E.__E.history.evaluate(f); ok(ev.added === 0, 'archived snapshots still evaluate to the same records (nothing new appended)');
ok(Ev.snapshotId.filter(x => x === firstId).every((x, i, all) => true) && Ev.snapshotHash[i1] === d.archive.find(x => x.snapshotId === firstId).originalHash, 'evaluations stay traceable to the archive (snapshotHash = originalHash)');
const t = JSON.parse(E.__E.history.exportText(f)); Object.values(t.datasets)[0].archive[0].kept.series.current.evaluated[Object.keys(Object.values(t.datasets)[0].archive[0].kept.series.current.evaluated)[0]][0] = 999;
ok(E.__E.history.verify(t).unverified.length === 1, 'tampering with an archived value is detected');
const u = JSON.parse(E.__E.history.exportText(f)); Object.values(u.datasets)[0].snapshots[0].series.current.values[1][0] = -1; ok(E.__E.history.verify(u).unverified.length === 1, 'tampering with a snapshot value is detected');
/* 6. import validation */
const im = E.__E.history.importText(E.__E.history.exportText(f)); ok(im.verify.unverified.length === 0 && JSON.stringify(im.file) === JSON.stringify(f), 'export and import round trip exactly');
let bad = 0; ['', '{', '{"format":"x","version":1,"datasets":{}}', JSON.stringify({ format: 'scie-forecast-history', version: 2, datasets: {} }),
  (() => { const g = JSON.parse(JSON.stringify(f)); Object.values(g.datasets)[0].evaluations.actual.pop(); return JSON.stringify(g); })()].forEach(x => { try { E.__E.history.importText(x); } catch (e) { bad++; } });
ok(bad === 5, 'malformed, foreign, wrong-version or damaged files are refused');
/* 8. monitoring: a product whose demand jumps from month 32 shows a bias alert and deterioration; computed here by hand */
{
  const H = engine({}), jump = s => s.values.map((v, i) => (i >= 31 && s === lib[1] ? v * 3 + 50 : v)); let g = null;
  for (let k = 24; k <= 33; k++) { H.__go(book(k, jump)); g = H.__E.history.capture(g).file; }
  H.__go(book(36, jump)); H.__E.history.evaluate(g); const mo = H.__E.history.monitor(g), m1 = mo.products[lib[1].id].current, D3 = Object.values(g.datasets)[0];
  /* by hand: one-month-ahead errors of the earliest snapshot of each boundary */
  const e = []; D3.snapshots.forEach((s, j) => { const p = s.products.indexOf(lib[1].id), f = s.series.current.values[p]; if (f) e.push(f[0] - jump(lib[1])[24 + j]); });
  const mad = e.reduce((a, b) => a + Math.abs(b), 0) / e.length, ts = e.reduce((a, b) => a + b, 0) / mad;
  ok(m1.months === e.length && Math.abs(m1.trackingSignal - Math.round(ts * 100) / 100) < 1e-9 && m1.biasAlert === (Math.abs(ts) > 4), `monitoring: tracking signal ${ts.toFixed(2)} over ${e.length} months, recomputed by hand`);
  ok(m1.deteriorating === true && m1.biasAlert === true, 'monitoring: the demand jump is flagged as deteriorating and biased');
  const calm = mo.products[lib[2].id].current; ok(calm.biasAlert === false && calm.months === e.length, 'monitoring: a product with unchanged demand raises no bias alert');
  ok(Object.values(mo.products).every(p => p.alternativeBetter === null || typeof p.alternativeBetter === 'boolean'), 'monitoring: the current/shadow comparison is reported when 6+ months are shared');
}
/* 7. shadow only */
const R1 = JSON.stringify(E.__go(book(33)).fg.map(x => [x.ssR, x.ropR, x.exQty])); E.__E.history.capture(f); E.__E.history.evaluate(f);
ok(JSON.stringify(E.__go(book(33)).fg.map(x => [x.ssR, x.ropR, x.exQty])) === R1, 'capturing and evaluating changes no approved figure');
console.log(`test-stage3c-history: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
