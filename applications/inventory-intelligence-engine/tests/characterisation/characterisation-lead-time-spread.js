// Characterisation (records EXISTING behaviour, not necessarily correct behaviour; tests/characterisation/README.md):
// the APPROVED lead-time spread used in safety stock, recorded before the Stage 3C blended estimator (ROADMAP.md Phase 2,
// "preceded by a test recording today's behaviour"). The blended estimator is shadow-only and does not change any of this.
// Recorded on 28 Nov 2026 from the approved engine (Tag-7 behaviour; unchanged by the Phase 1-2 working tree):
//  1. a raw material's spread (x.ltS) is its SUPPLIER-WIDE sample SD of received-order lead times, the same for every material of
//     that supplier, whatever the material's own history;
//  2. a supplier with fewer than two usable lead times gives spread 0 (or no value), so no lead-time term enters safety stock;
//  3. finished goods carry no lead-time spread (x.ltS undefined): safety stock has no lead-time term for them;
//  4. three pinned values (Northstar RM001-RM003).
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.join(__dirname, '..', '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const run = f => { const ctx = vm.createContext({ XLSX, console: { log() {} }, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};', ctx); return ctx.__go(XLSX.readFile(f, { cellDates: true })); };
const sd = a => { const m = a.reduce((p, q) => p + q, 0) / a.length; return Math.sqrt(a.reduce((p, q) => p + (q - m) * (q - m), 0) / (a.length - 1)); };
const books = [['northstar', 'fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx'], ['suppliers three', 'fixtures/suppliers/scenario-three.xlsx'], ['suppliers no history', 'fixtures/suppliers/scenario-nohist.xlsx']];
books.forEach(([name, f]) => {
  const file = path.join(__dirname, '..', f), R = run(file), wb = XLSX.readFile(file, { cellDates: true }), po = XLSX.utils.sheet_to_json(wb.Sheets['Purchase Orders'], { defval: null, raw: true });
  const bySup = {}; po.forEach(r => { if (r.Supplier_ID && r.Order_Date instanceof Date && r.Received_Date instanceof Date) (bySup[r.Supplier_ID] || (bySup[r.Supplier_ID] = [])).push((r.Received_Date - r.Order_Date) / 864e5); });
  const sup = Object.values(R.sup || {}), sOf = id => sup.find(s => s.id === id);
  const same = R.rm.every(x => { const s = sOf(x.sup); return (x.ltS || 0) === ((s && s.ltS) || 0); });
  ok(same, `${name}: every raw material's spread equals its supplier's (supplier-wide)`);
  const grp = {}; R.rm.forEach(x => (grp[x.sup] || (grp[x.sup] = new Set())).add(x.ltS || 0)); ok(Object.values(grp).every(g => g.size === 1), `${name}: materials of one supplier share one spread`);
  ok(R.fg.every(x => x.ltS === undefined), `${name}: finished goods carry no lead-time spread`);
  const few = R.rm.filter(x => !bySup[x.sup] || bySup[x.sup].length < 2); ok(few.every(x => !(x.ltS > 0)), `${name}: suppliers with fewer than two lead times give no spread (${few.length} materials)`);
  if (name === 'northstar') {
    const pin = { RM001: 4.7251984085327035, RM002: 3.3685217493004562, RM003: 5.6812537340739935 };
    ok(Object.entries(pin).every(([id, v]) => Math.abs(R.rm.find(x => x.id === id).ltS - v) < 1e-12), 'northstar: RM001-RM003 spreads as recorded on 28 Nov 2026');
    const s1 = R.rm.find(x => x.id === 'RM001').sup; ok(Math.abs(sd(bySup[s1]) - pin.RM001) < 0.5, 'northstar: RM001 spread is close to the plain SD of its supplier\'s order lead times (recorded relationship)');
  }
});
console.log(`characterisation-lead-time-spread: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
