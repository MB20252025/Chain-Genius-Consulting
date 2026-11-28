// Stage 3C Phase 2 (owner approval 28 Nov 2026): safeguards for the results-identical performance work (incremental import, shared
// sheet conversion, run steps). Results equivalence itself is proven by stage3-design/stage3c/phase1/equivalence.js on every
// workbook; this test keeps the ASSUMPTIONS behind the speed-ups true:
//  1. the engine never writes to its input rows (they are shared between analyses without copying) - checked with a recording
//     proxy on every fixture workbook through a full run (three analyses, the integrity check, forecasts);
//  2. no engine file calls a Date setter (shared rows hold shared Date objects);
//  3. the per-upload cache: the same sheet gives the same row objects, a new upload is read afresh; the integrity check gets copies;
//  4. the header row read alone equals the first row of the whole-sheet read;
//  5. run() and its steps give the same result;
//  6. the alternative-policy analysis, calculated on demand, equals the eager one and uses its own run's settings and workbook.
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.join(__dirname, '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const RD = { cellDates: true, cellText: false, cellHTML: false, dense: true };
const mk = (xi, extra) => { const ctx = vm.createContext(Object.assign({ XLSX, console: { log() {} }, Math, Date, JSON, Intl, WeakMap, Set, Proxy, Reflect, document: undefined }, extra || {}));
  vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), xi || js('excel-import.js'), js('validation/x1-integrity.js')].join('\n;\n') + '\n;this.__ld=wb=>{WB=CGSheetRows.trust(wb)};this.__ldRaw=wb=>{WB=wb};this.__rows=n=>rows(n);this.__hdr=n=>sheetHeaders(n);this.__an=()=>{R=analyse();return R};this.__full=()=>{R=analyse();const p0=CFG.pol;CFG.pol=p0?0:1;R.alt=analyse();CFG.pol=p0;const s0=CFG.sup;CFG.sup=s0===1?0:1;R.altS=analyse();CFG.sup=s0;CGValidation.forEngineResult({workbook:WB,XLSX,result:R,sup:CFG.sup,pol:CFG.pol});fcAll();return R};this.__steps=()=>run.steps;this.__SR=CGSheetRows;', ctx); return ctx; };
/* 1. recording proxy on every row the engine receives */
{
  const writes = {}; let xi = js('excel-import.js');
  const a = "let a=C.get(ws);if(!a){a=conv(ws);C.set(ws,a)}return a.slice()}";
  ok(xi.includes(a), 'the engine rows cache is where this test expects it');
  xi = xi.replace(a, "let a=C.get(ws);if(!a){a=conv(ws).map(r=>new Proxy(r,{set(t,k,v){__w[n+' set '+String(k)]=1;return Reflect.set(t,k,v)},deleteProperty(t,k){__w[n+' delete '+String(k)]=1;return Reflect.deleteProperty(t,k)},defineProperty(t,k,d){__w[n+' define '+String(k)]=1;return Reflect.defineProperty(t,k,d)}}));C.set(ws,a)}return a.slice()}");
  const files = []; const walk = p => { const s = fs.statSync(p); if (s.isDirectory()) fs.readdirSync(p).sort().forEach(f => walk(path.join(p, f))); else if (/\.xlsx$/.test(p)) files.push(p); };
  walk(path.join(__dirname, 'fixtures')); let runs = 0;
  files.forEach(f => { let wb; try { wb = XLSX.readFile(f, RD); } catch (e) { return; } const c = mk(xi, { __w: writes }); c.__ld(wb); try { c.__full(); runs++; } catch (e) { /* workbooks the engine refuses (missing sheets) */ } });
  ok(runs >= 20 && Object.keys(writes).length === 0, `the engine never writes to its input rows (${runs} workbooks, full runs): ${JSON.stringify(writes)}`);
}
/* 2. no Date setters in engine files */
{
  const files = ['calculations.js', 'forecasting.js', 'app.js', 'excel-import.js', 'engine/engine-api.js'], bad = files.filter(f => /\.set(UTC)?(FullYear|Month|Date|Hours|Minutes|Seconds|Milliseconds|Time)\(/.test(js(f)));
  ok(bad.length === 0, 'no Date setter in the engine files: ' + bad.join());
}
/* 3-4. cache behaviour, integrity copies, header row */
{
  const f = path.join(__dirname, 'fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx'), c = mk(), wb = XLSX.readFile(f, RD); c.__ld(wb);
  const a1 = c.__rows('Demand History'), a2 = c.__rows('Demand History');
  ok(a1 !== a2 && a1.length === a2.length && a1.every((r, i) => r === a2[i]), 'the same sheet gives a fresh array of the same row objects');
  const ref = XLSX.utils.sheet_to_json(wb.Sheets['Demand History'], { raw: true, cellDates: true });
  ok(a1.length === ref.length && a1.every((r, i) => r.__rowNum__ === ref[i].__rowNum__), 'cached rows keep their sheet row numbers');
  const wb2 = XLSX.readFile(f, RD); c.__ld(wb2); ok(c.__rows('Demand History')[0] !== a1[0], 'a new upload is converted afresh');
  const r1 = c.__SR.rawCopy(wb2.Sheets['Purchase Orders']), r2 = c.__SR.rawCopy(wb2.Sheets['Purchase Orders']); r1[0].Order_Date = 'changed';
  ok(r2[0].Order_Date !== 'changed' && r1[0] !== r2[0] && JSON.stringify(r2) === JSON.stringify(XLSX.utils.sheet_to_json(wb2.Sheets['Purchase Orders'], { raw: true, cellDates: true })), 'the integrity check gets its own copies, equal to a fresh conversion');
  const hdr = ['Products', 'Demand History', 'Purchase Orders', 'Inventory'].every(n => JSON.stringify(c.__hdr(n)) === JSON.stringify((XLSX.utils.sheet_to_json(wb2.Sheets[n], { header: 1, raw: true })[0] || []).map(h => String(h).trim()).filter(Boolean)) || JSON.stringify(c.__hdr(n)) === JSON.stringify(XLSX.utils.sheet_to_json(wb2.Sheets[n], { header: 1, raw: true })[0]));
  ok(hdr, 'the header row read alone equals the first row of the whole sheet');
}
/* 3b. a workbook that was not read from a file by the page (built or edited in place) is never cached */
{
  const f = path.join(__dirname, 'fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx'), c = mk(), wb = XLSX.readFile(f, RD); c.__ldRaw(wb);
  const a = c.__rows('Demand History'), b = c.__rows('Demand History'); ok(a[0] !== b[0], 'an untrusted workbook is converted afresh every time (in-place edits are always seen)');
}
/* 5. run() steps */
{
  const f = path.join(__dirname, 'fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx'), c = mk(); c.__ld(XLSX.readFile(f, RD));
  const st = c.__steps(); ok(Array.isArray(st) && st.length === 5, 'run() is one list of 5 steps');
  const full = JSON.stringify(c.__full().fg.map(x => [x.id, x.ssR, x.ropR, x.exQty]));
  st.slice(0, 3).forEach(s => s()); ok(JSON.stringify(vm.runInContext('R', c).fg.map(x => [x.id, x.ssR, x.ropR, x.exQty])) === full, 'the analysis steps give the same result as a straight run');
}
/* 6. the alternative-policy analysis on demand (owner approval 28 Nov 2026, item 5): same figures as the eager run, computed with the
   settings and workbook of its own run even when they have changed before it is first read, and the globals are put back */
{
  const f = path.join(__dirname, 'fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx'), sig = r => JSON.stringify([...r.fg, ...r.rm].map(x => [x.id, x.sev, x.ssU, x.ropU, x.ssR]));
  const c = mk(); c.__ld(XLSX.readFile(f, RD)); const eager = sig(c.__full().alt);
  const d = mk(); d.__ld(XLSX.readFile(f, RD)); const st = d.__steps(); st.slice(0, 4).forEach(s => s());
  const R = vm.runInContext('R', d), desc = Object.getOwnPropertyDescriptor(R, 'alt');
  ok(desc && typeof desc.get === 'function' && desc.enumerable, 'R.alt is an on-demand property after the run steps (enumerable, so a whole-result comparison still includes it)');
  vm.runInContext('this.__z0=CFG.z;this.__w0=WB;CFG.z=9;CFG.basis=3;WB={SheetNames:[],Sheets:{}}', d);
  const lazy = sig(R.alt), after = vm.runInContext('[CFG.z,CFG.basis,WB.SheetNames.length]', d);
  ok(lazy === eager, 'read after the settings and workbook changed, R.alt still equals the eager alternative analysis of that run');
  ok(after[0] === 9 && after[1] === 3 && after[2] === 0 && R.alt === R.alt, 'the current settings and workbook are put back afterwards, and the analysis runs once');
  R.alt = { fg: [], rm: [] }; ok(R.alt.fg.length === 0, 'R.alt can still be assigned, as before');
}
console.log(`test-stage3c-performance: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
