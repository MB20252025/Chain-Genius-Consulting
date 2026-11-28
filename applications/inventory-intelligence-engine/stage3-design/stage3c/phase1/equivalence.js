// Stage 3C Phase 1 evidence: are two engine versions' results identical on every workbook? SYNTHETIC/demo workbooks only.
// Compares the whole analysis result R (and, as app.js run() does, the two alternative analyses and a repeat analysis), every forecast (fcAll), forecast assessment (fcCredAll), MRP and feasibility, client
// questions and confidence areas, as JSON (non-finite numbers written as text).
// Usage: node equivalence.js <old app folder> <new app folder> [--fc <replacement forecasting.js for NEW>] <xlsx or folder>...
// Each folder must contain js/calculations.js, js/forecasting.js, js/app.js, js/excel-import.js; js/validation/x1-integrity.js is
// compared too (X1 integrity report, twice) when both folders have it. Exit 1 when anything differs.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const a = process.argv.slice(2), oldDir = a.shift(), newDir = a.shift(); let fcNew = null;
if (a[0] === '--fc') { a.shift(); fcNew = fs.readFileSync(a.shift(), 'utf8'); }
const files = []; const walk = p => { const s = fs.statSync(p); if (s.isDirectory()) fs.readdirSync(p).sort().forEach(f => walk(path.join(p, f))); else if (/\.xlsx$/i.test(p)) files.push(p); };
a.forEach(walk);
const load = (dir, fc) => {
  const j = n => fs.readFileSync(path.join(dir, 'js', n), 'utf8');
  const ctx = vm.createContext({ XLSX, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  const v1 = fs.existsSync(path.join(dir, 'js/validation/x1-integrity.js')) ? fs.readFileSync(path.join(dir, 'js/validation/x1-integrity.js'), 'utf8') : '';
  vm.runInContext([j('calculations.js'), fc || j('forecasting.js'), j('app.js'), j('excel-import.js'), v1].join('\n;\n') + '\n;this.__go=wb=>{WB=typeof CGSheetRows!==\'undefined\'?CGSheetRows.trust(wb):wb;R=analyse();/* as app.js run(): the two alternative analyses on the same workbook (this exercises repeated analyses, e.g. the incremental-import cache) */const p0=CFG.pol;CFG.pol=p0?0:1;let alt,altS;try{alt=analyse()}finally{CFG.pol=p0}const s0=CFG.sup;CFG.sup=s0===1?0:1;try{altS=analyse()}finally{CFG.sup=s0}R=analyse();const o={R,alt,altS,fc:fcAll(),cred:R.hasF?fcCredAll():null};try{o.mrp=mrp();o.feas=feas()}catch(e){o.mrpErr=String(e)}try{o.qs=qs()}catch(e){o.qsErr=String(e)}try{o.conf=confAreas()}catch(e){o.confErr=String(e)}if(typeof CGValidation!==\'undefined\'){try{o.integrity=CGValidation.forEngineResult({workbook:WB,XLSX,result:R,sup:CFG.sup,pol:CFG.pol});o.integrity2=CGValidation.forEngineResult({workbook:WB,XLSX,result:R,sup:CFG.sup,pol:CFG.pol})}catch(e){o.integrityErr=String(e)}}return o};', ctx);
  /* RUN=1 (28 Nov 2026): compare app.js run() itself instead of the emulation above: the old side runs Tag-7's run() sequence
     without the screen step (analyse, R.alt, R.altS, X1 check, link()); the new side runs run.steps 1-4 then link(), as step 5 does.
     On the new side R.alt is then read only after CFG and WB have been changed (and are put back afterwards), to prove that the
     on-demand alternative uses the settings and workbook of its own run. */
  if (process.env.RUN === '1') vm.runInContext('this.__go=wb=>{WB=typeof CGSheetRows!==\'undefined\'?CGSheetRows.trust(wb):wb;INTEG=null;' +
    'if(typeof run===\'function\'&&Array.isArray(run.steps)){run.steps.slice(0,4).forEach(f=>f());link();const c0=Object.assign({},CFG),w0=WB;CFG.z=9;CFG.basis=3;CFG.pol=CFG.pol?0:1;WB={SheetNames:[],Sheets:{}};try{void R.alt}finally{Object.assign(CFG,c0);WB=w0}}' +
    'else{R=analyse();shown={};const p0=CFG.pol;CFG.pol=p0?0:1;try{R.alt=analyse()}finally{CFG.pol=p0}const s0=CFG.sup;CFG.sup=s0===1?0:1;try{R.altS=analyse()}finally{CFG.sup=s0}' +
    'if(typeof CGValidation!==\'undefined\')try{INTEG=CGValidation.forEngineResult({workbook:WB,XLSX,result:R,sup:CFG.sup,pol:CFG.pol})}catch(e){INTEG={status:\'integrity check failed\',error:String(e&&e.message||e)}}link()}' +
    'const o={R,alt:R.alt,altS:R.altS,integ:INTEG,cfg:CFG,fc:fcAll(),cred:R.hasF?fcCredAll():null};try{o.mrp=mrp();o.feas=feas()}catch(e){o.mrpErr=String(e)}try{o.qs=qs()}catch(e){o.qsErr=String(e)}try{o.conf=confAreas()}catch(e){o.confErr=String(e)}return o};', ctx);
  return ctx;
};
const S = o => JSON.stringify(o, (k, v) => (typeof v === 'number' && !isFinite(v) ? 'NUM:' + String(v) : v));
const diff = (x, y, p, out) => { if (out.length > 8) return; if (S(x) === S(y)) return; if (x && y && typeof x === 'object' && typeof y === 'object') { new Set([...Object.keys(x), ...Object.keys(y)]).forEach(k => diff(x[k], y[k], p + '.' + k, out)); } else out.push(p); };
/* NEWREAD: the new side's reader options (env NEWREAD as JSON), for example the application's READ_OPTS */
const NEWREAD = Object.assign({ cellDates: true }, process.env.NEWREAD ? JSON.parse(process.env.NEWREAD) : {});
let bad = 0, n = 0;
files.forEach(f => {
  let o, m; try { o = load(oldDir).__go(XLSX.readFile(f, { cellDates: true })); } catch (e) { o = { err: String(e.message || e) }; }
  try { m = load(newDir, fcNew).__go(XLSX.readFile(f, NEWREAD)); } catch (e) { m = { err: String(e.message || e) }; }
  n++; const d = []; diff(o, m, '', d);
  if (d.length) bad++;
  console.log((d.length ? 'DIFFERS  ' : 'identical ') + path.relative(process.cwd(), f) + (o.err || m.err ? '  (both: ' + (o.err ? 'old error ' + o.err.slice(0, 60) : 'ok') + ' / ' + (m.err ? 'new error ' + m.err.slice(0, 60) : 'ok') + ')' : '') + (d.length ? '  ' + d.slice(0, 8).join(' ') : ''));
});
console.log(`${n - bad} of ${n} workbooks identical`);
process.exit(bad ? 1 : 0);
