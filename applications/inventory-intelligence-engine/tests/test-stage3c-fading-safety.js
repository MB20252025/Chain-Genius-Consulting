// Fading Stage 1 SAFETY scenarios (round 4, 29 Nov 2026; owner instruction "Fading Stage 1 - Round 4", item 4). SHADOW ONLY. SYNTHETIC.
// Hand-built 36-month demand shapes that stress Fading detection and Stage 1: seasonal off-seasons, intermittent, lumpy, sparse,
// returning demand (after 6 and 9 zero months), residual sales after a collapse, missing months (blank in the middle and at the end),
// a fade to zero, and products whose customer status (Products.Active_YN) is "N". Each is run through the full engine at every monthly
// cut from 25 to 36 months. Invariants checked at EVERY cut for EVERY product:
//   (1) suspected (segment Fading): Stage 1 applies: basis 'suspected fading', 'reorder point', ROP >= approved ROP, SS >= approved SS,
//       ROP = lead-time demand + SS, and an order suggestion whenever the stock position is at or below ROP (protection is never removed);
//   (2) not suspected: the shadow result is identical with Stage 1 on and off (Stage 1 touches nothing else);
//   (3) Active_YN = "N" changes nothing in the shadow (no automatic classification: customer status is not yet used, by decision);
//   (4) the customer-facing analysis rows are unchanged by the shadow runs.
// Expected segment sequences are NOT asserted here (detection is covered by test-stage3c-profile and the T5 tools); they are printed
// with --print so the behaviour can be reviewed (S Fast & steady, V Variable, O Occasional, F Fading, T Too little history, N New). NOT YET ACCEPTED: registered as PENDING.
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.join(__dirname, '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8'), W = require('./stage3c/make-library-workbook.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), PRINT = process.argv.includes('--print');
const ctx = vm.createContext({ XLSX, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__E=CGEngine;', ctx);
const rep = (v, n) => new Array(n).fill(v), seasonal = Array.from({ length: 36 }, (_, i) => [7, 8, 9].includes((10 + i) % 12) ? 0 : 40); // no sales Jun-Aug
const S = [
  ['seasonal off-season (Jun-Aug zero)', 'seasonal', seasonal],
  ['intermittent (every 3rd month)', 'intermittent', Array.from({ length: 36 }, (_, i) => (i % 3 === 0 ? 30 : 0))],
  ['lumpy (irregular large orders)', 'lumpy', Array.from({ length: 36 }, (_, i) => ([2, 3, 7, 11, 12, 17, 20, 25, 26, 31].includes(i) ? [120, 15, 300, 40, 90, 200, 25, 160, 60, 110][[2, 3, 7, 11, 12, 17, 20, 25, 26, 31].indexOf(i)] : 0))],
  ['sparse (2 units every 4 months)', 'sparse', Array.from({ length: 36 }, (_, i) => (i % 4 === 1 ? 2 : 0))],
  ['returning after 6 zero months', 'returning', rep(20, 24).concat(rep(0, 6), rep(20, 6))],
  ['returning after 9 zero months', 'returning', rep(20, 22).concat(rep(0, 9), rep(20, 5))],
  ['residual sales after collapse (to 6%)', 'residual', rep(50, 24).concat(rep(3, 12))],
  ['fade to zero', 'fade', rep(30, 26).concat(rep(0, 10))],
  ['missing months in the middle', 'missing', rep(25, 14).concat(rep(null, 4), rep(25, 18))],
  ['missing months at the end (no rows)', 'missing', rep(25, 32).concat(rep(null, 4))],
  ['zeros then missing months', 'missing', rep(25, 26).concat(rep(0, 6), rep(null, 4))],
  ['single sale after zeros', 'returning', rep(30, 24).concat(rep(0, 6), [30], rep(0, 5))],
  ['long off-season (Nov-Apr zero, 6 months)', 'seasonal', Array.from({ length: 36 }, (_, i) => ((10 + i) % 12 >= 10 || (10 + i) % 12 <= 3 ? 0 : 60))],
];
const list = S.map(([name, pattern, values], i) => ({ id: 'SAFE' + String(i + 1).padStart(2, '0'), name, pattern, values }));
const seqs = {}; let suspectedCuts = 0, ordersChecked = 0;
for (let m = 25; m <= 36; m++) {
  const mk = statusN => { const wb = W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, m) })), { title: 'fading safety ' + m });
    // every second product holds no stock and nothing on order, so its position is below any reorder point and the order suggestion is exercised
    const inv = XLSX.utils.sheet_to_json(wb.Sheets.Inventory, { raw: true }); inv.forEach(r => { const k = list.findIndex(s => s.id === r.Item_ID); if (k >= 0 && k % 2 === 1) { r.On_Hand_Qty = 0; r.On_Order_Qty = 0; r.Allocated_Qty = 0; } }); wb.Sheets.Inventory = XLSX.utils.json_to_sheet(inv, { cellDates: true });
    if (statusN) { const p = XLSX.utils.sheet_to_json(wb.Sheets.Products, { raw: true }); p.forEach(r => { r.Active_YN = 'N'; }); wb.Sheets.Products = XLSX.utils.json_to_sheet(p); } return wb; };
  const R = ctx.__go(mk(false)), rows0 = JSON.stringify({ fg: R.fg, rm: R.rm }), on = ctx.__E.shadow(0.95).items, off = ctx.__E.shadow(0.95, { fadingStage1: false }).items, byId = Object.fromEntries(R.fg.map(x => [x.id, x]));
  let inv1 = true, inv2 = true, inv1msg = '';
  R.fg.forEach(x => { const s = on[x.id]; (seqs[x.id] = seqs[x.id] || []).push(({ 'Fading': 'F', 'Too little history': 'T', 'New': 'N', 'Fast & steady': 'S', 'Variable': 'V', 'Occasional': 'O' })[s.segment] || '?');
    if (s.segment === 'Fading') { suspectedCuts++;
      const good = s.basis === 'suspected fading' && s.policy === 'reorder point' && s.rop >= x.ropR - 1e-9 && s.ss >= x.ssR - 1e-9 && near(s.rop, s.ltDemand + s.ss) && (!(isFinite(x.pos) && x.pos <= s.rop) || s.order > 0);
      if (isFinite(x.pos) && x.pos <= s.rop) ordersChecked++;
      if (!good) { inv1 = false; inv1msg += ` ${x.id}@${m}`; } }
    else if (JSON.stringify(s) !== JSON.stringify(off[x.id])) inv2 = false; });
  ok(inv1, `${m} months: every suspected product is protected by Stage 1 (floors, consistency, order suggestion)${inv1msg}`);
  ok(inv2, `${m} months: every product that is not suspected is identical with Stage 1 on and off`);
  ok(JSON.stringify({ fg: R.fg, rm: R.rm }) === rows0, `${m} months: the customer-facing analysis rows are unchanged by the shadow runs`);
  const onJ = JSON.stringify(on); ctx.__go(mk(true)); const onN = ctx.__E.shadow(0.95).items;
  ok(JSON.stringify(onN) === onJ, `${m} months: Active_YN = "N" on every product changes no shadow result (customer status not used: no automatic classification)`);
}
ok(suspectedCuts > 0 && ordersChecked > 0, `the scenarios exercise the suspected state (${suspectedCuts} suspected product-cuts, ${ordersChecked} at or below ROP)`);
if (PRINT) list.forEach(s => console.log(s.id.padEnd(7), seqs[s.id].join(''), '', s.name));
console.log(`test-stage3c-fading-safety: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
