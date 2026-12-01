// Split out of tests/stage3c/inventory-eval.js (owner decision 29 Nov 2026, item 2, reduced variant): that file is restored byte-identical to Tag-8;
// this copy carries the Phase 2 additions (lead-time-uncertainty and supplier-minimum scenarios, stock-out days, excess, orders and purchases). Identical to the d7ed18a version apart from these two header lines and the usage name.
// Stage 3C Phase 2: replay evaluation of SHADOW inventory policies against the APPROVED ones (ROADMAP.md Phase 2 criteria).
// SYNTHETIC DATA ONLY: results are relative, never a prediction of real-world performance.
// Method: held-out library (seed 20261205, 480 x 36, variant full). Policies are set from months 1-24 only (the series' first 24
// values are put in a workbook and analysed by the application); months 25-36 are then replayed DAY BY DAY: each month's units
// are spread over its days at random (seeded; the same demand path for both methods), continuous review, lead time in days
// (CFG.fgLT; the library has no production orders), the same ordering rule for both methods (order up to reorder point + the
// recent average month), starting stock = that order-up-to level. Unserved demand is lost. Targets 90/95/98% for both methods
// (approved: CFG.z set to the target's z and re-analysed; shadow: CGEngine.shadow(target)).
// Availability = units served from stock / units demanded (fill rate). Stock £ = average on-hand x unit cost.
// Reported per segment (and all products): availability at 95%; stock £ at EQUAL availability (95%) read from each method's
// three-point curve by linear interpolation of the segment totals; ratio R = shadow / approved with a 95% bootstrap interval
// (products resampled within segment, 2,000 resamples, fixed seed); stockouts per product-year; the per-product bracket rate
// that the frozen per-product definition needs.
// Amendment A1 (stage3-design/stage3c/ROADMAP-AMENDMENT-A1.md): availability = share of demand served; segment level AND product
// level; targets 90/95/98/99/99.5 (the frozen 90/95/98-only ratio is still reported as ratioFrozenTargetsOnly, the historical
// baseline).
// Usage: node tests/stage3c/inventory-eval-scenarios.js [leadDays=30] [--quick]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const L = require('./demand-library.js'), W = require('./make-library-workbook.js'), APP = path.join(__dirname, '..', '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const LT = +(process.argv.slice(2).find(a => /^\d+$/.test(a)) || 30), QUICK = process.argv.includes('--quick'), TG = [0.90, 0.95, 0.98, 0.99, 0.995]; // 90/95/98 are the frozen targets; 99 and 99.5 extend the curve so that 95% availability can be bracketed (reported separately)
const lib = L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full').slice(0, QUICK ? 120 : 480);
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__set=(k,v)=>{CFG[k]=v};this.__E=CGEngine;this.__inv=CGShadow.invN;', ctx);
const wb = W.workbook(lib.map(s => Object.assign({}, s, { values: s.values.slice(0, 24) })), { title: 'training months 1-24' });
ctx.__set('fgLT', LT);
/* policies: approved (re-analysed per target) and shadow */
const pol = { approved: {}, shadow: {} }; let R;
TG.forEach(t => { ctx.__set('z', t === 0.95 ? 1.65 : ctx.__inv(t)); R = ctx.__go(wb); R.fg.forEach(x => { (pol.approved[x.id] || (pol.approved[x.id] = {}))[t] = isFinite(x.ropR) ? x.ropR : null; }); });
ctx.__set('z', 1.65); R = ctx.__go(wb); const prof = ctx.__E.profiles();
TG.forEach(t => { const S = ctx.__E.shadow(t); R.fg.forEach(x => { const p = S.items[x.id]; (pol.shadow[x.id] || (pol.shadow[x.id] = {}))[t] = p.rop !== undefined ? p.rop : pol.approved[x.id][t]; }); });
/* products where the shadow has no policy of its own keep the approved one (so they count equally on both sides) */
const info = {}; R.fg.forEach(x => { const h = x.hc.filter(v => v !== null); info[x.id] = { cost: x.cost, q: h.slice(-12).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(12, h.length)), seg: prof.products[x.id].segment }; });
/* day-by-day replay of months 25-36 */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const DIM = [30, 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31]; // Nov 2026 .. Oct 2027 (the replayed months follow the 24 training months)
function daily(s, k) { const r = rng(1000 + k), d = []; s.values.slice(24).forEach((u, m) => { const a = new Array(DIM[m]).fill(0); const n = Math.min(u, 400), unit = u / Math.max(1, n); for (let i = 0; i < n; i++) a[Math.floor(r() * DIM[m])] += unit; d.push(...a); }); return d; }
/* scenario options: --ltcv=0.2 random lead time per order (normal, coefficient of variation; at least 30% of the stated lead time);
   --moq=2 a supplier minimum order of that many months of average demand (both methods' orders are raised to it) */
const ARG = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? +a.split('=')[1] : 0; }, LTCV = ARG('ltcv'), MOQM = ARG('moq');
function sim(dem, rop, q, k) {
  if (rop === null) return null; const r = rng(77 + k), nz = () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, moq = MOQM * q;
  let stock = rop + q, served = 0, want = 0, sum = 0, outs = 0, wasOut = false, daysOut = 0, orders = 0, bought = 0, excess = 0; const pipe = [];
  for (let t = 0; t < dem.length; t++) {
    for (let i = pipe.length - 1; i >= 0; i--) if (pipe[i].at <= t) { stock += pipe[i].q; pipe.splice(i, 1); }
    const s = Math.min(stock, dem[t]); served += s; want += dem[t]; stock -= s; const out = s < dem[t] - 1e-9; if (out && !wasOut) outs++; if (out) daysOut++; wasOut = out;
    const ip = stock + pipe.reduce((a, b) => a + b.q, 0); if (ip <= rop) { const lt = LTCV ? Math.max(Math.round(LT * 0.3), Math.round(LT * (1 + LTCV * nz()))) : LT, qq = Math.max(rop + q - ip, moq); pipe.push({ at: t + lt, q: qq }); orders++; bought += qq; }
    sum += stock; let need = 0; for (let j = t + 1; j < Math.min(dem.length, t + 91); j++) need += dem[j]; excess += Math.max(0, stock - need); // hindsight excess: stock not needed in the next 90 days
  }
  return { served, want, avgStock: sum / dem.length, outs, daysOut, orders, bought, excess: excess / dem.length };
}
const res = {}; lib.forEach((s, k) => { const d = daily(s, k), I = info[s.id]; res[s.id] = { seg: I.seg, cost: I.cost }; ['approved', 'shadow'].forEach(m => { res[s.id][m] = TG.map(t => sim(d, pol[m][s.id][t], I.q, k)); }); });
/* aggregate curves, interpolation, bootstrap */
const ids = Object.keys(res).filter(id => res[id].approved.every(Boolean) && res[id].shadow.every(Boolean));
function curve(set, m) { return TG.map((t, i) => { let sv = 0, w = 0, st = 0; set.forEach(id => { const r = res[id][m][i]; sv += r.served; w += r.want; st += r.avgStock * res[id].cost; }); return { a: w ? sv / w : 1, s: st }; }); }
function at95(c) { const p = c.slice().sort((x, y) => x.a - y.a); for (let i = 0; i + 1 < p.length; i++) if (p[i].a <= 0.95 && p[i + 1].a >= 0.95) { const f = p[i + 1].a === p[i].a ? 0 : (0.95 - p[i].a) / (p[i + 1].a - p[i].a); return p[i].s + f * (p[i + 1].s - p[i].s); } return null; }
function ratio(set) { const a = at95(curve(set, 'approved')), b = at95(curve(set, 'shadow')); return a && b !== null ? b / a : null; }
const segs = {}; ids.forEach(id => (segs[res[id].seg] || (segs[res[id].seg] = [])).push(id));
const rb = rng(20261128), out = { leadDays: LT, leadTimeCV: LTCV, moqMonths: MOQM, products: ids.length, segments: {} };
function boot(groups) { const v = []; for (let b = 0; b < (QUICK ? 300 : 2000); b++) { const s = []; groups.forEach(g => { for (let i = 0; i < g.length; i++) s.push(g[Math.floor(rb() * g.length)]); }); const r = ratio(s); if (r !== null) v.push(r); } v.sort((x, y) => x - y); return v.length ? { lo: v[Math.floor(v.length * 0.025)], hi: v[Math.ceil(v.length * 0.975) - 1], n: v.length } : null; }
const report = (name, set, groups) => {
  const ca = curve(set, 'approved'), cs = curve(set, 'shadow'), r = ratio(set), ci = boot(groups), py = set.length * 1, oa = set.reduce((q, id) => q + res[id].approved[1].outs, 0), os = set.reduce((q, id) => q + res[id].shadow[1].outs, 0);
  const br = set.filter(id => { const c = res[id].shadow.map(x => x.want ? x.served / x.want : 1); return Math.min(...c) <= 0.95 && Math.max(...c) >= 0.95; }).length;
  /* product level (amendment A1): each product's own curve over the five targets; stock at 95% demand served where both methods
     bracket it; paired comparison */
  const pc = id => ['approved', 'shadow'].map(m => res[id][m].map(r => ({ a: r.want ? r.served / r.want : 1, s: r.avgStock * res[id].cost })));
  const pr = set.map(id => { const [ca1, cs1] = pc(id), a = at95(ca1), b = at95(cs1); return a !== null && b !== null && a > 0 ? b / a : null; }).filter(x => x !== null).sort((x, y) => x - y);
  const fr = set.map(id => { const r = res[id]; return [r.approved[1].want ? r.approved[1].served / r.approved[1].want : 1, r.shadow[1].want ? r.shadow[1].served / r.shadow[1].want : 1]; });
  const productLevel = { bracketedBoth: `${pr.length}/${set.length}`, medianStockRatio: pr.length ? +pr[pr.length >> 1].toFixed(4) : null, shareShadowLessStock: pr.length ? +(pr.filter(x => x <= 1).length / pr.length).toFixed(3) : null,
    at95Target: { medianServedApproved: +fr.map(x => x[0]).sort((a, b) => a - b)[fr.length >> 1].toFixed(4), medianServedShadow: +fr.map(x => x[1]).sort((a, b) => a - b)[fr.length >> 1].toFixed(4), shadowServedLess: fr.filter(x => x[1] < x[0] - 1e-9).length, shadowServedMore: fr.filter(x => x[1] > x[0] + 1e-9).length } };
  out.segments[name] = { productLevel, products: set.length, availabilityAt95: { approved: +ca[1].a.toFixed(4), shadow: +cs[1].a.toFixed(4) }, stockAt95Target: { approved: Math.round(ca[1].s), shadow: Math.round(cs[1].s) }, ratioFrozenTargetsOnly: (() => { const f = c => at95(c.slice(0, 3)); const a = f(ca), b = f(cs); return a && b !== null ? +(b / a).toFixed(4) : 'not bracketed'; })(),
    curve: { approved: ca.map(p => [+p.a.toFixed(4), Math.round(p.s)]), shadow: cs.map(p => [+p.a.toFixed(4), Math.round(p.s)]) },
    stockRatioAtEqualAvailability: r === null ? 'not bracketed' : +r.toFixed(4), ci95: ci && { lo: +ci.lo.toFixed(4), hi: +ci.hi.toFixed(4) },
    verdict: r === null || !ci ? 'not measurable (95% not bracketed)' : ci.hi < 1 ? 'superior (upper bound < 1.00)' : ci.hi <= 1.02 ? 'non-inferior (upper bound <= 1.02)' : r <= 1 ? 'inconclusive (upper bound > 1.02)' : 'worse',
    stockoutsPerProductYear: { approved: +(oa / py).toFixed(3), shadow: +(os / py).toFixed(3) },
    at95Target: ['approved', 'shadow'].reduce((o, m) => { const g = f => set.reduce((q, id) => q + f(res[id][m][1], res[id]), 0); o[m] = { stockoutDaysPerProductYear: +(g(r => r.daysOut) / py).toFixed(2), averageStockGBP: Math.round(g((r, x) => r.avgStock * x.cost)), hindsightExcessGBP: Math.round(g((r, x) => r.excess * x.cost)), ordersPerProductYear: +(g(r => r.orders) / py).toFixed(2), purchasedGBP: Math.round(g((r, x) => r.bought * x.cost)) }; return o; }, {}), perProductBracketed95: `${br}/${set.length}` };
};
Object.entries(segs).forEach(([k, v]) => report(k, v, [v]));
report('All products', ids, Object.values(segs));
if (process.env.DBG) { const o = ids.filter(id => res[id].seg === process.env.DBG).map(id => { const r = res[id].shadow[4]; return [id, +(r.served / r.want).toFixed(3), Math.round(r.want), +pol.shadow[id][0.995].toFixed(1), +info[id].q.toFixed(1)]; }).sort((a, b) => a[1] - b[1]).slice(0, 8); console.error(JSON.stringify(o)); }
console.log(JSON.stringify(out, null, 1));
