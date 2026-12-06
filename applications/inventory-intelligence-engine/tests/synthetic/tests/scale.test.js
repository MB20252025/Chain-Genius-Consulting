// GS2-5 criterion 9, scale: the C12-sized scenario (5,000 products x 36 months, about 10,000 materials, 50 suppliers) generates
// in at most 10 minutes and SCIE can analyse it (usable for the combined performance check VP). Temporary folder only; slow
// (about 5-6 minutes in total).
'use strict';
const fs=require('fs'),os=require('os'),path=require('path');
const H=require('./h'),T=H.reporter('synthetic-scale'),G=require('../generate');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gs2-scale-'));
try{let t=Date.now();const g=G.generate(fs.readFileSync(path.join(H.ROOT,'template','example-scale.json'),'utf8'));const gen=(Date.now()-t)/1000;G.writeOut(g,tmp);
  T.ok(gen<=600,'generation took '+gen.toFixed(0)+' s (limit 600 s): '+g.W.prods.length+' products, '+g.W.mats.length+' materials, '+g.W.sups.length+' suppliers, '+g.R.POs.length+' purchase orders, '+g.R.PRs.length+' production orders');
  T.eq([g.W.prods.length,g.W.sups.length],[5000,50],'5,000 products and 50 suppliers');T.ok(g.W.mats.length>=9000&&g.W.mats.length<=11000,'about 10,000 materials ('+g.W.mats.length+')');
  let bad=0;for(const a of Object.values(g.R.L))a.forEach(l=>{if(Math.abs(l.open+l.rec+l.prod-l.sales-l.cons-l.close)>1e-6)bad++});T.ok(bad===0,'stock balances for every item-month at scale');
  console.log('  sizes: workbook '+(g.xlsx.length/1e6).toFixed(1)+' MB, truth '+(g.truthText.length/1e6).toFixed(1)+' MB');
  const L=require('../../intelligence/load'),X=require('xlsx');t=Date.now();const wb=X.readFile(path.join(tmp,g.def.id+'.xlsx'),{cellDates:true});const rd=(Date.now()-t)/1000;t=Date.now();
  let e=null,err=null;try{e=__CGE.runEngine({workbook:wb})}catch(x){err=x}const an=(Date.now()-t)/1000;
  T.ok(err===null&&e.result.fg.length===5000&&e.result.rm.length===g.W.mats.length,'SCIE analyses the scale workbook (read '+rd.toFixed(0)+' s, analysis '+an.toFixed(0)+' s in Node)'+(err?': '+err.message:''));
  T.ok(e&&e.result.dq.filter(d=>d.sev==='High').length===0,'no High-severity data-quality issue at scale')}
finally{fs.rmSync(tmp,{recursive:true,force:true})}
T.done();
