// T7 + History V2 integration check (Round 8, 30 Nov 2026). SYNTHETIC. Builds a History V2 file the way the preview does (capture +
// recordSignals at several uploads), imports customer statements (roles only), writes it gzipped to <out>, then runs
// t7-evaluate.js --check --history and the full T7 run with --history (statements as labels). Usage: node t7-history-integration.js <out folder>
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), cp = require('child_process'), XLSX = require('xlsx');
const APP = path.resolve(__dirname, '../../../../..'), OUT = path.resolve(process.argv[2] || '/tmp/t7-hv2'); fs.mkdirSync(OUT, { recursive: true });
const js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8'), W = require(path.join(APP, 'tests/stage3c/make-library-workbook.js')), C = require('../fading-stage1/common-v3.js');
const ctx = vm.createContext({ XLSX, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext(['calculations.js', 'forecasting.js', 'app.js', 'excel-import.js', 'engine/engine-api.js'].map(js).join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__E=CGEngine;', ctx);
const G = C.groups(20261205), list = [].concat(G.longFade.slice(0, 20), G.genuine.slice(0, 10), G.gapReturn.slice(0, 20), G.other.filter(s => s.values.every(v => v !== null)).slice(0, 40));
const book = (m, yn) => { const wb = W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 't7 history integration', months: m }); const r = XLSX.utils.sheet_to_json(wb.Sheets.Products, { raw: true }); r.forEach(p => { p.Active_YN = yn(p.SKU, m); }); wb.Sheets.Products = XLSX.utils.json_to_sheet(r); return XLSX.read(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', cellDates: true }), { type: 'buffer', cellDates: true }); };
/* Active_YN: genuine fades flagged N 3 months after their fade starts (late flag); everything else Y */
const ynOf = (sku, m) => { const s = list.find(x => x.id === sku); return s && s.group === 'genuine' && m >= s.fadeFrom + 3 ? 'N' : 'Y'; };
const H = ctx.__E.history; let f = null;
for (const m of [30, 32, 34, 36]) { ctx.__go(book(m, ynOf)); f = H.capture(f).file; H.v2.recordSignals(f); }
const today = '2026-11-30', rows = ['product,status,effective_month,stated_on,source_role,last_intended_sale_month,pause_start_month,expected_return_month,reason_code'];
list.forEach(s => { if (s.group === 'genuine') rows.push([s.id, 'discontinued', '2025-01', today, 'product-management', '2024-12', '', '', 'end-of-life'].join(','));
  else if (s.group === 'gapReturn') rows.push([s.id, 'paused', '2025-06', today, 'planning', '', '2025-06', '', 'demand-pause'].join(','));
  else if (s.group === 'longFade') rows.push([s.id, 'discontinued', '2025-03', today, 'sales', '2025-02', '', '', 'replaced'].join(','));
  else rows.push([s.id, 'active', '2024-01', today, 'operations', '', '', '', ''].join(',')); });
/* one deliberate conflict: the first long fade also stated active for the same month by another role */
rows.push([list[0].id, 'active', '2025-03', today, 'finance', '', '', '', ''].join(','));
const imp = H.v2.importStatuses(f, rows.join('\n'));
const file = path.join(OUT, 'synthetic-history-v2.json.gz'); fs.writeFileSync(file, zlib.gzipSync(H.exportText(f)));
const wbFile = path.join(OUT, 'synthetic-workbook-36.xlsx'); XLSX.writeFile(book(36, ynOf), wbFile);
const T7 = path.resolve(__dirname, '../../t7/t7-evaluate.js'), run = a => cp.execFileSync('node', [T7].concat(a), { encoding: 'utf8', env: process.env });
const r1 = run(['--check', '--workbook', wbFile, '--history', file, '--out', path.join(OUT, 'readiness-with-history.json')]);
const r2 = run(['--workbook', wbFile, '--history', file, '--cuts', '6', '--out', path.join(OUT, 't7-run-with-history.json')]);
const rd = JSON.parse(fs.readFileSync(path.join(OUT, 'readiness-with-history.json'), 'utf8')), t7 = JSON.parse(fs.readFileSync(path.join(OUT, 't7-run-with-history.json'), 'utf8'));
console.log(JSON.stringify({ synthetic: true, statementsImported: imp.added, historyVersion: f.version, signalSnapshots: Object.values(f.datasets)[0].v2.signals.length,
  readiness: { line: r1.trim(), statusHistory: rd.statusHistory, historyFile: rd.historyFile, truthClasses: rd.truth && rd.truth.classes },
  t7: { line: r2.trim(), labelsFrom: t7.inputs.labelsFrom, leftOut: t7.inputs.historyLeftOut, perCutBasis: t7.classification.perCut.basis, errors: t7.classification.errors && { pausedCalledDiscontinued: t7.classification.errors.pausedCalledDiscontinued, discontinuedNotCalledDiscontinued: t7.classification.errors.discontinuedNotCalledDiscontinued } } }, null, 1));
