// GS2-5 criterion 3, pattern fidelity, REVISED (FID-1R, approved in principle 5 Dec 2026). The rules are in fidelity-lib.js.
// At least 95% of the individually tested items of each Wave 1 family must show the behaviour their family is meant to generate;
// items that one item cannot show are judged together; insufficient evidence is a separate outcome and never a pass; the
// calculated family-wide false-failure probability must be at most 1%.
// The original test is kept, unchanged, as tools/fidelity-original.test.js (comparison only).
// Fixed seeds 3003 (scenario A) and 3013 (scenario B); no reruns. SYNTH_SEED overrides both (A = seed, B = seed + 5,000,000) for
// the false-failure sweep only. SYNTH_FID_OUT writes the per-family results as JSON (sweep and mutation tools only).
'use strict';
const H=require('./h'),T=H.reporter('synthetic-fidelity'),S=require('../lib/simulate'),Wr=require('../lib/write'),{validate}=require('../lib/validate'),L=require('./fidelity-lib');
const seed=process.env.SYNTH_SEED?+process.env.SYNTH_SEED:null;
const defA=Object.assign({},require('../template/example-fidelity.json'),seed?{seed}:{}),defB=Object.assign({},require('../template/example-fidelity-suppliers.json'),seed?{seed:seed+5000000}:{});
[defA,defB].forEach(d=>{const v=validate(d);T.ok(v.ok,d.id+' is inside the approved catalogue'+(v.ok?'':': '+v.errors.join('; ')))});
const WA=S.world(defA),RA=S.run(WA),WB=S.world(defB),RB=S.run(WB),wbA=Wr.workbook(WA,RA);Wr.workbook(WB,RB);
const res=L.evaluate({W:WA,R:RA,def:defA},{W:WB,R:RB,def:defB},{wbA});
const rows=Object.values(res.fam).sort((a,b)=>a.label<b.label?-1:1);
console.log('  family       status    items tested design data-insuff pass fail  state        calculated false-failure bound');
rows.forEach(f=>{console.log('  '+f.label.padEnd(12)+f.status.padEnd(10)+String(f.n).padStart(5)+String(f.tested).padStart(7)+String(f.design).padStart(7)+String(f.insuffData+'+'+f.unverified).padStart(12)+String(f.pass).padStart(5)+String(f.fail).padStart(5)+'  '+f.state.padEnd(13)+f.bound.toExponential(2)+(f.alpha?'  (per-item allowance '+f.alpha+')':''));
  f.groups.forEach(g=>console.log('      group: '+g.name+': '+g.state+' - '+g.why));
  f.items.filter(i=>i.state==='FAIL').slice(0,4).forEach(i=>console.log('      failure '+i.id+': '+i.why));
  if(f.state==='INSUFFICIENT')console.log('INSUFFICIENT EVIDENCE synthetic-fidelity: '+f.label+': '+(f.insuffData+f.unverified)+' of '+f.n+' items unverified ('+f.insuffData+' without data, '+f.unverified+' too weak to see even together; limit 10%)');
  T.ok(f.state==='PASS',f.label+': '+f.state+' ('+f.pass+' of '+f.evaluable+' evaluable items pass'+(f.design?', '+f.design+' judged together':'')+(f.insuffData?', '+f.insuffData+' insufficient data':'')+(f.unverified?', '+f.unverified+' too weak to verify':'')+')')});
console.log('  family-wide false-failure probability for a correct generator, union bound over families: <= '+(100*res.total).toFixed(3)+'%');
T.ok(res.total<=0.01,'calculated family-wide false-failure bound is at most 1% ('+(100*res.total).toFixed(3)+'%)');
if(process.env.SYNTH_FID_OUT)require('fs').writeFileSync(process.env.SYNTH_FID_OUT,JSON.stringify({total:res.total,fam:rows.map(f=>({label:f.label,state:f.state,n:f.n,tested:f.tested,design:f.design,insuffData:f.insuffData,unverified:f.unverified,pass:f.pass,fail:f.fail,bound:f.bound,groups:f.groups.map(g=>({name:g.name,state:g.state}))}))}));
T.done();
