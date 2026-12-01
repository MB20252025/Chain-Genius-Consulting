// Stage 3C Phase 2 exit item "shadow figures reproducible by hand (20 sampled items)". SYNTHETIC/demo data only.
// Each figure is recomputed HERE from the documented rules, with this file's own arithmetic: its own normal loss function
// (numerical integration, not the engine's formula), its own percentile, bootstrap, SBA, lead-time blend and order rounding.
// The approved forecast and the approved method's formula (FM) are taken from the engine as INPUTS (they are approved and unchanged).
// Items: 6 regular products (Northstar, the approved method kept), 3 variable, 4 occasional, 2 new, 2 fading (held-out library; v4 branch), 3 raw
// materials (Northstar); since Fading Stage 1 (29 Nov 2026) also the same 2 fading products under Stage 1 and 1 Stage 1 product at or below its reorder point (23 rows). Writes a Markdown table with the working to stdout. Usage: node tests/stage3c/manual-20.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.join(__dirname, '..', '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const mk = () => { const c = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__E=CGEngine;this.__FM=FM;this.__FMIN=FMIN;this.__fc=()=>fcAll();', c); return c; };
const DPM = 365 / 12, Z = 1.65, B = 0.95;
/* own maths */
const phi = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
const lossNum = k => { let s = 0; const hi = k + 12, n = 4000, h = (hi - k) / n; for (let i = 0; i <= n; i++) { const x = k + i * h, w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2; s += w * (x - k) * phi(x); } return s * h / 3; }; // Simpson's rule
const kFill = (sig, Q) => { const T = (1 - B) * Q; if (!(sig > 0)) return 0; let lo = -4, hi = 8; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; sig * lossNum(m) > T ? (lo = m) : (hi = m); } return hi; };
const pct = (a, q) => { const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * q, f = Math.floor(i); return s[f] + (s[Math.ceil(i)] - s[f]) * (i - f); };
const escE = (w, s) => w.reduce((a, v) => a + (v > s ? v - s : 0), 0) / w.length;
const sEmp = (w, Q) => { const T = (1 - B) * Q; if (escE(w, 0) <= T) return 0; let lo = 0, hi = Math.max(...w); for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; escE(w, m) > T ? (lo = m) : (hi = m); } return hi; };
const frac = (f, L) => { let s = 0; for (let i = 0; i < Math.ceil(L) + 1; i++) s += (f[i] || 0) * Math.max(0, Math.min(1, L - i)); return s; };
function boot(v, K, id, n) { // the documented bootstrap: FNV-1a seed, mulberry32, months drawn with replacement, x + Z sqrt(x) jitter
  let h = 2166136261; for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); let a = h >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const z = () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const o = []; for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < K; j++) { const x = v[Math.floor(r() * v.length)]; s += x > 0 ? Math.max(1, Math.round(x + z() * Math.sqrt(x))) : 0; } o.push(s); } return o;
}
const order = (rop, mon, pos, moq) => { let q = isFinite(pos) && pos <= rop ? Math.max(0, Math.ceil(rop + mon - pos)) : 0; if (q > 0 && moq > q) q = moq; return q; };
const rows = [], near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
const add = (id, kind, steps, eng, man) => { const ok = Object.keys(man).every(k => near(eng[k], man[k])); rows.push({ id, kind, steps, eng, man, ok }); };
/* regular products: Northstar */
{
  const c = mk(), R = c.__go(XLSX.readFile(path.join(APP, 'tests/fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx'), { cellDates: true })), S = c.__E.shadow(), F = c.__fc();
  R.fg.filter(x => S.items[x.id].basis === 'forecast' && S.items[x.id].selection && S.items[x.id].selection.method === F[x.id].best && F[x.id].best !== 'seasonal' && x.hc.every(v => v !== null)).slice(0, 6).forEach(x => {
    const p = S.items[x.id], f = F[x.id], L = x.lt / DPM, K = Math.max(1, Math.round(L)), ltd = frac(f.f, L), e = [], T = x.hc.length;
    for (let t = T - K; t >= c.__FMIN[f.best] && e.length < 8; t--) { const g = c.__FM[f.best](x.hc.slice(0, t), K); let fs = 0, as = 0; for (let j = 0; j < K; j++) { fs += g[j]; as += x.hc[t + j]; } e.push((fs - as) * Math.sqrt(L / K)); }
    const sig = e.length >= 3 ? Math.sqrt(e.reduce((a, b) => a + b * b, 0) / e.length) : (f.rm || 0) * Math.sqrt(L), tot = Math.sqrt(sig * sig + ((ltd / x.lt) * (x.ltS || 0)) ** 2), k = kFill(tot, Math.max(f.f[0], 0)), ss = Math.max(Z * tot, k * tot), rop = ltd + ss;
    add(x.id, 'regular (' + p.segment + ', ' + f.best + ')', `L = ${x.lt.toFixed(2)} / 30.42 = ${L.toFixed(4)} months; K = ${K}; lead-time demand = ${ltd.toFixed(3)}; ${e.length} earlier errors, RMS ${sig.toFixed(3)}; fill-rate k ${k.toFixed(3)} vs 1.65 -> safety stock ${ss.toFixed(3)}`,
      { ltDemand: p.ltDemand, ss: p.ss, rop: p.rop, order: p.order }, { ltDemand: ltd, ss, rop, order: order(rop, f.f[0], x.pos, 0) });
  });
  /* raw materials: blended lead-time spread */
  const wb = XLSX.readFile(path.join(APP, 'tests/fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx'), { cellDates: true }), po = XLSX.utils.sheet_to_json(wb.Sheets['Purchase Orders'], { raw: true }), by = {};
  po.forEach(q => { if (q.Material_ID && q.Order_Date instanceof Date && q.Received_Date instanceof Date && q.Received_Date >= q.Order_Date) (by[q.Material_ID] || (by[q.Material_ID] = { s: q.Supplier_ID, v: [] })).v.push(Math.round((q.Received_Date - q.Order_Date) / 864e5)); });
  const pool = ids => { let a = 0, b = 0, n = 0; ids.forEach(m => { const v = by[m].v; if (v.length < 2) return; const mu = v.reduce((p, q) => p + q, 0) / v.length; v.forEach(d => { a += (d - mu) ** 2; if (mu > 0) b += ((d - mu) / mu) ** 2; }); n += v.length - 1; }); return { abs: n ? Math.sqrt(a / n) : 0, rel: n ? Math.sqrt(b / n) : 0, n }; };
  R.rm.filter(x => by[x.id] && S.rm[x.id].rop !== undefined).slice(0, 3).forEach(x => {
    const e = by[x.id], n = e.v.length, mu = e.v.reduce((p, q) => p + q, 0) / n, own = Math.sqrt(e.v.reduce((p, q) => p + (q - mu) ** 2, 0) / (n - 1)), w = (n - 1) / (n - 1 + 4);
    const sp = pool(Object.keys(by).filter(m => by[m].s === e.s)), ps = sp.n >= 8 ? sp : pool(Object.keys(by)), sd = w * own + (1 - w) * Math.sqrt(ps.abs * ps.rel * mu);
    const L = x.lt / DPM, u = x.hc.filter(v => v !== null).slice(-24), sdU = Math.sqrt(u.reduce((a, b) => a + (b - x.m) ** 2, 0) / (u.length - 1)), tot = Math.sqrt(sdU * sdU * L + ((x.m / DPM) * sd) ** 2), Q = Math.max(x.m, +x.moq || 0), ss = Math.max(Z * tot, kFill(tot, Q) * tot), p = S.rm[x.id];
    add(x.id, 'raw material', `${n} orders, own spread ${own.toFixed(3)} days, weight ${w.toFixed(3)}, pooled ${Math.sqrt(ps.abs * ps.rel * mu).toFixed(3)} (${sp.n >= 8 ? 'supplier' : 'portfolio'}) -> spread ${sd.toFixed(3)}; usage ${x.m.toFixed(2)}/month, usage SD ${sdU.toFixed(3)}, L ${L.toFixed(4)}`,
      { ltSpread: p.ltSpread, ss: p.ss, rop: p.rop, order: p.order }, { ltSpread: sd, ss, rop: x.m * L + ss, order: order(x.m * L + ss, x.m, x.pos, +x.moq || 0) });
  });
}
/* library: variable, occasional, new, fading */
{
  const c = mk(), R = c.__go(XLSX.readFile(path.join(APP, 'tests/fixtures/stage3c/stage3c-library-480x36.xlsx'), { cellDates: true })), S = c.__E.shadow(), F = c.__fc(), it = S.items, pick = (seg, n, f) => R.fg.filter(x => it[x.id].segment === seg && (!f || f(x, it[x.id]))).slice(0, n);
  pick('Variable', 3, (x, p) => p.basis === 'forecast' && p.selection && p.selection.method === F[x.id].best && F[x.id].best !== 'seasonal' && x.hc.every(v => v !== null)).forEach(x => {
    const p = it[x.id], f = F[x.id], L = x.lt / DPM, K = Math.max(1, Math.round(L)), ltd = frac(f.f, L), e = [], T = x.hc.length;
    for (let t = T - K; t >= c.__FMIN[f.best] && e.length < 8; t--) { const g = c.__FM[f.best](x.hc.slice(0, t), K); let fs = 0, as = 0; for (let j = 0; j < K; j++) { fs += g[j]; as += x.hc[t + j]; } e.push((fs - as) * Math.sqrt(L / K)); }
    const sig = Math.sqrt(e.reduce((a, b) => a + b * b, 0) / e.length); let ss = Math.max(Z * sig, kFill(sig, f.f[0]) * sig);
    const v = x.hc.filter(q => q !== null).slice(-24), win = []; for (let i = 0; i + K <= v.length; i++) { let s = 0; for (let j = 0; j < K; j++) s += v[i + j]; win.push(s * L / K); }
    const q = Math.max(sEmp(win, f.f[0]), pct(win, B)); if (q - ltd > ss) ss = q - ltd;
    add(x.id, 'variable (' + f.best + ')', `L ${L.toFixed(4)}, K ${K}; lead-time demand ${ltd.toFixed(3)}; RMS error ${sig.toFixed(3)}; empirical floor ${q.toFixed(3)} from ${win.length} windows -> safety stock ${ss.toFixed(3)}`, { ltDemand: p.ltDemand, ss: p.ss, rop: p.rop }, { ltDemand: ltd, ss, rop: ltd + ss });
  });
  pick('Occasional', 4, (x, p) => p.basis === 'occasional' && p.selection && p.selection.method === F[x.id].best).forEach(x => {
    const p = it[x.id], f = F[x.id], L = x.lt / DPM, K = Math.max(1, Math.round(L)), P = c.__E.profiles().products[x.id], v = x.hc.slice(P.first).filter(q => q !== null), mean = frac(f.f, L), rate = f.f[0];
    const bs = boot(v.slice(-24), K, x.id, 1000).map(t => t * L / K), q = Math.max(mean, sEmp(bs, Math.max(rate, 0)), pct(bs, B)), ss = Math.max(0, q - mean);
    add(x.id, 'occasional (' + f.best + ')', `L ${L.toFixed(4)}; mean lead-time demand ${mean.toFixed(3)}; 1,000 bootstrap totals from the last ${Math.min(24, v.length)} months; 95th percentile ${pct(bs, B).toFixed(3)}; shortage rule ${sEmp(bs, rate).toFixed(3)} -> reorder point ${q.toFixed(3)}`, { ltDemand: p.ltDemand, ss: p.ss, rop: p.rop }, { ltDemand: mean, ss, rop: mean + ss });
  });
  pick('New', 2).forEach(x => { const p = it[x.id], L = x.lt / DPM, v = x.hc.filter(q => q !== null && q > 0), m = v.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, v.length);
    add(x.id, 'new', `last ${Math.min(3, v.length)} months with sales average ${m.toFixed(3)}; x L ${L.toFixed(4)}; no safety stock`, { ltDemand: p.ltDemand, ss: p.ss, rop: p.rop }, { ltDemand: m * L, ss: 0, rop: m * L }); });
  /* Fading Stage 1 (owner instruction 29 Nov 2026, "Continue ... Fading Stage 1 test integration", C2): the two original fading items
     are kept with their original expected results, now read from the stage3c-p2-v4 branch ({fadingStage1: false}); the same two
     products are then worked by hand under Stage 1: the Occasional rule (24-month bootstrap, as for the occasional items above),
     then SS = max(occasional SS, ssR, ropR - lead-time demand), ROP = lead-time demand + SS, and the normal order suggestion. */
  const S4 = c.__E.shadow(0.95, { fadingStage1: false }), it4 = S4.items, fad = pick('Fading', 2);
  fad.forEach(x => { const p = it4[x.id], L = x.lt / DPM, r = F[x.id].ok ? F[x.id].f[0] : 0;
    add(x.id, 'fading (v4 branch, fadingStage1: false)', `approved forecast ${r.toFixed(3)}/month x L ${L.toFixed(4)}; no safety stock, no order`, { ltDemand: p.ltDemand, ss: p.ss, order: p.order }, { ltDemand: r * L, ss: 0, order: 0 }); });
  const stage1 = (x, kind) => { const p = it[x.id], f = F[x.id], L = x.lt / DPM, K = Math.max(1, Math.round(L)), P = c.__E.profiles().products[x.id], v = x.hc.slice(P.first).filter(q => q !== null), mean = frac(f.f, L), rate = f.f[0];
    const bs = boot(v.slice(-24), K, x.id, 1000).map(t => t * L / K), q = Math.max(mean, sEmp(bs, Math.max(rate, 0)), pct(bs, B)), occSs = Math.max(0, q - mean);
    const ss = Math.max(occSs, x.ssR, x.ropR - mean), rop = mean + ss, ord = order(rop, rate, x.pos, +x.moq || 0);
    add(x.id, kind, `occasional rule: mean lead-time demand ${mean.toFixed(3)}, bootstrap reorder point ${q.toFixed(3)}, occasional safety stock ${occSs.toFixed(3)}; approved ROP ${x.ropR.toFixed(3)}, approved SS ${x.ssR.toFixed(3)} -> SS = max(${occSs.toFixed(3)}, ${x.ssR.toFixed(3)}, ${(x.ropR - mean).toFixed(3)}) = ${ss.toFixed(3)}; position ${x.pos} ${x.pos <= rop ? '<=' : '>'} ROP ${rop.toFixed(3)} -> order ${ord}${ord > 0 ? ` = ceil(ROP + ${rate.toFixed(3)}/month - position)` : ''}`,
      { ltDemand: p.ltDemand, ss: p.ss, rop: p.rop, order: p.order }, { ltDemand: mean, ss, rop, order: ord }); };
  fad.forEach(x => stage1(x, 'fading, Stage 1 (default)'));
  /* added 29 Nov 2026 (third integration round): a suspected product whose stock position is at or below its Stage 1 reorder point, so
     the normal reorder suggestion is worked by hand as well (the first such Fading product after the two above, in workbook order) */
  pick('Fading', 1, (x, p) => !fad.includes(x) && x.pos <= p.rop).forEach(x => stage1(x, 'fading, Stage 1 (default), at or below ROP: reorder'));
}
const n = rows.filter(r => r.ok).length;
console.log(`# 23 shadow figures reproduced by hand (the 20 original items, the 2 fading items on the v4 branch, plus the same 2 products under Fading Stage 1, plus 1 Stage 1 product at or below its reorder point) (generated ${new Date().toISOString().slice(0, 10)})\n\nSynthetic and demonstration data only. Each row: the documented rule worked through with this script's own arithmetic, compared with CGEngine.shadow() (tolerance 1e-6 relative).\n\n**Result: ${n} of ${rows.length} items reproduced exactly.**\n\n| # | Item | Kind | Working | Engine | By hand | Match |\n|---|---|---|---|---|---|---|`);
const fmt = o => Object.entries(o).map(([k, v]) => `${k} ${typeof v === 'number' ? +v.toFixed(4) : v}`).join(', ');
rows.forEach((r, i) => console.log(`| ${i + 1} | ${r.id} | ${r.kind} | ${r.steps} | ${fmt(r.eng)} | ${fmt(r.man)} | ${r.ok ? 'yes' : '**NO**'} |`));
process.exitCode = n === rows.length && rows.length === 23 ? 0 : 1;
