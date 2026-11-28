// Stage 3C Phase 2 M1 (stage3-design/stage3c/ROADMAP.md Phase 2 scope): SHADOW inventory recommendations (forecasting.js
// CGShadow, CGEngine.shadow). SYNTHETIC DATA ONLY. Expected values are worked out here by hand or with separately written loops
// (the approved method's own formula FM[k] is used as the oracle for a gap-free history, as the specification of that method).
const fs = require('fs'), path = require('path'), vm = require('vm');
const XLSX = require('xlsx');
const APP = path.join(__dirname, '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-9) * Math.max(1, Math.abs(b));
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__S=CGShadow;this.__P=CGProfile;this.__fc=fcast;this.__FM=FM;this.__E=CGEngine;this.__CFG=CFG;', ctx);
const S = ctx.__S, P = ctx.__P, DPM = 365 / 12;
/* 1. building blocks by hand */
ok(near(S.sba([0, 4, 0, 0, 6]), 1.9), 'SBA by hand: sizes 4 then 6, intervals 2 then 3 -> 0.95 x 4.2 / 2.1 = 1.9');
ok(near(S.tsb([0, 4, 0, 0, 6]), 4.2 * 0.829), 'TSB by hand: probability 1 -> 0.9 -> 0.81 -> 0.829, size 4.2 -> 3.4818');
ok(S.sba([0, 0, 0]) === 0 && S.tsb([0, 0]) === 0, 'no demand -> rate 0');
ok(near(S.invN(0.95), 1.6448536, 1e-6) && near(S.invN(0.975), 1.959964, 1e-6) && Math.abs(S.invN(0.5)) < 1e-9 && near(S.invN(0.01), -2.326348, 1e-6), 'inverse normal: 95%, 97.5%, 50%, 1%');
ok(S.quant([1, 2, 3, 4, 5], 0.5) === 3 && near(S.quant([10, 20], 0.95), 19.5), 'percentile with linear interpolation');
ok(near(S.croston([0, 4, 0, 0, 6]), 2) && near(S.ses([10, 20, 40], 0.5), 27.5), 'Croston by hand (4.2 / 2.1 = 2); exponential smoothing at weight 0.5 by hand (10 -> 15 -> 27.5)');
{ const d = S.damped([10, 12, 14], 2); /* by hand: l=10,b=2; i=1: l=0.3*12+0.7*(10+1.8)=11.86, b=0.1*1.86+0.81*2=1.806; i=2: l=0.3*14+0.7*(11.86+1.6254)=13.63978, b=0.1*1.77978+0.81*1.806=1.640838; h1=l+0.9b, h2=l+(0.9+0.81)b */
  ok(near(d[0], 13.63978 + 0.9 * 1.640838, 1e-6) && near(d[1], 13.63978 + 1.71 * 1.640838, 1e-6), 'damped trend by hand (alpha 0.3, beta 0.1, phi 0.9)'); }
ok(near(S.lossG(0), 0.3989423, 1e-6) && near(S.lossG(1), 0.0833155, 1e-5) && near(S.lossG(-1), 1.0833155, 1e-5), 'normal loss function G(0), G(1), G(-1)');
{ const k = S.kFill(10, 100, 0.95); ok(near(10 * S.lossG(k), 5, 1e-6), `fill-rate k: 10 x G(k) = 5% of an order of 100 (k ${k.toFixed(4)})`); }
ok(near(S.sEmp([0, 10, 20, 30], 10, 0.5), 15, 1e-9), 'empirical reorder point by hand: mean shortage (0+0+5+15)/4 = 5 = 50% of 10 at 15');
/* 2. policies by segment, on hand-made products (lead time 61 days = 2 months) */
const last = Date.UTC(2026, 9, 1), base = (hc, o) => Object.assign({ id: 'T', hc, h: hc.filter(v => v !== null), lt: 2 * DPM, ltS: 0, cost: 10, av: 50, pos: 50 }, o || {});
const run = x => { const F = ctx.__fc(x, last), p = P.profile(x.hc); return { F, p, s: S.policy(x, F, p, last) }; };
{ // regular: 30 months of a steady pattern -> lead-time demand from the forecast, error measured from earlier origins
  const hc = Array.from({ length: 30 }, (_, i) => 100 + ((i * 7) % 11) - 5), x = base(hc), { F, p, s } = run(x), k = F.best, K = 2, L = 2;
  const ltd = F.f[0] + F.f[1], e = [];
  for (let t = 30 - K; t >= ({ mean: 3, ma3: 3, ma6: 6, wma3: 3, trend: 6, seasonal: 24 })[k] && e.length < 8; t--) { const f = ctx.__FM[k](hc.slice(0, t), K); e.push((f[0] + f[1] - hc[t] - hc[t + 1])); }
  const sig = Math.sqrt(e.reduce((a, b) => a + b * b, 0) / e.length), ss = 1.65 * sig;
  ok(p.segment === 'Fast & steady' && s.basis === 'forecast' && near(s.ltDemand, ltd) && s.ltErrN === 8 && near(s.ltErr, sig) && near(s.ss, ss) && near(s.rop, ltd + ss), `regular: ROP = forecast over the lead time (${ltd.toFixed(2)}) + 1.65 x measured error (${sig.toFixed(2)})`);
  ok(s.order === Math.ceil(s.rop + F.f[0] - 50) && near(s.orderValue, s.order * 10), 'regular: order up to ROP + one month of forecast, at cost');
  ok(s.shortRisk === (50 < ltd), 'shortage risk = available stock below lead-time demand');
  const s2 = S.policy(base(hc, { ltS: 6 }), F, p, last), dd = ltd / (2 * DPM);
  ok(near(s2.ss, 1.65 * Math.sqrt(sig * sig + (dd * 6) * (dd * 6))), 'lead-time spread adds (daily demand x spread days)^2');
  const sm = S.policy(base(hc, { pos: 0 }), F, p, last, { moq: 500 }); ok(sm.order === 500 && /minimum order/.test(sm.why.join()), 'order raised to the minimum order quantity');
  const sp = S.policy(base(hc, { pos: 0 }), F, p, last, { pack: 7 }); ok(sp.order % 7 === 0 && sp.order >= Math.ceil(sp.rop + F.f[0]) && sp.order - Math.ceil(sp.rop + F.f[0]) < 7, 'order rounded up to whole packs');
  const sr = S.policy(x, F, p, last, { reviewDays: DPM }); ok(sr.reviewDays > 0 && sr.ltDemand > s.ltDemand && /review period/.test(sr.why.join()), 'a review period extends the protection interval');
  { const Q = Math.max(F.f[0], 0), k = S.kFill(sig, Q, 0.95); ok(s.measure === 'share of demand served' && near(s.ss, Math.max(1.65 * sig, k * sig)), 'regular, demand served: safety stock = max(cycle buffer, fill-rate buffer)'); }
  const s98 = S.policy(x, F, p, last, { service: 0.98, measure: 'cycle' }); ok(near(s98.ss, S.invN(0.98) * sig) && s98.ss > s.ss, 'what-if 98% uses its own z and raises safety stock');
}
{ // occasional: 36 months of 0/8 -> SBA rate, 95th percentile of 2-month totals
  const hc = Array.from({ length: 36 }, (_, i) => ((i * 7) % 5 === 0 ? 8 + (i % 4) : 0)), { p } = run(base(hc)), s = S.policy(base(hc), ctx.__fc(base(hc), last), P.profile(hc), last, { measure: 'cycle' }), win = [];
  for (let i = 0; i + 2 <= 36; i++) win.push(hc[i] + hc[i + 1]);
  const srt = win.slice().sort((a, b) => a - b), q = srt[Math.floor(0.95 * 34)] + (srt[Math.ceil(0.95 * 34)] - srt[Math.floor(0.95 * 34)]) * (0.95 * 34 - Math.floor(0.95 * 34));
  /* method selection worked out here: the approved method, SBA and TSB from the same 8 earlier origins; an alternative needs a
     mean absolute lead-time error at least 10% lower than the approved method's */
  /* selection v3, worked out here: every candidate from the same 8 origins; an alternative needs >= 10% lower error over 4+ origins
     AND lower error over the 3 most recent origins (intermittent: no level-change guard) */
  const F0 = ctx.__fc(base(hc), last), K = Object.keys(S.CAND), err = { approved: [] }; K.forEach(k => { err[k] = []; });
  for (let t = 34; t >= ({ mean: 3, ma3: 3, ma6: 6, wma3: 3, trend: 6, seasonal: 24 })[F0.best] && err.approved.length < 8; t--) { const a = hc[t] + hc[t + 1], f = ctx.__FM[F0.best](hc.slice(0, t), 2); err.approved.push(f[0] + f[1] - a); K.forEach(k => { const g = S.CAND[k](hc.slice(0, t), 2); err[k].push(g[0] + g[1] - a); }); }
  const mae = (k, n) => { const e = err[k].slice(0, n || 99); return e.reduce((x, y) => x + Math.abs(y), 0) / e.length; }; let pick = 'approved';
  K.forEach(k => { if (mae(k) <= 0.9 * mae('approved') && mae(k, 3) < mae('approved', 3) && mae(k) < mae(pick)) pick = k; });
  const rate = pick !== 'approved' ? S.CAND[pick](hc, 1)[0] : F0.f[0];
  ok(s.selection && s.selection.origins === 8 && s.selection.method === (pick === 'approved' ? F0.best : pick) && K.every(k => near(s.selection.mae[k], mae(k))) && near(s.selection.mae.approved, mae('approved')), `method selection v3 by lead-time error: ${pick} (approved ${mae('approved').toFixed(2)}, ${K.map(k => k + ' ' + mae(k).toFixed(2)).join(', ')})`);
  ok(p.segment === 'Occasional' && s.basis === 'occasional' && win.length === 35 && near(s.ltDemand, pick === 'approved' ? F0.f[0] + F0.f[1] : rate * 2) && near(s.rop, Math.max(rate * 2, q)), `occasional, cycle measure (frozen baseline): rate from the selected method; ROP = 95th percentile of 35 two-month totals (${q})`);
  /* demand-served measure (A1): Willemain bootstrap of the last 24 months, ROP so that expected shortage <= 5% of the order */
  const sf = run(base(hc)).s, bs = S.boot(hc.slice(-24), 2, 'T', 1000), esc = r => bs.reduce((a, v) => a + Math.max(0, v - r), 0) / bs.length, Qf = sf.ltDemand / 2;
  ok(sf.measure === 'share of demand served' && JSON.stringify(S.boot(hc.slice(-24), 2, 'T', 1000)) === JSON.stringify(bs) && sf.rop >= S.quant(bs, 0.95) - 1e-9 && esc(sf.rop) <= 0.05 * Qf + 1e-6 && sf.rop >= sf.ltDemand, `occasional, demand served: bootstrap is reproducible; ROP ${sf.rop.toFixed(1)} keeps expected shortage ${esc(sf.rop).toFixed(3)} within 5% of the order ${Qf.toFixed(2)}`);
  ok(Math.max(...bs) > Math.max(...win), 'the bootstrap can produce lead-time totals above anything recorded');
}
{ // new: launched 3 months ago
  const hc = new Array(33).fill(null).concat([10, 20, 30]), { s } = run(base(hc));
  ok(s.segment === 'New' && s.ss === 0 && near(s.rop, 20 * 2) && s.estimated, 'new: no safety stock; ROP = average of the last 3 months x lead time (estimated)');
}
{ // fading
  const hc = new Array(24).fill(50).concat(new Array(8).fill(0)), { s } = run(base(hc));
  ok(s.segment === 'Fading' && s.ss === 0 && s.order === 0 && s.policy === 'run down', 'fading: no safety stock, no order suggestion');
}
{ // too little history
  const { s } = run(base(Array.from({ length: 30 }, (_, i) => ([2, 10, 20].includes(i) ? 5 : 0)))); ok(s.basis === 'none' && s.rop === undefined && /approved figures stand/.test(s.why.join()), 'too little history: no shadow policy; the approved figures stand');
}
/* 3. in the application: shadow only, validation, memo */
{
  const R = ctx.__go(XLSX.readFile(path.join(APP, 'tests/fixtures/stage3c/stage3c-library-480x36.xlsx'), { cellDates: true }));
  const before = JSON.stringify(R.fg.map(x => [x.ssR, x.ropR, x.exQty, x.exVal, x.short, x.sev])), sh = ctx.__E.shadow();
  ok(JSON.stringify(R.fg.map(x => [x.ssR, x.ropR, x.exQty, x.exVal, x.short, x.sev])) === before, 'asking for shadow figures changes no approved figure');
  ok(ctx.__E.shadow() === sh && ctx.__E.shadow(0.98) !== sh, 'memoised per service level');
  let t = 0; [0.3, 1, 'x'].forEach(v => { try { ctx.__E.shadow(v); } catch (e) { t++; } }); ok(t === 3, 'an impossible service level is refused');
  const items = Object.values(sh.items); ok(items.length === 480 && sh.totals.policies === items.filter(i => i.rop !== undefined).length, 'one shadow item per finished good; totals count the policies');
  ok(items.every(i => i.why.length > 0), 'every item carries its explanation (evidence)');
  ok(items.filter(i => i.segment === 'Fading').every(i => i.order === 0) && items.filter(i => i.segment === 'New').every(i => i.ss === 0), 'segment rules hold across the library');
}
/* 4. M2.1-M2.2 additions (28 Nov 2026): blended lead-time spread, raw materials, optional Products columns, ranking */
{
  // blended spread by hand: material A (supplier S) 3 orders 10, 12, 14; B (S) 5 orders 20, 20, 24, 16, 20 -> pooled differences 2 + 4 = 6 < 8 -> portfolio pool
  const obs = [10, 12, 14].map(d => ({ m: 'A', s: 'S', d })).concat([20, 20, 24, 16, 20].map(d => ({ m: 'B', s: 'S', d }))), lb = S.ltBlend(obs, { C: 30 });
  const sA = 2, mA = 12, sq = (4 + 0 + 4) + (0 + 0 + 16 + 16 + 0), rel = (4 / 144 + 0 + 4 / 144) + (0 + 0 + 16 / 400 + 16 / 400 + 0), pa = Math.sqrt(sq / 6), pr = Math.sqrt(rel / 6), wA = 2 / 6;
  ok(near(lb.A.sd, wA * sA + (1 - wA) * Math.sqrt(pa * pr * mA)) && lb.A.basis === 'portfolio pool (estimated)' && lb.A.n === 3, `blended lead-time spread by hand: material A ${lb.A.sd.toFixed(3)} days (weight ${wA.toFixed(2)} own)`);
  ok(lb.C.basis === 'assumed' && near(lb.C.sd, 6), 'no lead-time history: 20% of the stated 30 days, marked assumed');
  const obs2 = obs.concat([5, 7, 9, 11].map(d => ({ m: 'D', s: 'S', d }))), lb2 = S.ltBlend(obs2, {});
  ok(lb2.A.basis === 'supplier pool', 'with 8+ pooled differences at the supplier, the supplier pool is used');
  // raw material by hand
  const x = { id: 'R', lt: 2 * DPM, m: 100, hc: [80, 120, 100, 100, 90, 110], moq: 500, pos: 0, av: 0, cost: 2 }, sdU = Math.sqrt((400 + 400 + 0 + 0 + 100 + 100) / 5), tot = Math.sqrt(sdU * sdU * 2 + ((100 / DPM) * 3) ** 2);
  const rp = S.rmPolicy(x, { sd: 3, basis: 'supplier pool', why: 'w' });
  ok(near(rp.ltDemand, 200) && near(rp.ss, Math.max(1.65 * tot, S.kFill(tot, 500, 0.95) * tot)) && rp.order === 500, 'raw material by hand: usage x lead time, usage and lead-time spread combined, minimum order applied');
}
{
  const L2 = require('./stage3c/demand-library.js'), W2 = require('./stage3c/make-library-workbook.js');
  const lib = L2.build(L2.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full'), pick = lib.filter(s => s.pattern === 'new').slice(0, 2).concat(lib.filter(s => s.pattern === 'smooth').slice(0, 10));
  const none = Object.assign({}, lib.find(s => s.pattern === 'smooth' && !pick.includes(s)), { values: new Array(36).fill(null) }); none.values[0] = 0; // a product with no sales yet (one recorded zero)
  const set = pick.concat([none]), extra = { [pick[0].id]: { Launch_Month: new Date(Date.UTC(2026, 4, 1)), Launch_Expected_Monthly_Demand: 120, Launch_Ramp_Profile: '25,50,100' },
    [none.id]: { Launch_Month: '2026-12', Launch_Expected_Monthly_Demand: 60 }, [pick[2].id]: { Minimum_Order_Qty: 5000, Pack_Size: 7 } };
  const wbA = W2.workbook(set, { title: 'plain' }), wbB = W2.workbook(set, { title: 'plain', productExtra: extra });
  const ra = ctx.__go(wbA), A = JSON.stringify({ fg: ra.fg.map(x => [x.id, x.ssR, x.ropR, x.exQty, x.sev]), dq: ra.dq }), rb = ctx.__go(wbB), B = JSON.stringify({ fg: rb.fg.map(x => [x.id, x.ssR, x.ropR, x.exQty, x.sev]), dq: rb.dq });
  ok(A === B, 'the optional Products columns change no approved figure and raise no data-quality message');
  const sh = ctx.__E.shadow(), lp = sh.items[pick[0].id], hc = rb.fg.find(x => x.id === pick[0].id).hc, li = 30, sold = hc.slice(li).filter(v => v !== null), k = sold.length, own = sold.reduce((a, b) => a + b, 0) / k, w = k / (k + 3);
  const lt = rb.fg.find(x => x.id === pick[0].id).lt / DPM, age = 36 - li, plan = 120 * 1;
  let ltd = 0; for (let i = 0; i < Math.ceil(lt); i++) ltd += (w * own + (1 - w) * plan) * Math.max(0, Math.min(1, lt - i));
  ok(lp.basis === 'launch plan' && near(lp.ltDemand, ltd) && lp.ss === 0, `launch plan blended with ${k} months of sales by hand (launch May 2026 = month 31, ramp complete)`);
  const ln = sh.items[none.id]; ok(ln.basis === 'launch plan' && near(ln.ltDemand, 60 * (rb.fg.find(x => x.id === none.id).lt / DPM)) && /no sales yet/.test(ln.why.join()), 'launch plan for a product with no sales yet');
  const mq = sh.items[pick[2].id]; ok(mq.order === 0 || (mq.order >= 5000 && mq.order % 7 === 0), 'Products Minimum_Order_Qty and Pack_Size are applied to the shadow order');
  ok(sh.ranking.length === sh.totals.policies && sh.ranking.every((r, i, a) => i === 0 || a[i - 1].shortRisk >= r.shortRisk), 'ranking: shortage risks first, then cash release');
  ok(Object.keys(sh.rm).length === rb.rm.length && Object.values(sh.rm).some(p => /supplier pool|portfolio pool/.test(p.ltSpreadBasis)), 'raw materials get shadow policies with the blended lead-time spread');
}
/* 5. optional Products columns in the canonical import route (EM3; owner approval 28 Nov 2026) and value checks */
{
  const L2 = require('./stage3c/demand-library.js'), W2 = require('./stage3c/make-library-workbook.js');
  const lib = L2.build(L2.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full'), set = lib.filter(s => s.pattern === 'smooth').slice(0, 6);
  const extra = { [set[0].id]: { Minimum_Order_Qty: -5, Pack_Size: 'six' }, [set[1].id]: { Launch_Month: 'soon', Launch_Expected_Monthly_Demand: 40 },
    [set[2].id]: { Launch_Expected_Monthly_Demand: 30, Launch_Ramp_Profile: '25,half,100' }, [set[3].id]: { Launch_Month: '2026-06' }, [set[4].id]: { Minimum_Order_Qty: 200, Pack_Size: 12 } };
  ctx.__go(W2.workbook(set, { title: 'plain', productExtra: extra }));
  const iss = ctx.__E.shadow().inputIssues, has = (id, col) => iss.some(i => i.sku === id && i.column === col);
  ok(iss.length === 5 && has(set[0].id, 'Minimum_Order_Qty') && has(set[0].id, 'Pack_Size') && has(set[1].id, 'Launch_Month') && has(set[2].id, 'Launch_Ramp_Profile') && has(set[3].id, 'Launch_Month') && !iss.some(i => i.sku === set[4].id),
    `direct upload: unusable optional values are listed in shadow().inputIssues (5: negative, text, bad month, bad ramp entry, month without demand), valid ones are not (${iss.length})`);
  ok(ctx.__E.shadow() === ctx.__E.shadow(), 'shadow() with input issues is still memoised');
  // canonical route: Stage 1 cleaning, then the engine map writes the optional columns
  const ic = vm.createContext({ console }); vm.runInContext(fs.readFileSync(path.join(APP, 'assets', 'xlsx.mini.min.js'), 'utf8'), ic);
  ['canonical', 'read', 'clean', 'mapping', 'validate', 'engine-map', 'engine-workbook'].forEach(f => vm.runInContext(js('import/' + f + '.js'), ic, { filename: f + '.js' }));
  const G = ic.CGImport, V = G.validate, IX = ic.XLSX;
  ok(V.rampProfileProblem('25,50,100') === null && V.rampProfileProblem('25; 50 100') === null && V.rampProfileProblem('0.25,1') === null && /numbers/.test(V.rampProfileProblem('25,half')) &&
    /numbers/.test(V.rampProfileProblem('-10,50')) && /numbers/.test(V.rampProfileProblem('25%,50%')) && /36/.test(V.rampProfileProblem(Array(37).fill(100).join(','))),
    'ramp-up profile check: lists of numbers of 0 or more (commas, semicolons, spaces) accepted; text, negatives, "%" and more than 36 values refused');
  const H = ['Item_ID', 'Item_Name', 'Is_Sold', 'Replenishment', 'Min_Order_Qty', 'Order_Multiple', 'Launch_Month', 'Launch_Expected_Monthly_Demand', 'Launch_Ramp_Profile'];
  const rows = [['P1', 'Widget', 'Y', 'Make', '50', '6', '2026-03-01', '40', '25,50,100'], ['P2', 'Gadget', 'Y', 'Make', '', '', '2026-13-01', '£40', '25,lots'], ['M1', 'Steel', 'N', 'Buy', '500', '', '', '', '']]
    .concat(Array.from({ length: 22 }, (_, i) => ['Q' + i, 'Other ' + i, 'Y', 'Make', '', '', '', '', '']));
  const csv = a => a.map(r => r.map(v => /[",]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\n') + '\n', mapping = { format: 'CG-IMPORT-MAPPING', version: 1, name: 'S3C', files: { 'items.csv': { dateFormat: 'ISO' }, 'stock.csv': { dateFormat: 'ISO' } }, dataset: { Snapshot_Date: '2026-10-31' },
    tables: { items: { sources: [{ file: 'items.csv', columns: Object.fromEntries(H.map(h => [h, { source: h }])) }] }, stock: { sources: [{ file: 'stock.csv', columns: { Item_ID: { source: 'Item_ID' }, Snapshot_Date: { source: 'Snapshot_Date' }, On_Hand_Qty: { source: 'On_Hand_Qty' } } }] } } };
  const r = V.importFiles(mapping, [{ name: 'items.csv', text: csv([H].concat(rows)) }, { name: 'stock.csv', text: csv([['Item_ID', 'Snapshot_Date', 'On_Hand_Qty']].concat(rows.map(x => [x[0], '2026-10-31', '5']))) }]);
  const it = id => (r.dataset.items || []).find(x => x.Item_ID === id), bl = f => (r.issues.find(i => i.code === 'FIELD_BLANKED' && i.table === 'items' && i.field === f) || { rows: [] }).rows;
  ok(it('P1') && it('P1').Launch_Month === '2026-03-01' && it('P1').Launch_Expected_Monthly_Demand === 40 && it('P1').Launch_Ramp_Profile === '25,50,100' && it('P1').Order_Multiple === 6,
    'canonical route: valid launch-plan values become canonical values (ISO date, number, text)');
  ok(it('P2') && it('P2').Launch_Month === null && it('P2').Launch_Expected_Monthly_Demand === null && it('P2').Launch_Ramp_Profile === null && bl('Launch_Month').length === 1 && bl('Launch_Expected_Monthly_Demand').length === 1 &&
    /ramp-up profile/.test((bl('Launch_Ramp_Profile')[0] || {}).reason) && (r.dataset.items || []).length === rows.length,
    'canonical route: an invalid month, a money value as demand and a bad ramp profile are blanked and flagged; no item is rejected');
  const B = G.engineWorkbook.build({ items: r.dataset.items, stock: r.dataset.stock }, mapping), ws = B.workbook.Sheets.Products, hdr = IX.utils.sheet_to_json(ws, { header: 1 })[0], P1r = IX.utils.sheet_to_json(ws, { raw: true }).find(x => x.SKU === 'P1');
  ok(hdr.slice(-5).join() === 'Minimum_Order_Qty,Pack_Size,Launch_Month,Launch_Expected_Monthly_Demand,Launch_Ramp_Profile' && P1r.Minimum_Order_Qty === 50 && P1r.Pack_Size === 6 && P1r.Launch_Expected_Monthly_Demand === 40 && P1r.Launch_Ramp_Profile === '25,50,100' &&
    Object.prototype.toString.call(P1r.Launch_Month) === '[object Date]' && B.report.mapVersion === 'EM3',
    'canonical route: the engine workbook carries the five optional columns with the names the shadow reads');
}
console.log(`test-stage3c-shadow: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
