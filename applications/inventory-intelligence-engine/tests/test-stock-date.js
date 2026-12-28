// STOCK DATE (owner approval 28 Dec 2026): the 1 Jan 1970 defect. The engine uses the latest readable stock date (from 2000 onwards)
// or refuses the analysis; the customer matching asks for the date when the stock report has none, and records it as the customer's.
// Covers missing, blank, 1970, invalid and conflicting dates, the engine and matching routes, a retailer, a wholesaler and a manufacturer.
// Fictional data only. Run: NODE_PATH=<node_modules with the pinned test packages> node test-stock-date.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console, Date }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of ['js/import/customer-matching.js', 'js/import/data-intel.js', 'js/resale/resale-ordering.js']) vm.runInContext(read(f), ctx, { filename: f });
const X = ctx.XLSX, L = ctx.CGMap.logic, I = ctx.CGIntel, E = ctx.__E, SH = ctx.__S, GEN = require(path.join(APP, 'examples', 'generate.js'));
let pass = 0, fail = 0; const ok = (c, m, d) => { let v = false; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { d = String(e && e.stack || e).slice(0, 300); }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); };

function combine(files) { // as the portal does (platform/public/js/intake.js): one sheet per file, CSV read without guessing
  const wb = X.utils.book_new(), multi = files.length > 1, used = new Set();
  for (const f of files) { const csv = /\.csv$/i.test(f.name), w = csv ? I.readCsv(f.buf.toString('utf8')) : X.read(f.buf, { cellDates: true }), names = w.SheetNames.filter(n => n !== 'Read me'), base = f.name.replace(/\.[a-z0-9]+$/i, '');
    for (const sn of names) { let nm = (multi && names.length > 1 ? `${base.slice(0, 14)} - ${sn}` : multi ? base : sn).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31); while (used.has(nm)) nm = nm.slice(0, 29) + '_2'; used.add(nm); X.utils.book_append_sheet(wb, w.Sheets[sn], nm); } }
  return X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
}
// the person: accepts what SCIE proposed, says which sheets were not sent, chooses none (0) for allocated where it is not
// recorded. A reseller's purchase orders are kept: the portal passes them to the separate reseller analysis (13 Dec 2026)
function person(plan, b) {
  plan.forEach(p => { const sp = ctx.CGMap.SPEC.find(q => q.sheet === p.sheet);
    if (!p.src && (sp.skippable || b.matching.productOnly)) p.src = L.SKIP;
    p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
}
// as the portal builds it (platform/public/js/intake.js build()): a reseller's purchase orders go to their own sheet, never to the engine
function engineBook(wb, plan, o) {
  const po = plan.find(p => p.sheet === 'Purchase Orders'); if (!(o.productOnly && po && po.src && po.src !== L.SKIP)) return L.build(wb, plan, o);
  const rs = ctx.CGResale.split(L.prepare(wb, plan, o).sheets), out = L.build(wb, plan.map(p => p === po ? Object.assign({}, p, { src: L.SKIP }) : p), o);
  if (rs) X.utils.book_append_sheet(out, X.utils.json_to_sheet(rs.rows, { header: rs.header, cellDates: true }), ctx.CGResale.SHEET); return out;
}
// and, as the portal does since 13 Dec 2026, a blank stock cost takes the product or material list's recorded cost

// Stock-date correction (owner approval 28 Dec 2026): a readable stock date, or one the customer states, or no analysis. Never 1 Jan 1970.
const XL = require('xlsx'), NSF = path.join(__dirname, 'fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const nsBook = edit => { const w = X.read(fs.readFileSync(NSF), { cellDates: true }); if (edit) { const rows = X.utils.sheet_to_json(w.Sheets.Inventory, { defval: null }); rows.forEach(edit); w.Sheets.Inventory = X.utils.json_to_sheet(rows, { cellDates: true }); } return X.read(X.write(w, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }); };
const runBook = w => { try { const e = E.runEngine({ workbook: w }); return e && e.result ? { e } : { err: JSON.stringify(e && (e.error || e)).slice(0, 400) }; } catch (x) { return { err: String(x && x.message || x) }; } };
const day = d => d ? new Date(d).toISOString().slice(0, 10) : null;

{ const r = runBook(nsBook()); ok(() => r.e && day(r.e.result.snap) === '2026-10-31', 'SD1 a readable stock date is used as before (Northstar, 31 Oct 2026)', r.err); }
{ const r = runBook(nsBook(x => { delete x.Snapshot_Date; })); ok(() => !r.e && /Stock date required/.test(r.err), 'SD2 no stock date at all: the analysis is refused with "Stock date required", nothing is calculated from 1970', r); }
{ const r = runBook(nsBook(x => { x.Snapshot_Date = new Date(0); })); ok(() => !r.e && /Stock date required/.test(r.err), 'SD3 stock dates of 1 Jan 1970 (a blank in many systems) are not accepted as a stock date', r); }
{ const r = runBook(nsBook((x, i) => { if (i % 3) x.Snapshot_Date = null; })); ok(() => r.e && day(r.e.result.snap) === '2026-10-31', 'SD4 some rows blank, others dated: the latest readable date is used', r.err); }

const list = GEN.build(), byId = id => list.find(b => b.id === id);
function through(b, extra, tweak, planTweak) { const files = GEN.toBuffers(X, b), wb = combine(files); if (tweak) tweak(wb); const plan = L.initialPlan(wb); I.propose(wb, plan); person(plan, b); if (planTweak) planTweak(plan);
  const o = Object.assign({ gbp: true }, b.matching, extra), v = L.validate(wb, plan, o); let r = null; if (v.ok) r = runBook(X.read(X.write(engineBook(wb, plan, o), { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }));
  return { wb, plan, o, v, r, prep: v.ok ? L.prepare(wb, plan, o) : null }; }
const txt = v => [].concat(v.errors, v.warnings, v.info).join(' | ');

// retailer with a stock date column
{ const t = through(byId('pet-shop')); ok(() => t.v.ok && !/as you entered/.test(txt(t.v)) && t.r.e && day(t.r.e.result.snap) === '2026-11-30', 'SD5 retailer whose stock count has a date: used as it is, no question asked', txt(t.v)); }
// wholesaler without one
{ const t = through(byId('builders-merchant'), { stockDate: '' }); ok(() => !t.v.ok && t.v.errors.some(e => /stock date is required/.test(e) && /no stock date column/.test(e)), 'SD6 wholesaler with no stock date and none entered: the check stops with "a stock date is required"', t.v.errors); }
{ const t = through(byId('builders-merchant')), rows = t.prep.sheets.Inventory.rows;
  ok(() => t.v.ok && t.v.info.some(i => /2026-11-30, as you entered it/.test(i)) && rows.every(x => day(Date.UTC(x.Snapshot_Date.getFullYear(), x.Snapshot_Date.getMonth(), x.Snapshot_Date.getDate())) === '2026-11-30') && t.prep.notes.some(n => /as entered by the customer/.test(n)),
    'SD7 wholesaler that enters 30 Nov 2026: every stock row carries that date and the source is recorded as the customer\'s', txt(t.v));
  ok(() => t.r.e && day(t.r.e.result.snap) === '2026-11-30' && !/1970/.test(JSON.stringify(SH.findingsModel ? (ctx.__setR(t.r.e.result), SH.findingsModel().rows) : [])), 'SD8 wholesaler: the engine counts from 30 Nov 2026 and no finding mentions 1970', t.r.err); }
// manufacturer
{ const no = through(byId('manufacturer'), { stockDate: '' }), yes = through(byId('manufacturer'));
  ok(() => !no.v.ok && no.v.errors.some(e => /stock date is required/.test(e)), 'SD9 manufacturer with no stock date: stopped before any analysis', no.v.errors);
  const sup = yes.r && yes.r.e && yes.r.e.result.sup || [];
  ok(() => day(yes.r.e.result.snap) === '2026-11-30' && sup.some(s => s.n > 0), 'SD10 manufacturer with the date entered: deliveries received by the stock date are counted for supplier performance (from 1970 there would be none)', sup.map(s => s.id + ':' + s.n).slice(0, 5)); }
// stated dates that are not dates
for (const [bad, why] of [['1970-01-01', 'before 2000'], ['2026-13-01', 'no month 13'], ['30/11/2026', 'not YYYY-MM-DD'], ['yesterday', 'not a date']]) {
  const t = through(byId('builders-merchant'), { stockDate: bad }); ok(() => !t.v.ok && t.v.errors.some(e => /stock date is required/.test(e)), `SD11 an entered stock date of "${bad}" (${why}) is not accepted`, t.v.errors); }
// a date column that is blank, and one that conflicts with an entered date
{ const blank = wb => { const n = wb.SheetNames.find(s => /Stock count/i.test(s)), rows = X.utils.sheet_to_json(wb.Sheets[n], { defval: '' }); rows.forEach(r => { r['Count date'] = ''; }); wb.Sheets[n] = X.utils.json_to_sheet(rows); };
  const pick = plan => { const c = plan.find(p => p.sheet === 'Inventory').cols.find(c => c.name === 'Snapshot_Date'); c.src = 'Count date'; c.accepted = true; c.how = 'chosen'; };
  const t = through(byId('pet-shop'), { stockDate: '2026-11-29' }, blank, pick), u = through(byId('pet-shop'), { stockDate: '' }, blank, pick), w = through(byId('pet-shop'), { stockDate: '2026-11-29' }, blank);
  ok(() => t.v.ok && t.v.info.some(i => /2026-11-29, as you entered it\. Your column "Count date" has no readable date/.test(i)) && day(t.r.e.result.snap) === '2026-11-29', 'SD12 retailer whose matched date column is empty: the entered date is used and the report says why', txt(t.v));
  ok(() => w.v.ok && w.v.info.some(i => /2026-11-29, as you entered it\. Your stock report has no stock date column/.test(i)), 'SD12b an empty date column is not matched at all: the entered date is used', txt(w.v));
  ok(() => !u.v.ok && u.v.errors.some(e => /Your column "Count date" has no readable date/.test(e)), 'SD13 the same empty column with nothing entered: stopped, naming the empty column', u.v.errors); }
{ const t = through(byId('pet-shop'), { stockDate: '2026-12-15' }); ok(() => t.v.ok && t.v.info.some(i => /taken from your column "Count date"; the date you entered is not used/.test(i)) && day(t.r.e.result.snap) === '2026-11-30', 'SD14 a readable date column wins over an entered date, and the customer is told', txt(t.v)); }
{ const t = through(byId('pet-shop'), { dates: '' }); ok(() => !t.v.ok && t.v.errors.some(e => /stock dates written as text \(for example "30\/11\/2026"\)/.test(e) && /Dates written as text/.test(e)), 'SD16 stock dates written as text with no date setting: stopped, asking how the dates are written (this route used to give 1 Jan 1970 silently)', t.v.errors); }
// garden centre and gift shop (dated stock counts) unchanged; messy shop needs the date
{ const g = through(byId('garden-centre')), m0 = through(byId('messy-pet-shop'), { stockDate: '' }), m = through(byId('messy-pet-shop'));
  ok(() => g.v.ok && day(g.r.e.result.snap) && !m0.v.ok && m.v.ok && day(m.r.e.result.snap) === '2026-11-30', 'SD15 garden centre unchanged; the messy shop is stopped without a date and analysed from the date entered'); }

console.log(`\nstock-date: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
