// Boundary tests (Stage 1): the findings layer reads the engine result without changing it, makes no network calls, uses no
// simulated production orders, never adds different money measures together, is plain script, and is not loaded by the app.
'use strict';
const fs=require('fs'),path=require('path');
const L=require('./load'),U=require('./util'),I=L.intel,T=L.reporter('boundaries');
const SRC=['findings','finders/material-order','finders/product-stock-risk','registry'].map(n=>[n,fs.readFileSync(path.join(L.APP,'js','intelligence',n+'.js'),'utf8')]);
const code=s=>s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|[^:'"])\/\/.*$/gm,'$1');   // comments removed
// no writes to the engine result
for(const rel of [L.NORTHSTAR,'edge/scenario-combined.xlsx']){const out=L.engine(rel);
  T.ok(Object.isFrozen(out)&&Object.isFrozen(out.result)&&Object.isFrozen(out.mrp)&&Object.isFrozen(out.result.fg[0])&&Object.isFrozen(out.mrp[0].x),rel+': engine output is deep-frozen while the finders run');
  const before=U.stringify(out);let err=null;try{L.runAll(rel);L.runAll(rel)}catch(e){err=e}
  T.ok(err===null,rel+': finders and registry run on the frozen output (any write would throw in strict mode)'+(err?': '+err.message:''));
  T.eq(U.stringify(out)===before,true,rel+': engine output byte-identical after two runs')}
// the app's own result (CGEngine.current) is untouched too: run on an unfrozen copy and compare
{const c=U.clone(L.engine(L.NORTHSTAR)),before=U.stringify(c);I.registry.run(c,L.settings(),L.dpm);T.ok(U.stringify(c)===before,'unfrozen engine output (as CGEngine.current gives) is not modified')}
// no network, no storage, no async, plain script
for(const [n,s] of SRC){const c=code(s);
  T.ok(!/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|EventSource|importScripts)\b/.test(c),n+': no network calls');
  T.ok(!/\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/.test(c),n+': no browser storage');
  T.ok(!/\b(async|await|Promise|setTimeout|setInterval)\b/.test(c),n+': synchronous only');
  T.ok(!/(^|[^.\w])require\(|^\s*import\s|^\s*export\s/m.test(c),n+': plain script (no require/import/export)');
  T.ok(!/\b(CFG|WB)\s*(\[|\.\w+\s*=[^=]|=[^=])/.test(c)&&!/\bR\s*=[^=]/.test(c),n+': never assigns engine globals (R, CFG, WB)');
  T.ok(!/\bfeas\b|\bsim\b|SIM\d|prRows/.test(c),n+': does not read production-order feasibility or simulated orders');
  T.ok(!/\b(analyse|mrpCalc|feasCalc|fcAll|fcCredAll|runEngine)\s*\(/.test(c.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g,"''")),n+': runs no engine calculation itself')}
// money measures stay apart: stake is only monthly sales exposure; impact is a different measure; no totals anywhere
const ns=L.runAll(L.NORTHSTAR),all=[...ns.ranked,...ns.notAssessed];
T.ok(all.every(f=>f.stake.measure===I.STAKE_MEASURE),'every stake is monthly sales exposure');
T.ok(all.every(f=>f.impact===null||f.impact.measure!==I.STAKE_MEASURE),'impact is never the stake measure');
T.eq(Object.keys(ns).sort(),['counts','deduplicated','droppedIds','notAssessed','ranked','version'],'the run output has no money totals');
T.ok(Object.values(ns.counts).every(Number.isInteger)&&Object.values(ns.counts).reduce((a,b)=>a+b,0)===all.length,'counts are finding counts only');
{const t=I.registry.top(ns,3);T.ok(JSON.stringify(Object.keys(t))==='["perTier","tiers","notAssessed"]'&&t.tiers.every(x=>JSON.stringify(Object.keys(x))==='["tier","count","items","more"]'),'the overflow view has no money totals')}
T.ok(!/stake\.value\s*\+|\+\s*\w+\.stake\.value|valueAtCost\s*\+|exposed\s*\+|reduce\([^)]*stake/.test(code(SRC.map(x=>x[1]).join('\n'))),'no code adds stake or order values together');
// only material and product findings; no production-order finder registered
T.eq(I.finders.map(f=>f.code),['MAT-ORDER','PROD-STOCK'],'Stage 1 finders: MAT-ORDER and PROD-STOCK only (production-order finder removed)');
// not loaded by the app in Stage 1, and no existing engine file mentions it
{const html=fs.readFileSync(path.join(L.APP,'index.html'),'utf8');T.ok(!/intelligence\//.test(html),'index.html does not load the findings layer (no UI in Stage 1)');
 for(const f of ['calculations','forecasting','app','excel-import','engine/engine-api','views/contract','views/areas'])T.ok(!/CGIntel|intelligence\//.test(fs.readFileSync(path.join(L.APP,'js',f+'.js'),'utf8')),'js/'+f+'.js does not reference the findings layer')}
T.done();
