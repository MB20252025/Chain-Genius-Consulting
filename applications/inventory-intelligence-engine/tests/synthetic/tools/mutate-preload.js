// Mutation testing (FID-1R): node -r tools/mutate-preload.js <fidelity test>, with SYNTH_MUTANT=<name>.
// Makes the simulated output deliberately WRONG for one family while the test still believes the original settings: the
// generator's exported world/run/workbook functions are wrapped in this process only; no generator file is changed.
'use strict';
const S=require('../lib/simulate'),Wr=require('../lib/write');
const name=process.env.SYNTH_MUTANT||'none';
const W0=S.world,R0=S.run,B0=Wr.workbook;
const prodsOf=(W,f)=>W.prods.filter(p=>p.family===f&&!p.corr&&!p.overlays.includes('DM10'));
// regenerate demand with changed parameters, then restore the parameters the test believes
function redo(W,ps,change){ps.forEach(pr=>{const keep=pr.p;pr.p=Object.assign({},keep);change(pr.p,pr);pr.dem=S.demandSeries(W.def.seed,pr,W.cal,W.corr).dem;pr.p=keep})}
const during=(W,list,set)=>{const saved=list.map(o=>Object.assign({},o));list.forEach(set);return ()=>list.forEach((o,i)=>{Object.keys(o).forEach(k=>delete o[k]);Object.assign(o,saved[i])})};
const sups=(W,f)=>W.sups.filter(s=>s.family===f);
const DATA={// changes made after the world is built (demand and production settings)
  'dm1-noise-high':W=>redo(W,prodsOf(W,'DM1'),p=>{p.cv*=1.5}),
  'dm1-noise-low':W=>redo(W,prodsOf(W,'DM1'),p=>{p.cv*=0.6}),
  'dm1-wrong-noise':W=>redo(W,prodsOf(W,'DM1').filter(p=>p.p.noise==='negbin'),p=>{p.noise='normal'}),
  'dm2-no-change':W=>redo(W,prodsOf(W,'DM2'),p=>{p.changeAt=48}),
  'dm2-direction-flipped':W=>redo(W,prodsOf(W,'DM2'),p=>{p.slope1=-p.slope1}),
  'dm2-kind-swapped':W=>redo(W,prodsOf(W,'DM2'),p=>{p.kind={reversal:'piecewise',piecewise:'reversal',damped:'piecewise'}[p.kind]}),
  'dm3-no-season':W=>redo(W,prodsOf(W,'DM3'),p=>{p.amplitude=0}),
  'dm3-wrong-shape':W=>redo(W,prodsOf(W,'DM3'),p=>{p.shape={single:'halfyear',halfyear:'single',double:'single'}[p.shape]}),
  'dm3-peak-shifted':W=>redo(W,prodsOf(W,'DM3'),p=>{p.peakMonth=(p.peakMonth+2)%12+1}),
  'dm4-drift-reversed':W=>redo(W,prodsOf(W,'DM4'),p=>{const a=p.pStart;p.pStart=p.pEnd;p.pEnd=a}),
  'dm4-no-drift':W=>redo(W,prodsOf(W,'DM4'),p=>{p.pEnd=p.pStart}),
  'dm4-size-variability':W=>redo(W,prodsOf(W,'DM4'),p=>{p.sizeCv*=2}),
  'dm11-no-correlation':W=>{const ps=W.prods.filter(p=>p.corr),keep={};Object.keys(W.corr).forEach(g=>{keep[g]=W.corr[g].rho;W.corr[g].rho=0});redo(W,ps,()=>{});Object.keys(keep).forEach(g=>W.corr[g].rho=keep[g])},
  'dm11-over-correlation':W=>{const ps=W.prods.filter(p=>p.corr),keep={};Object.keys(W.corr).forEach(g=>{keep[g]=W.corr[g].rho;W.corr[g].rho=0.8});redo(W,ps,()=>{});Object.keys(keep).forEach(g=>W.corr[g].rho=keep[g])},
  'pm5-lot-ignores-batch':W=>W.prods.forEach(p=>{p.lot=Math.max(1,Math.round(p.base))})};
const RUN={// changes in force only while the business is simulated (supplier behaviour, materials, ordering)
  'sp1-late':W=>during(W,sups(W,'SP1'),s=>{s.family='SP2';s.p=Object.assign({},s.p,{bias:0.3})}),
  'sp1-spread':W=>during(W,sups(W,'SP1'),s=>{s.p=Object.assign({},s.p,{spread:s.p.spread*3})}),
  'sp2-no-bias':W=>during(W,sups(W,'SP2'),s=>{s.p=Object.assign({},s.p,{bias:0})}),
  'sp3-no-tail':W=>during(W,sups(W,'SP3'),s=>{s.p=Object.assign({},s.p,{qLate:0})}),
  'sp3-double-tail':W=>during(W,sups(W,'SP3'),s=>{s.p=Object.assign({},s.p,{qLate:s.p.qLate*2})}),
  'sp4-no-drift':W=>during(W,sups(W,'SP4'),s=>{s.p=Object.assign({},s.p,{change:0})}),
  'sp4-reversed':W=>during(W,sups(W,'SP4'),s=>{s.p=Object.assign({},s.p,{change:-s.p.change})}),
  'sp6-full-delivery':W=>during(W,sups(W,'SP6'),s=>{s.p=Object.assign({},s.p,{fill:1})}),
  'sp6-no-split':W=>during(W,sups(W,'SP6'),s=>{s.p=Object.assign({},s.p,{splits:1})}),
  'sp8-honest-promise':W=>during(W,sups(W,'SP8'),s=>{s.p=Object.assign({},s.p,{promiseShort:0})}),
  'pm3-stated-scrap':W=>{const k=W.mats.map(m=>m.scrapTrue);W.mats.forEach(m=>m.scrapTrue=m.scrapStated);return ()=>W.mats.forEach((m,i)=>m.scrapTrue=k[i])},
  'pm4-no-release-ahead':W=>{const k=W.prods.map(p=>p.releaseAhead);W.prods.forEach(p=>p.releaseAhead=0);return ()=>W.prods.forEach((p,i)=>p.releaseAhead=k[i])},
  'in1-no-stagger':W=>{const k=W.mats.map(m=>m.staggered);W.mats.forEach(m=>m.staggered=0);return ()=>W.mats.forEach((m,i)=>m.staggered=k[i])},
  'in4-no-pack':W=>{const k=W.mats.map(m=>m.pack);W.mats.forEach(m=>m.pack=1);return ()=>W.mats.forEach((m,i)=>m.pack=k[i])}};
S.world=function(def){if(name==='pm1-fanout'&&def.options&&def.options.PM1){const d=JSON.parse(JSON.stringify(def));d.options.PM1.maxFanOut=20;const W=W0(d);W.def=def;return W}
  const W=W0(def);if(DATA[name])DATA[name](W);return W};
S.run=function(W,opts){const undo=RUN[name]?RUN[name](W):null;const R=R0(W,name==='pm8-unconstrained'?Object.assign({},opts,{unconstrainedAfterSnap:true}):opts);if(undo)undo();
  if(name==='dm10-sales-show-demand')W.prods.filter(p=>p.overlays.includes('DM10')).forEach(p=>R.L[p.id].slice(0,S.HIST).forEach(l=>{l.sales=l.dem}));return R};
Wr.workbook=function(W,R){if(name!=='sp5-no-truncation')return B0(W,R);const ss=sups(W,'SP5'),undo=during(W,ss,s=>{s.p=Object.assign({},s.p,{historyDeliveries:1000})});const wb=B0(W,R);undo();return wb};
module.exports={MUTANTS:['none'].concat(Object.keys(DATA),Object.keys(RUN),['pm1-fanout','pm8-unconstrained','dm10-sales-show-demand','sp5-no-truncation'])};
