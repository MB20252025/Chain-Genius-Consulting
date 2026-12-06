// Independent checks of the FID-1R statistics (owner condition 7, 5 Dec 2026). Each exact calculation in tests/exact.js and
// tests/fidelity-lib.js is checked against a different method: brute-force enumeration, a finer numerical integration, or Monte
// Carlo simulation that calls the GENERATOR'S OWN draw functions (simulate.realise, simulate.leadDraw, rng NB) with independent
// streams. A check passes when the two methods agree within 4 standard errors of the Monte Carlo estimate (or to 1e-9 for exact
// comparisons). Nothing here writes into the repository.
//   NODE_PATH=<pinned test packages> node tests/synthetic/tools/check-exact.js [replicates=20000]
'use strict';
const E=require('../tests/exact'),St=require('../tests/stats'),S=require('../lib/simulate'),L=require('../tests/fidelity-lib'),{stream}=require('../lib/rng');
const R=+(process.argv[2]||20000);let pass=0,fail=0;const out=[];
const ok=(c,m)=>{c?pass++:fail++;out.push((c?'ok   ':'FAIL ')+m);console.log((c?'ok   ':'FAIL ')+m)};
const agree=(name,exact,obs,n)=>{const se=Math.sqrt(Math.max(exact*(1-exact),1/n)/n),z=(obs-exact)/se;ok(Math.abs(z)<=4,name+': exact '+exact.toExponential(3)+', simulated '+obs.toExponential(3)+' (n '+n+', z '+z.toFixed(2)+')')};
// 1. distribution primitives against brute-force enumeration
{const T=stream(1,'bf');for(let r=0;r<20;r++){const n=1+T.I(1,11),ps=[...Array(n)].map(()=>T.r()),ws=[...Array(n)].map(()=>T.I(-4,4)),d=E.weightedBernoulli(ps,ws),bf={};
   for(let m=0;m<1<<n;m++){let pr=1,s=0;for(let i=0;i<n;i++){if(m>>i&1){pr*=ps[i];s+=ws[i]}else pr*=1-ps[i]}bf[s]=(bf[s]||0)+pr}
   let e=0;d.p.forEach((v,i)=>e=Math.max(e,Math.abs(v-(bf[d.off+i]||0))));Object.keys(bf).forEach(k=>{if(k-d.off<0||k-d.off>=d.p.length)e=Math.max(e,bf[k])});if(r===19||e>1e-12)ok(e<1e-12,'weighted Bernoulli sum = enumeration over all outcomes (20 random cases, worst error '+e.toExponential(1)+')');if(e>1e-12)break}
 const a=E.dist(2,Float64Array.of(0.2,0.5,0.3)),b=E.power(a,5);let bf=new Float64Array(11);for(let m=0;m<243;m++){let x=m,s=0,p=1;for(let i=0;i<5;i++){p*=a.p[x%3];s+=x%3;x=Math.floor(x/3)}bf[s]+=p}
 ok(b.off===10&&b.p.every((v,i)=>Math.abs(v-bf[i])<1e-14),'n-fold convolution = enumeration');
 const rg=E.region(b,0.2);let lo=0,hi=0;b.p.forEach((v,i)=>{if(b.off+i<rg.lo)lo+=v;if(b.off+i>rg.hi)hi+=v});ok(lo<=0.1&&hi<=0.1&&Math.abs(lo+hi-rg.f)<1e-15&&(rg.lo-b.off===0||lo+b.p[rg.lo-b.off]>0.1),'acceptance region: each tail <= alpha/2, maximal, and its false-failure probability exact')}
// 2. DM1 numerical integration for the generator's negative binomial: convergence, then against the generator's own draws
{const T=stream(2,'nb');for(const [mu,cv] of [[20,0.3],[200,0.55],[2000,0.8],[600,0.3],[1500,0.45],[900,0.6],[520,0.35]]){const f1=E.nbCdf(mu,cv),f2=E.nbCdf(mu,cv,160000);let e=0;
   for(let x=0;x<=4*mu;x+=Math.max(1,Math.round(mu/100)))e=Math.max(e,Math.abs(f1(x)-f2(x)));
   const Lw=mu*(1-cv),Up=mu*(1+cv),p0=f1(Math.ceil(Lw)-1)+1-f1(Math.floor(Up));ok(e<1e-7,'NB distribution converges (mu '+mu+', CV '+cv+'): 20,000 vs 160,000 Simpson panels differ by at most '+e.toExponential(1)+' over 0-'+4*mu);
   let c=0;const n=200000;for(let i=0;i<n;i++){const v=T.NB(mu,cv);if(v<Lw||v>Up)c++}agree('DM1 NB share beyond one CV (mu '+mu+', CV '+cv+') vs generator draws',p0,c/n,n)}}
// 3. per-item false-failure probabilities: the exact f_i of each item against replicate series drawn by simulate.realise
{const W=S.world(require('../template/example-fidelity.json')),res=L.evaluate({W,R:null,def:require('../template/example-fidelity.json')},null,{only:['DM1','DM2','DM3','DM4','DM11']});
 for(const code of ['DM1','DM2','DM3','DM4']){const its=res.fam[code].items.filter(i=>i.test);let ef=0,fails=0,n=0;const T=stream(3,'rep-'+code);
   its.forEach(it=>{const pr=it.pr,mu=[...Array(S.MONTHS).keys()].map(t=>S.expected(pr,t,W.cal)),reps=Math.ceil(R/its.length)*4;ef+=it.f*reps;n+=reps;
     for(let r=0;r<reps;r++){const dem=mu.map((m,t)=>S.realise(T,pr,t,m,null));if(!it.test(dem))fails++}});
   // DM2's figure is a rigorous UPPER bound (rounding and cut-off allowances), so it is checked one-sided; the others are exact
   const se=Math.sqrt(ef),z=(fails-ef)/Math.max(se,1);
   if(code==='DM2')ok(z<=4,code+': item false failures over '+n+' replicate series: at most '+ef.toFixed(1)+' allowed by the bound, observed '+fails+' (the bound is conservative by a factor of '+(ef/Math.max(fails,1)).toFixed(1)+')');
   else ok(Math.abs(z)<=4,code+': item false failures over '+n+' replicate series: expected exactly '+ef.toFixed(1)+', observed '+fails+' (z '+z.toFixed(2)+')')}
 // DM11 groups: replicate groups with a fresh common driver each time, drawn by simulate.realise
 const f11=res.fam.DM11;Object.entries(f11.tests).forEach(([g,t])=>{const c=W.corr[g],cD=Math.sqrt(Math.log(1+c.driverCv*c.driverCv)),T=stream(4,'rep11-'+g),reps=4000;let s1=0,s2=0,out=0;
   for(let r=0;r<reps;r++){const Z=[...Array(S.MONTHS)].map(()=>T.N());let tot=0;for(let m=0;m<S.MONTHS;m++){const dm=t.ps.map((pr,i)=>S.realise(T,pr,m,S.expected(pr,m,W.cal),c,cD,Z)>=t.kk[m][i]);const k=dm.filter(Boolean).length,n=dm.length;tot+=k*(k-1)/2+(n-k)*(n-k-1)/2}
     s1+=tot;s2+=tot*tot;if(tot<t.rg.lo||tot>t.rg.hi)out++}
   const mean=s1/reps,v=s2/reps-mean*mean,em=E.mean(t.d);let ev=0;t.d.p.forEach((p,i)=>ev+=p*(t.d.off+i-em)**2);
   ok(Math.abs(mean-em)<=4*Math.sqrt(v/reps),'DM11 group '+g+' (rho '+c.rho+'): exact mean '+em.toFixed(1)+', simulated '+mean.toFixed(1));
   ok(Math.abs(v/ev-1)<=4*Math.sqrt(2/(reps-1))+0.02,'DM11 group '+g+': exact variance '+ev.toFixed(1)+', simulated '+v.toFixed(1));
   ok(out<=Math.max(3,4*Math.sqrt(t.rg.f*reps)+t.rg.f*reps),'DM11 group '+g+': '+out+' of '+reps+' replicates outside the acceptance region (exact rate '+t.rg.f.toExponential(1)+')')})}
// 4. supplier lead times: exact pmf of one lead against the generator's leadDraw, and the per-supplier sums
{const T0={def:{seed:7},cal:{snapDay:1095}};for(const [fam,p] of [['SP1',{statedDays:7,spread:0.08}],['SP2',{statedDays:30,bias:0.35,spread:0.06}],['SP1',{statedDays:55,spread:0.03}]]){
   const m={id:'CHK-'+fam+p.statedDays,sup:{family:fam,p}},fc=fam==='SP2'?1+p.bias:1,one=E.roundedNormal(p.statedDays*fc,p.statedDays*fc*p.spread,1),n=100000,cnt={};
   for(let i=0;i<n;i++){const l=S.leadDraw(T0,m,i,100).lead;cnt[l]=(cnt[l]||0)+1}let chi=0,df=0;one.p.forEach((q,i)=>{if(q*n>=5){const o=cnt[one.off+i]||0;chi+=(o-q*n)**2/(q*n);df++}});
   ok(St.chi2P(chi,Math.max(1,df-1))>1e-4,fam+' stated '+p.statedDays+': exact lead-time distribution vs '+n+' generator draws, chi-square '+chi.toFixed(1)+' on '+(df-1)+' d.f.');
   {let lo=one.off,a1=0;while(a1+one.p[lo-one.off]<=0.1){a1+=one.p[lo-one.off];lo++}let hi=one.off+one.p.length-1,a2=0;while(a2+one.p[hi-one.off]<=0.1){a2+=one.p[hi-one.off];hi--}
    let o=0;for(let i=0;i<n;i++){const l=S.leadDraw(T0,m,i,100).lead;if(l<lo||l>hi)o++}agree(fam+' stated '+p.statedDays+': share of leads outside the spread band '+lo+'-'+hi,a1+a2,o/n,n)}
   const d=E.power(one,48),rg=E.region(d,0.01);let out=0;const reps=20000;for(let r=0;r<reps;r++){let s=0;for(let i=0;i<48;i++)s+=S.leadDraw(T0,m,n+r*48+i,100).lead;if(s<rg.lo||s>rg.hi)out++}
   agree(fam+' stated '+p.statedDays+': sum of 48 leads outside a 1% exact region',rg.f,out/reps,reps)}
 // SP8 late share and SP3 tail probability
 {const p={statedDays:30,promiseShort:0.2,spread:0.06},m={id:'CHK-SP8',sup:{family:'SP8',p}},pr=Math.max(1,Math.round(30*0.8)),q=1-E.Phi((pr+0.5-30)/(30*0.06));let c=0;const n=100000;
  for(let i=0;i<n;i++)if(S.leadDraw(T0,m,i,100).lead>pr)c++;agree('SP8 share later than promised',q,c/n,n)}
 {const p={statedDays:20,qLate:0.1,lateMult:3,spread:0.08},m={id:'CHK-SP3',sup:{family:'SP3',p}},thr=Math.ceil(1.5*20),pn=1-E.Phi((thr-0.5-20)/(20*0.08)),q=0.1+0.9*pn;let c=0;const n=200000;
  for(let i=0;i<n;i++)if(S.leadDraw(T0,m,i,100).lead>=thr)c++;agree('SP3 share very late',q,c/n,n)}}
// 5. Freedman's inequality: a martingale whose probabilities depend on its own past never exceeds the limit more often than alpha
{const T=stream(5,'fr'),alpha=0.05,reps=4000;let ex=0;for(let r=0;r<reps;r++){let S1=0,W1=0;for(let i=0;i<400;i++){const p=Math.min(0.95,Math.max(0.02,0.3+0.002*S1*S1+0.2*Math.sin(i))),y=T.r()<p?1:0;S1+=y-p;W1+=p*(1-p)}if(!E.freedman(S1,W1,alpha).ok)ex++}
 ok(ex/reps<=alpha,'Freedman limit (dependent probabilities): exceeded in '+ex+' of '+reps+' runs at alpha '+alpha+' (must be at most '+alpha*reps+')')}
console.log('check-exact: '+pass+' agree, '+fail+' disagree');process.exitCode=fail?1:0;
