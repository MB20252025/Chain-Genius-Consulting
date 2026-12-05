// Intelligence Network Stage 1 test helper: loads the engine and the findings layer the way the other node tests load the engine.
// Usage: const L=require('./load');  L.engine(<fixture path>) -> frozen CGEngine.runEngine output;  L.intel -> CGIntel.
'use strict';
const fs=require('fs'),path=require('path');global.XLSX=require('xlsx');
const APP=path.resolve(__dirname,'..','..');
const ENGINE=['calculations','forecasting','app','excel-import','validation/x1-integrity','engine/engine-api'];
const INTEL=['intelligence/findings','intelligence/finders/material-order','intelligence/finders/product-stock-risk','intelligence/registry'];
(0,eval)([...ENGINE,...INTEL].map(n=>fs.readFileSync(path.join(APP,'js',n+'.js'),'utf8')).join('\n;\n')+';globalThis.__CGE=CGEngine;globalThis.__CGI=CGIntel;globalThis.__CFG=()=>CFG;globalThis.__DPM=DPM;globalThis.__withR=(r,fn)=>{const s0=R;R=r;try{return fn()}finally{R=s0}};globalThis.__summary=()=>CGShared.summaryModel()');
const FIX=path.join(APP,'tests','fixtures');
const cache={};
function engine(rel){return cache[rel]||(cache[rel]=__CGE.runEngine({workbook:XLSX.readFile(path.join(FIX,rel),{cellDates:true})}))}
const NORTHSTAR='northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx';
const fixtures=()=>{const out=[];for(const d of ['northstar','suppliers','edge','structure'])for(const f of fs.readdirSync(path.join(FIX,d)).filter(f=>/\.xlsx$/.test(f)).sort())out.push(d+'/'+f);return out};
const settings=()=>({...__CFG()});
function runAll(rel){return __CGI.registry.run(engine(rel),settings(),__DPM)}
// a minimal test reporter: the summary line format the existing runner parses ("N passed, M failed")
function reporter(name){let p=0,f=0;const ok=(c,m)=>{if(c)p++;else{f++;console.log('FAIL '+name+': '+m)}};
  const eq=(a,b,m)=>ok(JSON.stringify(a)===JSON.stringify(b),m+' (expected '+JSON.stringify(b)+', got '+JSON.stringify(a)+')');
  const throws=(fn,pred,m)=>{try{fn();ok(false,m+' (did not throw)')}catch(e){ok(pred(e),m+' (threw: '+e.message+')')}};
  const done=()=>{console.log(name+' '+p+' passed, '+f+' failed');process.exitCode=f?1:0;return {p,f}};
  return {ok,eq,throws,done}}
module.exports={APP,engine,intel:__CGI,settings,dpm:__DPM,runAll,NORTHSTAR,fixtures,reporter};
