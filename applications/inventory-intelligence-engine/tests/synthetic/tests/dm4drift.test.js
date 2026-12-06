// GS2-5 correction (approved in principle 5 Dec 2026): DM4 drift direction.
// Family DM4 "Drifting intermittent", GS1 status Narrowed; its new part is the drift (average gap between demands changing by at
// least 30%). Every group below is inside the approved DM4 ranges AND inside the new part for every product it can produce
// (checked with the validator's worst-case rule). The GS1 catalogue, its thresholds and the 95% rule are unchanged.
//
// Strong drifts (0.125-0.20 <-> 0.70-0.76): each product is tested individually. A product passes when the least-squares slope of
// its 0/1 "month had demand" series over all 48 months has the sign of its settings. Its exact pass probability q_i under a
// correct generator is computed (not simulated) and must be at least 0.99 for the product to be tested individually.
// The strong group PASSES only if all three hold:
//   (a) at least 95% of products pass (the approved 95% rule, kept);
//   (b) the number of failures is at most c, where P(failures > c) <= 0.001 for a correct generator (exact Poisson-binomial);
//   (c) the standardised sum of (slope - exact expected slope) over the group lies within +/-4.
// Moderate (0.2-0.4) and weak (at the new-part boundary) drifts are NOT tested product by product: one product's history cannot
// show its direction reliably (exact q_i about 0.6-0.97). They are assessed in aggregate, with three outcomes:
//   FAIL: calibration |z| > 4, or the drift is significantly in the WRONG direction (direction z <= -4);
//   PASS: calibration within +/-4 and the direction confirmed (direction z >= 4);
//   INSUFFICIENT EVIDENCE: neither (counted as not passed, reported separately from a failure).
// Fixed seed; no reruns. SYNTH_SEED overrides the seed for the false-failure sweep only (tools/seed-sweep.js).
'use strict';
const H=require('./h'),St=require('./stats'),S=require('../lib/simulate'),{validate,newPartEverywhere}=require('../lib/validate');
const T=H.reporter('synthetic-dm4drift');let insufficient=0;const budget=[];
const SEED=process.env.SYNTH_SEED?+process.env.SYNTH_SEED:4004;
const grp=(name,count,pS,pE)=>({name,count,demand:{family:'DM4',params:{pStart:pS,pEnd:pE,sizeMean:[5,200],sizeCv:[0.32,1.22]}}});
const def={format:'scie-synthetic-definition',version:1,generator:'scie-synth-0.1.0',id:'TEST-dm4drift-001',purpose:'development',seed:SEED,archetype:'manufacturer',snapshot:'2026-10-31',historyMonths:36,oracle:true,
  productGroups:[grp('rise-strong',60,[0.125,0.20],[0.70,0.76]),grp('fall-strong',60,[0.70,0.76],[0.125,0.20]),
    grp('rise-moderate',100,[0.15,0.25],[0.45,0.55]),grp('fall-moderate',100,[0.45,0.55],[0.15,0.25]),
    grp('rise-weak',100,[0.40,0.42],[0.56,0.60]),grp('fall-weak',100,[0.56,0.60],[0.40,0.42])],
  supplierGroups:[{name:'sp1',count:1,family:'SP1',params:{statedDays:20,spread:0.03}}],notes:'DM4 drift test, in memory only'};
const v=validate(def);T.ok(v.ok,'test definition is inside the approved catalogue: '+v.errors.join('; '));
def.productGroups.forEach(g=>T.ok(newPartEverywhere('DM4',g.demand.params),g.name+': every product is in the DM4 new part (gap change >= 30%)'));
const W=S.world(def);
const items=W.prods.map(p=>{const ps=Array.from({length:S.MONTHS},(_,m)=>S.pOf(p.p,m)),ex=St.slopeSign(ps),dir=Math.sign(p.p.pEnd-p.p.pStart),y=p.dem.map(d=>d>0?1:0),b=St.slope(y);
  return {id:p.id,group:p.group,dir,q:dir>0?ex.pos:ex.neg,b,eb:ex.mean,vb:ex.var,pass:Math.sign(b)===dir}});
const by=g=>items.filter(i=>i.group.endsWith(g));
// ---- strong drifts, product by product ----
{const s=by('strong'),n=s.length,qmin=Math.min(...s.map(i=>i.q));
 T.ok(qmin>=0.99,'strong drifts: every product has exact pass probability >= 0.99 (lowest '+qmin.toFixed(4)+'), so it can be tested individually');
 const pass=s.filter(i=>i.pass).length,fails=n-pass,{c,tail}=St.failureBound(s.map(i=>1-i.q),0.001);budget.push(['DM4 strong (b) failure count',tail]);
 const expF=s.reduce((a,i)=>a+1-i.q,0),z=s.reduce((a,i)=>a+i.b-i.eb,0)/Math.sqrt(s.reduce((a,i)=>a+i.vb,0));budget.push(['DM4 strong (c) magnitude',St.ALPHA]);
 T.ok(pass/n>=0.95,'(a) strong drifts: '+pass+' of '+n+' products ('+(100*pass/n).toFixed(1)+'%) show the direction of their settings (rule: >= 95%)');
 T.ok(fails<=c,'(b) strong drifts: '+fails+' failures; a correct generator gives '+expF.toFixed(2)+' on average and more than '+c+' with probability '+tail.toExponential(2));
 T.ok(Math.abs(z)<=St.Z,'(c) strong drifts: size of the drift matches the settings, z = '+z.toFixed(2)+' (limit +/-4)');
 s.filter(i=>!i.pass).forEach(i=>console.log('  strong-drift failure '+i.id+' ('+i.group+'): slope '+i.b.toFixed(4)+', exact pass probability '+i.q.toFixed(4)));
 console.log('  strong: '+pass+'/'+n+' pass; failure allowance '+c+'; expected failures '+expF.toFixed(2)+'; magnitude z '+z.toFixed(2))}
// ---- moderate and weak drifts, in aggregate ----
for(const g of ['moderate','weak']){const s=by(g),sv=Math.sqrt(s.reduce((a,i)=>a+i.vb,0));
  const zc=s.reduce((a,i)=>a+i.b-i.eb,0)/sv,zd=s.reduce((a,i)=>a+i.dir*i.b,0)/sv,zd0=s.reduce((a,i)=>a+i.dir*i.eb,0)/sv;budget.push(['DM4 '+g+' calibration',St.ALPHA],['DM4 '+g+' direction',St.ALPHA/2]);
  const qs=s.map(i=>i.q),under=qs.filter(q=>q<0.99).length;
  const state=Math.abs(zc)>St.Z||zd<=-St.Z?'FAIL':zd>=St.Z?'PASS':'INSUFFICIENT';
  console.log('  '+g+': '+s.length+' products; per-product evidence insufficient for '+under+' (exact pass probability '+Math.min(...qs).toFixed(2)+'-'+Math.max(...qs).toFixed(2)+'), so judged in aggregate');
  console.log('  '+g+': calibration z '+zc.toFixed(2)+'; direction z '+zd.toFixed(2)+' (expected '+zd0.toFixed(1)+'); '+s.filter(i=>i.pass).length+'/'+s.length+' individual slopes in the set direction (information)');
  T.ok(zd0>=2*St.Z,g+' drifts: the aggregate test has the power to confirm the direction (expected direction z '+zd0.toFixed(1)+' >= 8)');
  if(state==='INSUFFICIENT'){insufficient++;console.log('INSUFFICIENT EVIDENCE synthetic-dm4drift: '+g+' drifts: direction not confirmed (z '+zd.toFixed(2)+') but not contradicted')}
  T.ok(state==='PASS',g+' drifts in aggregate: '+state+' (calibration z '+zc.toFixed(2)+', direction z '+zd.toFixed(2)+')')}
// ---- the original fidelity scenario's DM4 group (random drifts): information only ----
{const Wf=S.world(Object.assign({},require('../template/example-fidelity.json'),process.env.SYNTH_SEED?{seed:SEED}:{}));
 const f=Wf.prods.filter(p=>p.family==='DM4').map(p=>{const ps=Array.from({length:S.MONTHS},(_,m)=>S.pOf(p.p,m)),ex=St.slopeSign(ps),dir=Math.sign(p.p.pEnd-p.p.pStart);return {q:dir>0?ex.pos:ex.neg,ok:Math.sign(St.slope(p.dem.map(d=>d>0?1:0)))===dir}});
 const t=f.filter(i=>i.q>=0.99);console.log('  fidelity scenario DM4 (information): '+t.length+' of '+f.length+' products individually testable, '+t.filter(i=>i.ok).length+' of them in the set direction; the other '+(f.length-t.length)+': insufficient evidence per product')}
const tot=budget.reduce((a,b)=>a+b[1],0);console.log('  error budget used by this file: '+tot.toExponential(2));
if(process.env.SYNTH_BUDGET_OUT)require('fs').writeFileSync(process.env.SYNTH_BUDGET_OUT,JSON.stringify(budget));
console.log('  of the failures below: '+insufficient+' insufficient evidence');
T.done();
