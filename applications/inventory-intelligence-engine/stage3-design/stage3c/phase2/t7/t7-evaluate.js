// T7 REAL-DATA VALIDATION FRAMEWORK for Fading detection and Fading Stage 1 (version t7-framework-v1, 29 Nov 2026).
// Runs the UNCHANGED engine (working-tree js/: detection unchanged, Stage 1 in the shadow) over a customer's own workbook and compares
// it with a GROUND-TRUTH file that the customer supplies. Nothing is written into the repository unless --out points there: real data
// and its results must stay outside the repository (M1-DESIGN "Real-file data protection").
//
// GROUND TRUTH (CSV, one row per product; header required):
//   sku, class, last_intended_sale_month, pause_start_month, return_month, reason, source, recorded_on
//   class: active | paused | discontinued        months: YYYY-MM
//   discontinued -> last_intended_sale_month required (the last month the customer intended to sell it)
//   paused       -> pause_start_month required; return_month if demand has returned (blank = not yet returned)
//   source       -> REQUIRED for every row: who or what system says so (for example "sales director, 2027-01 review")
// The tool REFUSES ground truth whose source mentions "synthetic", "self-test" or "constructed", unless --self-test is given; a self-test
// output is stamped "SELF-TEST: SYNTHETIC LABELS, NOT T7 EVIDENCE" throughout. Synthetic labels are never ground truth.
//
// WHAT IT MEASURES (for the last --cuts months; each cut uses only the months up to and including it, shifted so that the cut month is
// the workbook's last month, i.e. "as if the upload had been made then"):
//   detection: discontinued products suspected within 6 months of the last intended sale (recall), detection delay; false suspicion among
//     active products (share of active product-months suspected) and among paused products (during the pause; and the exit lag after
//     demand returns); every figure also by demand pattern and by Product_Family;
//   consequences: a day-by-day replay of the months after each cut (each month's real units spread over its calendar days, seeded,
//     identical for every policy) for the approved policy, today's v4 shadow (two readings) and Stage 1: stock-outs per product-year,
//     demand served, average stock value, hindsight excess (stock not needed in the next 90 days), by class and pattern.
//   thresholds: compared with the PROVISIONAL T7 values below. They are NOT approved requirements and must not be treated as such.
// Usage: node t7-evaluate.js --workbook <customer.xlsx> --truth <truth.csv> --out <results.json> [--cuts 12] [--lead <days>]
//                            [--status-history <signals.csv>] [--opening approved|own]
//        node t7-evaluate.js --check --workbook <customer.xlsx> [--truth <truth.csv>] --out <readiness.json>
//        node t7-evaluate.js --template --workbook <customer.xlsx> --out <truth-template.csv>
//        node t7-evaluate.js --self-test --out <file>     (builds a synthetic workbook and synthetic labels to check the mechanics)
//
// VERSION 3 (Round 5, 29 Nov 2026; owner decision 5: Active_YN is NOT approved for automatic policy changes; T7 continues):
//   --history    (v3.3, Round 8) a SCIE forecast-history file, version 2 (.json or .json.gz): its verified signal snapshots become the
//                status history and, when no --truth is given, its customer status statements become the labels (latest effective
//                statement per product; conflicts left out and listed). Verified with the engine's own History V2 checks.
//   --check      readiness report on a customer workbook BEFORE a T7 run (v3.1, Round 6: useful without labels: required and
//                optional columns, data problems, a verdict per signal, status-history availability, what needs the customer): which signals exist and how completely, stale-looking flags,
//                truth-file coverage, and which T7 measures will be measurable. Reads only; no replay.
//   --template   writes a truth-file template listing every finished good, with the workbook's Active_YN and last month with demand as
//                REFERENCE columns only. class and source are left blank: the customer must fill them; the tool never pre-fills a class.
//   --status-history  monthly snapshots of the status signals (History V2 stand-in, see T7-VALIDATION-FRAMEWORK.md section 8):
//                sku, month (YYYY-MM), active_yn, forecast_units, allocated_qty, open_po_qty. With it, the proposed rule is applied at
//                EVERY cut with that month's signals (instead of once, with the latest upload), so classification delay and switching
//                can be measured. Without it, only the latest upload's signals exist (W5).
//   high-value products: consumption value = last 12 months' units x unit cost at the last cut; A = products making the first 80%,
//                B the next 15%, C the rest. Errors and consequences are reported by A/B/C, and every misclassified A product is listed.
//   service: units served and units NOT served are the PRIMARY measures (W2); stock-out events are secondary.
//   signal quality: Active_YN = N precision and coverage against the truth, stale-looking flags (N with recent demand; Y with none for
//                12 months), and for each forward signal how often it appears on paused versus discontinued products.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx'), crypto = require('crypto');
const VERSION = 't7-framework-v3.3', APP = path.resolve(__dirname, '../../../..');
const PROVISIONAL = { status: 'PROVISIONAL (owner decision 4, 29 Nov 2026): to be calibrated on the first real dataset; NOT approved requirements',
  discontinuedRecallWithin6Months: { atLeast: 0.90 }, activeFalseSuspicion: { atMost: 0.02, reviewBandUpTo: 0.05, note: '2-5%: report and hold the design; above 5%: prepare a detection redesign proposal before any switch-over' },
  longFadeExcessReview: { investigateGated6From: 1.46, assessIfBelow: 1.30 }, discontinuedShareReview: { smallBelow: 0.02, materialAbove: 0.10 } };
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; }, SELF = process.argv.includes('--self-test'), CHECK = process.argv.includes('--check'), TEMPLATE = process.argv.includes('--template');
const OUT = arg('--out'), CUTS = +(arg('--cuts') || 12), LEAD = arg('--lead'), OPENING = arg('--opening') || 'approved';
if (!['approved', 'own'].includes(OPENING)) { console.error('--opening must be approved or own'); process.exit(2); }
if (!OUT || (!SELF && (!arg('--workbook') || (!arg('--truth') && !arg('--history') && !CHECK && !TEMPLATE)))) { console.error('usage: see the header of t7-evaluate.js'); process.exit(2); }
const js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8'), sha = b => crypto.createHash('sha256').update(b).digest('hex');
function engine() {
  const ctx = vm.createContext({ XLSX, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  vm.runInContext(['calculations.js', 'forecasting.js', 'app.js', 'excel-import.js', 'engine/engine-api.js'].map(js).join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__set=(k,v)=>{CFG[k]=v};this.__E=CGEngine;this.__S=CGShadow;this.__fc=()=>fcAll();', ctx);
  if (LEAD) ctx.__set('fgLT', +LEAD); return ctx;
}
const mkey = d => { const t = new Date(+d + 12 * 3600e3); return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0'); };
const addM = (k, n) => { const [y, m] = k.split('-').map(Number), d = new Date(Date.UTC(y, m - 1 + n, 1)); return mkey(d); };
const diffM = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
function csv(text) { const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x !== '')) rows.push(row); row = []; } else f += c; }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const h = rows.shift().map(x => x.trim().toLowerCase()); return rows.map(r => Object.fromEntries(h.map((k, i) => [k, (r[i] || '').trim()]))); }
function loadTruth(text) {
  const T = {}, problems = [];
  csv(text).forEach((r, i) => { const n = i + 2, cl = (r.class || '').toLowerCase();
    if (!r.sku) return problems.push('row ' + n + ': no sku'); if (!['active', 'paused', 'discontinued', 'unknown'].includes(cl)) return problems.push('row ' + n + ': class must be active, paused, discontinued or unknown');
    if (r.previous_class && !['active', 'paused', 'discontinued', 'unknown'].includes(r.previous_class.toLowerCase())) return problems.push('row ' + n + ': previous_class must be active, paused, discontinued or unknown');
    if (!r.source) return problems.push('row ' + n + ': source is required (who or what system says so)');
    if (!SELF && /synthetic|self-test|constructed/i.test(r.source)) return problems.push('row ' + n + ': source "' + r.source + '" is synthetic: synthetic labels are not ground truth (use --self-test only to check mechanics)');
    if (cl === 'discontinued' && !/^\d{4}-\d{2}$/.test(r.last_intended_sale_month || '')) return problems.push('row ' + n + ': discontinued needs last_intended_sale_month YYYY-MM');
    if (cl === 'paused' && !/^\d{4}-\d{2}$/.test(r.pause_start_month || '')) return problems.push('row ' + n + ': paused needs pause_start_month YYYY-MM');
    T[r.sku] = Object.assign({}, r, { class: cl }); });
  return { T, problems };
}
/* status history (History V2 stand-in): month -> sku -> signals */
function loadStatusHistory(text) {
  const H = {}, problems = [], num = v => (v === '' || v === undefined ? 0 : +v);
  csv(text).forEach((r, i) => { const n = i + 2; if (!r.sku) return problems.push('row ' + n + ': no sku'); if (!/^\d{4}-\d{2}$/.test(r.month || '')) return problems.push('row ' + n + ': month must be YYYY-MM');
    if (['forecast_units', 'allocated_qty', 'open_po_qty'].some(c => r[c] !== undefined && r[c] !== '' && !(isFinite(+r[c]) && +r[c] >= 0))) return problems.push('row ' + n + ': quantities must be numbers of 0 or more');
    (H[r.month] = H[r.month] || {})[r.sku] = { activeYN: r.active_yn ? r.active_yn.trim().toUpperCase() : null, fcst: num(r.forecast_units), alloc: num(r.allocated_qty), openPO: num(r.open_po_qty) }; });
  return { H, problems };
}
/* the PROPOSED rule (analysis only; owner decision 5: not approved for automatic policy changes). Demand alone never makes a product
   discontinued; anything uncertain stays on Stage 1. */
function classify(s, month) {
  if (!s) return { cls: 'uncertain: Stage 1 (no status snapshot for this month)', forward: [] };
  const fwd = []; if (s.fcst > 0) fwd.push('customer forecast ' + s.fcst + (month ? ' in ' + month : '')); if (s.alloc > 0) fwd.push('allocated ' + s.alloc); if (s.openPO > 0) fwd.push('open production order ' + s.openPO);
  const off = s.activeYN === 'N';
  return { cls: off && !fwd.length ? 'discontinued (customer-stated)' : off ? 'conflict (Active_YN = N but forward signal): Stage 1' : fwd.length ? 'likely paused (forward signal): Stage 1' : 'uncertain: Stage 1', forward: fwd };
}
const short = c => c.split(' (')[0].split(':')[0];
/* A/B/C by consumption value (units in the last 12 months x unit cost) */
function abc(val) { const ks = Object.keys(val).filter(k => isFinite(val[k])).sort((a, b) => val[b] - val[a]), tot = ks.reduce((a, k) => a + val[k], 0), out = {}; let cum = 0;
  ks.forEach(k => { out[k] = tot <= 0 ? 'C' : cum / tot < 0.80 ? 'A' : cum / tot < 0.95 ? 'B' : 'C'; cum += val[k]; }); Object.keys(val).forEach(k => { if (!out[k]) out[k] = 'C (no cost)'; }); return out; }
function truncate(WB, months, cut) { // months up to index cut, shifted so the cut month becomes the last month
  const shift = months.length - 1 - cut, keep = new Set(months.slice(0, cut + 1)), rows = XLSX.utils.sheet_to_json(WB.Sheets['Demand History'], { raw: true });
  const out = rows.filter(r => r.Month_Start instanceof Date && keep.has(mkey(r.Month_Start))).map(r => { const k = addM(mkey(r.Month_Start), shift), [y, m] = k.split('-').map(Number); return Object.assign({}, r, { Month_Start: new Date(Date.UTC(y, m - 1, 1)) }); });
  const wb = XLSX.utils.book_new(); WB.SheetNames.forEach(n => XLSX.utils.book_append_sheet(wb, n === 'Demand History' ? XLSX.utils.json_to_sheet(out) : WB.Sheets[n], n));
  const re = XLSX.read(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', cellDates: true }), { type: 'buffer', cellDates: true }); return re;
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const dim = k => { const [y, m] = k.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
function run(WB, T, label) {
  const ctx = engine(), rows = XLSX.utils.sheet_to_json(WB.Sheets['Demand History'], { raw: true }).filter(r => r.Month_Start instanceof Date);
  const months = [...new Set(rows.map(r => mkey(r.Month_Start)))].sort(), N = months.length, c0 = Math.max(12, N - CUTS - 1);
  const units = {}; rows.forEach(r => { const u = +r.Units_Sold; if (isFinite(u)) ((units[r.SKU] = units[r.SKU] || {})[mkey(r.Month_Start)] = ((units[r.SKU] || {})[mkey(r.Month_Start)] || 0) + u); });
  const fam = Object.fromEntries((WB.Sheets.Products ? XLSX.utils.sheet_to_json(WB.Sheets.Products, { raw: true }) : []).map(p => [p.SKU, p.Product_Family || '(none)']));
  const dec = []; // dec[c] = { sku: {...} } for cuts c0..N-2 (applied in month c+1)
  for (let c = c0; c <= N - 2; c++) { const R = ctx.__go(truncate(WB, months, c)), prof = ctx.__E.profiles(), F = ctx.__fc(), last = R.months[R.months.length - 1], S = ctx.__S, d = {};
    R.fg.forEach(x => { const P = prof.products[x.id] || {}, s1 = S.policy(x, F[x.id], P, last), v4 = S.policy(x, F[x.id], P, last, { fadingStage1: false });
      d[x.id] = { seg: P.segment, pattern: P.pattern, why: P.why, approved: isFinite(x.ropR) ? x.ropR : null, s1: s1.rop, v4: v4.rop, cost: x.cost, ltDays: x.lt }; });
    dec.push({ c, month: months[c], d }); }
  const skus = Object.keys(T).filter(k => dec[0] && dec[0].d[k]), missing = Object.keys(T).filter(k => !(dec[0] && dec[0].d[k])), byT0 = c => skus.filter(k => T[k].class === c);
  /* STATUS SIGNALS from the workbook as uploaded (the latest upload). Snapshot fields (Active_YN, Allocated_Qty, open production orders) are
     known only for the latest upload, so the classification is made once, at the last cut, and that is how it is evaluated. It is an
     ANALYSIS of a PROPOSED rule (PAUSED-VS-DISCONTINUED-INVESTIGATION.md section 3), NOT engine behaviour:
       discontinued (customer-stated)  Active_YN = N and no forward signal
       likely paused (forward signal)  Forecast_Units > 0 in the latest month, Allocated_Qty > 0, or an open production order
       conflict                        Active_YN = N AND a forward signal  -> treated as uncertain (Stage 1), flagged
       uncertain                       none of the above                    -> Stage 1 (the default)
     Demand history alone NEVER makes a product discontinued. */
  const sheet = n => WB.Sheets[n] ? XLSX.utils.sheet_to_json(WB.Sheets[n], { raw: true }) : [], lastMonth = months[N - 1];
  const activeYN = Object.fromEntries(sheet('Products').map(p => [p.SKU, p.Active_YN === undefined || p.Active_YN === null ? null : String(p.Active_YN).trim().toUpperCase()]));
  const alloc = Object.fromEntries(sheet('Inventory').filter(r => r.Item_Type === 'Finished_Good' || r.Item_Type === undefined).map(r => [r.Item_ID, +r.Allocated_Qty || 0]));
  const fcst = {}; rows.forEach(r => { if (mkey(r.Month_Start) === lastMonth && +r.Forecast_Units > 0) fcst[r.SKU] = +r.Forecast_Units; });
  const openPO = {}; sheet('Production Orders').forEach(r => { const st = String(r.Order_Status || '').toLowerCase(), due = r.Planned_Finish_Date instanceof Date ? mkey(r.Planned_Finish_Date) : null;
    if (r.SKU && !/complete|closed|cancel/.test(st) && (!due || diffM(lastMonth, due) >= 0)) openPO[r.SKU] = (openPO[r.SKU] || 0) + (+r.Planned_Qty || 0); });
  const cls = {}, sig = {}, lastDec = dec[dec.length - 1];
  skus.forEach(k => { const c = classify({ activeYN: activeYN[k], fcst: fcst[k] || 0, alloc: alloc[k] || 0, openPO: openPO[k] || 0 }, lastMonth);
    sig[k] = { activeYN: activeYN[k], forward: c.forward, suspectedAtLastCut: lastDec.d[k].seg === 'Fading' }; cls[k] = c.cls; });
  /* per-cut classification: from the status history when supplied; otherwise the latest upload's classification for every cut
     (the only information that exists without History V2, W5) */
  /* v3.3: at each cut, the most recent snapshot AT OR BEFORE that month (what SCIE would have known then), not only an exact-month
     snapshot: uploads need not be monthly, and a month between uploads is not "no information" */
  const SH = STATUS_HISTORY, shMonths = SH ? Object.keys(SH).sort() : [], snapAt = mo => { let b = null; for (const x of shMonths) { if (x <= mo) b = x; else break; } return b; };
  const clsAt = dec.map(e => Object.fromEntries(skus.map(k => { if (!SH) return [k, cls[k]]; const b = snapAt(e.month); return [k, classify(b && SH[b][k], e.month).cls]; })));
  /* consumption value and A/B/C at the last cut */
  const lastC = lastDec.c, cval = Object.fromEntries(skus.map(k => [k, months.slice(Math.max(0, lastC - 11), lastC + 1).reduce((a, mo) => a + ((units[k] || {})[mo] || 0), 0) * (isFinite(lastDec.d[k].cost) ? lastDec.d[k].cost : NaN)])), ABC = abc(cval);
  /* signal quality against the truth (latest upload) */
  /* recorded rows only (v3.2): a month with no row is unknown, not zero demand */
  const recent = (k, n) => months.slice(Math.max(0, N - n)).reduce((a, mo) => a + ((units[k] || {})[mo] !== undefined ? units[k][mo] : 0), 0), recordedIn = (k, n) => months.slice(Math.max(0, N - n)).filter(mo => (units[k] || {})[mo] !== undefined).length;
  const sq = { activeYN_N: { flagged: 0, flaggedDiscontinued: 0, flaggedPaused: 0, flaggedActive: 0, flaggedUnknown: 0, discontinued: 0, discontinuedFlagged: 0 }, staleLooking: { note: 'heuristic prompts for the customer to confirm, not errors: an N product can still sell residual stock, and a Y product can be seasonal or newly paused. Y_noDemand12Months = recorded zero demand only; Y_noRows12Months = no rows at all (unknown, not zero)', N_withDemandLast3Months: [], Y_noDemand12Months: [], Y_noRows12Months: [] }, forwardSignals: {} };
  skus.forEach(k => { const t = T[k].class, n = activeYN[k] === 'N'; if (n) { sq.activeYN_N.flagged++; sq.activeYN_N['flagged' + t[0].toUpperCase() + t.slice(1)]++; } if (t === 'discontinued') { sq.activeYN_N.discontinued++; if (n) sq.activeYN_N.discontinuedFlagged++; }
    if (n && recent(k, 3) > 0) sq.staleLooking.N_withDemandLast3Months.push({ sku: k, truth: t, unitsLast3Months: recent(k, 3) });
    if (activeYN[k] === 'Y' && recordedIn(k, 12) > 0 && recent(k, 12) === 0) sq.staleLooking.Y_noDemand12Months.push({ sku: k, truth: t });
    if (activeYN[k] === 'Y' && recordedIn(k, 12) === 0) sq.staleLooking.Y_noRows12Months.push({ sku: k, truth: t }); });
  const A_N = sq.activeYN_N; A_N.precision = A_N.flagged ? +(A_N.flaggedDiscontinued / A_N.flagged).toFixed(3) : null; A_N.coverageOfDiscontinued = A_N.discontinued ? +(A_N.discontinuedFlagged / A_N.discontinued).toFixed(3) : null;
  A_N.costlyFlags = A_N.flaggedPaused + A_N.flaggedActive; A_N.note = 'precision = share of N flags on products the customer says are discontinued; costly flags = N on paused or active products (the rule would call them discontinued if no forward signal)';
  [['customerForecast', k => fcst[k] > 0], ['allocated', k => alloc[k] > 0], ['openProductionOrder', k => openPO[k] > 0]].forEach(([nm, f]) => { const sh = c => { const b = byT0(c); return b.length ? +(b.filter(f).length / b.length).toFixed(3) : null; };
    const o = { onPaused: sh('paused'), onDiscontinued: sh('discontinued'), onActive: sh('active') }; o.separatesPausedFromDiscontinued = o.onPaused === null || o.onDiscontinued === null ? 'not measurable' : o.onDiscontinued > 0.10 ? 'NO: common on discontinued products (more than 10%), so it would hide discontinuations' : o.onPaused > o.onDiscontinued ? 'yes, on this data' : 'no: not more common on paused products'; sq.forwardSignals[nm] = o; });
  const confusion = {}, confusionSuspected = {}, audit = {};
  skus.forEach(k => { const t = T[k].class, c = cls[k].split(' (')[0].split(':')[0];
    (confusion[t] = confusion[t] || {})[c] = (confusion[t][c] || 0) + 1; if (sig[k].suspectedAtLastCut) (confusionSuspected[t] = confusionSuspected[t] || {})[c] = (confusionSuspected[t][c] || 0) + 1;
    const A = audit[t] = audit[t] || { products: 0, activeYN_N: 0, activeYN_missing: 0, customerForecast: 0, allocated: 0, openProductionOrder: 0, anyForward: 0 };
    A.products++; if (sig[k].activeYN === 'N') A.activeYN_N++; if (sig[k].activeYN === null || sig[k].activeYN === undefined) A.activeYN_missing++; if (fcst[k]) A.customerForecast++; if (alloc[k] > 0) A.allocated++; if (openPO[k]) A.openProductionOrder++; if (sig[k].forward.length) A.anyForward++; });
  const isDisc = k => cls[k].startsWith('discontinued'), byT = c => skus.filter(k => T[k].class === c);
  const errors = { pausedCalledDiscontinued: byT('paused').filter(isDisc).length, pausedProducts: byT('paused').length, activeCalledDiscontinued: byT('active').filter(isDisc).length, activeProducts: byT('active').length,
    discontinuedNotCalledDiscontinued: byT('discontinued').filter(k => !isDisc(k)).length, discontinuedProducts: byT('discontinued').length, unknownCalledDiscontinued: byT('unknown').filter(isDisc).length, unknownProducts: byT('unknown').length,
    note: 'e = paused (or active) products called discontinued: the costly error (under-protection when demand returns). f = discontinued products not called discontinued: costs stock only (they stay on Stage 1).' };
  errors.byValueClass = {}; skus.forEach(k => { const g = ABC[k], o = errors.byValueClass[g] = errors.byValueClass[g] || { products: 0, pausedOrActiveCalledDiscontinued: 0, discontinuedNotCalledDiscontinued: 0 }; o.products++;
    if ((T[k].class === 'paused' || T[k].class === 'active') && isDisc(k)) o.pausedOrActiveCalledDiscontinued++; if (T[k].class === 'discontinued' && !isDisc(k)) o.discontinuedNotCalledDiscontinued++; });
  /* per cut (status history): classification-months where the rule would remove Stage 1 protection from a product that is suspected
     and that the customer says is paused or active (the costly error), and how often each product's classification changes */
  const perCut = { basis: SH ? 'status history: the rule applied at every cut with that month\'s signals' : 'no status history: the latest upload\'s classification is used for every cut (W5); delay and switching are NOT measurable', costlyClassificationMonths: 0, suspectedPausedOrActiveMonths: 0, classificationChanges: 0, productsWithChanges: 0, discontinuedFirstCalled: [] };
  skus.forEach(k => { let ch = 0, prev = null; dec.forEach((e, i) => { const c = short(clsAt[i][k]); if (prev !== null && c !== prev) ch++; prev = c;
      if (e.d[k].seg === 'Fading' && (T[k].class === 'paused' || T[k].class === 'active')) { perCut.suspectedPausedOrActiveMonths++; if (c === 'discontinued') perCut.costlyClassificationMonths++; } });
    perCut.classificationChanges += ch; if (ch) perCut.productsWithChanges++;
    if (T[k].class === 'discontinued' && SH) { const i = dec.findIndex((e, j) => short(clsAt[j][k]) === 'discontinued'), ls = T[k].last_intended_sale_month; perCut.discontinuedFirstCalled.push({ sku: k, lastIntendedSale: ls, firstCalledDiscontinued: i >= 0 ? dec[i].month : null, delayMonths: i >= 0 ? diffM(ls, dec[i].month) : null }); } });
  const changed = skus.filter(k => T[k].previous_class).map(k => ({ sku: k, previous: T[k].previous_class.toLowerCase(), current: T[k].class, changedIn: T[k].status_changed_month || null, classification: cls[k], suspectedAtLastCut: sig[k].suspectedAtLastCut }));
  const det = { discontinued: [], active: { productMonths: 0, suspected: 0, everSuspected: 0, products: 0 }, paused: { pauseMonths: 0, suspectedDuringPause: 0, products: 0, exitLags: [] } }, byPat = {};
  const bump = (k, f, v) => { const o = byPat[k] = byPat[k] || { activeMonths: 0, activeSuspected: 0, discontinued: 0, detected6: 0, pausedMonths: 0, pausedSuspected: 0 }; o[f] += v; };
  skus.forEach(k => { const t = T[k], seq = dec.map(e => ({ month: e.month, susp: e.d[k].seg === 'Fading' })), pat = (dec[0].d[k].pattern || dec[0].d[k].seg || '?') + ' | ' + (fam[k] || '(none)');
    if (t.class === 'active') { det.active.products++; let ever = false; seq.forEach(s => { det.active.productMonths++; bump(pat, 'activeMonths', 1); if (s.susp) { det.active.suspected++; bump(pat, 'activeSuspected', 1); ever = true; } }); if (ever) det.active.everSuspected++; }
    if (t.class === 'discontinued') { const ls = t.last_intended_sale_month, first = seq.find(s => diffM(ls, s.month) >= 0 && s.susp), inWindow = diffM(addM(months[c0], -1), ls) >= 0, observable = inWindow && diffM(ls, months[N - 2]) >= 6;
      // the delay is only measurable when the last intended sale falls inside the evaluated window (from the month before the first cut);
      // an earlier discontinuation is reported as 'before the window' (raise --cuts to measure it), never counted as a detection
      const delay = first && inWindow ? diffM(ls, first.month) : null; det.discontinued.push({ sku: k, lastIntendedSale: ls, inWindow, firstSuspected: first ? first.month : null, delayMonths: delay, observable6: observable, within6: delay !== null && delay <= 6 });
      if (observable) { bump(pat, 'discontinued', 1); if (delay !== null && delay <= 6) bump(pat, 'detected6', 1); } }
    if (t.class === 'paused') { det.paused.products++; const ps = t.pause_start_month, rt = t.return_month || null;
      seq.forEach(s => { if (diffM(ps, s.month) >= 0 && (!rt || diffM(s.month, rt) > 0)) { det.paused.pauseMonths++; bump(pat, 'pausedMonths', 1); if (s.susp) { det.paused.suspectedDuringPause++; bump(pat, 'pausedSuspected', 1); } } });
      if (rt) { const after = seq.filter(s => diffM(rt, s.month) >= 0), out = after.find(s => !s.susp); det.paused.exitLags.push({ sku: k, returnMonth: rt, exitLagMonths: out ? diffM(rt, out.month) : (after.length ? '>' + diffM(rt, after[after.length - 1].month) : 'not observable') }); } } });
  const obs = det.discontinued.filter(x => x.observable6), recall = obs.length ? obs.filter(x => x.within6).length / obs.length : null, fsA = det.active.productMonths ? det.active.suspected / det.active.productMonths : null;
  // consequences: day-by-day replay of months c0+1 .. N-1
  const isDiscAt = (i, k) => short(clsAt[i][k]) === 'discontinued';
  const POL = { subState: (e, k, i) => (e.seg === 'Fading' && isDiscAt(i, k) ? e.approved : (e.s1 !== undefined && e.s1 !== null ? e.s1 : e.approved)), approved: e => e.approved, shadowV4: e => (e.v4 !== undefined && e.v4 !== null ? e.v4 : e.approved), shadowV4RunDown: e => (e.v4 !== undefined && e.v4 !== null ? e.v4 : e.approved), stage1: e => (e.s1 !== undefined && e.s1 !== null ? e.s1 : e.approved) };
  const cons = {}, perProd = {};
  skus.forEach((k, ki) => { const t = T[k], r = rng(7000 + ki), daily = dec.map(e => { const mo = months[e.c + 1], known = (units[k] || {})[mo] !== undefined, u = known ? units[k][mo] : 0, n = dim(mo), a = new Array(n).fill(known ? 0 : null), m = Math.min(Math.round(u), 400), unit = u / Math.max(1, m); for (let j = 0; j < m; j++) a[Math.floor(r() * n)] += unit; return a; }), flat = [].concat(...daily);
    /* v3.2 (Round 7): a month with no recorded row for the product is UNKNOWN demand (null days), never zero: those days are left out
       of demand served / units wanted, and a day whose next 90 days include an unknown day is left out of the excess measure */
    const need = flat.map((_, i) => { const w = flat.slice(i + 1, i + 91); return w.some(x => x === null) ? null : w.reduce((a, b) => a + b, 0); }), cost = dec[0].d[k].cost, g = t.class + ' | ' + (dec[0].d[k].pattern || dec[0].d[k].seg || '?'), LTd = Math.max(1, Math.round(dec[0].d[k].ltDays || +(LEAD || 30)));
    Object.entries(POL).forEach(([p, f]) => { const A0 = (cons[g] = cons[g] || {})[p] = (cons[g] || {})[p] || { products: 0, days: 0, served: 0, want: 0, outs: 0, stockGBPdays: 0, excessGBPdays: 0 }; A0.products++;
      const PP = (perProd[k] = perProd[k] || {})[p] = { days: 0, served: 0, want: 0, outs: 0, stockGBPdays: 0, excessGBPdays: 0, excessDays: 0, unknownDays: 0 }, A = { add(f2, v) { A0[f2] = (A0[f2] || 0) + v; PP[f2] += v; } };
      let stock = null, t2 = 0, was = false; const pipe = [];
      dec.forEach((e, mi) => { const o = e.d[k], rop = f(o, k, mi); if (rop === null || !isFinite(rop)) { t2 += daily[mi].length; return; } const runDown = p === 'shadowV4RunDown' && o.seg === 'Fading';
        const hist = months.slice(0, e.c + 1).filter(mo => (units[k] || {})[mo] !== undefined).map(mo => units[k][mo]).slice(-12), q = hist.reduce((a, b) => a + b, 0) / Math.max(1, hist.length); if (stock === null) stock = (OPENING === 'approved' && o.approved !== null && isFinite(o.approved) ? o.approved : rop) + q;
        for (let di = 0; di < daily[mi].length; di++, t2++) { for (let i = pipe.length - 1; i >= 0; i--) if (pipe[i].at <= t2) { stock += pipe[i].q; pipe.splice(i, 1); }
          const dm = flat[t2]; if (dm === null) A.add('unknownDays', 1); else { const sv = Math.min(stock, dm); A.add('served', sv); A.add('want', dm); stock -= sv; const out = sv < dm - 1e-9; if (out && !was) A.add('outs', 1); was = out; }
          const ip = stock + pipe.reduce((a, b) => a + b.q, 0); if (!runDown && ip <= rop) pipe.push({ at: t2 + LTd, q: Math.max(0, rop + q - ip) });
          if (isFinite(cost)) { A.add('stockGBPdays', stock * cost); if (need[t2] !== null) { A.add('excessGBPdays', Math.max(0, stock - need[t2]) * cost); A.add('excessDays', 1); } } A.add('days', 1); } }); }); });
  const consOut = {}; Object.entries(cons).forEach(([g, P]) => { consOut[g] = {}; Object.entries(P).forEach(([p, A]) => { const y = A.days / 365; consOut[g][p] = { products: A.products, demandServed: A.want ? +(A.served / A.want).toFixed(4) : null, unitsNotServed: Math.round(A.want - A.served), unitsWanted: Math.round(A.want), stockoutEventsPerProductYear_secondary: y ? +(A.outs / y).toFixed(3) : null, avgStockGBP: A.days ? Math.round(A.stockGBPdays / A.days * A.products) : null, avgExcessGBP: A.excessDays ? Math.round(A.excessGBPdays / A.excessDays * A.products) : null, unknownDemandDays: A.unknownDays || 0 }; }); });
  const exc = (g, p) => Object.entries(consOut).filter(([k]) => k.startsWith(g + ' |')).reduce((s, [, v]) => s + (v[p] ? v[p].avgExcessGBP : 0), 0), dE = exc('discontinued', 'approved') ? exc('discontinued', 'stage1') / exc('discontinued', 'approved') : null;
  /* consequences by A/B/C and the proposed rule against Stage 1: units not served, and average stock and excess (inventory values,
     not money). unservedValueAtCost = units not served x unit cost: a scale for comparison, NOT lost margin or lost revenue. */
  /* shadowV4 is today's shadow without Stage 1: stage1 minus shadowV4 is the Stage 1 effect; stage1 minus approved is the whole shadow
     (non-suspected products use the shadow's own forecast-based policy, which can be below the approved one) */
  const byVal = {}; skus.forEach(k => { const g = ABC[k], cost = lastDec.d[k].cost; ['approved', 'shadowV4', 'stage1', 'subState'].forEach(p => { const a = perProd[k][p], o = (byVal[g] = byVal[g] || {})[p] = (byVal[g] || {})[p] || { products: 0, unitsWanted: 0, unitsNotServed: 0, unservedValueAtCost: 0, avgStockGBP: 0, avgExcessGBP: 0 };
      o.products++; o.unitsWanted += a.want; o.unitsNotServed += a.want - a.served; if (isFinite(cost)) o.unservedValueAtCost += (a.want - a.served) * cost; if (a.days) o.avgStockGBP += a.stockGBPdays / a.days; if (a.excessDays) o.avgExcessGBP += a.excessGBPdays / a.excessDays; }); });
  Object.values(byVal).forEach(P => Object.values(P).forEach(o => { o.demandServed = o.unitsWanted ? +(1 - o.unitsNotServed / o.unitsWanted).toFixed(4) : null; ['unitsWanted', 'unitsNotServed', 'unservedValueAtCost', 'avgStockGBP', 'avgExcessGBP'].forEach(f => { o[f] = Math.round(o[f]); }); }));
  const misA = skus.filter(k => ABC[k] === 'A' && (((T[k].class === 'paused' || T[k].class === 'active') && isDisc(k)) || (T[k].class === 'discontinued' && !isDisc(k)))).map(k => { const d = p => perProd[k][p], ns = p => d(p).want - d(p).served, ex = p => (d(p).excessDays ? d(p).excessGBPdays / d(p).excessDays : 0);
    return { sku: k, truth: T[k].class, classification: cls[k], consumptionValue12m: Math.round(cval[k]), error: T[k].class === 'discontinued' ? 'f: discontinued kept on Stage 1 (stock cost)' : 'e: called discontinued (protection removed while suspected)',
      unitsNotServed: { stage1: Math.round(ns('stage1')), proposedRule: Math.round(ns('subState')) }, avgExcessGBP: { stage1: Math.round(ex('stage1')), proposedRule: Math.round(ex('subState')) } }; }).sort((a, b) => b.consumptionValue12m - a.consumptionValue12m);
  const classCounts = Object.values(T).reduce((o, t) => (o[t.class] = (o[t.class] || 0) + 1, o), {}), share = classCounts.discontinued ? classCounts.discontinued / Object.keys(T).length : 0;
  return { label, evaluator: VERSION, synthetic: SELF, provisionalThresholds: PROVISIONAL, data: { months: N, firstCut: months[c0], lastCut: months[N - 2], cuts: dec.length, productsInTruth: Object.keys(T).length, productsEvaluated: skus.length, truthProductsNotInWorkbook: missing, classes: classCounts },
    engine: { shadowVersion: ctx.__S.VER, fadingStage1: ctx.__S.FADING_S1, files: Object.fromEntries(['calculations.js', 'forecasting.js', 'engine/engine-api.js'].map(f => [f, sha(fs.readFileSync(path.join(APP, 'js', f)))])) },
    classification: { status: 'ANALYSIS of a proposed rule; not engine behaviour; uncertain products stay on Stage 1', byProduct: Object.fromEntries(skus.map(k => [k, { truth: T[k].class, classification: cls[k], signals: sig[k] }])),
      confusionAllProducts: confusion, confusionSuspectedAtLastCut: confusionSuspected, signalAuditByTruthClass: audit, errors, changedStatuses: changed, signalQuality: sq, perCut },
    highValue: { basis: 'consumption value = RECORDED units in the last 12 months (months without rows add nothing; nothing is imputed) x unit cost at the last cut; A = first 80% of value, B next 15%, C the rest', counts: Object.values(ABC).reduce((o, g) => (o[g] = (o[g] || 0) + 1, o), {}), byValueClass: byVal, misclassifiedA: misA },
    detection: { discontinuedRecallWithin6Months: recall, discontinuedObservable: obs.length, discontinuedBeforeWindow: det.discontinued.filter(x => !x.inWindow).length, discontinuedNotYetObservable: det.discontinued.filter(x => x.inWindow && !x.observable6).length, discontinued: det.discontinued,
      activeFalseSuspicion: fsA, activeProductsEverSuspected: det.active.everSuspected, activeProducts: det.active.products,
      pausedSuspicionDuringPause: det.paused.pauseMonths ? det.paused.suspectedDuringPause / det.paused.pauseMonths : null, pausedExitLags: det.paused.exitLags, byPatternAndFamily: byPat },
    consequences: { opening: OPENING === 'approved' ? 'every policy starts with the same stock: approved ROP + recent average month (round 4 default)' : 'each policy starts with its own ROP + recent average month (v1 method)', primaryMeasures: 'demandServed and unitsNotServed; stock-out events are secondary (W2)', policies: { subState: 'proposed rule: customer-stated discontinued -> approved policy while suspected; everything else Stage 1 (analysis only; ' + (SH ? 'classified at every cut from the status history)' : 'classified once from the latest upload)') }, note: 'each real month spread over its calendar days (seeded); unserved demand lost; order up to ROP + recent average month; each product\'s own engine lead time; inventory values, not money', byClassAndPattern: consOut },
    againstProvisional: { recall: recall === null ? 'not measurable' : recall >= PROVISIONAL.discontinuedRecallWithin6Months.atLeast ? 'meets the provisional value' : 'below the provisional value: report; no detection change without approval',
      activeFalseSuspicion: fsA === null ? 'not measurable' : fsA <= 0.02 ? 'meets the provisional value' : fsA <= 0.05 ? '2-5%: report and hold the design' : 'above 5%: prepare a detection redesign proposal before any switch-over',
      discontinuedExcessRatioStage1vsApproved: dE, excessReview: dE === null ? 'not measurable' : dE >= 1.46 ? 'at or above the synthetic range: investigate and test Gated-6' : dE < 1.30 ? 'materially lower: assess whether the synthetic T4 (a) failure was unrealistic' : 'consistent with synthetic',
      discontinuedShare: share, shareReview: share < 0.02 ? 'small aggregate exposure: assess' : share > 0.10 ? 'potentially material exposure: assess and investigate Gated-6' : 'moderate: assess the aggregate value' } };
}
let result, STATUS_HISTORY = null;
/* v3.3: a SCIE forecast-history file, version 2, as the source of status history and (optionally) labels. The file is read and
   verified by the engine's own History V2 code; unverified signal snapshots are not used, and statements from a log that does not
   verify are refused. */
function loadHistoryV2(file, dsWanted) { const zlib = require('zlib'); let buf = fs.readFileSync(file); if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
  const ctx = engine(), H = ctx.__E.history, im = H.importText(buf.toString('utf8')), f = im.file, problems = [], left = [];
  if (f.version !== 2) return { problems: ['the history file is version ' + f.version + ': it holds no signal snapshots or statuses (record signals in SCIE first)'] };
  const ids = Object.keys(f.datasets), ds = dsWanted || (ids.length === 1 ? ids[0] : null); if (!ds || !f.datasets[ds]) return { problems: ['the history file holds ' + ids.length + ' dataset(s): name one with --dataset (' + ids.join(', ') + ')'] };
  const d = f.datasets[ds], v = H.v2.verify({ version: 2, datasets: { [ds]: d } }), bad = new Set(v.signals.unverified), SH = {};
  d.v2.signals.filter(g => !bad.has(g.snapshotId)).forEach(g => g.products.forEach((p, j) => { (SH[g.boundary] = SH[g.boundary] || {})[p] = { activeYN: g.activeYN[j], fcst: g.forecastLast[j] || 0, alloc: g.allocatedQty[j] || 0, openPO: g.openOrderQty[j] || 0 }; }));
  let truthCsv = null; const E = d.v2.statusEvents;
  if (E.eventId.length) { if (!v.events.chainOK || v.events.unverified.length) problems.push('the status log does not verify: its statements are not used');
    else { const byP = {}; E.eventId.forEach((id, i) => { if (E.supersededBy[i] === null) (byP[E.product[i]] = byP[E.product[i]] || []).push(i); });
      const L = ['sku,class,last_intended_sale_month,pause_start_month,return_month,reason,source,recorded_on'];
      Object.entries(byP).forEach(([p, ix]) => { const top = ix.reduce((m, i) => (E.effectiveMonth[i] > m ? E.effectiveMonth[i] : m), ''), at = ix.filter(i => E.effectiveMonth[i] === top), st = [...new Set(at.map(i => E.status[i]))];
        if (st.length > 1) { left.push({ sku: p, why: 'conflicting statements for ' + top }); return; } const i = at.sort((a, b) => String(E.statedOn[b]).localeCompare(String(E.statedOn[a])))[0];
        L.push([p, E.status[i], E.lastIntendedSaleMonth[i] || '', E.pauseStartMonth[i] || '', E.expectedReturnMonth[i] || '', E.reasonCode[i] || '', 'customer statement (' + E.sourceRole[i] + ')', E.statedOn[i]].join(',')); });
      truthCsv = L.join('\n') + '\n'; } }
  return { problems, SH, truthCsv, leftOut: left, dataset: ds, signalSnapshots: d.v2.signals.length - bad.size, unverifiedSignals: [...bad], statements: E.eventId.length }; }
const fgRows = WB => (WB.Sheets.Products ? XLSX.utils.sheet_to_json(WB.Sheets.Products, { raw: true }) : []);
/* readiness report (--check), v2 (Round 6, 30 Nov 2026): what a T7 run on this workbook could and could not measure, useful BEFORE the
   customer supplies status labels. Reads only; runs the unchanged engine once on the whole workbook (no replay). Nothing here is a
   T7 result: every verdict is about the DATA, not about the rule or the engine. */
const COLS = {
  required: { 'Demand History': ['Month_Start', 'SKU', 'Units_Sold'], Products: ['SKU'] },
  requiredForReplay: { Products: [['Standard_Cost_GBP', 'Unit_Cost_GBP']], Inventory: ['Item_ID', 'On_Hand_Qty'] },
  optionalSignals: { Products: ['Active_YN', 'Product_Family'], 'Demand History': ['Forecast_Units'], Inventory: ['Allocated_Qty', 'Item_Type'], 'Production Orders': ['SKU', 'Planned_Qty', 'Order_Status', 'Planned_Finish_Date'] } };
function readiness(WB, T, statusHistory) {
  const sheet = n => (WB.Sheets[n] ? XLSX.utils.sheet_to_json(WB.Sheets[n], { raw: true }) : null), has = v => v !== undefined && v !== null && String(v).trim() !== '';
  const cols = n => { const ws = WB.Sheets[n]; if (!ws || !ws['!ref']) return null; const r = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true }); return (r[0] || []).map(x => String(x).trim()); };
  const colCheck = (spec) => Object.entries(spec).map(([n, list]) => { const c = cols(n); return { sheet: n, present: !!c, columns: list.map(x => { const alts = Array.isArray(x) ? x : [x], f = c ? alts.find(a => c.includes(a)) : null; return { column: alts.join(' or '), found: f || null }; }) }; });
  const req = colCheck(COLS.required), rep = colCheck(COLS.requiredForReplay), opt = colCheck(COLS.optionalSignals);
  const missingReq = req.flatMap(s => (s.present ? s.columns.filter(c => !c.found).map(c => s.sheet + '.' + c.column) : [s.sheet + ' (sheet)']));
  const out = { evaluator: VERSION, mode: 'readiness check v2: reads only, no replay; verdicts are about the data, not the rule', columns: { required: req, requiredForReplay: rep, optionalSignals: opt, missingRequired: missingReq } };
  if (missingReq.length) { out.ready = false; out.limitations = ['required columns missing: ' + missingReq.join(', ') + ': T7 cannot run']; out.needsCustomerInput = needs(T); return out; }
  const dh = sheet('Demand History'), bad = { noDate: 0, noSku: 0, negative: 0, nonNumeric: 0 }, seen = new Map(); let dup = 0;
  dh.forEach(r => { if (!(r.Month_Start instanceof Date)) { bad.noDate++; return; } if (!has(r.SKU)) { bad.noSku++; return; } const u = r.Units_Sold; if (has(u) && !isFinite(+u)) bad.nonNumeric++; else if (+u < 0) bad.negative++; const k = r.SKU + '|' + mkey(r.Month_Start); if (seen.has(k)) dup++; seen.set(k, 1); });
  const rows = dh.filter(r => r.Month_Start instanceof Date && has(r.SKU)), months = [...new Set(rows.map(r => mkey(r.Month_Start)))].sort(), N = months.length, last = months[N - 1];
  const calGaps = []; for (let i = 1; i < N; i++) if (diffM(months[i - 1], months[i]) !== 1) calGaps.push(months[i - 1] + ' -> ' + months[i]);
  const units = {}; rows.forEach(r => { if (has(r.Units_Sold) && isFinite(+r.Units_Sold)) (units[r.SKU] = units[r.SKU] || {})[mkey(r.Month_Start)] = +r.Units_Sold; });
  const skus = Object.keys(units).sort(), rec = (k, n) => months.slice(-n).reduce((a, mo) => a + ((units[k] || {})[mo] !== undefined ? units[k][mo] : 0), 0), recN = (k, n) => months.slice(-n).filter(mo => (units[k] || {})[mo] !== undefined).length, lastRec = k => { for (let i = N - 1; i >= 0; i--) if (units[k][months[i]] !== undefined) return i; return -1; };
  const stopped = skus.map(k => ({ sku: k, months: N - 1 - lastRec(k) })).filter(x => x.months > 0);
  const prods = sheet('Products') || [], P = Object.fromEntries(prods.map(p => [p.SKU, p])), costOf = k => { const p = P[k] || {}; const v = [p.Standard_Cost_GBP, p.Unit_Cost_GBP].find(x => has(x) && isFinite(+x) && +x > 0); return v === undefined ? null : +v; };
  out.workbook = { months: N, first: months[0], last, calendarGaps: calGaps, finishedGoodsWithDemand: skus.length, productsSheetRows: prods.length,
    rowsWithoutDate: bad.noDate, rowsWithoutSku: bad.noSku, negativeUnits: bad.negative, nonNumericUnits: bad.nonNumeric, duplicateProductMonths: dup,
    demandProductsNotInProducts: skus.filter(k => !P[k]).length, productsWithoutDemand: prods.filter(p => !units[p.SKU]).length, productsWithoutUnitCost: skus.filter(k => costOf(k) === null).length,
    productsWhoseRowsStopped: { count: stopped.length, byMonths: stopped.reduce((o, x) => (o[x.months] = (o[x.months] || 0) + 1, o), {}), note: 'rows absent after the product\'s last recorded month: unknown, not zero (Round 6 rule); ask the customer whether these products are still being sent' } };
  /* the engine once, on the whole workbook: which products today's unchanged detection suspects of fading (the products T7 is about) */
  let susp = [], seg = {}, engineError = null;
  try { const ctx = engine(), R = ctx.__go(WB), pr = ctx.__E.profiles(); R.fg.forEach(x => { const p = pr.products[x.id]; if (!p) return; seg[p.segment] = (seg[p.segment] || 0) + 1; if (p.segment === 'Fading') susp.push(x.id); }); } catch (e) { engineError = String(e && e.message || e).slice(0, 200); }
  out.engine = engineError ? { error: engineError } : { segments: seg, suspectedNow: susp.length };
  /* signals: present, complete and plausibly informative? */
  const yn = {}; prods.forEach(p => { const v = has(p.Active_YN) ? String(p.Active_YN).trim().toUpperCase() : '(blank)'; yn[v] = (yn[v] || 0) + 1; });
  const ynOf = k => (P[k] && has(P[k].Active_YN) ? String(P[k].Active_YN).trim().toUpperCase() : null), other = Object.keys(yn).filter(v => !['Y', 'N', '(blank)'].includes(v));
  const quiet6 = skus.filter(k => recN(k, 6) > 0 && rec(k, 6) === 0), Nflag = skus.filter(k => ynOf(k) === 'N');
  const ynCov = prods.length ? (prods.length - (yn['(blank)'] || 0)) / prods.length : 0;
  const ynV = !opt[0].columns[0].found ? 'MISSING: the column is not in the workbook' : ynCov < 0.95 ? 'INCOMPLETE: under 95% of products have a value' : other.length ? 'UNRELIABLE: values other than Y and N (' + other.join(', ') + ')' : !(yn.N > 0) ? 'PRESENT BUT UNINFORMATIVE: no product is N, so it cannot mark any product discontinued' : 'USABLE FOR COMPARISON with the customer\'s labels (not for policy: owner decision 5)';
  const dhCols = cols('Demand History') || [], fcRows = rows.filter(r => has(r.Forecast_Units)), fcLast = rows.filter(r => mkey(r.Month_Start) === last && has(r.Forecast_Units));
  const copy = fcRows.filter(r => has(r.Units_Sold) && +r.Forecast_Units === +r.Units_Sold).length, fcMonths = new Set(fcRows.map(r => mkey(r.Month_Start)));
  const fcQuiet = quiet6.filter(k => rows.some(r => r.SKU === k && mkey(r.Month_Start) === last && +r.Forecast_Units > 0));
  const fcV = !dhCols.includes('Forecast_Units') ? 'MISSING' : !fcLast.length ? 'NOT AVAILABLE FOR THE LAST MONTH: T7 reads the forecast of the last month only' : fcRows.length && copy / fcRows.length > 0.8 ? 'UNRELIABLE: more than 80% of forecasts equal the same month\'s sales (looks copied from actuals, not forward-looking)' : 'USABLE: present for the last month; forward-looking content cannot be confirmed without the customer';
  const inv = (sheet('Inventory') || []).filter(r => r.Item_Type === 'Finished_Good' || r.Item_Type === undefined), allocPos = inv.filter(r => +r.Allocated_Qty > 0), allocQuiet = quiet6.filter(k => inv.some(r => r.Item_ID === k && +r.Allocated_Qty > 0));
  const allocShare = inv.length ? allocPos.length / inv.length : null, invCols = cols('Inventory') || [];
  const alV = !invCols.includes('Allocated_Qty') ? 'MISSING' : !inv.length ? 'NO FINISHED-GOOD INVENTORY ROWS' : allocShare > 0.5 ? 'UNRELIABLE AS A SIGNAL: most products carry an allocation, so it is probably routine and cannot show that a quiet product is still wanted (W6)' : 'USABLE: allocation is not routine on this data';
  const poRows = sheet('Production Orders'), poCols = cols('Production Orders') || [], open = (poRows || []).filter(r => has(r.SKU) && !/complete|closed|cancel/.test(String(r.Order_Status || '').toLowerCase()));
  const openFuture = open.filter(r => !(r.Planned_Finish_Date instanceof Date) || diffM(last, mkey(r.Planned_Finish_Date)) >= 0), poQuiet = quiet6.filter(k => openFuture.some(r => r.SKU === k));
  const statuses = [...new Set((poRows || []).map(r => String(r.Order_Status || '(blank)')))];
  const poV = !poRows ? 'MISSING: no Production Orders sheet' : !['SKU', 'Order_Status'].every(c => poCols.includes(c)) ? 'UNRELIABLE: SKU or Order_Status column missing' : !openFuture.length ? 'PRESENT BUT EMPTY: no open order due on or after the last month' : 'USABLE: open orders exist; the meaning of each status value must be confirmed with the customer';
  out.signals = {
    Active_YN: { verdict: ynV, values: yn, coverage: +ynCov.toFixed(3), N: Nflag.length, N_withDemandLast3Months: Nflag.filter(k => rec(k, 3) > 0).length, Y_noDemand12Months: skus.filter(k => ynOf(k) === 'Y' && recN(k, 12) > 0 && rec(k, 12) === 0).length, Y_noRows12Months: skus.filter(k => ynOf(k) === 'Y' && recN(k, 12) === 0).length, suspectedNowWithN: susp.filter(k => ynOf(k) === 'N').length },
    Forecast_Units: { verdict: fcV, rowsWithValue: fcRows.length, monthsWithValue: fcMonths.size, productsWithValueInLastMonth: fcLast.length, shareEqualToSameMonthSales: fcRows.length ? +(copy / fcRows.length).toFixed(3) : null, quietProductsWithForecast: fcQuiet.length, suspectedNowWithForecast: susp.filter(k => rows.some(r => r.SKU === k && mkey(r.Month_Start) === last && +r.Forecast_Units > 0)).length },
    Allocated_Qty: { verdict: alV, finishedGoods: inv.length, withAllocation: allocPos.length, share: allocShare === null ? null : +allocShare.toFixed(3), quietProductsWithAllocation: allocQuiet.length, suspectedNowWithAllocation: susp.filter(k => inv.some(r => r.Item_ID === k && +r.Allocated_Qty > 0)).length },
    openProductionOrders: { verdict: poV, rows: poRows ? poRows.length : 0, statusValues: statuses.slice(0, 20), openDueOnOrAfterLastMonth: openFuture.length, quietProductsWithOpenOrder: poQuiet.length, suspectedNowWithOpenOrder: susp.filter(k => openFuture.some(r => r.SKU === k)).length },
    quietProducts6Months: quiet6.length,
    note: '"quiet" = rows recorded in the last 6 months, all zero (products with no rows at all are counted under productsWhoseRowsStopped, not here); a forward signal on a quiet product is what would keep it on Stage 1 under the analysed rule' };
  /* high-value exposure (v3.3): which high-value products a wrong classification would touch, WITHOUT labels. Consumption value =
     RECORDED units in the last 12 months x unit cost (nothing imputed); A = products making the first 80% of value. For each A
     product the signals that make a classification error possible are listed. Advisory: nothing here classifies a product. */
  { const val = Object.fromEntries(skus.map(k => [k, costOf(k) === null ? NaN : rec(k, 12) * costOf(k)])), ks = skus.filter(k => isFinite(val[k])).sort((a, b) => val[b] - val[a]), tot = ks.reduce((q2, k) => q2 + val[k], 0); let cum = 0; const A = [];
    ks.forEach(k => { if (tot > 0 && cum / tot < 0.8) A.push(k); cum += val[k]; });
    const fwd = k => rows.some(r => r.SKU === k && mkey(r.Month_Start) === last && +r.Forecast_Units > 0) || inv.some(r => r.Item_ID === k && +r.Allocated_Qty > 0) || openFuture.some(r => r.SKU === k);
    const why = k => { const w = []; if (susp.includes(k)) w.push('suspected of fading now'); const sp = stopped.find(x => x.sku === k); if (sp) w.push('rows stopped ' + sp.months + ' month(s) before the end (unknown, not zero)');
      if (ynOf(k) === 'N' && rec(k, 3) > 0) w.push('Active_YN N but recorded demand in the last 3 months'); if (ynOf(k) === 'N' && fwd(k)) w.push('Active_YN N with a forward signal (conflict)'); if (ynOf(k) === null) w.push('Active_YN blank');
      if (ynOf(k) === 'Y' && recN(k, 12) === 0) w.push('Active_YN Y but no rows in 12 months'); if (quiet6.includes(k) && ynOf(k) !== 'N') w.push('no demand recorded for 6 months, Active_YN not N'); return w; };
    const list = A.map(k => ({ sku: k, consumptionValue12m: Math.round(val[k]), signals: why(k) })).filter(x => x.signals.length);
    out.highValueExposure = { basis: 'consumption value = RECORDED units in the last 12 months x unit cost; A = first 80% of value; advisory, no classification is made', aProducts: A.length, aValue: Math.round(A.reduce((q2, k) => q2 + val[k], 0)), totalValue: Math.round(tot),
      aProductsWithRiskSignals: list.length, valueWithRiskSignals: list.reduce((q2, x) => q2 + x.consumptionValue12m, 0), list: list.slice(0, 50), note: 'ask the customer about these products first: a wrong status here costs most' }; }
  /* status history */
  if (statusHistory) { const ms = Object.keys(statusHistory).sort(), cov = ms.map(m => Object.keys(statusHistory[m]).length);
    out.statusHistory = { available: true, source: statusHistory.__source || 'the --status-history file', months: ms.length, first: ms[0], last: ms[ms.length - 1], productsPerMonth: { min: Math.min(...cov), max: Math.max(...cov) }, monthsInWorkbookWithoutSnapshot: months.filter(m => !statusHistory[m]).length,
      verdict: ms.length >= 12 ? 'USABLE: classification delay and switching can be measured' : 'SHORT: fewer than 12 months; delay and switching only partly measurable' }; }
  else out.statusHistory = { available: false, verdict: 'NOT AVAILABLE: a workbook holds only the latest Active_YN, allocation and open orders. Classification delay and switching cannot be measured, and the replay is optimistic (W5). Ask the customer for past exports of these fields, or wait for History V2.' };
  /* truth */
  const m = [];
  if (N < 24) m.push('fewer than 24 months: detection needs 24+ months before the evaluated cuts');
  if (calGaps.length) m.push('calendar gaps between workbook months: ' + calGaps.slice(0, 5).join(', '));
  if (dup) m.push(dup + ' duplicate product-month row(s): the engine excludes or sums them by its approved rules; check with the customer');
  if (bad.negative || bad.nonNumeric) m.push((bad.negative + bad.nonNumeric) + ' row(s) with negative or non-numeric units');
  if (out.workbook.productsWithoutUnitCost) m.push(out.workbook.productsWithoutUnitCost + ' product(s) without a unit cost: excluded from value and A/B/C measures');
  if (stopped.length) m.push(stopped.length + ' product(s) whose rows stopped before the last month: their status is especially worth asking about');
  if (out.highValueExposure && out.highValueExposure.aProductsWithRiskSignals) m.push(out.highValueExposure.aProductsWithRiskSignals + ' high-value (A) product(s) carry signals that make a classification error possible: ask about them first');
  if (!/^USABLE/.test(ynV)) m.push('Active_YN: ' + ynV);
  if (engineError) m.push('the engine could not analyse the workbook: ' + engineError);
  if (T) { const inWb = new Set(skus), cls = Object.values(T).reduce((o, t) => (o[t.class] = (o[t.class] || 0) + 1, o), {}), lastCut = months[N - 2], obs = Object.values(T).filter(t => t.class === 'discontinued' && t.last_intended_sale_month && diffM(t.last_intended_sale_month, lastCut) >= 6 && diffM(addM(months[Math.max(12, N - CUTS - 1)], -1), t.last_intended_sale_month) >= 0).length;
    out.truth = { products: Object.keys(T).length, classes: cls, notInWorkbook: Object.keys(T).filter(k => !inWb.has(k)).length, workbookProductsWithoutTruth: skus.filter(k => !T[k]).length, suspectedNowWithoutTruth: susp.filter(k => !T[k]).length, discontinuedObservableFor6MonthRecall: obs, pausedWithReturnMonth: Object.values(T).filter(t => t.class === 'paused' && t.return_month).length, statusChanges: Object.values(T).filter(t => t.previous_class).length };
    if (obs < 10) m.push('only ' + obs + ' discontinued product(s) observable for the 6-month recall: fewer than 10 gives a very wide uncertainty range');
    if (!(cls.paused > 0)) m.push('no paused products in the truth: the costly error (paused called discontinued) cannot be measured');
    if (out.truth.workbookProductsWithoutTruth) m.push(out.truth.workbookProductsWithoutTruth + ' workbook product(s) have no truth row: left out of every measure'); }
  else m.push('no truth file: no T7 measure can be calculated yet (use --template)');
  out.limitations = m; out.needsCustomerInput = needs(T);
  out.ready = !!T && !engineError && N >= 24 && !m.some(x => /cannot be evaluated|no truth file|could not analyse/.test(x)) && yn.N > 0;
  out.readyWithoutLabels = engineError ? 'NOT ASSESSABLE: the engine could not analyse the workbook' : N < 24 ? 'assessed; TOO SHORT for T7 (' + N + ' months; 24+ needed)' : 'assessed; T7 itself needs the customer\'s labels';
  return out;
}
function needs(T) { return ['the status of each product (active / paused / discontinued / unknown), with dates and the source of each statement' + (T ? ' (supplied)' : ' (NOT supplied)'),
  'whether Active_YN is maintained, by whom and how quickly after a decision (its delay cannot be read from one workbook)',
  'what each Production Orders status value means (open, firm, planned, cancelled)', 'whether Forecast_Units is a forward plan or a copy of history',
  'whether allocations are made routinely for every product (W6)', 'past exports of Active_YN, allocations and open orders, if they exist (status history)',
  'for products whose rows stopped: are they still sold and simply missing from the extract?']; }
function template(WB) { const rows = XLSX.utils.sheet_to_json(WB.Sheets['Demand History'], { raw: true }).filter(r => r.Month_Start instanceof Date), lastD = {};
  rows.forEach(r => { if (+r.Units_Sold > 0) { const k = mkey(r.Month_Start); if (!lastD[r.SKU] || k > lastD[r.SKU]) lastD[r.SKU] = k; } });
  const yn = Object.fromEntries(fgRows(WB).map(p => [p.SKU, p.Active_YN === undefined || p.Active_YN === null ? '' : String(p.Active_YN).trim()])), q = v => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
  const skus = [...new Set(rows.map(r => r.SKU))].sort();
  return ['sku,class,last_intended_sale_month,pause_start_month,return_month,reason,source,recorded_on,previous_class,status_changed_month,ref_active_yn_in_workbook,ref_last_month_with_demand']
    .concat(skus.map(k => [k, '', '', '', '', '', '', '', '', '', yn[k] || '', lastD[k] || ''].map(v => q(String(v))).join(','))).join('\n') + '\n'; }
if (CHECK || TEMPLATE) { const WB = XLSX.readFile(arg('--workbook'), { cellDates: true });
  if (TEMPLATE) { fs.writeFileSync(OUT, template(WB)); console.log('truth template written ' + OUT + ' (class and source are blank: the customer fills them)'); process.exit(0); }
  let T = null; if (arg('--truth')) { const L = loadTruth(fs.readFileSync(arg('--truth'), 'utf8')); if (L.problems.length) { console.error('ground truth refused:\n' + L.problems.join('\n')); process.exit(3); } T = L.T; }
  let HV = null; if (arg('--history')) { HV = loadHistoryV2(arg('--history'), arg('--dataset')); if (HV.problems.length && !HV.SH) { console.error('history file refused:\n' + HV.problems.join('\n')); process.exit(3); }
    if (!T && HV.truthCsv) { const L3 = loadTruth(HV.truthCsv); if (L3.problems.length) { console.error('statements from the history file refused:\n' + L3.problems.join('\n')); process.exit(3); } T = L3.T; } }
  let SHc = HV && HV.SH && Object.keys(HV.SH).length ? Object.defineProperty(HV.SH, '__source', { value: 'the signal snapshots of the --history file', enumerable: false }) : null; if (arg('--status-history')) { const L2 = loadStatusHistory(fs.readFileSync(arg('--status-history'), 'utf8')); if (L2.problems.length) { console.error('status history refused:\n' + L2.problems.join('\n')); process.exit(3); } SHc = L2.H; }
  const r = readiness(WB, T, SHc); if (HV) r.historyFile = { dataset: HV.dataset, signalSnapshotsUsed: HV.signalSnapshots, unverifiedSignalSnapshots: HV.unverifiedSignals, statements: HV.statements, statementsUsedAsLabels: !arg('--truth') && !!HV.truthCsv, leftOut: HV.leftOut, problems: HV.problems }; r.inputs = { workbookSha256: sha(fs.readFileSync(arg('--workbook'))), statusHistorySha256: arg('--status-history') ? sha(fs.readFileSync(arg('--status-history'))) : null }; fs.writeFileSync(OUT, JSON.stringify(r, null, 1) + '\n'); console.log('readiness: ' + (r.ready ? 'READY FOR T7' : 'NOT READY FOR T7') + ' (' + r.limitations.length + ' limitation(s)); workbook: ' + r.readyWithoutLabels + '; written ' + OUT); process.exit(0); }
if (SELF) { // synthetic workbook and labels, ONLY to check that the mechanics work
  const C = require('../tools/fading-stage1/common.js'), W = require(path.join(APP, 'tests/stage3c/make-library-workbook.js')), G = C.groups(20261205);
  const pick = (a, n) => a.slice(0, n), list = [].concat(pick(G.other, 40), pick(G.intermittent, 10), pick(G.longFade, 20), pick(G.genuine, 10), pick(G.gapReturn, 20));
  const WB0 = W.workbook(list, { title: 'T7 self-test' });
  /* constructed status signals (SYNTHETIC): a customer who keeps Active_YN for 3 of every 5 discontinued products; forward signals on half
     of the paused products (customer forecast in the latest month, or an allocation); two stale flags on paused products (Active_YN = N,
     one with and one without a forward signal) to exercise the costly error and the conflict rule; every other allocation set to 0 (the
     library copies Northstar's non-zero allocations, which would otherwise make every product look "wanted") */
  const disc = list.filter(s => s.group === 'longFade' || s.group === 'genuine'), paused = list.filter(s => s.group === 'gapReturn'), act = list.filter(s => s.group === 'other');
  const months0 = [...new Set(XLSX.utils.sheet_to_json(WB0.Sheets['Demand History'], { raw: true }).map(r => mkey(r.Month_Start)))].sort();
  /* SYNTHETIC monthly status snapshots (History V2 stand-in): 3 of every 5 discontinued products get Active_YN = N three months after
     the last intended sale (a customer who updates the flag late); one discontinued product keeps a routine allocation (a forward signal
     that hides it); half the paused products carry a customer forecast during the pause, every fourth an allocation; two paused
     products get a stale N from two months into the pause (one with a forward signal); one active product gets N in its last two
     months while still selling (a premature flag). Everything else: Y, no forward signal. */
  const offD = new Set(disc.filter((_, i) => i % 5 < 3).map(s => s.id)), fcP = new Set(paused.filter((_, i) => i % 2 === 0).map(s => s.id)), alP = new Set(paused.filter((_, i) => i % 4 === 1).map(s => s.id)), staleP = new Set([paused[0].id, paused[3].id]), alD = disc[1].id;
  /* the premature N goes on the active product with the highest consumption value (last 12 months x Standard_Cost_GBP), so the
     high-value (A) error listing is exercised */
  const costOf = Object.fromEntries(XLSX.utils.sheet_to_json(WB0.Sheets.Products, { raw: true }).map(p => [p.SKU, +p.Standard_Cost_GBP])), val12 = s => s.values.slice(-12).reduce((a, b) => a + (b || 0), 0) * (costOf[s.id] || 0);
  const prem = act.slice().sort((a, b) => val12(b) - val12(a))[0].id;
  const SHlines = ['sku,month,active_yn,forecast_units,allocated_qty,open_po_qty'], snap = {};
  months0.forEach((mo, mi) => list.forEach(s => { let yn = 'Y', fc = 0, al = 0;
    if (offD.has(s.id) && mi >= s.fadeFrom - 1 + 3) yn = 'N'; if (s.id === alD) al = 25;
    if (s.group === 'gapReturn') { const ps = 31 - s.gap; if (mi >= ps && mi < 31) { if (fcP.has(s.id)) fc = 40; if (alP.has(s.id)) al = 25; if (staleP.has(s.id) && mi >= ps + 2) yn = 'N'; } if (staleP.has(s.id) && mi >= 31) yn = 'N'; if (mi === months0.length - 1 && fcP.has(s.id)) fc = 40; if (mi === months0.length - 1 && alP.has(s.id)) al = 25; }
    if (s.id === prem && mi >= months0.length - 2) yn = 'N';
    SHlines.push([s.id, mo, yn, fc, al, 0].join(',')); if (mi === months0.length - 1) snap[s.id] = { yn, fc, al }; }));
  const edit = (n, f) => { const r = XLSX.utils.sheet_to_json(WB0.Sheets[n], { raw: true }); r.forEach(f); WB0.Sheets[n] = XLSX.utils.json_to_sheet(r, { cellDates: true }); };
  edit('Products', p => { if (snap[p.SKU]) p.Active_YN = snap[p.SKU].yn; });
  edit('Inventory', r => { if (r.Item_Type === 'Finished_Good') r.Allocated_Qty = snap[r.Item_ID] ? snap[r.Item_ID].al : 0; });
  const lastM = XLSX.utils.sheet_to_json(WB0.Sheets['Demand History'], { raw: true }).reduce((m, r) => (r.Month_Start > m ? r.Month_Start : m), new Date(0));
  edit('Demand History', r => { if (+r.Month_Start === +lastM && snap[r.SKU] && snap[r.SKU].fc) r.Forecast_Units = snap[r.SKU].fc; });
  /* v3.2: one active product's rows stop 3 months before the end (unknown demand, not zero) */
  const stopId = act[3].id, cutT = +lastM - 2 * 31 * 864e5 - 15 * 864e5;
  { const r0 = XLSX.utils.sheet_to_json(WB0.Sheets['Demand History'], { raw: true }).filter(r => !(r.SKU === stopId && +r.Month_Start >= cutT)); WB0.Sheets['Demand History'] = XLSX.utils.json_to_sheet(r0, { cellDates: true }); }
  const WB = XLSX.read(XLSX.write(WB0, { type: 'buffer', bookType: 'xlsx', cellDates: true }), { type: 'buffer', cellDates: true });
  const months = [...new Set(XLSX.utils.sheet_to_json(WB.Sheets['Demand History'], { raw: true }).map(r => mkey(r.Month_Start)))].sort();
  const src = 'SYNTHETIC SELF-TEST (constructed labels; not ground truth)', lines = ['sku,class,last_intended_sale_month,pause_start_month,return_month,reason,source,recorded_on,previous_class,status_changed_month'];
  let nAct = 0; list.forEach(s => { if (s.group === 'longFade' || s.group === 'genuine') lines.push([s.id, 'discontinued', months[s.fadeFrom - 1], '', '', 'constructed fade', src, '', s === disc[0] ? 'paused' : '', s === disc[0] ? months[s.fadeFrom + 3] : ''].join(','));
    else if (s.group === 'gapReturn') lines.push([s.id, 'paused', '', months[31 - s.gap], months[31], 'constructed gap', src, '', '', ''].join(','));
    else lines.push([s.id, nAct++ % 10 === 9 ? 'unknown' : 'active', '', '', '', '', src, '', '', ''].join(',')); });
  const { T, problems } = loadTruth(lines.join('\n')); if (problems.length) { console.error(problems.join('\n')); process.exit(3); }
  const latestOnly = run(WB, T, 'SELF-TEST: SYNTHETIC LABELS, NOT T7 EVIDENCE (latest upload only)');
  const SHL = loadStatusHistory(SHlines.join('\n')); if (SHL.problems.length) { console.error(SHL.problems.join('\n')); process.exit(3); } STATUS_HISTORY = SHL.H;
  result = run(WB, T, 'SELF-TEST: SYNTHETIC LABELS, NOT T7 EVIDENCE (with synthetic status history)'); result.withoutStatusHistory = { perCut: latestOnly.classification.perCut, errors: latestOnly.classification.errors, highValue: latestOnly.highValue };
  result.readiness = readiness(WB, T, STATUS_HISTORY); result.template = template(WB).split('\n').slice(0, 3);
  /* mechanics checks on the constructed signals (SYNTHETIC; they check the tool, not the engine or the rule) */
  const C2 = result.classification, chk = [], want = (c, m) => chk.push((c ? 'PASS ' : 'FAIL ') + m);
  want(C2.errors.pausedCalledDiscontinued === 1, 'one paused product with a stale N and no forward signal is called discontinued (costly error e)');
  want(C2.byProduct[paused[0].id].classification.startsWith('conflict'), 'the stale N with a forward signal is a conflict and stays on Stage 1');
  want(C2.signalQuality.activeYN_N.costlyFlags === 3, 'costly N flags: 2 paused + 1 active = 3');
  want(C2.signalQuality.staleLooking.N_withDemandLast3Months.some(x => x.sku === prem), 'the premature N on a selling active product is reported as stale-looking');
  want(C2.byProduct[alD].classification.startsWith('likely paused') || C2.byProduct[alD].classification.startsWith('conflict'), 'the discontinued product with a routine allocation is hidden by its forward signal (error f)');
  want(C2.signalQuality.forwardSignals.allocated.onDiscontinued > 0, 'the allocation audit sees the allocation on a discontinued product');
  want(C2.perCut.discontinuedFirstCalled.filter(x => x.firstCalledDiscontinued).every(x => x.delayMonths >= 3), 'with the status history, the late flag shows as a classification delay of 3+ months');
  want(latestOnly.classification.perCut.classificationChanges === 0 && C2.perCut.classificationChanges > 0, 'switching is measurable only with the status history');
  want(Object.values(result.consequences.byClassAndPattern).every(P => Object.values(P).every(o => 'unitsNotServed' in o && 'demandServed' in o)), 'every consequence row reports units served and units not served');
  want(result.highValue.counts.A > 0 && result.highValue.byValueClass.A, 'high-value (A) products are identified and reported separately');
  want(result.highValue.misclassifiedA.some(x => x.sku === prem), 'the premature N on the highest-value active product appears in the high-value (A) error list');
  want(result.readiness.workbook.productsWhoseRowsStopped.count === 1 && result.readiness.workbook.productsWhoseRowsStopped.byMonths[3] === 1, 'the readiness check reports the one product whose rows stopped 3 months before the end');
  want(Object.values(result.consequences.byClassAndPattern).some(P => Object.values(P).some(o => o.unknownDemandDays > 0)), 'the replay leaves the stopped months out as unknown demand (unknownDemandDays > 0), not as zero demand');
  want(!result.classification.signalQuality.staleLooking.Y_noDemand12Months.some(x => x.sku === stopId), 'a product whose rows stopped is not reported as "Y with no demand"');
  want(result.readiness.ready === true, 'the readiness check accepts the self-test workbook with its truth file');
  result.mechanicsChecks = chk; const nf = chk.filter(x => x.startsWith('FAIL')).length; console.log(chk.join('\n')); if (nf) process.exitCode = 1;
} else {
  if (arg('--status-history')) { const L = loadStatusHistory(fs.readFileSync(arg('--status-history'), 'utf8')); if (L.problems.length) { console.error('status history refused:\n' + L.problems.join('\n')); process.exit(3); } STATUS_HISTORY = L.H; }
  let HV = null; if (arg('--history')) { HV = loadHistoryV2(arg('--history'), arg('--dataset')); if (HV.problems.length && !HV.SH) { console.error('history file refused:\n' + HV.problems.join('\n')); process.exit(3); } if (!arg('--status-history') && Object.keys(HV.SH).length) STATUS_HISTORY = HV.SH; }
  const truthText = arg('--truth') ? fs.readFileSync(arg('--truth'), 'utf8') : HV && HV.truthCsv; if (!truthText) { console.error('no labels: give --truth, or a --history file holding customer statements'); process.exit(2); }
  const { T, problems } = loadTruth(truthText); if (problems.length) { console.error('ground truth refused:\n' + problems.join('\n')); process.exit(3); }
  const WB = XLSX.readFile(arg('--workbook'), { cellDates: true });
  result = run(WB, T, 'T7 run on customer-supplied ground truth'); result.inputs = { workbookSha256: sha(fs.readFileSync(arg('--workbook'))), truthSha256: arg('--truth') ? sha(fs.readFileSync(arg('--truth'))) : null, historySha256: arg('--history') ? sha(fs.readFileSync(arg('--history'))) : null, labelsFrom: arg('--truth') ? 'truth file' : 'history file statements', historyLeftOut: HV ? HV.leftOut : null, statusHistorySha256: arg('--status-history') ? sha(fs.readFileSync(arg('--status-history'))) : null };
}
fs.writeFileSync(OUT, JSON.stringify(result, null, 1) + '\n'); console.log(result.label + ': written ' + OUT);
