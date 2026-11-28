// Stage 3C Phase 1 evidence: are two engine versions' results identical on every workbook? SYNTHETIC/demo workbooks only.
// Compares the whole analysis result R, every forecast (fcAll), forecast assessment (fcCredAll), MRP and feasibility, client
// questions and confidence areas, as JSON (non-finite numbers written as text).
// Usage: node equivalence.js <old app folder> <new app folder> [--fc <replacement forecasting.js for NEW>] <xlsx or folder>...
// Each folder must contain js/calculations.js, js/forecasting.js, js/app.js, js/excel-import.js. Exit 1 when anything differs.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const a = process.argv.slice(2), oldDir = a.shift(), newDir = a.shift(); let fcNew = null;
if (a[0] === '--fc') { a.shift(); fcNew = fs.readFileSync(a.shift(), 'utf8'); }
const files = []; const walk = p => { const s = fs.statSync(p); if (s.isDirectory()) fs.readdirSync(p).sort().forEach(f => walk(path.join(p, f))); else if (/\.xlsx$/i.test(p)) files.push(p); };
a.forEach(walk);
const load = (dir, fc) => {
  const j = n => fs.readFileSync(path.join(dir, 'js', n), 'utf8');
  const ctx = vm.createContext({ XLSX, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  vm.runInContext([j('calculations.js'), fc || j('forecasting.js'), j('app.js'), j('excel-import.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();const o={R,fc:fcAll(),cred:R.hasF?fcCredAll():null};try{o.mrp=mrp();o.feas=feas()}catch(e){o.mrpErr=String(e)}try{o.qs=qs()}catch(e){o.qsErr=String(e)}try{o.conf=confAreas()}catch(e){o.confErr=String(e)}return o};', ctx);
  return ctx;
};
const S = o => JSON.stringify(o, (k, v) => (typeof v === 'number' && !isFinite(v) ? 'NUM:' + String(v) : v));
const diff = (x, y, p, out) => { if (out.length > 8) return; if (S(x) === S(y)) return; if (x && y && typeof x === 'object' && typeof y === 'object') { new Set([...Object.keys(x), ...Object.keys(y)]).forEach(k => diff(x[k], y[k], p + '.' + k, out)); } else out.push(p); };
let bad = 0, n = 0;
files.forEach(f => {
  let o, m; try { o = load(oldDir).__go(XLSX.readFile(f, { cellDates: true })); } catch (e) { o = { err: String(e.message || e) }; }
  try { m = load(newDir, fcNew).__go(XLSX.readFile(f, { cellDates: true })); } catch (e) { m = { err: String(e.message || e) }; }
  n++; const d = []; diff(o, m, '', d);
  if (d.length) bad++;
  console.log((d.length ? 'DIFFERS  ' : 'identical ') + path.relative(process.cwd(), f) + (o.err || m.err ? '  (both: ' + (o.err ? 'old error ' + o.err.slice(0, 60) : 'ok') + ' / ' + (m.err ? 'new error ' + m.err.slice(0, 60) : 'ok') + ')' : '') + (d.length ? '  ' + d.slice(0, 8).join(' ') : ''));
});
console.log(`${n - bad} of ${n} workbooks identical`);
process.exit(bad ? 1 : 0);
