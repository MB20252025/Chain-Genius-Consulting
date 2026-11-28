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
  const s98 = S.policy(x, F, p, last, { service: 0.98 }); ok(near(s98.ss, S.invN(0.98) * sig) && s98.ss > s.ss, 'what-if 98% uses its own z and raises safety stock');
}
{ // occasional: 36 months of 0/8 -> SBA rate, 95th percentile of 2-month totals
  const hc = Array.from({ length: 36 }, (_, i) => ((i * 7) % 5 === 0 ? 8 + (i % 4) : 0)), { p, s } = run(base(hc)), win = [];
  for (let i = 0; i + 2 <= 36; i++) win.push(hc[i] + hc[i + 1]);
  const srt = win.slice().sort((a, b) => a - b), q = srt[Math.floor(0.95 * 34)] + (srt[Math.ceil(0.95 * 34)] - srt[Math.floor(0.95 * 34)]) * (0.95 * 34 - Math.floor(0.95 * 34));
  /* method selection worked out here: the approved method, SBA and TSB from the same 8 earlier origins; an alternative needs a
     mean absolute lead-time error at least 10% lower than the approved method's */
  const F0 = ctx.__fc(base(hc), last), err = { approved: [], sba: [], tsb: [] };
  for (let t = 34; t >= ({ mean: 3, ma3: 3, ma6: 6, wma3: 3, trend: 6, seasonal: 24 })[F0.best] && err.approved.length < 8; t--) { const a = hc[t] + hc[t + 1], f = ctx.__FM[F0.best](hc.slice(0, t), 2); err.approved.push(f[0] + f[1] - a); err.sba.push(S.sba(hc.slice(0, t)) * 2 - a); err.tsb.push(S.tsb(hc.slice(0, t)) * 2 - a); }
  const mae = k => err[k].reduce((x, y) => x + Math.abs(y), 0) / err[k].length; let pick = 'approved'; ['sba', 'tsb'].forEach(k => { if (mae(k) <= 0.9 * mae('approved') && mae(k) < mae(pick)) pick = k; });
  const rate = pick === 'sba' ? S.sba(hc) : pick === 'tsb' ? S.tsb(hc) : F0.f[0];
  ok(s.selection && s.selection.origins === 8 && s.selection.method === (pick === 'approved' ? F0.best : pick) && near(s.selection.mae.sba, mae('sba')) && near(s.selection.mae.tsb, mae('tsb')) && near(s.selection.mae.approved, mae('approved')), `method selection by lead-time error: ${pick} (approved ${mae('approved').toFixed(2)}, SBA ${mae('sba').toFixed(2)}, TSB ${mae('tsb').toFixed(2)})`);
  ok(p.segment === 'Occasional' && s.basis === 'occasional' && win.length === 35 && near(s.ltDemand, rate * 2) && near(s.rop, Math.max(rate * 2, q)), `occasional: rate from the selected method; ROP = 95th percentile of 35 two-month totals (${q})`);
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
console.log(`test-stage3c-shadow: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
