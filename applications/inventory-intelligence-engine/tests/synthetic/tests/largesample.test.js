// GS2-5 correction (approved in principle 5 Dec 2026): large-sample checks that the generator produces each Wave 1 family as
// defined, measured against values a correct generator gives EXACTLY (computed, not simulated).
//
// Owner conditions this file implements:
//  - every check names its GS1 family, the family's approved status (New / Narrowed / Variant, read from lib/catalogue.js, not
//    restated here) and which part of the family it covers;
//  - ROLE: a check is an ACCEPTANCE check only for a New family or the genuinely new part of a Narrowed family. Checks on Variant
//    families and on the existing part of Narrowed families are DIAGNOSTIC: they are run and reported, and a flagged result is
//    investigated as a possible generator defect, but they never decide acceptance, so they add no acceptance requirement;
//  - three outcomes: PASS; FAIL (beyond 4 standard errors: a genuine departure); INSUFFICIENT EVIDENCE (within 4 SE but the check
//    was not precise enough to see an error of the size it is meant to detect). INSUFFICIENT is not a pass;
//  - one shared error budget: each statistical acceptance check is two-sided at 4 SE (alpha 6.33e-5); the total over this file
//    and the DM4 drift file is reported and must stay at or below 1%. Exact invariant checks have no false-failure chance.
// Fixed seed 5005; no reruns. SYNTH_SEED overrides it for the false-failure sweep only (tools/seed-sweep.js).
'use strict';
const H=require('./h'),St=require('./stats'),C=require('../lib/catalogue'),S=require('../lib/simulate'),{stream}=require('../lib/rng'),{validate,newPartEverywhere}=require('../lib/validate');
const T=H.reporter('synthetic-largesample'),SEED=process.env.SYNTH_SEED?+process.env.SYNTH_SEED:5005;
const STATUS=code=>(C.DEMAND[code]||C.OVERLAY[code]||C.SUPPLIER[code]||C.OPTIONS[code]).status;
const rows=[],zs=[];
// part: 'new' (the genuinely new part of a Narrowed family), 'existing' (a Narrowed family's existing part), or 'whole'
function role(code,part){const st=STATUS(code);if(st==='New')return 'acceptance';if(st==='Narrowed'&&part==='new')return 'acceptance';return 'diagnostic'}
function stat(code,part,what,r,extra){const ro=role(code,part);rows.push({code,status:STATUS(code),part,what,role:ro,kind:'statistical',state:r.state,z:r.z,alpha:ro==='acceptance'?St.ALPHA:0});zs.push({check:code+' '+what,z:r.z});
  const line=code+' ('+STATUS(code)+', '+part+') '+what+': '+r.state+', z '+r.z.toFixed(2)+(extra?'; '+extra:'');
  if(ro==='acceptance'){if(r.state==='INSUFFICIENT')console.log('INSUFFICIENT EVIDENCE synthetic-largesample: '+line);T.ok(r.state==='PASS',line)}
  else console.log('  diagnostic '+line)}
function exact(code,part,what,ok,detail){const ro=role(code,part);rows.push({code,status:STATUS(code),part,what,role:ro,kind:'exact',state:ok?'PASS':'FAIL',alpha:0});
  const line=code+' ('+STATUS(code)+', '+part+') '+what+': '+(ok?'holds':'BROKEN')+(detail?' ('+detail+')':'');if(ro==='acceptance')T.ok(ok,line);else console.log('  diagnostic '+line)}
function chi(code,part,what,stat2,k,prec){const p=St.chi2P(stat2,k),state=p<St.ALPHA?'FAIL':prec?'PASS':'INSUFFICIENT';const ro=role(code,part);
  rows.push({code,status:STATUS(code),part,what,role:ro,kind:'statistical',state,alpha:ro==='acceptance'?St.ALPHA:0});
  const line=code+' ('+STATUS(code)+', '+part+') '+what+': '+state+', chi-square '+stat2.toFixed(1)+' on '+k+' d.f., p '+p.toExponential(2);
  if(ro==='acceptance'){if(state==='INSUFFICIENT')console.log('INSUFFICIENT EVIDENCE synthetic-largesample: '+line);T.ok(state==='PASS',line)}else console.log('  diagnostic '+line)}
const base=(id,groups,sups,opts)=>({format:'scie-synthetic-definition',version:1,generator:C.VERSION,id,purpose:'development',seed:SEED,archetype:'manufacturer',snapshot:'2026-10-31',historyMonths:36,oracle:true,
  productGroups:groups,supplierGroups:sups||[{name:'sp1',count:1,family:'SP1',params:{statedDays:20,spread:0.03}}],options:opts,notes:'large-sample test, in memory only'});
const legal=d=>{const v=validate(d);T.ok(v.ok,d.id+' is inside the approved catalogue'+(v.ok?'':': '+v.errors.slice(0,3).join('; ')));return d};
const N=20000;

// ===== DM1 noise (Narrowed: new part = negative-binomial noise, CV 0.3-0.8) ===============================================
function noiseCheck(noise,mu,cv,part){const NN=50000,Tr=stream(SEED,'ls-dm1-'+noise+'-'+mu+'-'+cv),pr={family:'DM1',p:{cv,noise}},a=[];for(let i=0;i<NN;i++)a.push(S.realise(Tr,pr,0,mu,null));
  const m=St.moments(a),ex=noise==='negbin'?{mean:mu,var:mu*mu*cv*cv}:noise==='lognormal'?St.roundedLognormal(mu,cv,0):St.roundedMoments(St.normalCdf(mu,mu*cv),0,mu-12*mu*cv,mu+12*mu*cv);
  stat('DM1',part,noise+' noise, level '+mu+', CV '+cv+': mean',St.judge(m.mean,ex.mean,Math.sqrt(m.var/NN),0.02*mu));
  stat('DM1',part,noise+' noise, level '+mu+', CV '+cv+': variance',St.judge(m.var,ex.var,Math.sqrt((m.m4-m.var*m.var)/NN),0.10*ex.var))}
if(newPartEverywhere('DM1',{noise:'negbin',cv:[0.3,0.8]}))[[20,0.3],[200,0.55],[2000,0.8]].forEach(([mu,cv])=>noiseCheck('negbin',mu,cv,'new'));
[[100,0.2],[50,0.8]].forEach(([mu,cv])=>{noiseCheck('normal',mu,cv,'existing');noiseCheck('lognormal',mu,cv,'existing')});

// ===== DM2 trend that changes (New) ======================================================================================
{const d=legal(base('TEST-ls-dm2',[{name:'dm2',count:1000,demand:{family:'DM2',params:{level:[20,2000],slope1:[0.01,0.05],dir1:['up','down'],kind:['reversal','damped','piecewise'],slope2:[0.01,0.05],changeAt:[12,30],phi:[0.8,0.95],cv:[0.05,0.25]}}},
  {name:'dm2n',count:1000,demand:{family:'DM2',params:{level:[500,2000],slope1:[0.01,0.05],dir1:['up','down'],kind:['reversal','damped','piecewise'],slope2:[0.01,0.05],changeAt:[12,30],phi:[0.8,0.95],cv:[0.05,0.25]}}}]));
 const W=S.world(d);
 // closed forms written from the catalogue definition (powers, not the generator's month-by-month loop)
 const closed=(p,m)=>{const k=p.changeAt,s1=p.slope1,sg=Math.sign(s1);if(m<=k)return p.level*Math.pow(1+s1,m);const v=p.level*Math.pow(1+s1,k),j=m-k;
   if(p.kind==='piecewise')return v*Math.pow(1+sg*p.slope2,j);if(p.kind==='reversal')return v*Math.pow(1-sg*p.slope2,j);let f=1;for(let i=1;i<=j;i++)f*=1+s1*Math.pow(p.phi,i);return v*f};
 let worst=0;W.prods.forEach(p=>p.mu.forEach((v,m)=>{worst=Math.max(worst,Math.abs(v/closed(p.p,m)-1))}));
 exact('DM2','whole','expected path equals the closed form for reversal, damped and piecewise trends (2,000 products x 48 months)',worst<1e-9,'largest relative difference '+worst.toExponential(1));
 const kinds=new Set(W.prods.map(p=>p.p.kind));exact('DM2','whole','all three kinds of change generated',kinds.size===3,[...kinds].join(', '));
 const u=[],vexp=[];W.prods.filter(p=>p.group==='dm2n').forEach(p=>p.dem.forEach((x,m)=>{const sd=p.mu[m]*p.p.cv;u.push((x-p.mu[m])/sd);vexp.push(1+1/(12*sd*sd))}));
 const m=St.moments(u);stat('DM2','whole','noise around the trend: mean of standardised residuals (48,000 months)',St.judge(m.mean,0,Math.sqrt(m.var/u.length),0.05));
 stat('DM2','whole','noise around the trend: variance of standardised residuals',St.judge(m.var,St.mean(vexp),Math.sqrt((m.m4-m.var*m.var)/u.length),0.10))}

// ===== DM3 complex seasonality (Narrowed: new part = double peak, 6-month cycle, drifting peak, changing amplitude) =========
{const g=(name,count,shape,o)=>({name,count,demand:{family:'DM3',params:Object.assign({level:[100,1000],amplitude:0.4,shape,peakMonth:3,peakDrift:0,ampChange:0,trend:0,cv:0.1},o||{})}});
 const d=legal(base('TEST-ls-dm3',[g('single',1000,'single'),g('double',1000,'double'),g('halfyear',1000,'halfyear'),
   g('drift',500,'single',{amplitude:[0.2,0.5],peakMonth:[1,12],peakDrift:[0.25,1],cv:0.05}),g('driftdown',500,'single',{amplitude:[0.2,0.5],peakMonth:[1,12],peakDrift:[-1,-0.25],cv:0.05}),
   g('amp',500,'single',{amplitude:[0.2,0.5],peakMonth:[1,12],ampChange:[0.05,0.2],cv:0.05})]));
 ['double','halfyear','drift','driftdown','amp'].forEach(n=>T.ok(newPartEverywhere('DM3',d.productGroups.find(x=>x.name===n).demand.params),'DM3 group '+n+' is entirely in the new part'));
 const W=S.world(d),A=0.4,sh={single:x=>Math.cos(2*Math.PI*x/12),halfyear:x=>Math.cos(2*Math.PI*x/6),double:x=>0.5*Math.cos(2*Math.PI*x/12)+0.5*Math.cos(2*Math.PI*x/6)};
 // seasonal profile by calendar month, measured on realised demand, against the exact profile
 for(const shape of ['single','double','halfyear']){const ps=W.prods.filter(p=>p.group===shape),by=Array.from({length:12},()=>[]);
   ps.forEach(p=>p.dem.forEach((x,m)=>by[W.cal.calMonth(m)].push(x/p.p.level)));
   let c2=0,prec=true;by.forEach((a,c)=>{const mm=St.moments(a),se=Math.sqrt(mm.var/a.length),want=1+A*sh[shape](c-2);c2+=((mm.mean-want)/se)**2;if(St.Z*se>0.01)prec=false;zs.push({check:'DM3 '+shape+' month '+(c+1),z:(mm.mean-want)/se})});
   chi('DM3',shape==='single'?'existing':'new',shape+' seasonal profile by calendar month (1,000 products x 48 months; exact profile 1 + 0.4 x shape)',c2,12,prec)}
 // the peak is where the catalogue puts it: with no drift, the highest expected month is the peak month (single), or the peak
 // month and six months later (6-month cycle)
 for(const shape of ['single','halfyear']){let bad=0,n=0;W.prods.filter(p=>p.group===shape).forEach(p=>{for(let y=0;y<4;y++){const v=p.mu.slice(12*y,12*y+12),c=v.map((_,i)=>W.cal.calMonth(12*y+i)),top=Math.max(...v);
   const at=c.filter((_,i)=>Math.abs(v[i]-top)<1e-9*top).sort((a,b)=>a-b),want=shape==='single'?[p.p.peakMonth-1]:[p.p.peakMonth-1,(p.p.peakMonth+5)%12].sort((a,b)=>a-b);n++;if(JSON.stringify(at)!==JSON.stringify(want))bad++}});
  exact('DM3',shape==='single'?'existing':'new','peak location, '+shape+': highest expected month is the set peak month'+(shape==='single'?'':' and six months later')+' ('+n+' product-years)',bad===0,bad+' wrong')}
 // drifting peak: each year the whole seasonal pattern equals last year's with the peak moved by exactly the set drift
 {let worst=0;W.prods.filter(p=>p.group.startsWith('drift')).forEach(p=>{const q=Object.assign({},p,{p:Object.assign({},p.p,{peakMonth:p.p.peakMonth+p.p.peakDrift})});
   for(let m=0;m+12<S.MONTHS;m++)worst=Math.max(worst,Math.abs(p.mu[m+12]/S.expected(q,m,W.cal)-1))});
  exact('DM3','new','drifting peak: each year repeats the previous year with the peak moved by the set drift (1,000 products, both directions)',worst<1e-9,'largest relative error '+worst.toExponential(1))}
 // changing amplitude: at the peak calendar month the seasonal swing equals amplitude x (1 + change x months / 12)
 {let worst=0;W.prods.filter(p=>p.group==='amp').forEach(p=>p.mu.forEach((v,m)=>{if(W.cal.calMonth(m)!==p.p.peakMonth-1)return;const want=Math.min(0.95,p.p.amplitude*(1+p.p.ampChange*m/12));worst=Math.max(worst,Math.abs(v/p.p.level-1-want))}));
  exact('DM3','new','changing amplitude: the swing at the peak grows as set (500 products)',worst<1e-9,'largest error '+worst.toExponential(1))}}

// ===== DM4 drifting intermittent (Narrowed: new part = the drift) ========================================================
{const g=(name,pS,pE)=>({name,count:2000,demand:{family:'DM4',params:{pStart:pS,pEnd:pE,sizeMean:[5,200],sizeCv:[0.32,1.22]}}});
 const d=legal(base('TEST-ls-dm4',[g('rise',[0.125,0.30],[0.50,0.76]),g('fall',[0.50,0.76],[0.125,0.30])]));
 d.productGroups.forEach(x=>T.ok(newPartEverywhere('DM4',x.demand.params),'DM4 group '+x.name+' is entirely in the new part'));
 const W=S.world(d);let c2=0,prec=true;
 for(let m=0;m<S.MONTHS;m++){let O=0,E=0,V=0;W.prods.forEach(p=>{const q=S.pOf(p.p,m);O+=p.dem[m]>0?1:0;E+=q;V+=q*(1-q)});c2+=(O-E)**2/V;if(St.Z*Math.sqrt(V)>0.1*E)prec=false;zs.push({check:'DM4 month '+m,z:(O-E)/Math.sqrt(V)})}
 chi('DM4','new','share of products with demand, month by month, follows each product\'s drifting probability (4,000 products x 48 months)',c2,S.MONTHS,prec);
 let sx=0,se=0,sv=0;W.prods.forEach(p=>{const ex=St.roundedLognormal(p.p.sizeMean,p.p.sizeCv,1);p.dem.forEach(x=>{if(x>0){sx+=x;se+=ex.mean;sv+=ex.var}})});
 stat('DM4','existing','demand sizes when demand occurs: total against exact expectation',St.judge(sx,se,Math.sqrt(sv),0.02*se))}

// ===== DM11 products that move together (New) ===========================================================================
for(const pair of [[0,0.3],[0.6,0.8]]){const groups=[];pair.forEach(rho=>{for(let i=0;i<50;i++)groups.push({name:'r'+String(rho).replace('.','')+'g'+i,count:10,demand:{family:'DM1',params:{level:[200,500],cv:0.2,noise:'normal'}},overlays:{DM11:{rho,driverCv:0.3}}})});
  const W=S.world(legal(base('TEST-ls-dm11-'+pair.join('-'),groups)));
  pair.forEach(rho=>{const gm=groups.filter(g=>W.corr[g.name].rho===rho).map(g=>{const ps=W.prods.filter(p=>p.corr===g.name),res=ps.map(p=>p.dem.map((x,m)=>Math.log((x+1)/(p.mu[m]+1))));
      const cr=(a,b)=>{const ma=St.mean(a),mb=St.mean(b);let n=0,da=0,db=0;a.forEach((x,i)=>{n+=(x-ma)*(b[i]-mb);da+=(x-ma)**2;db+=(b[i]-mb)**2});return n/Math.sqrt(da*db)};
      const rs=[];for(let i=0;i<res.length;i++)for(let j=i+1;j<res.length;j++)rs.push(cr(res[i],res[j]));return St.mean(rs)});
    const mm=St.moments(gm),want=rho-rho*(1-rho*rho)/(2*S.MONTHS);   // small-sample bias of a 48-month correlation (Olkin-Pratt)
    stat('DM11','whole','correlation within groups at rho '+rho+' (50 groups x 10 products): '+mm.mean.toFixed(3),St.judge(mm.mean,want,Math.sqrt(mm.var/gm.length),0.05))})}

// ===== Supplier families: lead-time draws from the generator's own leadDraw ================================================
function leads(fam,p,n,d,snapDay){const W={def:{seed:SEED},cal:{snapDay:snapDay||1095}},m={id:'LS-'+fam+'-'+JSON.stringify(p)+'-'+d,sup:{family:fam,p}},out=[];for(let i=0;i<n;i++)out.push(S.leadDraw(W,m,i,d));return out}
const rn=(mu,sd)=>St.roundedNormal(mu,sd,1);
function leadMean(code,part,what,ls,mu,sd,tolRel){const a=ls.map(x=>x.lead),m=St.moments(a),ex=rn(mu,sd);stat(code,part,what+': mean',St.judge(m.mean,ex.mean,Math.sqrt(m.var/a.length),tolRel*mu));return {m,ex,a}}
{const r=leadMean('SP1','whole','stated 30 days, spread 4%',leads('SP1',{statedDays:30,spread:0.04},N,100),30,1.2,0.02);stat('SP1','whole','stated 30 days, spread 4%: variance',St.judge(r.m.var,r.ex.var,Math.sqrt((r.m.m4-r.m.var**2)/N),0.10*r.ex.var))}
{const mu=30*1.35,sd=mu*0.06,r=leadMean('SP2','whole','stated 30 days, 35% late, spread 6%',leads('SP2',{statedDays:30,bias:0.35,spread:0.06},N,100),mu,sd,0.02);
 stat('SP2','whole','stated 30 days, 35% late, spread 6%: variance',St.judge(r.m.var,r.ex.var,Math.sqrt((r.m.m4-r.m.var**2)/N),0.10*r.ex.var))}
{const S0=30,q=0.10,L=3,ls=leads('SP3',{statedDays:S0,qLate:q,lateMult:L,spread:0.05},N,100).map(x=>x.lead),late=ls.filter(x=>x>=1.5*S0),share=late.length/N;
 stat('SP3','whole','stated 30 days, 10% very late (x2-x3): share very late',St.judge(share,q,Math.sqrt(q*(1-q)/N),0.10*q),(100*share).toFixed(2)+'%');
 const U=x=>x<=2*S0?0:x>=L*S0?1:(x-2*S0)/((L-2)*S0),ex=St.roundedMoments(U,1,2*S0-1,L*S0+1),m=St.moments(late);
 stat('SP3','whole','very late deliveries: mean lead time against exact x2-x3 uniform',St.judge(m.mean,ex.mean,Math.sqrt(m.var/late.length),0.02*ex.mean))}
for(const ch of [0.5,-0.5]){const S0=45,dm=9,snap=1095,d0=snap-dm*30.44;[['before the drift',d0-30,1],['half-way through the drift',(d0+snap)/2,1+ch/2],['at the snapshot',snap,1+ch]].forEach(([w,d,f])=>
  leadMean('SP4','whole','stated 45 days, change '+(ch>0?'+':'')+ch*100+'% over 9 months, '+w,leads('SP4',{statedDays:S0,driftMonths:dm,change:ch,spread:0.05},N/4,d,snap),S0*f,S0*f*0.05,0.02))}
{const ls=leads('SP6',{statedDays:30,fill:0.7,splits:3,spread:0.05},N,100),fill=ls.map(x=>x.fill),gaps=[].concat(...ls.map(x=>x.gaps)),mf=St.moments(fill),mg=St.moments(gaps);
 stat('SP6','whole','fill from 70%: mean fill',St.judge(mf.mean,0.85,Math.sqrt(mf.var/N),0.01));stat('SP6','whole','gap between split deliveries: mean (2-10 days)',St.judge(mg.mean,6,Math.sqrt(mg.var/gaps.length),0.1));
 exact('SP6','whole','every order arrives in the set number of parts',ls.every(x=>x.splits===3&&x.gaps.length===2))}

// ===== Exact invariants over a full simulation with every supplier family and option ======================================
{const sg=(f,p,c)=>({name:f.toLowerCase(),count:c||3,family:f,params:Object.assign({statedDays:[5,60],spread:[0.03,0.08]},p)});
 const d=legal(base('TEST-ls-options',[{name:'dm1',count:300,demand:{family:'DM1',params:{level:[20,2000],cv:[0.1,0.5],noise:'normal'}}},
     {name:'dm10',count:200,demand:{family:'DM1',params:{level:[20,2000],cv:[0.1,0.4],noise:'normal'}},overlays:{DM10:{fgRopFactor:[0.2,0.6]}}}],
   [sg('SP1',{spread:[0.02,0.05]}),sg('SP2',{bias:[0.1,0.6]}),sg('SP3',{qLate:[0.05,0.15],lateMult:[2,4]}),sg('SP4',{driftMonths:[6,12],change:[0.2,0.8]}),sg('SP5',{historyDeliveries:[0,4]}),sg('SP6',{fill:[0.6,0.95],splits:[2,3]}),sg('SP8',{promiseShort:[0.1,0.4]})],
   {PM1:{maxFanOut:12},PM3:{stated:[0,0.1],true:[0,0.2]},PM4:{releaseAheadDays:[7,60]},PM5:{batchMonths:[1,3]},PM8:{shortShare:0.3},IN1:{share:0.5,splits:[2,3]},IN4:{moqMonths:[1,12],pack:[6,1000]}}));
 const W=S.world(d),R=S.run(W),snap=W.cal.snapDay,Wr=require('../lib/write'),XLSX=require('xlsx'),wb=Wr.workbook(W,R);
 // DM10 hidden lost sales: the ledger balances, and the workbook records sales, never the demand that was lost
 {const ps=W.prods.filter(p=>p.overlays.includes('DM10'));let bal=0,dem=0,lostRows=0;ps.forEach(p=>R.L[p.id].forEach((l,m)=>{if(l.sales+l.lost!==l.dem)bal++;if(l.dem!==p.dem[m])dem++;if(m<S.HIST&&l.lost>0)lostRows++}));
  exact('DM10','whole','every month: sales + lost sales = demand, and demand = the generated demand (200 products x 48 months)',bal===0&&dem===0,bal+' unbalanced, '+dem+' mismatched');
  const dh=XLSX.utils.sheet_to_json(wb.Sheets['Demand History']),ix={};W.cal.monthStart.forEach((t,m)=>ix[Math.round(t/864e5+25569)]=m);let wrong=0,n=0;
  dh.forEach(r=>{const p=W.prodById[r.SKU];if(!p.overlays.includes('DM10'))return;n++;if(r.Units_Sold!==R.L[p.id][ix[Math.round(r.Month_Start)]].sales)wrong++});
  exact('DM10','whole','the workbook shows recorded sales, not true demand ('+n+' rows; '+lostRows+' product-months hide lost demand)',wrong===0&&lostRows>0&&n===200*S.HIST,wrong+' rows differ')}
 const supOf=f=>W.mats.filter(m=>m.sup.family===f);
 {let bad=0,n=0;supOf('SP5').forEach(m=>{const t=W.poTrunc[m.id];n++;if(!t||t.kept>m.sup.p.historyDeliveries)bad++});exact('SP5','whole','the workbook keeps at most the set number of received orders per material ('+n+' materials)',bad===0&&n>0,bad+' over')}
 {let bad=0,n=0;R.POs.forEach(q=>{const m=W.matById[q.mat];if(m.sup.family!=='SP8')return;n++;const pr=Math.max(1,Math.round(m.sup.p.statedDays*(1-m.sup.p.promiseShort))),x=q.promisedDay-q.orderDay-pr;if(x<0||x%7)bad++});
  exact('SP8','whole','every promise is the shortened lead time (plus whole weeks for staggered orders) ('+n+' orders)',bad===0&&n>0,bad+' wrong')}
 {const fan=W.mats.map(m=>m.parents.length);exact('PM1','whole','no material is shared by more than the maximum ('+W.mats.length+' materials, largest '+Math.max(...fan)+')',Math.max(...fan)<=12)}
 {let bad=0;W.mats.forEach(m=>{let want=0;R.PRs.filter(o=>o.actualStart!==undefined).forEach(o=>{const b=W.prodById[o.sku].bom.find(x=>x.mat===m.id);if(b)want+=o.qty*b.qty*(1+m.scrapTrue)});
   const got=R.L[m.id].reduce((u,l)=>u+l.cons,0);if(Math.abs(want-got)>1e-6*Math.max(1,want))bad++});
  const gap=W.mats.filter(m=>m.scrapTrue!==m.scrapStated).length,bom=XLSX.utils.sheet_to_json(wb.Sheets.BOM).every(r=>r.Scrap_Factor_Pct===W.matById[r.Material_ID].scrapStated);
  exact('PM3','whole','consumption follows the TRUE scrap, the BOM shows the STATED scrap ('+W.mats.length+' materials, '+gap+' with a gap)',bad===0&&bom&&gap>0,bad+' wrong consumption, BOM '+(bom?'ok':'wrong'))}
 {let bad=0;R.PRs.forEach(o=>{const p=W.prodById[o.sku];if(p.releaseAhead<7||p.releaseAhead>60||o.plannedStart!==o.releaseDay+Math.max(1,p.releaseAhead))bad++});
  const open=R.PRs.filter(o=>o.releaseDay<=snap&&o.plannedStart>snap).length;exact('PM4','whole','every production order is released the set days ahead ('+R.PRs.length+' orders, '+open+' open at the snapshot)',bad===0&&open>0,bad+' wrong')}
 {const bad=W.prods.filter(p=>p.batchMonths<1||p.batchMonths>3||p.lot!==Math.max(1,Math.round(p.batchMonths*p.base))).length;exact('PM5','whole','every lot is the batch months x base demand ('+W.prods.length+' products)',bad===0,bad+' wrong')}
 {let neg=0;W.mats.forEach(m=>R.L[m.id].forEach(l=>{if(l.close<-1e-6)neg++}));const late=R.PRs.filter(o=>o.actualStart!==undefined&&o.actualStart>o.plannedStart).length;
  exact('PM8','whole','production never starts without its materials (no negative material stock; '+late+' orders waited)',neg===0&&late>0,neg+' negative')}
 {let bad=0,n=0;W.mats.filter(m=>m.staggered).forEach(m=>{const k=m.staggered,ps=R.POs.filter(q=>q.mat===m.id&&q.orderDay>=snap-45&&q.orderDay<=snap).sort((a,b)=>a.n-b.n);
   if(ps.length%k){bad++;return}for(let i=0;i<ps.length;i+=k){n++;for(let j=1;j<k;j++)if(ps[i+j].orderDay!==ps[i].orderDay||ps[i+j].promisedDay-ps[i].promisedDay!==7*j)bad++}});
  exact('IN1','whole','orders placed in the 45 days before the snapshot are split into the set number of parts, promised a week apart ('+n+' split orders)',bad===0&&n>0,bad+' wrong')}
 {let bad=0,n=0;R.POs.forEach(q=>{const m=W.matById[q.mat];if(m.staggered)return;n++;if(q.qty%m.pack!==0||q.qty<Math.max(m.orderQty,m.moq))bad++});exact('IN4','whole','every order is a whole number of packs and at least the minimum ('+n+' orders)',bad===0&&n>0,bad+' wrong')}}

// ===== summary: the family map, roles and the error budget ===============================================================
const acc=rows.filter(r=>r.role==='acceptance'),dia=rows.filter(r=>r.role==='diagnostic');
console.log('  family map (GS1 status / part / role / kind / result):');
[...new Set(rows.map(r=>r.code))].forEach(c=>{const rs=rows.filter(r=>r.code===c);console.log('    '+c.padEnd(5)+rs[0].status.padEnd(9)+[...new Set(rs.map(r=>r.part+' '+r.role))].join(', ').padEnd(40)+rs.filter(r=>r.state==='PASS').length+'/'+rs.length+' pass')});
let budget=acc.reduce((a,r)=>a+r.alpha,0);const bIn=process.env.SYNTH_BUDGET_IN,haveIn=!!bIn&&require('fs').existsSync(bIn);if(bIn)T.ok(haveIn,'the DM4 drift file reported its share of the error budget');const extra=haveIn?JSON.parse(require('fs').readFileSync(bIn,'utf8')):[];budget+=extra.reduce((a,b)=>a+b[1],0);
console.log('  acceptance checks: '+acc.length+' ('+acc.filter(r=>r.kind==='statistical').length+' statistical, '+acc.filter(r=>r.kind==='exact').length+' exact); diagnostic: '+dia.length+' ('+dia.filter(r=>r.state!=='PASS').length+' flagged)');
console.log('  overall false-failure bound for a correct generator: '+(100*budget).toFixed(3)+'%'+(extra.length?' (including the DM4 drift file)':' (this file)'));
T.ok(budget<=St.BUDGET,'the combined error budget stays at or below 1% ('+(100*budget).toFixed(3)+'%)');
if(process.env.SYNTH_Z_OUT)require('fs').writeFileSync(process.env.SYNTH_Z_OUT,JSON.stringify(zs));
console.log('  of the failures below: '+acc.filter(r=>r.state==='INSUFFICIENT').length+' insufficient evidence, '+acc.filter(r=>r.state==='FAIL').length+' genuine');
T.done();
