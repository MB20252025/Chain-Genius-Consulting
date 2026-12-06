// Revised fidelity test logic (FID-1R, approved in principle 5 Dec 2026). Used by fidelity.test.js and tools/mutation.js.
//
// GS2-5 criterion 3, unchanged: at least 95% of the items of each Wave 1 family show the behaviour their family is meant to
// generate, measured on the simulated output. What FID-1R changes is how an item is judged and how the false-failure risk is
// controlled:
//  - every item rule's acceptance region comes from the EXACT distribution of its statistic under a correct generator, so each
//    item's false-failure probability f_i is known (exact.js);
//  - an item is tested individually only where one item carries enough information. This is decided BEFORE looking at the item's
//    data, from its parameters alone ("insufficient evidence by design"); such items are judged together in a group test;
//  - "insufficient evidence from the data" (an empty measurement window, no stock-out, too few orders) is a separate outcome.
//    It is never a pass: a family with more than 10% of its individually tested items in that state is INSUFFICIENT EVIDENCE;
//  - the family-wide false-failure probability is calculated (familyBound) and summed over families by a union bound, which
//    holds whatever the dependence between families.
// Scenario A (template/example-fidelity.json, unchanged) carries the demand families and options; scenario B
// (template/example-fidelity-suppliers.json) carries 20 suppliers per supplier family.
'use strict';
const E=require('./exact'),S=require('../lib/simulate'),C=require('../lib/catalogue');
// per-item false-failure allowances, chosen so each family's risk stays near 0.02-0.04% (see README, "FID-1R error budget")
const ALPHA={DM1:0.005,DM2:0.0025,DM3:0.0025,DM4:0.0025,DM11:5e-5,SUP:5e-6,GROUP:1e-4};
// the per-item allowance of a demand family is the largest value on this grid that keeps the family's individual part at or
// below FAMILY_BUDGET (exact Poisson-binomial); it depends only on the items' parameters, never on their data
const GRID=[0.005,0.0025,0.001,4e-4,1e-4,4e-5,1e-5,4e-6,1e-6],FAMILY_BUDGET=4e-4;
function pbTail(fs){if(!fs.length)return 0;const c=Math.floor(0.05*fs.length+1e-9),d=E.poissonBinomial(fs);let t=0;for(let k=c+1;k<d.p.length;k++)t+=d.p[k];return t}
function choose(build){for(const a of GRID){const r=build(a),fs=r.filter(x=>x.state!=='INSUFF_DESIGN').map(x=>x.f);if(pbTail(fs)<=FAMILY_BUDGET)return {alpha:a,items:r}}const a=GRID[GRID.length-1];return {alpha:a,items:build(a)}}
const INSUFF_LIMIT=0.10,K_PER_MATERIAL=8;
const STATUS=code=>{const s=(C.DEMAND[code]||C.OVERLAY[code]||C.SUPPLIER[code]||C.OPTIONS[code]||{}).status;return s||'Variant'};
const sum=a=>a.reduce((x,y)=>x+y,0);
// sum of independent distributions, trimming tails below 1e-15 after each step; the trimmed mass is returned so the caller adds
// it to the false-failure probability (P(outside) <= alpha + trimmed): conservative, never optimistic
function convAll(ds){let d=E.point(0),cut=0;for(const x of ds){const t=E.trim(E.convolve(d,x),1e-15);d=t.d;cut+=t.cut}return {d,cut}}

function evaluate(A,B,opts){opts=opts||{};const fam={},want=c=>!opts.only||opts.only.includes(c);
  const F=(code,label)=>fam[label||code]||(fam[label||code]={code,label:label||code,status:STATUS(code),items:[],groups:[],dataInsuff:false});
  const item=(f,id,state,why,fi)=>f.items.push({id,state,why,f:fi||0});
  const group=(f,name,ok,why,alpha,state,unverified)=>f.groups.push({name,state:state||(ok?'PASS':'FAIL'),why,alpha,unverified:ok&&unverified?unverified:0});
  const {W,R}=A,cal=W.cal,HIST=S.HIST,M=S.MONTHS;
  const mu=(pr,p,t)=>S.expected(Object.assign({},pr,{p}),t,cal);
  // ===== DM1: share of months whose demand is more than one CV from the level, against its exact binomial distribution =====
  if(want('DM1')){const f=F('DM1'),ps=W.prods.filter(p=>p.family==='DM1'&&!p.corr&&!p.overlays.includes('DM10')).map(pr=>{const p=pr.p,m0=mu(pr,p,0),cv=p.cv,noise=p.noise||'normal';
    const cdf=noise==='negbin'?E.nbCdf(m0,cv):noise==='lognormal'?(x=>x<0?0:E.Phi((Math.log(x+0.5)-(Math.log(m0)-Math.log(1+cv*cv)/2))/Math.sqrt(Math.log(1+cv*cv)))):(x=>x<0?0:E.Phi((x+0.5-m0)/(m0*cv)));
    const L=m0*(1-cv),U=m0*(1+cv),p0=cdf(Math.ceil(L)-1)+1-cdf(Math.floor(U));const qt=[0.25,0.5,0.75].map(u=>{let lo=0,hi=Math.ceil(m0*(1+10*cv))+10;while(cdf(hi)<u)hi*=2;while(lo<hi){const m=(lo+hi)>>1;if(cdf(m)<u)lo=m+1;else hi=m}return {x:lo,p:cdf(lo)}});   // smallest x with P(d <= x) >= u (binary search)
    return {pr,noise,p0,L,U,qt,d:E.power(E.bern(p0),M),c:pr.dem.filter(x=>x<L||x>U).length}});
   const ch=choose(a=>ps.map(x=>{const rg=E.region(x.d,a),ok=x.c>=rg.lo&&x.c<=rg.hi;return {test:dem=>{const c=dem.filter(v=>v<x.L||v>x.U).length;return c>=rg.lo&&c<=rg.hi},pr:x.pr,id:x.pr.id,state:ok?'PASS':'FAIL',why:x.noise+': '+x.c+' of 48 months beyond one CV (accept '+rg.lo+'-'+rg.hi+', expected '+(48*x.p0).toFixed(1)+')',f:rg.f}}));
   f.alpha=ch.alpha;ch.items.forEach(i=>f.items.push(i));
   // noise shape, all DM1 products together: months at or below each product's exact 25th, 50th and 75th percentile (a wrong
   // noise TYPE with the right CV shifts these, e.g. a normal median sits above a negative-binomial median)
   for(const nt of ['normal','lognormal','negbin']){const g=ps.filter(x=>x.noise===nt);if(!g.length)continue;
     [0,1,2].forEach(j=>{const {d,cut}=convAll(g.map(x=>E.power(E.bern(x.qt[j].p),M))),c=sum(g.map(x=>x.pr.dem.filter(v=>v<=x.qt[j].x).length)),rg=E.region(d,ALPHA.GROUP/9);rg.f+=cut;
       group(f,'noise shape, '+nt+' ('+g.length+' products): months at or below each product\'s '+['25th','50th','75th'][j]+' percentile',c>=rg.lo&&c<=rg.hi,c+' (accept '+rg.lo+'-'+rg.hi+')',rg.f)})}}
  // DM2 (FID-1R): likelihood-ratio statistic between the true expected path and an alternative path, with a rigorous bound.
  // The generator draws d = max(0, round(X)), X ~ Normal(mu, (mu cv)^2). With c_t = (mu_t - a_t) / sd_t^2,
  //   T = sum c_t (d_t - mu_t) = sum c_t (X_t - mu_t) + sum c_t (d_t - X_t),
  // where the first sum is exactly Normal(0, V), V = sum c_t^2 sd_t^2, and |d_t - X_t| <= 0.5 unless X_t < -0.5 (probability
  // P_tr, computed). So P(|T| > z sqrt(V) + B) <= alpha + P_tr, with B = 0.5 sum |c_t| and z the normal quantile for alpha:
  // a conservative exact bound, no approximation. Alternatives (as in the original rules): before the change, a flat level
  // ("no trend"); after it, reversal and damped trends against the first trend continuing ("no change"), piecewise trends
  // against a flat level from the change point ("trend stops").
  {const f=F('DM2'),zq=a=>{let lo=0,hi=40;for(let i=0;i<200;i++){const m=(lo+hi)/2;if(2*(1-E.Phi(m))>a)lo=m;else hi=m}return hi};
   const ps=W.prods.filter(p=>p.family==='DM2'&&!p.corr&&!p.overlays.includes('DM10')).map(pr=>{const p=pr.p,k=p.changeAt,cv=p.cv;
    const seg=(ts,alt)=>{let V=0,B=0,D=0,Bx=0;const pc=[],tails=[];const cs=ts.map(t=>{const m=mu(pr,p,t),a=alt(t),sd=m*cv,c=(m-a)/(sd*sd);V+=c*c*sd*sd;B+=0.5*Math.abs(c);D+=(m-a)*(m-a)/(sd*sd);pc.push(E.Phi((-0.5-m)/sd));tails.push(E.Phi((-0.5-m-sd)/sd));Bx=Math.max(Bx,Math.abs(c)*sd);return [t,c,m]});
      return {V,B,D,Bx,pc,tails,n:ts.length,T:dem=>cs.reduce((u,[t,c,m])=>u+c*(dem[t]-m),0)}};
    const before=[...Array(k+1).keys()],after=[];for(let t=k+1;t<M;t++)after.push(t);
    const pn=Object.assign({},p,{changeAt:M}),b=seg(before,()=>mu(pr,p,0)),a=seg(after,p.kind==='piecewise'?(()=>mu(pr,p,k)):(t=>mu(pr,pn,t)));
    return {pr,a,b,ta:a.T(pr.dem),tb:b.T(pr.dem)}});
   // A draw cut off at zero (X < -0.5, so d = 0) breaks |d - X| <= 0.5. On the event "at most one cut-off month in the statistic,
   // and its X within one sd below -0.5", |T - Gaussian part| <= B + Bx (Bx = largest |c_t| sd_t). The event's complement has
   // probability at most P(two or more cut-offs) (exact Poisson-binomial) + sum P(X_t < -0.5 - sd_t); that is added to the
   // false-failure probability instead of the full cut-off probability (FID-1R final review, 5 Dec 2026).
   const cut=(pcs,tails)=>{const d=E.poissonBinomial(pcs);let two=0;for(let k=2;k<d.p.length;k++)two+=d.p[k];return two+sum(tails)};
   const lim=(s,al)=>zq(al)*Math.sqrt(s.V)+s.B+s.Bx,disc=(s,al)=>s.D>zq(al)*Math.sqrt(s.V)+2*(s.B+s.Bx);
   ps.forEach(x=>{x.a.Ptr=cut(x.a.pc,x.a.tails);x.b.Ptr=cut(x.b.pc,x.b.tails)});
   const ch=choose(al=>ps.map(x=>{const kind=x.pr.p.kind,la=lim(x.a,al/2),lb=lim(x.b,al/2);
     if(!disc(x.a,al/2))return {id:x.pr.id,state:'INSUFF_DESIGN',why:kind+': one product cannot show this (alternative separation '+Math.sqrt(x.a.D).toFixed(1)+' sd)',x};
     const ok=Math.abs(x.ta)<=la&&Math.abs(x.tb)<=lb;
     return {test:dem=>Math.abs(x.a.T(dem))<=la&&Math.abs(x.b.T(dem))<=lb,pr:x.pr,id:x.pr.id,state:ok?'PASS':'FAIL',
       why:kind+': before the change '+(x.tb/Math.sqrt(x.b.V)).toFixed(2)+' sd from the set trend (limit '+(lb/Math.sqrt(x.b.V)).toFixed(2)+'), after '+(x.ta/Math.sqrt(x.a.V)).toFixed(2)+' (limit '+(la/Math.sqrt(x.a.V)).toFixed(2)+'; the alternative would be about '+(-x.a.D/Math.sqrt(x.a.V)).toFixed(1)+')',f:al+x.a.Ptr+x.b.Ptr}}));
   f.alpha=ch.alpha;const grp=ch.items.filter(i=>i.state==='INSUFF_DESIGN').map(i=>i.x);ch.items.forEach(i=>f.items.push({id:i.id,state:i.state,why:i.why,f:i.f||0,test:i.test,pr:i.pr}));
   if(grp.length){// two group checks, each at half the group allowance: the change (after segments) and the trend (before segments)
     for(const [part,key,tk] of [['change after the set month','a','ta'],['trend before it','b','tb']]){const G={V:0,B:0,D:0,Bx:0,pc:[],tails:[]};let T=0;grp.forEach(g=>{const s=g[key];G.V+=s.V;G.B+=s.B;G.D+=s.D;G.Bx=Math.max(G.Bx,s.Bx);G.pc.push(...s.pc);G.tails.push(...s.tails);T+=g[tk]});G.Ptr=cut(G.pc,G.tails);
       const L=lim(G,ALPHA.GROUP/2),dis=G.D>zq(ALPHA.GROUP/2)*Math.sqrt(G.V)+2*(G.B+G.Bx);
       group(f,'products judged together ('+grp.length+'): '+part,Math.abs(T)<=L,'statistic '+(T/Math.sqrt(G.V)).toFixed(2)+' sd (limit '+(L/Math.sqrt(G.V)).toFixed(2)+'; the alternatives would be about '+(-G.D/Math.sqrt(G.V)).toFixed(1)+')',ALPHA.GROUP/2+G.Ptr,undefined,dis||key==='b'?0:grp.length)}}}
  // ===== DM3: months above the de-seasonalised level, weighted by the set seasonal shape ==================================
  if(want('DM3')){const f=F('DM3'),ps=W.prods.filter(p=>p.family==='DM3'&&!p.corr&&!p.overlays.includes('DM10')).map(pr=>{const p=pr.p,cv=p.cv,ts=[...Array(M).keys()];
    const base=ts.map(t=>p.level*Math.pow(1+p.trend,t)),m=ts.map(t=>mu(pr,p,t)),dev=m.map((v,t)=>v/base[t]-1),mx=Math.max(...dev.map(Math.abs))||1;
    const c=base.map(v=>Math.max(1,Math.round(v))),w=dev.map(v=>Math.round(4*v/mx)),pp=ts.map(t=>1-E.Phi((c[t]-0.5-m[t])/(m[t]*cv)));
    return {pr,c,w,d:E.weightedBernoulli(pp,w),s:ts.reduce((x,t)=>x+(pr.dem[t]>=c[t]?w[t]:0),0),ealt:ts.reduce((x,t)=>x+w[t]*(1-E.Phi((c[t]-0.5-base[t])/(base[t]*cv))),0)}});
   const ch=choose(al=>ps.map(x=>{const rg=E.region(x.d,al),sh=x.pr.p.shape;if(!(x.ealt<rg.lo||x.ealt>rg.hi))return {id:x.pr.id,state:'INSUFF_DESIGN',why:sh+': seasonality too weak for one product',x};
     return {test:dem=>{const v=dem.reduce((u,d,t)=>u+(d>=x.c[t]?x.w[t]:0),0);return v>=rg.lo&&v<=rg.hi},pr:x.pr,id:x.pr.id,state:x.s>=rg.lo&&x.s<=rg.hi?'PASS':'FAIL',why:sh+': seasonal score '+x.s+' (accept '+rg.lo+'-'+rg.hi+'; no season would give '+x.ealt.toFixed(1)+')',f:rg.f}}));
   f.alpha=ch.alpha;const grp=ch.items.filter(i=>i.state==='INSUFF_DESIGN').map(i=>i.x);ch.items.forEach(i=>f.items.push({id:i.id,state:i.state,why:i.why,f:i.f||0,test:i.test,pr:i.pr}));
   if(grp.length){const d=grp.reduce((x,g)=>E.convolve(x,g.d),E.point(0)),s=sum(grp.map(g=>g.s)),rg=E.region(d,ALPHA.GROUP);const ealt=sum(grp.map(g=>g.ealt));group(f,'products judged together ('+grp.length+')',s>=rg.lo&&s<=rg.hi,'sum '+s+' (accept '+rg.lo+'-'+rg.hi+'; no season would average '+ealt.toFixed(1)+')',rg.f,undefined,ealt>=rg.lo&&ealt<=rg.hi?grp.length:0)}}
  // ===== DM4: months with demand (drifting probability) and months with a large demand, both exact Poisson-binomial =======
  if(want('DM4')){const f=F('DM4'),ps=W.prods.filter(p=>p.family==='DM4').map(pr=>{const p=pr.p,pt=[...Array(M).keys()].map(t=>S.pOf(p,t));
    const s2=Math.log(1+p.sizeCv*p.sizeCv),thr=Math.max(2,Math.round(p.sizeMean*(1+p.sizeCv))),q0=1-E.Phi((Math.log(thr-0.5)-(Math.log(p.sizeMean)-s2/2))/Math.sqrt(s2));
    const sz=x=>x<=0?0:E.Phi((Math.log(x)-(Math.log(p.sizeMean)-s2/2))/Math.sqrt(s2));let lo=1;while(sz(lo+0.5)<0.2)lo++;let hi=lo+1;while(1-sz(hi-0.5)>0.2)hi++;   // size = max(1, round(lognormal))
    const qt=sz(lo+0.5)+1-sz(hi-0.5),w=pt.map((_,t)=>2*t-(M-1));
    return {pr,thr,d1:E.poissonBinomial(pt),d2:E.poissonBinomial(pt.map(x=>x*q0)),c1:pr.dem.filter(x=>x>0).length,c2:pr.dem.filter(x=>x>=thr).length,
      dSlope:E.weightedBernoulli(pt,w.map(x=>x*Math.sign(p.pEnd-p.pStart))),sSlope:Math.sign(p.pEnd-p.pStart)*pr.dem.reduce((u,v,t)=>u+(v>0?w[t]:0),0),dTail:E.poissonBinomial(pt.map(x=>x*qt)),cTail:pr.dem.filter(v=>v>0&&(v<=lo||v>=hi)).length}});
   const ch=choose(al=>ps.map(x=>{const r1=E.region(x.d1,al/2),r2=E.region(x.d2,al/2),ok=x.c1>=r1.lo&&x.c1<=r1.hi&&x.c2>=r2.lo&&x.c2<=r2.hi;
     return {test:dem=>{const c1=dem.filter(v=>v>0).length,c2=dem.filter(v=>v>=x.thr).length;return c1>=r1.lo&&c1<=r1.hi&&c2>=r2.lo&&c2<=r2.hi},pr:x.pr,id:x.pr.id,state:ok?'PASS':'FAIL',why:'months with demand '+x.c1+' (accept '+r1.lo+'-'+r1.hi+'); months with demand >= '+x.thr+': '+x.c2+' (accept '+r2.lo+'-'+r2.hi+')',f:r1.f+r2.f}}));
   f.alpha=ch.alpha;ch.items.forEach(i=>f.items.push(i));
   // all DM4 products together: drift direction (signed trend of the months with demand) and size variability (months whose
   // demand is in either 20% tail of the product's size distribution); both exact sums of independent products
   {const {d,cut}=convAll(ps.map(x=>x.dSlope)),c=sum(ps.map(x=>x.sSlope)),rg=E.region(d,ALPHA.GROUP/2);group(f,'drift direction, all products together (each signed by its set direction)',c>=rg.lo&&c<=rg.hi,'trend score '+c+' (accept '+rg.lo+'-'+rg.hi+'; no drift would average 0)',rg.f+cut)}
   {const {d,cut:cut0}=convAll(ps.map(x=>x.dTail)),c=sum(ps.map(x=>x.cTail)),rg=E.region(d,ALPHA.GROUP/2);rg.f+=cut0;group(f,'size variability, all products together',c>=rg.lo&&c<=rg.hi,c+' months with a size in either 20% tail (accept '+rg.lo+'-'+rg.hi+')',rg.f)}}
  // ===== DM10: hidden lost sales. Exact invariants; a product that never ran out cannot show the behaviour (data) ===========
  if(want('DM10')){const f=F('DM10');f.dataInsuff=true;const ps=W.prods.filter(p=>p.overlays.includes('DM10'));
   const wbs=opts.wbA?require('xlsx').utils.sheet_to_json(opts.wbA.Sheets['Demand History']):null,ix={};cal.monthStart.forEach((t,m)=>ix[Math.round(t/864e5+25569)]=m);
   const shown={};if(wbs)wbs.forEach(r=>{(shown[r.SKU]=shown[r.SKU]||{})[ix[Math.round(r.Month_Start)]]=r.Units_Sold});
   ps.forEach(pr=>{const L=R.L[pr.id];let bad=0;L.forEach((l,m)=>{if(l.sales+l.lost!==l.dem||l.dem!==pr.dem[m]||l.sales<0||l.lost<0)bad++;if(wbs&&m<HIST&&shown[pr.id][m]!==l.sales)bad++});
     const lostM=L.slice(0,HIST).filter(l=>l.lost>0).length;item(f,pr.id,bad?'FAIL':lostM?'PASS':'INSUFF_DATA',bad?bad+' months where sales, lost sales and demand do not reconcile or the workbook does not show sales':lostM?lostM+' history months hide lost demand':'never ran out of stock')})}
  // ===== DM11: products that move together; one exact test per group (pairs of products on the same side of their median) ==
  if(want('DM11')){const f=F('DM11');Object.keys(W.corr).forEach(g=>{const ps=W.prods.filter(p=>p.corr===g),c=W.corr[g],s=Math.sqrt(Math.log(1+c.driverCv*c.driverCv));let d=E.point(0),obs=0;const kk=[];
    for(let t=0;t<M;t++){const ks=ps.map(pr=>{const v=mu(pr,pr.p,t);return {v,k:Math.max(1,Math.round(v*Math.exp(-s*s/2)))}});
      d=E.convolve(d,E.dm11Month(ks.map(x=>Math.log((x.k-0.5)/x.v)),c.rho,s));kk.push(ks.map(x=>x.k));const m=ps.filter((pr,i)=>pr.dem[t]>=ks[i].k).length,n=ps.length;obs+=m*(m-1)/2+(n-m)*(n-m-1)/2}
    const rg=E.region(d,ALPHA.DM11);f.tests=f.tests||{};f.tests[g]={ps,kk,rg,d};item(f,'group '+g,obs>=rg.lo&&obs<=rg.hi?'PASS':'FAIL','rho '+c.rho+': '+obs+' agreeing product pairs over 48 months (accept '+rg.lo+'-'+rg.hi+', expected '+E.mean(d).toFixed(0)+')',rg.f)})}
  // ===== options (exact invariants; "none happened" is insufficient evidence from the data) =================================
  if(want('PM1')){const f=F('PM1');f.dataInsuff=true;const fan=W.mats.map(m=>m.parents.length),mx=Math.max(...fan),lim=C.hi(A.def.options.PM1.maxFanOut);
   item(f,'all',mx>lim?'FAIL':fan.some(x=>x>=3)?'PASS':'INSUFF_DATA','largest fan-out '+mx+' (maximum '+lim+')')}
  if(want('PM3')){const f=F('PM3');W.mats.forEach(m=>{let want=0;R.PRs.filter(o=>o.actualStart!==undefined).forEach(o=>{const b=W.prodById[o.sku].bom.find(x=>x.mat===m.id);if(b)want+=o.qty*b.qty*(1+m.scrapTrue)});
    const got=R.L[m.id].reduce((u,l)=>u+l.cons,0);item(f,m.id,Math.abs(want-got)<=1e-6*Math.max(1,want)?'PASS':'FAIL','consumption '+got.toFixed(2)+' vs true-scrap requirement '+want.toFixed(2))})}
  if(want('PM4')){const f=F('PM4');f.dataInsuff=true;const snap=cal.snapDay,bad=R.PRs.filter(o=>o.plannedStart!==o.releaseDay+Math.max(1,W.prodById[o.sku].releaseAhead)).length,open=R.PRs.filter(o=>o.releaseDay<=snap&&o.plannedStart>snap).length;
   item(f,'all',bad?'FAIL':open?'PASS':'INSUFF_DATA',bad+' orders not released the set days ahead; '+open+' open at the snapshot')}
  if(want('PM5')){const f=F('PM5');W.prods.forEach(p=>item(f,p.id,p.lot===Math.max(1,Math.round(p.batchMonths*p.base))?'PASS':'FAIL','lot '+p.lot))}
  if(want('PM8')){const f=F('PM8');f.dataInsuff=true;let neg=0;W.mats.forEach(m=>R.L[m.id].forEach(l=>{if(l.close<-1e-6)neg++}));const late=R.PRs.filter(o=>o.actualStart!==undefined&&o.actualStart>o.plannedStart).length;
   item(f,'all',neg?'FAIL':late?'PASS':'INSUFF_DATA',neg+' negative material balances; '+late+' orders waited for materials')}
  if(want('IN1')){const f=F('IN1');f.dataInsuff=true;let bad=0,n=0;[[A.W,A.R]].concat(B?[[B.W,B.R]]:[]).forEach(([w,r])=>{const snap=w.cal.snapDay;w.mats.filter(m=>m.staggered).forEach(m=>{const k=m.staggered,ps=r.POs.filter(q=>q.mat===m.id&&q.orderDay>=snap-45&&q.orderDay<=snap).sort((a,b)=>a.n-b.n);
     if(ps.length%k){bad++;return}for(let i=0;i<ps.length;i+=k){n++;for(let j=1;j<k;j++)if(ps[i+j].orderDay!==ps[i].orderDay||ps[i+j].promisedDay-ps[i].promisedDay!==7*j)bad++}})});
   item(f,'all',bad?'FAIL':n?'PASS':'INSUFF_DATA',n+' split orders in the 45 days before the snapshot, '+bad+' not split as set')}
  if(want('IN4')){const f=F('IN4');W.mats.forEach(m=>{if(m.staggered)return;const ps=R.POs.filter(p=>p.mat===m.id);item(f,m.id,ps.every(p=>p.qty%m.pack===0&&p.qty>=Math.min(m.moq,m.orderQty))?'PASS':'FAIL','pack '+m.pack+', MOQ '+m.moq)})}
  if(want('SP5')){const f=F('SP5','SP5-window');[[A.W,'A']].concat(B?[[B.W,'B']]:[]).forEach(([w,tag])=>w.mats.filter(m=>m.sup.family==='SP5').forEach(m=>{const t=w.poTrunc&&w.poTrunc[m.id];
    item(f,tag+' '+m.id,t&&t.kept<=m.sup.p.historyDeliveries?'PASS':'FAIL',t?'kept '+t.kept+' of '+t.receivedInHistory:'no window')}))}
  // ===== supplier families, scenario B ======================================================================================
  if(B&&['SP1','SP2','SP3','SP4','SP5','SP6','SP8'].some(want)){const {W:Wb,R:Rb}=B,snap=Wb.cal.snapDay,byMat={};Rb.POs.forEach(q=>(byMat[q.mat]=byMat[q.mat]||[]).push(q));
   const promised=s=>s.family==='SP8'?Math.max(1,Math.round(s.p.statedDays*(1-s.p.promiseShort))):s.p.statedDays;
   // lead time actually drawn: first arrival minus order date minus the one-week staggering offset of split orders (IN1). The
   // original test counted that offset as lateness (defect fixed here; the generator is unchanged).
   const lead=(q,s)=>q.arr[0].day-q.orderDay-(q.promisedDay-q.orderDay-promised(s));
   const mats=s=>Wb.mats.filter(m=>m.sup===s);
   // the first K orders of every material of the supplier: a fixed index set, so their draws are independent and identically
   // distributed whatever the simulation did (each order's draw comes from its own stream, after the order was placed)
   const fixed=s=>{const out=[];for(const m of mats(s)){const qs=(byMat[m.id]||[]).filter(q=>q.n<K_PER_MATERIAL);if(qs.length<K_PER_MATERIAL)return null;out.push(...qs)}return out};
   const sups=fam=>Wb.sups.filter(s=>s.family===fam);
   for(const code of ['SP1','SP2','SP5','SP6','SP8'].filter(want)){const f=F(code);f.dataInsuff=true;sups(code).forEach(s=>{const qs=fixed(s),S0=s.p.statedDays,sp=s.p.spread;
     if(!mats(s).length||!qs){item(f,s.id,'INSUFF_DATA','fewer than '+K_PER_MATERIAL+' orders for one of its materials');return}
     if(code==='SP6'){const ps=qs.map(q=>Math.min(1,Math.max(0,(1-0.5/q.qty-s.p.fill)/(1-s.p.fill)))),rg=E.region(E.poissonBinomial(ps),ALPHA.SUP),c=qs.filter(q=>q.arr.reduce((u,a)=>u+a.q,0)<q.qty).length;
       const split=(byMat[mats(s)[0].id]||[]).concat(...mats(s).slice(1).map(m=>byMat[m.id]||[])).every(q=>q.arr.length===s.p.splits);
       item(f,s.id,split&&c>=rg.lo&&c<=rg.hi?'PASS':'FAIL',c+' of '+qs.length+' orders short (accept '+rg.lo+'-'+rg.hi+'); every order in '+s.p.splits+' parts: '+split,rg.f);return}
     if(code==='SP8'){const pr=promised(s),p=1-E.Phi((pr+0.5-S0)/(S0*sp)),rg=E.region(E.power(E.bern(p),qs.length),ALPHA.SUP),c=qs.filter(q=>lead(q,s)>pr).length;
       const prom=mats(s).every(m=>(byMat[m.id]||[]).every(q=>{const x=q.promisedDay-q.orderDay-pr;return x>=0&&x%7===0}));
       item(f,s.id,prom&&c>=rg.lo&&c<=rg.hi?'PASS':'FAIL','promise '+pr+' days for a '+S0+'-day lead; '+c+' of '+qs.length+' later than promised (accept '+rg.lo+'-'+rg.hi+')',rg.f);return}
     const fct=code==='SP2'?1+s.p.bias:1,one=E.roundedNormal(S0*fct,S0*fct*sp,1),d=E.power(one,qs.length),rg=E.region(d,ALPHA.SUP),tot=qs.reduce((u,q)=>u+lead(q,s),0);
     // spread (the definition's spread parameter): leads outside the central band holding at least 80% of one lead's exact
     // distribution; the count is exactly binomial. Added in the final review because the mean alone missed a tripled spread.
     let lo=one.off,acc=0;while(acc+one.p[lo-one.off]<=0.1){acc+=one.p[lo-one.off];lo++}let hi=one.off+one.p.length-1,acc2=0;while(acc2+one.p[hi-one.off]<=0.1){acc2+=one.p[hi-one.off];hi--}
     const qo=acc+acc2,rs=E.region(E.power(E.bern(qo),qs.length),ALPHA.SUP),co=qs.filter(q=>{const l=lead(q,s);return l<lo||l>hi}).length,okm=tot>=rg.lo&&tot<=rg.hi,oks=co>=rs.lo&&co<=rs.hi;
     item(f,s.id,okm&&oks?'PASS':'FAIL','mean lead '+(tot/qs.length/S0).toFixed(3)+' x stated (accept '+(rg.lo/qs.length/S0).toFixed(3)+'-'+(rg.hi/qs.length/S0).toFixed(3)+'); '+co+' of '+qs.length+' leads outside '+lo+'-'+hi+' days (accept '+rs.lo+'-'+rs.hi+')',rg.f+rs.f)})}
   // SP3: one supplier's deliveries cannot show a 5-15% late tail at this error rate (73-149 needed per supplier for a 0.1%
   // test; 5e-6 needs more), so every SP3 supplier is judged together: share of very late deliveries, and how late they are.
   if(want('SP3')){const f=F('SP3');sups('SP3').forEach(s=>item(f,s.id,'INSUFF_DESIGN','judged with the other SP3 suppliers'));let S1=0,W1=0,S2=0,W2=0,bias=0,n=0,A1=0;
    sups('SP3').forEach(s=>{const S0=s.p.statedDays,sp=s.p.spread,q=s.p.qLate,Lm=s.p.lateMult,thr=Math.ceil(1.5*S0),pn=1-E.Phi((thr-0.5-S0)/(S0*sp)),p=q+(1-q)*pn;
      const lo=Math.round(2*S0),hi=Math.round(Lm*S0),U=x=>x<=2*S0?0:x>=Lm*S0?1:(x-2*S0)/((Lm-2)*S0),pm=[];for(let k=lo;k<=hi;k++)pm.push([k,U(k+0.5)-U(k-0.5)]);
      const xs=k=>Math.min(1,Math.max(0,(k/S0-2)/(Lm-2))),m=pm.reduce((u,[k,w])=>u+w*xs(k),0),v=pm.reduce((u,[k,w])=>u+w*(xs(k)-m)**2,0);
      mats(s).forEach(mt=>(byMat[mt.id]||[]).forEach(o=>{const L=lead(o,s),y=L>=thr?1:0;n++;S1+=y-p;W1+=p*(1-p);A1+=pn-p;if(y){S2+=xs(L)-m}W2+=q*v+pn;bias+=pn}))});
    const a=E.freedman(S1,W1,ALPHA.GROUP/2),b=E.freedman(Math.abs(S2)>bias?Math.abs(S2)-bias:0,W2,ALPHA.GROUP/2);
    group(f,'share very late',a.ok,n+' deliveries; deviation '+S1.toFixed(1)+' (limit '+a.t.toFixed(1)+'; no late tail would give about '+A1.toFixed(0)+')',ALPHA.GROUP/2,n?undefined:'INSUFFICIENT',Math.abs(A1)<a.t?sups('SP3').length:0);
    group(f,'how late (x2 to set maximum)',b.ok,'deviation '+S2.toFixed(1)+' (limit '+b.t.toFixed(1)+')',ALPHA.GROUP/2,n?undefined:'INSUFFICIENT')}
   // SP4: drift judged together for rising and for falling suppliers: before the drift, deliveries should rarely be past the
   // half-way lead time; at and after the snapshot they should usually be (the opposite for falling suppliers).
   if(want('SP4')){const f=F('SP4');sups('SP4').forEach(s=>item(f,s.id,'INSUFF_DESIGN','judged with the other SP4 suppliers of the same direction'));
    for(const dir of [1,-1]){let Sx=0,Wx=0,n=0,nb=0,na=0,Ax=0;sups('SP4').filter(s=>Math.sign(s.p.change)===dir).forEach(s=>{const S0=s.p.statedDays,sp=s.p.spread,c=s.p.change,d0=snap-s.p.driftMonths*30.44,thr=Math.round(S0*(1+c/2));
       mats(s).forEach(mt=>(byMat[mt.id]||[]).forEach(o=>{const before=o.orderDay<=d0,after=o.orderDay>=snap;if(!before&&!after)return;const fc=after?1+c:1,m=S0*fc,sd=m*sp,L=lead(o,s);
         const P=(mm,ss)=>dir>0?1-E.Phi((thr-0.5-mm)/ss):E.Phi((thr+0.5-mm)/ss),p=P(m,sd),y=(dir>0?L>=thr:L<=thr)?1:0;Sx+=y-p;Wx+=p*(1-p);Ax+=P(S0,S0*sp)-p;n++;before?nb++:na++}))});
     const r=E.freedman(Sx,Wx,ALPHA.GROUP);group(f,(dir>0?'rising':'falling')+' suppliers',r.ok,nb+' deliveries before the drift, '+na+' after the snapshot; deviation '+Sx.toFixed(1)+' (limit '+r.t.toFixed(1)+'; no drift would give about '+Ax.toFixed(0)+')',ALPHA.GROUP,nb&&na?undefined:'INSUFFICIENT',Math.abs(Ax)<r.t?sups('SP4').filter(s=>Math.sign(s.p.change)===dir).length:0)}}}
  // ===== family decisions and the calculated false-failure bound =============================================================
  let total=0;for(const f of Object.values(fam)){decide(f);total+=f.bound}
  return {fam,total}}
// Family decision (pure; unit-tested in fidelity-states.test.js). Insufficient evidence is never a pass:
//  - an item in INSUFF_DATA or INSUFF_DESIGN never adds to the pass count;
//  - FAIL: an individually tested part with passes below 95% of its evaluable items, or any group FAIL;
//  - otherwise INSUFFICIENT if items without verification (no data, or judged together by a group that cannot tell the behaviour
//    from its absence) exceed 10% of the family, if any group is INSUFFICIENT, or if nothing at all was verified;
//  - PASS only when none of these applies.
// bound: the individual part exactly (Poisson-binomial over independently tested items) when no item can lack data, otherwise
// the union bound sum f_i (valid under any dependence); plus every group's allowance.
function decide(f){const tested=f.items.filter(i=>i.state!=='INSUFF_DESIGN'),ins=tested.filter(i=>i.state==='INSUFF_DATA').length,ev=tested.length-ins,
    pass=tested.filter(i=>i.state==='PASS').length,fail=tested.filter(i=>i.state==='FAIL').length,unver=sum(f.groups.map(g=>g.unverified||0));
  let state='PASS';if(ev&&pass<0.95*ev)state='FAIL';f.groups.forEach(g=>{if(g.state==='FAIL')state='FAIL'});
  const verified=ev>0||f.groups.some(g=>g.state==='PASS'&&!g.unverified);
  if(state==='PASS'&&(ins+unver>INSUFF_LIMIT*f.items.length||f.groups.some(g=>g.state==='INSUFFICIENT')||!verified))state='INSUFFICIENT';
  const fs=tested.map(i=>i.f||0);let bInd=0;if(fs.some(x=>x>0))bInd=f.dataInsuff?sum(fs):pbTail(fs);
  f.bound=bInd+sum(f.groups.map(g=>g.alpha||0));Object.assign(f,{state,n:f.items.length,tested:tested.length,design:f.items.length-tested.length,insuffData:ins,unverified:unver,evaluable:ev,pass,fail});return f}
module.exports={decide,evaluate,ALPHA,GRID,FAMILY_BUDGET,INSUFF_LIMIT,K_PER_MATERIAL};
