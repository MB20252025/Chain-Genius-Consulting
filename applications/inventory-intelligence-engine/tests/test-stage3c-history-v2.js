// Forecast history V2 (stage3-design/stage3c/FORECAST_HISTORY_SPEC_V2.md; owner authority Round 8, 30 Nov 2026). SYNTHETIC DATA.
// Compatibility and safety first:
//   1. V1 files stay readable and V1 behaviour is unchanged (capture without signals stays version 1);
//   2. migration V1 -> V2 is additive: V1 content byte-identical, its canonical hash recorded; recovery (toV1) gives a valid V1
//      file, equal to the original when nothing V1-level was added;
//   3. an OLDER SCIE (the Tag-8 engine, read from git) refuses a V2 file instead of loading or overwriting it, and still reads the
//      recovery copy; a NEWER file version is refused by this one with its number and the history is unchanged;
//   4. signal snapshots per upload, hashed; tampering detected;
//   5. the customer status log: roles only (no free text, no names), append-only, effective months, explicit supersession,
//      duplicate re-imports add nothing, conflicts reported and never resolved, signals compared but never used;
//   6. exports in the T7 formats.
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process'), XLSX = require('xlsx');
const APP = path.join(__dirname, '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8'), W = require('./stage3c/make-library-workbook.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const v1copyOf = x => H.v2.toV1(x), throws = (f, re) => { try { f(); return false; } catch (e) { return re ? re.test(String(e.message)) : true; } };
function engine(src) {
  const store = {}, ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const ctx = vm.createContext({ XLSX, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, localStorage: ls, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  vm.runInContext(src.join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__E=CGEngine;', ctx); return ctx;
}
const NOW = ['calculations.js', 'forecasting.js', 'app.js', 'excel-import.js', 'engine/engine-api.js'].map(js);
const E = engine(NOW), H = E.__E.history, V = H.v2;
/* synthetic workbook: 12 products, 30 or 33 months; status signals edited in */
const rep = (v, n) => new Array(n).fill(v), canonHash = f => H.sha256(H.canon(f));
const prods = Array.from({ length: 12 }, (_, i) => ({ id: 'H2-' + String(i + 1).padStart(2, '0'), name: 'P' + i, pattern: 'x', values: i === 11 ? rep(20, 27).concat(rep(null, 9)) : rep(10 + i, 36) }));
function book(k, edit) { const wb = W.workbook(prods.map(s => Object.assign({}, s, { values: s.values.slice(0, k) })), { title: 'history v2', months: k });
  const ed = (n, f) => { const r = XLSX.utils.sheet_to_json(wb.Sheets[n], { raw: true }); r.forEach(f); wb.Sheets[n] = XLSX.utils.json_to_sheet(r); };
  ed('Products', p => { p.Active_YN = p.SKU === 'H2-03' ? 'N' : p.SKU === 'H2-04' ? '' : 'Y'; });
  ed('Inventory', x => { if (x.Item_Type === 'Finished_Good') x.Allocated_Qty = x.Item_ID === 'H2-05' ? 30 : 0; });
  const last = XLSX.utils.sheet_to_json(wb.Sheets['Demand History'], { raw: true, cellDates: true }).reduce((m, x) => (x.Month_Start > m ? x.Month_Start : m), new Date(0));
  ed('Demand History', x => { x.Forecast_Units = +x.Month_Start === +last && x.SKU === 'H2-06' ? 44 : null; });
  wb.Sheets['Production Orders'] = XLSX.utils.json_to_sheet([{ Production_Order_ID: 'PO1', SKU: 'H2-07', Planned_Start_Date: last, Planned_Finish_Date: new Date(+last + 40 * 864e5), Planned_Qty: 120, Order_Status: 'Released' },
    { Production_Order_ID: 'PO2', SKU: 'H2-08', Planned_Start_Date: last, Planned_Finish_Date: new Date(+last + 40 * 864e5), Planned_Qty: 50, Order_Status: 'Complete' }]);
  if (edit) edit(wb); return XLSX.read(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', cellDates: true }), { type: 'buffer', cellDates: true }); }

/* 1. V1 unchanged: capture alone keeps version 1, round trip exact, reader accepts V1 */
E.__go(book(30)); let f = H.capture(null).file;
ok(f.version === 1 && !f.compat && !Object.values(f.datasets)[0].v2, 'capture without signals keeps the file at version 1 (V1 behaviour unchanged)');
const v1text = H.exportText(f), v1Hash = canonHash(f), im1 = H.importText(v1text);
ok(im1.verify.unverified.length === 0 && JSON.stringify(im1.file) === JSON.stringify(f) && im1.verify2.signals.verified === 0, 'a V1 file is read and verified exactly as before');

/* 2. migration: recordSignals upgrades in place, additively */
const v1Datasets = JSON.stringify(Object.fromEntries(Object.entries(f.datasets).map(([k, d]) => [k, d])));
const g1 = V.recordSignals(f), d = Object.values(f.datasets)[0];
ok(g1.added && f.version === 2 && f.compat.format === 2 && f.migration.from === 1 && f.migration.v1CanonicalHash === v1Hash, 'recordSignals upgrades to version 2 with a compat header and the original V1 canonical hash');
ok(JSON.stringify(Object.fromEntries(Object.entries(f.datasets).map(([k, x]) => { const c = Object.assign({}, x); delete c.v2; return [k, c]; }))) === v1Datasets, 'every V1 field is byte-identical after the upgrade (V2 data is only in the new v2 block)');
ok(H.verify(f).unverified.length === 0 && H.verify(f).verified === 1, 'V1 verification is unchanged and still passes');
ok(V.recordSignals(f).added === false && d.v2.signals.length === 1, 'recording signals twice for the same upload adds nothing');
{ const m = H.summary(f); ok(m.version === 2 && m.signalSnapshots === 1 && m.statusStatements === 0 && H.summary(v1copyOf(f)).version === 1, 'the engine summary reports the format version and V2 counts (screens do no arithmetic)'); }
/* signals read correctly from the workbook */
const G = d.v2.signals[0], at = (k, id) => G[k][G.products.indexOf(id)];
ok(G.boundary === '2026-04' && G.products.length === 12, 'one signal snapshot for the upload, with every product (boundary ' + G.boundary + ')');
ok(at('activeYN', 'H2-03') === 'N' && at('activeYN', 'H2-04') === null && at('activeYN', 'H2-01') === 'Y', 'Active_YN stored as uploaded; blank = null (not available)');
ok(at('allocatedQty', 'H2-05') === 30 && at('forecastLast', 'H2-06') === 44 && at('forecastLast', 'H2-01') === null, 'allocation and the last month\'s customer forecast stored; no forecast = null, not zero');
ok(at('openOrderQty', 'H2-07') === 120 && at('openOrderQty', 'H2-08') === 0, 'open production orders: released order counted, completed order not');
ok(at('noDataMonths', 'H2-12') === 3 && at('noDataMonths', 'H2-01') === 0, 'the missing-data count is stored (rows stopped 3 months before the end)');
ok(G.columnsPresent.Active_YN === true && G.columnsPresent.ProductionOrders === true, 'which columns existed is recorded');
/* 3. recovery copy and older-version safety */
const v1copy = V.toV1(f);
ok(v1copy.version === 1 && !v1copy.compat && !v1copy.migration && !Object.values(v1copy.datasets)[0].v2 && canonHash(v1copy) === f.migration.v1CanonicalHash, 'toV1 gives back exactly the original V1 file (canonical hash matches the migration record)');
ok(f.version === 2 && d.v2.signals.length === 1, 'toV1 does not change the V2 file');
ok(H.importText(H.exportText(v1copy)).verify.unverified.length === 0, 'the recovery copy is a valid V1 file');
let OLD = null; try { OLD = ['calculations.js', 'forecasting.js', 'app.js', 'excel-import.js', 'engine/engine-api.js'].map(n => cp.execFileSync('git', ['show', 'v0.7-tests-approved-8:applications/inventory-intelligence-engine/js/' + n], { cwd: APP, encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'] })); } catch (e) { OLD = null; }
ok(OLD !== null, 'the older SCIE engine (Tag-8, v0.7-tests-approved-8) can be read from git for the compatibility checks');
if (OLD) { const O = engine(OLD); O.__go(book(30)); const OH = O.__E.history;
  ok(throws(() => OH.importText(H.exportText(f)), /format\/version/), 'the OLDER SCIE refuses a version-2 file with an error (it cannot load or overwrite it)');
  const oi = OH.importText(H.exportText(v1copy)); ok(oi.verify.unverified.length === 0, 'the OLDER SCIE reads the recovery copy and verifies it');
  ok(H.importText(H.exportText(OH.capture(null).file)).file.version === 1, 'a file written by the older SCIE is read by this one (still version 1)'); }
ok(throws(() => H.importText(JSON.stringify(Object.assign({}, f, { version: 3 }))), /newer SCIE version \(history format 3/), 'a NEWER history version is refused, naming its version');
ok(throws(() => H.importText(JSON.stringify(Object.assign({}, f, { compat: undefined }))), /compat header/), 'a version-2 file without its compat header is refused as damaged');
{ const t = JSON.parse(H.exportText(f)); delete Object.values(t.datasets)[0].v2.statusEvents.status; ok(throws(() => H.importText(JSON.stringify(t)), /damaged status columns/), 'a damaged status log is refused'); }
/* 4. round trip and tampering */
const im2 = H.importText(H.exportText(f)); ok(JSON.stringify(im2.file) === JSON.stringify(f) && im2.verify2.signals.verified === 1 && im2.verify2.signals.unverified.length === 0, 'a V2 file round-trips exactly and its signals verify');
{ const t = JSON.parse(H.exportText(f)); Object.values(t.datasets)[0].v2.signals[0].activeYN[0] = 'N'; ok(V.verify(t).signals.unverified.length === 1, 'tampering with a stored signal is detected'); }
/* second upload: a second signal snapshot; Active_YN of H2-02 changes to N */
E.__go(book(33, wb => { const r = XLSX.utils.sheet_to_json(wb.Sheets.Products, { raw: true }); r.forEach(p => { if (p.SKU === 'H2-02') p.Active_YN = 'N'; }); wb.Sheets.Products = XLSX.utils.json_to_sheet(r); }));
H.capture(f); V.recordSignals(f); ok(d.v2.signals.length === 2 && d.snapshots.length === 2, 'a later upload adds its own snapshot and signal snapshot');
ok(throws(() => { const g = JSON.parse(H.exportText(v1copy)); V.recordSignals(Object.assign(g, { datasets: {} })); }, /capture the analysis/), 'signals cannot be recorded before the analysis is captured');

/* 5. customer status log */
const hdr = 'product,status,effective_month,stated_on,source_role,last_intended_sale_month,pause_start_month,expected_return_month,reason_code,supersedes';
const S1 = [hdr, 'H2-03,discontinued,2026-03,2026-05-10,sales,2026-02,,,end-of-life,', 'H2-09,paused,2026-04,2026-05-10,planning,,2026-04,2026-09,demand-pause,', 'H2-10,active,2026-01,2026-05-10,operations,,,,,'].join('\n');
let r = V.importStatuses(f, S1); ok(r.added === 3 && r.duplicates === 0, 'three statements added');
ok(V.importStatuses(f, S1).added === 0 && V.importStatuses(f, S1).duplicates === 3, 're-importing the same statements adds nothing');
ok(V.statusAt(f, 'H2-03', '2026-07').status === 'discontinued' && V.statusAt(f, 'H2-03', '2026-02').status === 'unknown', 'a status applies from its effective month, not before');
ok(V.statusAt(f, 'H2-01').status === 'unknown' && V.statusAt(f, 'H2-01').basis === 'no statement', 'no statement = unknown');
/* refusals: names / free text / bad values; all or nothing */
const n0 = d.v2.statusEvents.eventId.length;
ok(throws(() => V.importStatuses(f, hdr + ',source\nH2-01,active,2026-01,2026-05-10,sales,,,,,,Jane Smith'), /not accepted.*names/), 'a free-text column (for example a person\'s name) is refused: no names are stored');
ok(throws(() => V.importStatuses(f, [hdr, 'H2-01,active,2026-01,2026-05-10,Jane Smith,,,,,'].join('\n')), /source_role must be a role/), 'a source that is not a listed role is refused');
ok(throws(() => V.importStatuses(f, [hdr, 'H2-01,active,2026-01,2026-05-10,sales,,,,,', 'H2-02,retired,2026-01,2026-05-10,sales,,,,,'].join('\n')), /row 3: status/) && d.v2.statusEvents.eventId.length === n0, 'one bad row refuses the whole file and nothing is added');
ok(throws(() => V.importStatuses(f, [hdr, 'H2-02,discontinued,2026-01,2026-05-10,sales,,,,,'].join('\n')), /last_intended_sale_month/), 'a discontinued statement needs its last intended sale month');
ok(throws(() => V.importStatuses(f, [hdr, 'ZZZ,active,2026-01,2026-05-10,sales,,,,,'].join('\n')), /not in this workbook/), 'an unknown product is refused');
ok(throws(() => V.importStatuses(f, [hdr, 'H2-01,active,2026-01,2999-01-01,sales,,,,,'].join('\n')), /not in the future/), 'a statement dated in the future is refused');
/* conflict: two different statuses for the same effective month -> conflict, not guessed */
V.importStatuses(f, [hdr, 'H2-10,discontinued,2026-01,2026-05-11,finance,2025-12,,,replaced,'].join('\n'));
const c = V.statusAt(f, 'H2-10'); ok(c.status === 'conflict' && c.statements.length === 2, 'two different statuses for the same effective month are reported as a conflict, not resolved');
/* explicit correction supersedes; the original is kept */
const E2 = d.v2.statusEvents, old = E2.eventId[E2.product.indexOf('H2-10')];
r = V.importStatuses(f, [hdr, `H2-10,active,2026-01,2026-05-12,operations,,,,correction,${old}`].join('\n'));
const k = E2.eventId.indexOf(old);
ok(r.superseded === 1 && E2.supersededBy[k] !== null && E2.eventId.length === n0 + 2, 'an explicit correction supersedes the original, which is kept');
ok(V.statusAt(f, 'H2-10').status === 'conflict', 'correcting one of two conflicting statements still leaves the other: the conflict stays visible until it is corrected too');
ok(throws(() => V.importStatuses(f, [hdr, `H2-10,active,2026-01,2026-05-12,operations,,,,correction,${old}`].join('\n')), /already superseded/), 'an event cannot be superseded twice');
/* a later effective month is history, not a conflict */
V.importStatuses(f, [hdr, 'H2-09,discontinued,2026-06,2026-05-20,sales,2026-05,,,end-of-life,'].join('\n'));
ok(V.statusAt(f, 'H2-09', '2026-05').status === 'paused' && V.statusAt(f, 'H2-09', '2026-06').status === 'discontinued', 'status changes over time: paused until 2026-05, discontinued from 2026-06; both statements kept');
/* review: conflicts against signals, never resolved */
const rv = V.review(f, '2026-07'), fl = id => (rv.products.find(p => p.product === id) || { flags: [] }).flags.join(' | ');
ok(/conflicting statements/.test(fl('H2-10')), 'review lists the conflicting statements');
ok(/Active_YN is N but the customer stated paused/.test(fl('H2-09')) === false && /stated discontinued/.test(fl('H2-03')) === false, 'statement and Active_YN that agree raise no flag');
V.importStatuses(f, [hdr, 'H2-02,active,2026-01,2026-05-10,sales,,,,,', 'H2-07,discontinued,2026-01,2026-05-10,sales,2025-12,,,end-of-life,', 'H2-12,active,2026-01,2026-05-10,sales,,,,,'].join('\n'));
const rv2 = V.review(f, '2026-07'), fl2 = id => (rv2.products.find(p => p.product === id) || { flags: [] }).flags.join(' | ');
ok(/Active_YN is N but the customer stated active/.test(fl2('H2-02')), 'a statement that disagrees with Active_YN is flagged');
ok(/forward signal/.test(fl2('H2-07')), 'a discontinued statement with an open production order is flagged');
ok(/no data for/.test(fl2('H2-12')), 'an active statement for a product whose rows stopped is flagged for review');
ok(V.statusAt(f, 'H2-02').status === 'active' && V.statusAt(f, 'H2-07').status === 'discontinued', 'flags never change a status');
/* an outdated statement */
V.importStatuses(f, [hdr, 'H2-11,active,2024-01,2024-02-01,sales,,,,,'].join('\n'));
ok(/not re-confirmed for more than 12 months/.test((V.review(f, '2026-07').products.find(p => p.product === 'H2-11') || { flags: [] }).flags.join()), 'a statement older than 12 months is flagged as not re-confirmed (it stays in force)');
/* integrity of the log */
ok(V.verify(f).events.chainOK && V.verify(f).events.unverified.length === 0, 'the status log verifies (event hashes and chain)');
{ const t = JSON.parse(H.exportText(f)); const T = Object.values(t.datasets)[0].v2.statusEvents; T.status[0] = 'active'; ok(V.verify(t).events.unverified.length === 1, 'changing a recorded statement is detected'); }
{ const t = JSON.parse(H.exportText(f)); const T = Object.values(t.datasets)[0].v2.statusEvents; Object.keys(T).forEach(c2 => T[c2].splice(1, 1)); ok(!V.verify(t).events.chainOK, 'removing a statement from the log breaks the chain and is detected'); }
{ const t = JSON.parse(H.exportText(f)); Object.values(t.datasets)[0].v2.statusEvents.status[0] = 'active'; const im = H.importText(JSON.stringify(t)); ok(throws(() => V.statusAt(im.file, 'H2-03')), 'statuses are not reported from a log that does not verify'); }
ok(!/[A-Z][a-z]+ [A-Z][a-z]+/.test(JSON.stringify(d.v2.statusEvents)), 'the stored status log contains no free text (no name-like strings)');
/* 6. exports for T7 */
const sh = V.exportFor(f, 'status-history').text.trim().split('\n'), tr = V.exportFor(f, 'truth');
ok(sh[0] === 'sku,month,active_yn,forecast_units,allocated_qty,open_po_qty' && sh.length === 1 + 24, 'status-history export: one row per product and upload, in the T7 format');
ok(/^sku,class,last_intended_sale_month/.test(tr.text) && tr.text.includes('H2-03,discontinued,2026-02') && tr.leftOut.some(x => x.product === 'H2-10' && x.why === 'conflict'), 'truth export in the T7 format; conflicts left out and listed');
ok(!/synthetic|self-test|constructed/i.test(tr.text), 'exported sources are roles, which T7 accepts as non-synthetic');
/* V1 operations still work on a V2 file */
const ev = H.evaluate(f); ok(ev.added > 0 && H.verify(f).unverified.length === 0, 'evaluation and V1 verification work on a V2 file');
ok(H.importText(H.exportText(V.toV1(f))).file.version === 1 && V.toV1(f).datasets[Object.keys(f.datasets)[0]].snapshots.length === 2, 'after more V1 activity, toV1 still gives a valid V1 file holding all of it');
console.log(`test-stage3c-history-v2: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
