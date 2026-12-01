// Fading Stage 1: the implementation (working-tree js/) against the pre-implementation engine (deff1c5 js, in a throwaway copy).
// SYNTHETIC. Proves, product by product, that only suspected Fading shadow policies changed:
//   (1) customer-facing analysis rows R.fg and R.rm (analyse()), identical;
//   (2) demand profiles (CGEngine.profiles()) identical, so detection and exits are unchanged;
//   (3) approved forecasts (fcAll()) identical;
//   (4) every shadow policy of a product that is NOT suspected Fading identical except the version string 'ver';
//   (5) CGEngine.runEngine (the customer-facing engine result) identical apart from fields that name the shadow version.
// Series: all 6 library variants (full, cut24, cut18, cut12, miss10, missEnd: 2,880 series) of the three seeds, plus the v3 groups
// (longFade, gapReturn, repeat4, repeat2); cuts at 24, 30 and every series' full length. Lead time 30 days.
// Usage: node check-impl-vs-v4.js <pre-implementation app folder> > ../../fading-stage1/impl-vs-v4-identity.json  (exit 1 on a difference)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx'), C = require('./common-v3.js');
const OLD = path.resolve(process.argv[2] || '/tmp/app-v4/inventory-intelligence-engine'), NEW = C.APP;
const L = require(path.join(NEW, 'tests/stage3c/demand-library.js')), W = require(path.join(NEW, 'tests/stage3c/make-library-workbook.js'));
function eng(app) { const js = n => fs.readFileSync(path.join(app, 'js', n), 'utf8');
  const ctx = vm.createContext({ XLSX, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  vm.runInContext(['calculations.js', 'forecasting.js', 'app.js', 'excel-import.js', 'engine/engine-api.js'].map(js).join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__set=(k,v)=>{CFG[k]=v};this.__E=CGEngine;this.__S=CGShadow;this.__fc=()=>fcAll();', ctx);
  ctx.__set('fgLT', 30); return ctx; }
const A = eng(OLD), B = eng(NEW), res = { old: OLD, new: NEW, oldVER: A.__S.VER, newVER: B.__S.VER, runs: [] }; let bad = 0;
const strip = p => { const q = Object.assign({}, p); delete q.ver; return JSON.stringify(q); };
const diffKeys = (a, b, pre, out) => { if (out.length > 20) return out; if (JSON.stringify(a) === JSON.stringify(b)) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffKeys(a[k], b[k], pre + '.' + k, out); return out; } out.push(pre); return out; };
for (const seed of C.SEEDS) {
  const lib = L.build(seed).series.filter(s => s.set === 'library'), G = C.groups(seed), RG = C.repeatGroups(seed);
  const sets = { library_all_variants: lib, longFade_gapReturn: G.longFade.concat(G.gapReturn), repeat: RG.repeat4.concat(RG.repeat2) };
  for (const [name, list] of Object.entries(sets)) for (const cut of [24, 30, 'full']) {
    const mk = () => W.workbook(list.map(s => Object.assign({}, s, { values: cut === 'full' ? s.values : s.values.slice(0, Math.min(cut, s.values.length)) })), { title: 'identity check' });
    const ra = A.__go(mk()), rb = B.__go(mk()), r = { seed, set: name, cut, products: rb.fg.length };
    r.analyseIdentical = JSON.stringify({ fg: ra.fg, rm: ra.rm }) === JSON.stringify({ fg: rb.fg, rm: rb.rm });
    const pa = A.__E.profiles(), pb = B.__E.profiles(); r.profilesIdentical = JSON.stringify(pa) === JSON.stringify(pb);
    const fa = A.__fc(), fb = B.__fc(); r.forecastsIdentical = JSON.stringify(fa) === JSON.stringify(fb);
    const last = rb.months[rb.months.length - 1]; let same = 0, diff = 0, fad = 0, fadChanged = 0;
    rb.fg.forEach((x, i) => { const P = pb.products[x.id], a = A.__S.policy(ra.fg[i], fa[x.id], pa.products[x.id], last), b = B.__S.policy(x, fb[x.id], P, last);
      if (P && P.segment === 'Fading') { fad++; if (strip(a) !== strip(b)) fadChanged++; } else if (strip(a) === strip(b)) same++; else diff++; });
    r.unaffectedPolicies = same; r.unaffectedPoliciesDiffering = diff; r.suspectedFading = fad; r.suspectedFadingChanged = fadChanged;
    if (cut === 'full' && name !== 'repeat') { const ea = A.__E.runEngine({ workbook: mk() }), eb = B.__E.runEngine({ workbook: mk() }); r.runEngineDifferingPaths = diffKeys(ea, eb, 'runEngine', []); }
    if (!r.analyseIdentical || !r.profilesIdentical || !r.forecastsIdentical || diff || (r.runEngineDifferingPaths && r.runEngineDifferingPaths.length)) bad++;
    res.runs.push(r); } }
res.pass = bad === 0; console.log(JSON.stringify(res, null, 1)); process.exit(bad ? 1 : 0);
