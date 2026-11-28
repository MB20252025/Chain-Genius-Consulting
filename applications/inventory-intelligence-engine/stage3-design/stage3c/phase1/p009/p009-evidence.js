// P-009 evidence (Stage 3C Phase 1 E). PREPARED, NOT APPLIED: the approved js/forecasting.js is unchanged; the proposed version
// is forecasting.p009.js in this folder (difference: P-009.patch). SYNTHETIC DATA ONLY (Northstar demonstration workbook, changed
// in memory). Usage: node p009-evidence.js
// Part 1: a gap case. FG001's months 4 and 6 (calendar) are set far above normal and month 5 is removed (blank). The approved
//   rule counts the two extremes as adjacent (one level-shift run); the proposed rule sees a blank month between them on the
//   calendar, so they are two isolated outliers. Control cases: the same extremes with no blank month between them (a real run:
//   both versions agree), and one extreme alone (both agree).
// Part 2: every repository workbook gives identical results under both versions (run equivalence.js; see README).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.resolve(__dirname, '../../../..'), j = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const NS = path.join(APP, 'tests/fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const eng = fc => { const c = vm.createContext({ XLSX, console: { log() {} }, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  vm.runInContext([j('calculations.js'), fc, j('app.js'), j('excel-import.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return fcCredAll()};', c); return c; };
const OLD = eng(j('forecasting.js')), NEW = eng(fs.readFileSync(path.join(__dirname, 'forecasting.p009.js'), 'utf8'));
function book(edit) {
  const wb = XLSX.readFile(NS, { cellDates: true }), rows = XLSX.utils.sheet_to_json(wb.Sheets['Demand History'], { defval: null, raw: true });
  const fg = rows.filter(r => r.SKU === 'FG001').sort((a, b) => a.Month_Start - b.Month_Start), keep = edit(fg);
  const out = rows.filter(r => r.SKU !== 'FG001').concat(keep);
  wb.Sheets['Demand History'] = XLSX.utils.json_to_sheet(out, { cellDates: true }); return wb;
}
const big = r => Object.assign({}, r, { Units_Sold: r.Units_Sold * 8 });
const cases = {
  'gap between two extremes (P-009 case)': fg => fg.map((r, i) => (i === 3 || i === 5 ? big(r) : r)).filter((r, i) => i !== 4),
  'two adjacent extremes, no gap (control: a real run)': fg => fg.map((r, i) => (i === 3 || i === 4 ? big(r) : r)),
  'one extreme, no gap (control)': fg => fg.map((r, i) => (i === 3 ? big(r) : r)),
  'unchanged Northstar (control)': fg => fg
};
const pick = c => ({ out: c.out, shift: c.shift, dq: c.dq, conf: c.conf, finding: c.finding, why: c.confWhy });
let differs = 0;
Object.entries(cases).forEach(([name, ed]) => {
  const a = OLD.__go(book(ed)).FG001, b = NEW.__go(book(ed)).FG001, same = JSON.stringify(a) === JSON.stringify(b);
  if (!same) differs++;
  console.log(`\n${name}: ${same ? 'identical' : 'DIFFERENT'}\n  approved: ${JSON.stringify(pick(a))}\n  proposed: ${JSON.stringify(pick(b))}`);
});
console.log(`\n${differs} of ${Object.keys(cases).length} cases differ (expected: only the P-009 case)`);
