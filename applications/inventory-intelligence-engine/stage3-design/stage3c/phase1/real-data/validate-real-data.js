// Stage 3C Phase 1 F: local validation of a real customer workbook. RUN ONLY ON THE OWNER'S OWN COMPUTER, ONLY WITH THE
// CUSTOMER'S RECORDED PERMISSION (M1-DESIGN.md "Real-file data protection"; ROADMAP.md principles).
//
//   node validate-real-data.js "C:\path\to\customer workbook.xlsx" [--out "C:\somewhere\outside\the\repository\summary.json"]
//
// Needs only Node.js (no installation: it uses the application's own bundled spreadsheet reader and engine files). Nothing is
// sent anywhere. The output contains AGGREGATE STATISTICS ONLY, as approved by the owner: counts, proportions and bucketed
// distributions; a segment is reported separately only when it has at least 10 products, otherwise it is combined into "other
// (under 10 each)". It never prints a product, material, supplier or customer identifier, name, quantity or date. Proportions
// describe this customer's data only, never a market benchmark. Check the output before sharing it.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '../../../..'), j = n => fs.readFileSync(path.join(APP, n), 'utf8');
const args = process.argv.slice(2), file = args.find(a => !a.startsWith('--')), oi = args.indexOf('--out'), outFile = oi >= 0 ? args[oi + 1] : null;
if (!file || !fs.existsSync(file)) { console.error('Usage: node validate-real-data.js <workbook.xlsx> [--out <summary.json outside the repository>]'); process.exit(2); }
if (outFile && path.resolve(outFile).startsWith(path.resolve(APP, '..', '..'))) { console.error('Refused: write the summary outside the repository folder.'); process.exit(2); }

const ctx = vm.createContext({ console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, Uint8Array, ArrayBuffer, DataView, TextDecoder, TextEncoder,
  document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
ctx.self = ctx; ctx.window = ctx;
vm.runInContext(j('assets/xlsx.mini.min.js'), ctx);
delete ctx.window; delete ctx.self; // the engine files must not see a browser window
vm.runInContext([j('js/calculations.js'), j('js/forecasting.js'), j('js/app.js'), j('js/excel-import.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__P=CGProfile;', ctx);
const wb = ctx.XLSX.read(fs.readFileSync(file), { type: 'buffer', cellDates: true });
const R = ctx.__go(wb), prof = ctx.__P.forResult(R, null, 'validate');
const pct = (a, b) => (b ? Math.round(1000 * a / b) / 10 : null);
const bucket = (vals, edges) => { const o = {}; edges.forEach((e, i) => { const lo = e, hi = edges[i + 1]; o[hi === undefined ? `${lo}+` : hi - 1 === lo ? `${lo}` : `${lo}-${hi - 1}`] = vals.filter(v => v >= lo && (hi === undefined || v < hi)).length; }); return o; };
const fg = R.fg || [], rm = R.rm || [], P = Object.values(prof.products);
const segs = {}; P.forEach(p => { segs[p.segment] = (segs[p.segment] || 0) + 1; });
const segOut = {}; let other = 0; Object.entries(segs).forEach(([k, n]) => { if (n >= 10) segOut[k] = { products: n, share: pct(n, P.length) }; else other += n; });
if (other) segOut['other (under 10 each)'] = { products: other, share: pct(other, P.length) };
const poSheet = wb.Sheets['Purchase Orders'], rec = (poSheet ? ctx.XLSX.utils.sheet_to_json(poSheet, { defval: null, raw: true }) : []).filter(r => r && Object.prototype.toString.call(r.Received_Date) === '[object Date]' && isFinite(+r.Received_Date)), received = rec.length, perM = {};
rec.forEach(r => { perM[r.Material_ID] = (perM[r.Material_ID] || 0) + 1; });
const ltN = rm.map(x => perM[x.id] || 0), hist = fg.map(x => (x.gap ? x.gap.observed : 0)), blanks = fg.reduce((q, x) => q + (x.gap ? x.gap.interior + x.gap.trailing : 0), 0), obs = fg.reduce((q, x) => q + (x.gap ? x.gap.observed : 0), 0);
const sumOut = {
  about: 'SCIE Stage 3C real-data validation summary. Aggregate statistics only (owner-approved rule: segments with 10+ products reported separately). Contains no identifiers, names, quantities or dates.',
  profileAlgorithm: prof.alg, finishedGoods: fg.length, rawMaterials: rm.length, calendarMonths: (R.months || []).length,
  historyMonthsPerProduct: bucket(hist, [0, 6, 12, 18, 24, 36]),
  blankMonthShare: pct(blanks, blanks + obs), productsWithBlankMonths: fg.filter(x => x.gap && x.gap.interior + x.gap.trailing > 0).length,
  receivedPurchaseOrders: received, receivedOrdersPerMaterial: bucket(ltN, [0, 1, 3, 5, 10]),
  segments: segOut, reliability: prof.reliability,
  phase4Eligibility: { products50: fg.length >= 50, months24: (R.months || []).length >= 24, receivedOrders200: received !== null && received >= 200 },
  dataQualityIssues: (R.dq || []).length
};
sumOut.phase4Eligibility.eligible = Object.values(sumOut.phase4Eligibility).every(Boolean);
const text = JSON.stringify(sumOut, null, 1);
console.log(text);
if (outFile) { fs.writeFileSync(outFile, text); console.error('Summary written to ' + outFile); }
