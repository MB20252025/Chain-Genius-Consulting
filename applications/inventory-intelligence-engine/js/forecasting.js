/* Chain Genius – Inventory Intelligence Engine v0.6
 * forecasting.js
 * Demand forecasting: methods, rolling back-tests, trend and seasonality tests, uncertainty ranges, recommendations.
 * Plain script (no build step). Load order in index.html: calculations → forecasting → app → excel-import.
 */
const FM={mean:(h,k)=>Array(k).fill(mean(h)),ma3:(h,k)=>Array(k).fill(mean(h.slice(-3))),ma6:(h,k)=>Array(k).fill(mean(h.slice(-6))),wma3:(h,k)=>{const [a,b,c]=h.slice(-3).reverse();return Array(k).fill((3*a+2*b+c)/6)},
 trend:(h,k)=>{const n=h.length,mx=(n-1)/2,my=mean(h);let sxy=0,sxx=0;h.forEach((y,i)=>{sxy+=(i-mx)*(y-my);sxx+=(i-mx)**2});const b=sxx?sxy/sxx:0,a=my-b*mx;return Array.from({length:k},(_,j)=>Math.max(0,a+b*(n+j)))}},
 FMIN={mean:3,ma3:3,ma6:6,wma3:3,trend:6,seasonal:24},FNAME={mean:'Average of all months',ma3:'3-month moving average',ma6:'6-month moving average',wma3:'Weighted 3-month average (3-2-1)',trend:'Linear trend',seasonal:'Seasonal index × level (EXPERIMENTAL)'};
/* X1 WP6 (owner D6, 21 Nov 2026): a missing demand month is UNKNOWN, never 0. SUPERSEDED in part by Stage 3B Phase 3 (owner rules D–F,
 * 25 Nov 2026; stage3-design/stage3b/phase3/): the forecast no longer uses only the last unbroken run of months. Every usable month is
 * kept at its true CALENDAR position (x.hc, null = missing); nothing is filled in or squeezed together; every product's forecast starts
 * the month after the GLOBAL boundary (the last month with data anywhere in the workbook).
 * How each method meets the calendar (FMIN = least usable months):
 *  - mean (3): the average of the usable months; their order does not matter, so gaps are safe.
 *  - ma3 / wma3 (3), ma6 (6): need the 3 or 6 calendar months just before the month forecast all recorded; otherwise the method is not
 *    used for that forecast (never averaged across a gap, which would make it a different method).
 *  - trend (6): straight line fitted to the usable months at their calendar positions (elapsed time), extended to the months forecast.
 *  - seasonal (24, experimental): month-of-year indices from the usable months at their calendar months; level and trend as above.
 * When the months used have no gap (the usual case) the original arithmetic runs unchanged (identical results, proven); positions
 * only matter when there are gaps. A gap alone never refuses a forecast. SUPERSEDED (owner decision 27 Nov 2026): the single 6-month
 * product gate is removed; each method keeps its own minimum (FMIN), a product is forecast when at least one method can calculate
 * (3 usable months), and every result carries its reliability level (levels, tier, tierWhy) so limited reliability is stated. Missing months at the end widen the uncertainty range (it grows with the distance from the last recorded
 * month) and lower confidence one level. */
const calObs=x=>{const hc=Array.isArray(x.hc)?x.hc:(x.h||[]),ix=[];hc.forEach((v,i)=>{if(v!==null&&v!==undefined)ix.push(i)});
 if(!ix.length)return {n:0,p:[],v:[],gaps:0,trail:0,lead:hc.length,T:0,M:hc.length};const a=ix[0],b=ix[ix.length-1];
 return {n:ix.length,p:ix.map(i=>i-a),v:ix.map(i=>hc[i]),gaps:hc.slice(a,b+1).filter(v=>v===null).length,trail:hc.length-1-b,lead:a,T:hc.length-a,M:hc.length,a}},
 gapTxt=G=>[G.gaps?G.gaps+' missing month(s) inside the history':'',G.trail?G.trail+' missing month(s) at the end':''].filter(Boolean).join(' and ')+' are unknown, not zero, and are left as gaps (never filled in); the forecast still starts the month after the last month in the workbook';
const ols=h=>{const n=h.length,mx=(n-1)/2,my=mean(h);let sxy=0,sxx=0;h.forEach((y,i)=>{sxy+=(i-mx)*(y-my);sxx+=(i-mx)**2});const b=sxx?sxy/sxx:0;return {a:my-b*mx,b}};
const olsP=(P,V)=>{const n=V.length,mx=mean(P),my=mean(V);let sxy=0,sxx=0;V.forEach((y,i)=>{sxy+=(P[i]-mx)*(y-my);sxx+=(P[i]-mx)**2});const b=sxx?sxy/sxx:0;return {a:my-b*mx,b}};
function seasn(h,lm){const n=h.length;if(n<24)return null;const o=ols(h),fl=0.1*mean(h)+1e-9,t=Array(12).fill(0),c=Array(12).fill(0);h.forEach((v,i)=>{const tr=Math.max(fl,o.a+o.b*i),m=((lm-(n-1-i))%12+12)%12;t[m]+=v/tr;c[m]++});const raw=t.map((v,m)=>v/(c[m]||1)),mu=mean(raw)||1,idx=raw.map(v=>v/mu);return {idx,det:Math.max(...idx)-Math.min(...idx)>.3}}
/* seasonal indices from months at their calendar positions (Phase 3; used only when the months have gaps) */
function seasnP(P,V,moy){const n=V.length;if(n<24)return null;const o=olsP(P,V),fl=0.1*mean(V)+1e-9,t=Array(12).fill(0),c=Array(12).fill(0);V.forEach((v,i)=>{const tr=Math.max(fl,o.a+o.b*P[i]),m=moy(P[i]);t[m]+=v/tr;c[m]++});const raw=t.map((v,m)=>v/(c[m]||1)),mu=mean(raw)||1,idx=raw.map(v=>v/mu);return {idx,det:Math.max(...idx)-Math.min(...idx)>.3}}
const WIN={ma3:3,ma6:6,wma3:3};
/* forecast kk months starting at relative calendar position t from the usable months before t; null = the method cannot be used */
function fnC(k,O,t,kk,moy){let j=0;while(j<O.n&&O.p[j]<t)j++;const P=O.p.slice(0,j),V=O.v.slice(0,j);if(!j)return null;
 if(P[j-1]===t-1&&P[j-1]-P[0]===j-1){/* no gap in the months used and none before t: the original arithmetic, unchanged */
  if(k!=='seasonal')return FM[k](V,kk);const l=moy(t-1),q=seasn(V,l);if(!q)return Array(kk).fill(mean(V));const o=ols(V);return Array.from({length:kk},(_,i)=>Math.max(0,(o.a+o.b*(V.length+i))*q.idx[(l+1+i)%12]))}
 if(k==='mean')return Array(kk).fill(mean(V));
 if(WIN[k]){const w=WIN[k],need=Array.from({length:w},(_,i)=>t-w+i);if(!need.every(q=>P.includes(q)))return null;const W=need.map(q=>V[P.indexOf(q)]);return FM[k](W,kk)}
 const R0=P.map(q=>q-P[0]),t0=t-P[0];
 if(k==='trend'){const o=olsP(R0,V);return Array.from({length:kk},(_,i)=>Math.max(0,o.a+o.b*(t0+i)))}
 if(k==='seasonal'){const q=seasnP(R0,V,r=>moy(r+P[0]));if(!q)return Array(kk).fill(mean(V));const o=olsP(R0,V);return Array.from({length:kk},(_,i)=>Math.max(0,(o.a+o.b*(t0+i))*q.idx[moy(t+i)]))}
 return null}
function fcast(x,lastMs){
  /* which methods the gap actually excludes: only those whose own months just before the forecast start include a missing month (owner
    decision 27 Nov 2026: the earlier blanket wording said such methods were excluded even when none was) */
 const gapMeth=out=>out.length?`; ${(q=>q.length>1?q.slice(0,-1).join(', ')+' and '+q[q.length-1]:q[0])(out.map(k=>'the '+FNAME[k].toLowerCase()))} ${out.length>1?'are':'is'} not used, because ${out.length>1?'their':'its'} months just before the forecast start include a missing month`:'; no method is left out because of the gap: each can still use the months it needs';
 const O=calObs(x),n=O.n,h=O.v,bm=new Date(lastMs).getUTCMonth(),moy=r=>((bm-(O.T-1-r))%12+12)%12,G={gaps:O.gaps,trail:O.trail},
 start=isFinite(lastMs)?(d=>Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1))(new Date(lastMs)):null;
 const MINN=Math.min(...Object.values(FMIN));if(n<MINN)return {n,ok:false,gaps:G.gaps,trail:G.trail,lead:O.lead,start,levels:Object.fromEntries(Object.keys(FMIN).map(k=>[k,'insufficient'])),why:`fewer than ${MINN} usable months of history: no method can calculate a forecast`+(G.gaps||G.trail?' ('+gapTxt(G)+')':'')};
 const full=!G.gaps&&!G.trail,sn=full?seasn(h,moy(O.T-1)):seasnP(O.p,h,moy),det=!!(sn&&sn.det);
 const na={};const meth=Object.keys(FM).filter(k=>{if(n<FMIN[k]){na[k]=`needs at least ${FMIN[k]} usable months (${n} available)`;return false}if(fnC(k,O,O.T,1,moy)===null){na[k]=`needs the ${WIN[k]} calendar months before the forecast start all recorded`;return false}return true});if(det)meth.push('seasonal');else na.seasonal=n<24?'needs at least 24 usable months':'no seasonal pattern detected';
 /* Back-test: every compared method is tested on the SAME months (the last W observations from where all of them can forecast).
    Owner decision 27 Nov 2026: a method must not stop the others being tested. If the compared methods share fewer than 3 test months,
    the method with the fewest testable months of its own (the longest-history one first) is left out of the comparison, repeatedly,
    keeping the largest shared set; a method left out stays usable only as "calculated, untested" and is never chosen over a tested one.
    With 3+ shared months nothing is left out, so the result is exactly the original rule: every gap-free series of 9+ months, except
    24–26 months with a detected seasonal pattern (seasonal, which needs 24 before its first test month, is then left out instead of
    leaving every method untested). */
 const W=Math.max(3,Math.min(6,CFG.fcTest||6)),btSet=M=>{const s0=Math.max(det&&M.includes('seasonal')?24:Math.max(...M.map(k=>FMIN[k])),n-W),out=[];let sk=0;for(let j=s0;j<n;j++){const t=O.p[j],pr=M.map(k=>{const r=fnC(k,O,t,1,moy);return r?r[0]:null});if(pr.some(v=>v===null)){sk++;continue}out.push({j,t,pr})}return {tg:out,sk}};
 let M=meth.slice(),B=btSet(M),cmpM=M,cmpB=B;
 while(cmpB.tg.length<3&&M.length>1){const own=M.map(k=>[k,btSet([k]).tg.length]).sort((a,b)=>a[1]-b[1]||FMIN[b[0]]-FMIN[a[0]]);M=M.filter(k=>k!==own[0][0]);B=btSet(M);if(B.tg.length>cmpB.tg.length){cmpM=M;cmpB=B}}
 const tg=cmpB.tg,skipped=cmpB.sk,bt={},untested=meth.filter(k=>!cmpM.includes(k));
 cmpM.forEach((k,mi)=>{let ae=0,ac=0,bs=0,se=0,p=0;tg.forEach(g=>{const fv=g.pr[mi],a=h[g.j];ae+=Math.abs(fv-a);ac+=a;bs+=fv-a;se+=(fv-a)**2;p++});bt[k]={wape:ac&&p?ae/ac:null,bias:ac&&p?bs/ac:null,rmse:p?Math.sqrt(se/p):null,pts:p}});
 untested.forEach(k=>{bt[k]={wape:null,bias:null,rmse:null,pts:0}});
 let best=meth[0];meth.forEach(k=>{if(bt[k].wape!=null&&(bt[best].wape==null||bt[k].wape<bt[best].wape-.005))best=k});
 const fv=fnC(best,O,O.T,12,moy),rm=bt[best].rmse!=null?bt[best].rmse:sd(h),rec12=h.filter((v,i)=>O.p[i]>=O.T-12),mu=mean(full?h.slice(-12):rec12),bd=j=>1.28*rm*Math.sqrt(1+(j+1+G.trail)/n),hi=fv.map((v,j)=>v+bd(j)),lo=fv.map((v,j)=>Math.max(0,v-bd(j))),rel=mu?rm/mu:null,unc=n<12||rel==null?'High':rel<.1?'Low':rel<.2?'Medium':'High';
 const P=O.p,mx=full?(n-1)/2:mean(P),my=mean(h);let sxy=0,sxx=0;h.forEach((y,i)=>{sxy+=(P[i]-mx)*(y-my);sxx+=(P[i]-mx)**2});const b=sxx?sxy/sxx:0,a=my-b*mx,sse=h.reduce((q,y,i)=>q+(y-a-b*P[i])**2,0),se=n>2&&sxx?Math.sqrt(sse/(n-2)/sxx):0,tt=se?b/se:0,tp=my?b/my*100:0,trend=n>=8&&Math.abs(tt)>2.2?(b>0?'Rising':'Falling'):'No significant trend';
 let wb=null;if(x.fc&&x.fc.length===n&&x.fc.every(v=>typeof v==='number')&&tg.length){let ae=0,ac=0;tg.forEach(g=>{ae+=Math.abs(x.fc[g.j]-h[g.j]);ac+=h[g.j]});wb=ac?ae/ac:null}
 const warn=[];if(G.gaps||G.trail)warn.push(gapTxt(G)+gapMeth(Object.keys(WIN).filter(k=>na[k]&&/calendar months before the forecast start/.test(na[k]))));if(G.trail)warn.push(`the last recorded month is ${G.trail} month(s) before the forecast start, so the forecast reaches further from known demand and is less reliable`);if(skipped)warn.push(`${skipped} back-test month(s) skipped because a method could not be tested across a gap`);if(untested.length)warn.push(`${untested.map(k=>FNAME[k].toLowerCase()).join(', ')} not tested (${G.gaps?'a missing month or too little history before the test months':'too little history before the test months'}), so not compared with the other methods`);if(n<6)warn.push(`only ${n} usable months: only ${meth.map(k=>FNAME[k].toLowerCase()).join(', ')} can be calculated, and the result is of limited reliability`);if(n<12)warn.push('under 12 months of history');if(n<24)warn.push('no seasonality test possible (needs 24+ months)');if(bt[best].pts<6)warn.push('only '+bt[best].pts+' back-test points');
 const cf0=n>=24&&unc==='Low'?'High':n>=12&&unc!=='High'?'Medium':'Low',cf=G.trail?(cf0==='High'?'Medium':'Low'):cf0,sm=k=>fv.slice(0,k).reduce((q,v)=>q+v,0);
 /* reliability level of each method (Phase 3 follow-up, owner decision 27 Nov 2026): insufficient = cannot calculate; calculable = calculated,
    never tested (no earlier month to test against); limited = tested on 1–2 months (accuracy not meaningful); tested = 3+ back-test months;
    comparable = 6+ back-test months, the same months for every method, with 2+ methods tested (a reliable comparison). */
 const lv=k=>!bt[k]?(n<FMIN[k]?'insufficient':'not used'):bt[k].pts===0?'calculable':bt[k].pts<3?'limited':bt[k].pts>=6&&meth.filter(q=>bt[q].pts>=6).length>=2?'comparable':'tested',
  levels=Object.fromEntries(Object.keys(FMIN).map(k=>[k,lv(k)])),tier=levels[best],pb=bt[best].pts,
  tierWhy=tier==='calculable'?`calculated from ${n} usable month(s), but there is no earlier month to test it against, so its accuracy is unknown`:tier==='limited'?`tested on only ${pb} month(s), too few to judge its accuracy`:tier==='tested'?`tested on ${pb} months; ${meth.length<2?'only one method could be tested':'too few months for a reliable comparison between methods'}`:`every method tested on the same ${pb} months: the methods are compared reliably`;
 return {ok:true,n,gaps:G.gaps,trail:G.trail,lead:O.lead,start,meth,na,levels,tier,tierWhy,bt,best,f:fv,hi,lo,s3:sm(3),s6:sm(6),s12:sm(12),act12:(full?h.slice(-12):rec12).reduce((q,v)=>q+v,0),act12n:full?Math.min(12,n):rec12.length,trend,tp,tt,unc,rel,rm,wb,wbBest:bt[best].wape,seas:sn,warn,conf:cf,confWhy:'history '+n+' months; forecast error '+(rel==null?'n/a':f(rel*100)+'% of demand')+'; '+(warn.join('; ')||'no history warnings')}}
const recFor=(F,x)=>{const r=[],c3=F.f.slice(0,3).reduce((a,b)=>a+b,0)/3,fc=c3>0?x.av/(c3/DPM):null;
 if(F.trend==='Rising')r.push(`Demand rising ~${f(F.tp,1)}%/month: review safety stock and production plan upward`);if(F.trend==='Falling')r.push(`Demand falling ~${f(-F.tp,1)}%/month: avoid building stock; review reorder policy`);
 if(x.cv>CFG.y)r.push('Volatile demand: keep a buffer and review responsiveness');
 if(fc!=null&&fc<x.lt)r.push(`Available stock covers ${f(fc,1)}d at forecast demand, below ${f(x.lt,1)}d lead time: replenish`);else if(fc!=null&&fc>CFG.excess)r.push(`Covers ${f(fc)}d at forecast demand: slow replenishment`);else if(fc!=null&&!isFinite(fc))r.push('Stock cover not assessed: available stock is unknown (On_Hand_Qty or Allocated_Qty missing or invalid), so no replenishment advice can be given');/* X1 (21 Nov 2026): say why, never drop the advice silently */
 if(F.wb!=null&&F.wbBest!=null){if(F.wb>F.wbBest+.05)r.push(`Statistical method beat the existing forecast over the same ${F.bt[F.best].pts} months (WAPE ${f(F.wbBest*100)}% vs ${f(F.wb*100)}%): consider it as baseline`);else if(F.wb<F.wbBest-.05)r.push('Existing forecast outperformed the statistical methods: keep it as baseline')}
 return r.slice(0,3).join('; ')||'No change indicated'};
const fcAll=()=>R.fcm||(R.fcm=Object.fromEntries(R.fg.map(x=>{const F=fcast(x,R.months[R.months.length-1]);if(F.ok)F.rec=recFor(F,x);return [x.id,F]})));

const med=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
function fcCred(x,exp){const h=x.h,n=h.length,seen=new Set((x.hd||[]).filter(v=>exp.includes(v))),missing=Math.max(0,exp.length-seen.size),zeros=h.filter(v=>v<=0).length,
 md=med(h),mad=h.length?med(h.map(v=>Math.abs(v-md))):0,fl=h.length>=CFG.fcMinN&&mad>0?h.map(v=>Math.abs(v-md)/(1.4826*mad)>CFG.outZ):h.map(()=>false),cp=(q=>q.length===n?q:null)(Array.isArray(x.hc)?x.hc.map((v,i)=>v===null||v===undefined?-1:i).filter(i=>i>=0):[]),adj=(i,j)=>!cp||cp[j]-cp[i]===1/* P-009 (owner approval 28 Nov 2026): extreme months are neighbours only on the CALENDAR, so two extremes either side of a blank month are two outliers, not a run; without calendar positions the earlier rule applies */,out=fl.filter((b,i)=>b&&!(fl[i-1]&&adj(i-1,i))&&!(fl[i+1]&&adj(i,i+1))).length,shift=fl.filter(Boolean).length-out,madZero=h.length>=CFG.fcMinN&&mad===0&&h.some(v=>v!==md),nV=x.nV||0,fcMiss=n-nV,ins=n<CFG.fcMinN||nV<CFG.fcMinN,iss=[];
 if(n<CFG.fcAdeqN)iss.push('only '+n+' periods of history');if(missing)iss.push(missing+' missing period(s) in demand history');if(zeros)iss.push(zeros+' zero-demand period(s)');if(out)iss.push(out+' statistical outlier(s)');if(fcMiss>0)iss.push(fcMiss+' period(s) without a usable forecast');if(nV>=CFG.fcMinN&&nV<CFG.fcAdeqN)iss.push('only '+nV+' forecast/actual pairs');
 const dq=ins?'Insufficient':iss.length?'Limited':'Adequate',acc=x.wape==null?null:Math.max(0,(1-x.wape)*100),bias=x.bias==null?null:x.bias*100,band=CFG.fcBias,dir=bias==null?null:bias>band?'Over-forecast':bias<-band?'Under-forecast':'Balanced',
 sh=nV?(dir==='Over-forecast'?x.sgn:dir==='Under-forecast'?x.sgl:0)/nV*100:0,consistent=(dir==='Over-forecast'||dir==='Under-forecast')&&sh>=CFG.fcBiasShare,hiAcc=acc!=null&&acc>=CFG.fcHighAcc;
 const na=ins||acc==null,finding=ins?'Insufficient data to assess':acc==null?'Cannot assess: no demand in the compared periods':dir==='Balanced'?(hiAcc?'Unusually high accuracy – validate source':'Balanced'):(consistent?'Consistent '+dir.toLowerCase():'Biased overall, but not consistent period to period')+(dq==='Limited'?' (data limited)':'');
 const why=[],fix=[];let pts=0;if(n<24){why.push('The history is under 24 months, so seasonality cannot be tested.');fix.push('provide 24–36 months of demand history');pts++}if(dq==='Limited'){why.push('The data has gaps or irregularities ('+iss.join('; ')+').');fix.push('correct or explain the flagged periods');pts++}if(dq==='Insufficient'){why.push('There are too few periods to judge forecast quality.');fix.push('provide more months of paired forecasts and actuals');pts+=3}if(shift>0){why.push('Two or more consecutive months are extreme ('+shift+' periods: a possible level shift). They are not counted as outliers, so the outlier test cannot tell a lasting change in demand from a one-off run; this lowers confidence by one level.');fix.push('confirm whether demand changed permanently or the run was a one-off');pts++}if(hiAcc){why.push('Accuracy is unusually high, which can mean the forecasts were recorded after the fact.');fix.push('confirm when and how the forecasts were produced');pts++}
 return {n,expected:exp.length,missing,zeros,out,shift,madZero,nV,fcMiss,dq,iss,acc,bias,dir,consistent,share:sh,hiAcc,finding,verdict:na?'Cannot assess':hiAcc?'Very high (verify)':acc>=85?'Good':acc>=70?'Fair':'Poor',conf:pts===0?'High':pts===1?'Medium':'Low',confWhy:(why.join(' ')||'The history is complete and varied, and accuracy is not unusually high.')+(madZero?' Outlier detection was not applied: demand is mostly constant (median absolute deviation is zero), so no month could be tested as an outlier. This is informational and does not change confidence.':''),confFix:fix.join('; ')}}
const fcCredAll=()=>R.fcc||(R.fcc=Object.fromEntries(R.fg.map(x=>{const c=fcCred(x,R.months),F=fcAll()[x.id];c.wb=F&&F.ok?F.wb:null;c.wbBest=F&&F.ok?F.wbBest:null;c.beats=c.wb!=null&&c.wbBest!=null&&c.wbBest>0&&c.wb<0.5*c.wbBest;return [x.id,c]})));

/* Stage 3C Phase 1 C (ROADMAP.md, frozen 28 Nov 2026): demand profiles. SHADOW ONLY: nothing in the approved calculations reads
 * them; they are computed only when asked for (CGEngine.profiles()), never inside analyse(). Version: CGProfile.ALG.
 * Window: from the first month with demand above 0 to the global last month, at most the last 24. U = window months with a usable
 * value (a recorded 0 counts; a blank or an excluded duplicate month does not; under the customer's "blanks mean zero" answer a
 * blank after the first sale and before the last recorded month counts as 0 here only; blank months after the last recorded month
 * always stay unknown: Round 6, 30 Nov 2026). D = months in U above 0. ADI = |U|/|D|; CV2 = (s/mean)^2 of the quantities
 * above 0 (s with n-1), leaving out isolated outlier months (CV2 including them is kept as cv2raw). Labels need |U| >= 12 and
 * |D| >= 4 (otherwise "Too little history": nothing is forced into a category). Thresholds 1.32 / 0.49 (Syntetos-Boylan) are for
 * labels and explanation only. Outliers, level shifts and seasonality are judged on CALENDAR positions (never across a blank as if
 * the months were adjacent), on log(1 + demand). */
const CGProfile=(()=>{
 const ALG='stage3c-p1-v1',
  TH=Object.freeze({adi:1.32,cv2:0.49,minU:12,minD:4,win:24,newM:6,fadeMin:5,fadeAdi:4,collapse:0.25,outZ:3.5,outRatio:Math.LN2,outScaleMin:0.05,
   tShift:4,rhoShift:0.8,minShift:0.2,sideMin:4,alphaSeas:0.01,ampSeas:0.1,seasMinN:24,tTrend:3,trendYear:0.1}),
  SEG={smooth:'Fast & steady',erratic:'Variable',intermittent:'Occasional',lumpy:'Occasional'};
 const avg=a=>a.reduce((q,v)=>q+v,0)/a.length,median=a=>{const s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2},
  /* median of the first n entries of a reusable buffer (small neighbour sets; no allocation) */
  BUF=new Float64Array(16),medN=(b,n)=>{for(let i=1;i<n;i++){const x=b[i];let j=i-1;while(j>=0&&b[j]>x){b[j+1]=b[j];j--}b[j+1]=x}const m=n>>1;return n%2?b[m]:(b[m-1]+b[m])/2},
  sdev=a=>{if(a.length<2)return null;const m=avg(a);return Math.sqrt(a.reduce((q,v)=>q+(v-m)*(v-m),0)/(a.length-1))};
 const gammln=x=>{const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];let y=x,t=x+5.5;t-=(x+0.5)*Math.log(t);let s=1.000000000190015;for(let j=0;j<6;j++)s+=c[j]/++y;return -t+Math.log(2.5066282746310005*s/x)};
 const betacf=(a,b,x)=>{const F=1e-300,qab=a+b,qap=a+1,qam=a-1;let c=1,d=1-qab*x/qap;if(Math.abs(d)<F)d=F;d=1/d;let h=d;
  for(let m=1;m<=300;m++){const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<F)d=F;c=1+aa/c;if(Math.abs(c)<F)c=F;d=1/d;h*=d*c;
   aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<F)d=F;c=1+aa/c;if(Math.abs(c)<F)c=F;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<3e-12)break}return h};
 const betai=(a,b,x)=>{if(x<=0)return 0;if(x>=1)return 1;const bt=Math.exp(gammln(a+b)-gammln(a)-gammln(b)+a*Math.log(x)+b*Math.log(1-x));return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b};
 /* upper tail probability of an F(d1, d2) statistic */
 const fP=(f,d1,d2)=>!(f>0)?1:betai(d2/2,d1/2,d2/(d2+d1*f));
 const ols=(X,Y)=>{const n=Y.length,mx=avg(X),my=avg(Y);let sxy=0,sxx=0;for(let i=0;i<n;i++){sxy+=(X[i]-mx)*(Y[i]-my);sxx+=(X[i]-mx)*(X[i]-mx)}const b=sxx?sxy/sxx:0,a=my-b*mx;let sse=0;for(let i=0;i<n;i++){const e=Y[i]-a-b*X[i];sse+=e*e}return {a,b,sse,se:n>2&&sxx?Math.sqrt(sse/(n-2)/sxx):0}};
 /* profile(hc, o): hc = monthly demand at calendar positions (null = blank); o.excluded = indices of excluded duplicate months;
    o.blank = 'zero' when the customer's answer for this product is that blanks mean zero sales; o.th = threshold overrides (tests). */
 function profile(hc,o){
  o=o||{};const th=o.th?Object.assign({},TH,o.th):TH,M=hc.length,exl=Array.isArray(o.excluded)?o.excluded.filter(i=>Number.isInteger(i)&&i>=0&&i<M):[],exA=new Uint8Array(M);exl.forEach(i=>{exA[i]=1});
  const ex={size:new Set(exl).size,has:i=>exA[i]===1};
  const v=new Array(M);for(let i=0;i<M;i++){const x=hc[i];v[i]=typeof x!=='number'||!(x>=0)||x===Infinity||exA[i]?null:x}
  let first=-1;for(let i=0;i<M;i++)if(v[i]!==null&&v[i]>0){first=i;break}
  /* Round 6 (owner instruction 30 Nov 2026, "Resolve the blank-month conflict"): the customer's "blanks mean zero" answer applies only
     to blank months BETWEEN recorded months (after the first sale and before the last recorded month). Months after the last recorded
     month (product rows that stopped arriving) always stay unknown, whatever the answer: they are never zero and cannot trigger Fading. */
  let last=-1;for(let i=M-1;i>=0;i--)if(v[i]!==null){last=i;break}
  let filled=0;if(o.blank==='zero'&&first>=0)for(let i=first+1;i<last;i++)if(v[i]===null&&!ex.has(i)){v[i]=0;filled++}
  const w0=first<0?Math.max(0,M-th.win):Math.max(first,M-th.win),W=M-w0;let U=0,D=0,gap=0,longest=0;
  for(let i=w0;i<M;i++){if(v[i]===null){gap++;if(gap>longest)longest=gap}else{gap=0;U++;if(v[i]>0)D++}}
  let missLast6=0;for(let i=Math.max(0,M-6);i<M;i++)if(v[i]===null)missLast6++;
  let trailingMissing=0;for(let i=M-1;i>=0&&v[i]===null;i--)trailingMissing++;
  const P={alg:ALG,months:M,first,window:{from:w0,months:W},U,D,blankAsZero:filled,excluded:ex.size,adi:null,cv2:null,cv2raw:null,pattern:null,
   segment:null,why:'',coverage:W?U/W:0,longestGap:longest,missLast6,trailingMissing,reliability:null,flags:[],outliers:[],shift:null,seasonal:null,trend:null};
  if(first<0){P.segment='Too little history';P.why='no month with demand above zero';P.reliability='insufficient';return P}
  /* usable months from the first sale, at calendar positions */
  const pos=[],val=[];for(let i=first;i<M;i++)if(v[i]!==null){pos.push(i);val.push(v[i])}
  const lg=val.map(x=>Math.log(1+x));
  /* calendar-aware outliers: a month above 0 compared with the median of the recorded months above 0 within 3 calendar months */
  const at=new Int32Array(M+7).fill(-1);for(let j=0;j<pos.length;j++)at[pos[j]+3]=j;const res=[],rj=[];
  for(let j=0;j<pos.length;j++){if(val[j]<=0)continue;let c=0;for(let d=-3;d<=3;d++){if(!d)continue;const k=at[pos[j]+d+3];if(k>=0&&val[k]>0)BUF[c++]=lg[k]}
   if(c>=3){res.push(lg[j]-medN(BUF,c));rj.push(j)}}
  let isOut=new Set();
  if(res.length>=6){const sc=Math.max(th.outScaleMin,1.4826*median(res.map(Math.abs))),f1=new Set(),fl=new Set(),big=r=>Math.abs(r)/sc>th.outZ&&Math.abs(r)>=th.outRatio;res.forEach((r,q)=>{if(big(r))f1.add(pos[rj[q]])});
   /* second pass: a candidate is compared again without the other candidates among its neighbours (two spikes close together
      must not hide each other or make a normal month look extreme) */
   f1.forEach(p=>{const j=at[p+3];let c=0;for(let d=-3;d<=3;d++){if(!d||f1.has(p+d))continue;const k=at[p+d+3];if(k>=0&&val[k]>0)BUF[c++]=lg[k]}if(c>=2&&big(lg[j]-medN(BUF,c)))fl.add(p)});
   /* two flagged months next to each other on the calendar are a run (a possible level shift), not outliers */
   fl.forEach(p=>{if(!fl.has(p-1)&&!fl.has(p+1))isOut.add(p)})}
  P.outliers=[...isOut].sort((a,b)=>a-b);
  const nzW=[],nzWall=[];for(let i=w0;i<M;i++)if(v[i]!==null&&v[i]>0){nzWall.push(v[i]);if(!isOut.has(i))nzW.push(v[i])}
  const cv=a=>{const s=sdev(a),m=a.length?avg(a):0;return s===null||!m?null:(s/m)*(s/m)};
  P.adi=D?U/D:null;P.cv2=cv(nzW);P.cv2raw=cv(nzWall);
  const labelled=U>=th.minU&&D>=th.minD;
  if(labelled&&P.cv2!==null)P.pattern=P.adi<=th.adi?(P.cv2<=th.cv2?'smooth':'erratic'):(P.cv2<=th.cv2?'intermittent':'lumpy');
  P.reliability=!P.pattern?'insufficient':P.coverage>=0.8&&longest<=2&&missLast6<=1?'reliable':'caution';
  /* lifecycle */
  const isNew=first>=M-th.newM;let fading=null;
  {let z=0,lastPos=-1;for(let i=M-1;i>=0;i--){if(v[i]===null)continue;if(v[i]===0)z++;else{lastPos=i;break}}
   if(lastPos>=0&&z){const before=[];for(let i=lastPos;i>=first&&before.length<th.win;i--)if(v[i]!==null)before.push(v[i]);const Db=before.filter(x=>x>0).length,adiB=Db?before.length/Db:Infinity;
    if(Db>=th.minD&&z>=Math.max(th.fadeMin,Math.ceil(th.fadeAdi*adiB)))fading=`the last ${z} recorded months are all zero, after regular demand`}
   if(!fading){/* the last 6 recorded months against the typical (median) recorded month in the 18 before them */
    const l6=[],pr=[];for(let i=M-1;i>=first;i--){if(v[i]===null)continue;if(l6.length<6)l6.push(v[i]);else if(pr.length<18)pr.push(v[i])}
    const prD=pr.filter(x=>x>0).length;if(l6.length>=6&&pr.length>=8&&prD&&pr.length/prD<=th.adi){const mp=median(pr);if(mp>0&&avg(l6)<=th.collapse*mp)fading=`demand in the last 6 months averages ${Math.round(100*avg(l6)/mp)}% of the typical month before`}}}
  if(isNew){P.segment='New';P.why='first sale within the last '+th.newM+' months'}
  else if(!labelled){P.segment='Too little history';P.why=`${U} usable month(s) and ${D} with demand in the window; at least ${th.minU} and ${th.minD} are needed`}
  else if(fading){P.segment='Fading';P.why=fading}
  else if(P.pattern){P.segment=SEG[P.pattern];P.why=`ADI ${P.adi.toFixed(2)}, CV² ${P.cv2.toFixed(2)}: ${P.pattern}`}
  else{P.segment='Too little history';P.why='variability cannot be measured'}
  if(P.outliers.length)P.flags.push('outliers');
  /* trend, seasonality and level shifts: regular sellers only (ADI <= 1.32), not New or Fading, 12+ usable months */
  if((P.pattern==='smooth'||P.pattern==='erratic')&&P.segment!=='New'&&P.segment!=='Fading'){
   const X=[],Y=[];pos.forEach((p,j)=>{if(!isOut.has(p)){X.push(p);Y.push(lg[j])}});const n=Y.length;
   if(n>=12){let Ya=Y;
    if(n>=th.seasMinN&&X[n-1]-X[0]+1>=24){const o1=ols(X,Y),gs=new Float64Array(12),gq=new Float64Array(12),gc=new Uint16Array(12);let mu=0;
     for(let i=0;i<n;i++){const r=Y[i]-o1.a-o1.b*X[i],k=X[i]%12;gs[k]+=r;gq[k]+=r*r;gc[k]++;mu+=r}mu/=n;
     let g=0,ssb=0,ssw=0,mx=-Infinity,mn=Infinity;const gm=new Float64Array(12);for(let k=0;k<12;k++){if(!gc[k])continue;g++;gm[k]=gs[k]/gc[k];ssb+=gc[k]*(gm[k]-mu)*(gm[k]-mu);ssw+=gq[k]-gc[k]*gm[k]*gm[k];if(gm[k]>mx)mx=gm[k];if(gm[k]<mn)mn=gm[k]}
     const d1=g-1,d2=n-g-2;if(g>=10&&d2>=6&&ssw>0){const F=(ssb/d1)/(ssw/d2),amp=(mx-mn)/2,p=amp>=th.ampSeas?fP(F,d1,d2):null;
      /* p is calculated only when the amplitude is large enough to matter (otherwise not seasonal whatever p is) */
      P.seasonal={F,p,amp:Math.exp(amp)-1,detected:p!==null&&p<th.alphaSeas};if(P.seasonal.detected){P.flags.push('seasonal');Ya=Y.map((y,i)=>y-gm[X[i]%12])}}}
    /* level shift: the best split with 4+ usable months each side; a step must fit clearly better than a straight line */
    const S1=new Float64Array(n+1),S2=new Float64Array(n+1);for(let i=0;i<n;i++){S1[i+1]=S1[i]+Ya[i];S2[i+1]=S2[i]+Ya[i]*Ya[i]}const lin=ols(X,Ya),side=th.sideMin;let best=null;
    for(let j=side;j<=n-side;j++){const nL=j,nR=n-j,sL=S1[j],sR=S1[n]-sL,qL=S2[j],qR=S2[n]-qL,sse=(qL-sL*sL/nL)+(qR-sR*sR/nR),d=sR/nR-sL/nL,s=Math.sqrt(Math.max(sse,1e-12)/(n-2)),t=Math.abs(d)/(s*Math.sqrt(1/nL+1/nR));
     if(!best||t>best.t)best={j,t,sse,d}}
    if(best){const ratio=Math.exp(best.d)-1;P.shift={at:X[best.j],t:best.t,fit:lin.sse>0?best.sse/lin.sse:1,change:ratio,detected:best.t>=th.tShift&&best.sse<=th.rhoShift*lin.sse&&Math.abs(ratio)>=th.minShift};
     if(P.shift.detected)P.flags.push(ratio>0?'level-shift-up':'level-shift-down')}
    if(!(P.shift&&P.shift.detected)){const tt=lin.se?lin.b/lin.se:0;P.trend={perMonth:Math.exp(lin.b)-1,t:tt,detected:Math.abs(tt)>=th.tTrend&&Math.abs(lin.b)*12>=th.trendYear};if(P.trend.detected)P.flags.push(lin.b>0?'trend-up':'trend-down')}}}
  return P}
 /* profiles for an analysed result: one per finished good, with that product's excluded duplicate months and blank-month answer.
    pol(id) returns 'zero' or 'unknown'. Memoised per result and answer set, so asking twice costs nothing. */
 const memo=typeof WeakMap!=='undefined'?new WeakMap():null;
 function forResult(r,pol,polKey){
  if(!r||!Array.isArray(r.fg))return null;const key=String(polKey||'');if(memo){const m=memo.get(r);if(m&&m.key===key)return m.out}
  const ix={};(r.months||[]).forEach((t,i)=>{ix[+t]=i});const exc={};(r.dups||[]).forEach(g=>{if(g.status==='excluded'&&ix[+g.month]!==undefined)(exc[g.sku]||(exc[g.sku]=[])).push(ix[+g.month])});
  const products={},seg={},rel={};r.fg.forEach(x=>{const hc=Array.isArray(x.hc)?x.hc:[];const p=profile(hc,{excluded:exc[x.id],blank:pol?pol(x.id):'unknown'});products[x.id]=p;seg[p.segment]=(seg[p.segment]||0)+1;rel[p.reliability]=(rel[p.reliability]||0)+1});
  const out=Object.freeze({alg:ALG,policy:key,products,segments:seg,reliability:rel,count:r.fg.length});if(memo)memo.set(r,{key,out});return out}
 /* noData(hc, o) (owner decision 4, Round 5, 29 Nov 2026: missing-data review warning; review wording only). How many consecutive
    months at the end of the workbook have no data at all for this product. A month "has data" when a quantity arrived (0 included) or
    when its rows arrived and were excluded as duplicates (o.excluded). Read from the raw history, before any blank-month answer, so the
    count is the same whatever the answer. It is a review prompt only: it changes no profile, segment, forecast or replenishment figure,
    and the missing months are never counted as zero demand. The count clears as soon as a month with data arrives. */
 function noData(hc,o){o=o||{};const M=Array.isArray(hc)?hc.length:0,ex=new Set((Array.isArray(o.excluded)?o.excluded:[]).filter(i=>Number.isInteger(i)&&i>=0&&i<M)),
   has=i=>ex.has(i)||(typeof hc[i]==='number'&&hc[i]>=0&&hc[i]!==Infinity);let n=0;for(let i=M-1;i>=0&&!has(i);i--)n++;
  return {months:n,lastWithData:n===M?null:M-1-n,active:n>0,never:M>0&&n===M}}
 /* noData for every finished good of an analysed result, with each product's excluded duplicate months (as forResult) */
 function noDataForResult(r){if(!r||!Array.isArray(r.fg))return null;const ix={};(r.months||[]).forEach((t,i)=>{ix[+t]=i});const exc={};(r.dups||[]).forEach(g=>{if(g.status==='excluded'&&ix[+g.month]!==undefined)(exc[g.sku]||(exc[g.sku]=[])).push(ix[+g.month])});
  const out={};r.fg.forEach(x=>{out[x.id]=noData(Array.isArray(x.hc)?x.hc:[],{excluded:exc[x.id]})});return out}
 return Object.freeze({ALG,TH,profile,forResult,fP,noData,noDataForResult})
})();

/* Stage 3C Phase 2 M1 (ROADMAP.md Phase 2 scope, frozen 28 Nov 2026): SHADOW inventory recommendations for finished goods.
 * Nothing approved reads these figures; they are computed only when asked for (CGEngine.shadow()), never inside analyse(), and
 * the approved reorder point, safety stock and excess stay exactly as they are. Version: CGShadow.VER.
 * Per product, by its demand profile (CGProfile):
 *  - Fast & steady / Variable: lead-time demand = the APPROVED forecast summed over the lead time; its uncertainty is MEASURED: the
 *    chosen method is re-run from up to 8 earlier calendar origins (only months known at each origin) and the error of its
 *    total over K = round(lead time in months) is recorded (root mean square), scaled by sqrt(lead time / K) (variance grows
 *    with time). With fewer than 3 such origins the one-month back-test error x sqrt(lead
 *    time) is used and the figure is marked "estimated". Lead-time variability (days) is added as (daily demand x spread)^2.
 *    Variable (erratic) products: the buffer is at least the product's own empirical lead-time quantile (skewed demand).
 *  - Occasional (intermittent, lumpy): demand rate from SBA (Syntetos-Boylan approximation, alpha 0.1); reorder point = the
 *    empirical 95th percentile of the product's own recorded lead-time totals (overlapping windows), never below the mean, so no
 *    normal-distribution assumption is made for sparse demand (12+ windows needed; otherwise SBA mean x lead time + normal
 *    buffer, marked "estimated").
 *  - New: no automatic safety stock (roadmap); reorder point = recent average x lead time, marked "estimated".
 *  - Fading: safety stock 0 and no reorder suggestion; flagged for review.
 *  - Too little history: no shadow policy (the approved figures stand), with the reason.
 * Shadow excess: stock above the forecast demand for the excess window (CFG.excess days) plus shadow safety stock.
 * Suggested order (for a person to approve): when stock position <= reorder point, enough to reach reorder point + one month of
 * forecast demand. Shortage risk: available stock below forecast lead-time demand. */
const CGShadow=(()=>{
 /* FADING STAGE 1 switch (owner authorisation 29 Nov 2026, "Fading Stage 1 - Execute the Approved Work"; FADING-STAGE1-SPEC-v3.md
    section 8). true: suspected Fading products get the Stage 1 policy (shadow only). false: exactly stage3c-p2-v4 (the version string
    follows the switch, so forecast-history method sets stay distinct). */
 const FADING_S1=true;
 const VER=FADING_S1?'stage3c-p2-v5-fading-s1':'stage3c-p2-v4',SBA_A=0.1,MAXO=8;
 /* inverse standard normal (Acklam), for what-if service levels; 95% uses CFG.z so the comparison with approved figures is like for like */
 const invN=p=>{const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572],c=[-0.007784894002430293,-0.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783],d=[0.007784695709041462,0.3224671290700398,2.445134137142996,3.754408661907416];
  if(p<=0||p>=1)return NaN;const pl=0.02425;let q,r;if(p<pl){q=Math.sqrt(-2*Math.log(p));return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)}
  if(p<=1-pl){q=p-0.5;r=q*q;return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1)}q=Math.sqrt(-2*Math.log(1-p));return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)};
 const zOf=s=>Math.abs(s-0.95)<1e-9?CFG.z:invN(s);
 /* SBA on the recorded months (blank months skipped, never zero): per-period demand rate */
 function sba(v){let z=null,p=null,q=1;for(const y of v){if(y>0){if(z===null){z=y;p=q}else{z+=SBA_A*(y-z);p+=SBA_A*(q-p)}q=1}else q++}return z===null?0:(1-SBA_A/2)*z/p}
 /* TSB (Teunter-Syntetos-Babai): demand probability updated every period, so the rate decays when demand stops */
 function tsb(v,a,b){a=a||0.1;b=b||0.1;let z=null,pr=null;for(const y of v){if(z===null){if(y>0){z=y;pr=1}continue}pr+=b*((y>0?1:0)-pr);if(y>0)z+=a*(y-z)}return z===null?0:z*pr}
 /* share of demand served (fill rate; ROADMAP-AMENDMENT-A1): with order quantity Q per cycle, the expected shortage per cycle must
    not exceed (1 - target) x Q. Normal demand: sigma x G(k), G = standard normal loss function. Skewed or sparse demand: the
    product's own lead-time totals (Porras & Dekker's empirical method: overlapping lead-time windows of the history). */
 const erf=x=>{const t=1/(1+0.3275911*Math.abs(x)),y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x);return x>=0?y:-y};
 const lossG=k=>Math.exp(-k*k/2)/Math.sqrt(2*Math.PI)-k*(1-0.5*(1+erf(k/Math.SQRT2)));
 const kFill=(sig,Q,b)=>{if(!(sig>0))return 0;const T=(1-b)*Q;if(!(T>0))return 4;let lo=-4,hi=8;for(let i=0;i<60;i++){const m=(lo+hi)/2;if(sig*lossG(m)>T)lo=m;else hi=m}return hi};
 const sEmp=(w,Q,b)=>{const T=(1-b)*Q,esc=s=>w.reduce((a,v)=>a+Math.max(0,v-s),0)/w.length;if(esc(0)<=T)return 0;let lo=0,hi=Math.max(...w);for(let i=0;i<60;i++){const m=(lo+hi)/2;if(esc(m)>T)lo=m;else hi=m}return hi};
 /* Willemain, Smart & Schwarz (2004) bootstrap for sparse demand: lead-time totals built from months drawn at random from the
    product's own history, each non-zero month jittered (x + Z sqrt(x), at least 1), so totals can exceed anything seen so far.
    Seeded from the product identifier: the same data always gives the same answer. */
 const boot=(v,K,id,n)=>{let h=2166136261;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);let a=h>>>0;const r=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
  const nz=()=>{let u=0;while(!u)u=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*r())},out=new Array(n);for(let i=0;i<n;i++){let s=0;for(let j=0;j<K;j++){const x=v[Math.floor(r()*v.length)];s+=x>0?Math.max(1,Math.round(x+nz()*Math.sqrt(x))):0}out[i]=s}return out};
 /* candidate methods for the shadow selection (each from the recorded months before an origin; returns the forecasts for months
    1..k). Croston (1972); SBA; TSB; simple exponential smoothing at two smoothing weights; damped-trend Holt (Gardner &
    McKenzie 1985; alpha 0.3, beta 0.1, phi 0.9). All published, simple, explainable. */
 const croston=v=>{let z=null,p=null,q=1;for(const y of v){if(y>0){if(z===null){z=y;p=q}else{z+=SBA_A*(y-z);p+=SBA_A*(q-p)}q=1}else q++}return z===null?0:z/p};
 const ses=(v,a)=>{if(!v.length)return 0;let l=v[0];for(let i=1;i<v.length;i++)l+=a*(v[i]-l);return l};
 const damped=(v,k)=>{const n=v.length;if(n<3)return new Array(k).fill(n?v[n-1]:0);let l=v[0],b=v[1]-v[0];for(let i=1;i<n;i++){const l0=l;l=0.3*v[i]+0.7*(l+0.9*b);b=0.1*(l-l0)+0.9*0.9*b}const o=[];let ph=0;for(let h=1;h<=k;h++){ph+=Math.pow(0.9,h);o.push(Math.max(0,l+ph*b))}return o};
 const CAND={sba:(v,k)=>new Array(k).fill(sba(v)),tsb:(v,k)=>new Array(k).fill(tsb(v)),croston:(v,k)=>new Array(k).fill(croston(v)),ses2:(v,k)=>new Array(k).fill(Math.max(0,ses(v,0.2))),ses5:(v,k)=>new Array(k).fill(Math.max(0,ses(v,0.5))),damped:(v,k)=>damped(v,k)};
 const CNAME={sba:'SBA',tsb:'TSB',croston:'Croston',ses2:'exponential smoothing (0.2)',ses5:'exponential smoothing (0.5)',damped:'damped trend'};
 const quant=(a,q)=>{const s=a.slice().sort((x,y)=>x-y),i=(s.length-1)*q,lo=Math.floor(i),hi=Math.ceil(i);return s[lo]+(s[hi]-s[lo])*(i-lo)};
 /* one product. x: finished good of the analysed result; F: its approved forecast (fcAll); P: its profile; lastMs: boundary */
 function policy(x,F,P,lastMs,o){
  o=o||{};const fill=o.measure!=='cycle',svc=o.service||0.95,z=zOf(svc),rev=Math.max(0,+o.reviewDays||0),ltD=x.lt>0?x.lt+rev:x.lt,why=[],out={id:x.id,segment:P?P.segment:null,service:svc,ver:VER,policy:null,basis:null,estimated:false,why,reviewDays:rev};
  if(rev)why.push(`protection covers the lead time plus a ${rev}-day review period`);
  if(!(ltD>0)||!P){out.basis='none';why.push(!(ltD>0)?'no usable lead time':'no demand profile');return out}
  const L=ltD/DPM,K=Math.max(1,Math.round(L)),dayOf=m=>m/DPM,cost=x.cost,av=x.av,pos=x.pos,ltS=x.ltS||0;
  const fin=(ltd,ss,extra)=>{const rop=ltd+ss,mon=extra.month,needEx=extra.exNeed;out.ltDemand=ltd;out.ss=ss;out.rop=rop;out.monthDemand=mon;
   const moq=MOQ,pack=PACK;let q=isFinite(pos)&&pos<=rop&&!extra.noOrder?Math.max(0,Math.ceil(rop+Math.max(mon,mon*rev/DPM)-pos)):0;
   if(q>0&&moq>q){why.push(`order raised to the minimum order quantity ${moq}`);q=moq}if(q>0&&pack>0&&q%pack){q=Math.ceil(q/pack)*pack;why.push(`order rounded up to whole packs of ${pack}`)}out.order=q;out.orderValue=isFinite(cost)?out.order*cost:null;
   out.exQty=isFinite(av)?Math.max(0,av-needEx):null;out.exVal=out.exQty!==null&&isFinite(cost)?out.exQty*cost:null;out.shortRisk=isFinite(av)?av<ltd:null;
   out.ssVal=isFinite(cost)?ss*cost:null;out.policy=extra.noOrder?'run down':'reorder point';return out};
  const inp=(o.inputs&&o.inputs[x.id])||{},MOQ=+(o.moq!==undefined?o.moq:inp.moq!==undefined?inp.moq:x.moq)||0,PACK=+(o.pack!==undefined?o.pack:inp.pack)||0,seg=P.segment,qOf=mon=>Math.max(mon,mon*rev/DPM,MOQ,PACK);out.measure=fill?'share of demand served':'cycle service';
  /* launch plan (optional Products columns Launch_Month, Launch_Expected_Monthly_Demand, Launch_Ramp_Profile; owner approval 28 Nov
     2026): for a product with no sales yet, or a New one, the plan sets expected demand; once sales arrive it is blended with them
     (weight k/(k+3) on the average of the k months sold). No automatic safety stock for new products (roadmap). */
  const lp=o.inputs&&o.inputs[x.id]&&o.inputs[x.id].launch;
  if(lp&&(seg==='New'||seg==='Too little history')){const hc=x.hc||[],T=hc.length,li=lp.monthIndex===null||lp.monthIndex===undefined?T:lp.monthIndex,ramp=lp.ramp&&lp.ramp.length?lp.ramp:[1],age=Math.max(0,T-li),sold=hc.slice(Math.max(0,li)).filter(q=>q!==null),k=sold.length,
    own=k?sold.reduce((a,b)=>a+b,0)/k:0,w=k/(k+3),plan=m=>lp.expected*(ramp[Math.min(ramp.length-1,Math.max(0,m))]),ltd=(()=>{let s=0;for(let i=0;i<Math.ceil(L);i++)s+=(w*own+(1-w)*plan(age+i))*Math.max(0,Math.min(1,L-i));return s})(),mon=w*own+(1-w)*plan(age);
   out.basis='launch plan';out.estimated=true;why.push(`launch plan: ${lp.expected}/month${ramp.length>1?` with ramp-up ${ramp.map(r=>Math.round(r*100)+'%').join(', ')}`:''}${k?`, blended with ${k} month(s) of sales (weight ${Math.round(w*100)}% on sales)`:', no sales yet'}; no automatic safety stock`);
   return fin(ltd,0,{month:mon,exNeed:mon*CFG.excess/DPM})}
  if(seg==='Too little history'){out.basis='none';why.push('too little history for a shadow policy ('+P.why+'); the approved figures stand');return out}
  /* FADING STAGE 1 (shadow only; spec v3 P1-P7). A suspected product (segment 'Fading', detection unchanged) is stocked with the
     unchanged Occasional policy (24-month bootstrap), floored by the engine-calculated approved policy (x.ropR / x.ssR, never the
     workbook's ropU / ssU): SS = max(occ.ss, ssR, ropR - occ.ltDemand), ROP = occ.ltDemand + SS, with the normal order suggestion.
     o.fadingStage1 === false gives the stage3c-p2-v4 branch below (analysis and tests only). */
  if(seg==='Fading'&&FADING_S1&&o.fadingStage1!==false){
   const occ=policy(x,F,Object.assign({},P,{segment:'Occasional'}),lastMs,o);
   if(occ.rop===undefined){out.basis='none';why.push('suspected fading, but no occasional policy could be calculated ('+occ.why.join('; ')+'); the approved figures stand');return out}
   const ltd=occ.ltDemand,fr=isFinite(x.ropR),fs=isFinite(x.ssR),ss=Math.max(occ.ss,fs?x.ssR:-Infinity,fr?x.ropR-ltd:-Infinity),zm=/last (\d+) recorded months/.exec(P.why||''),cm=/averages (\d+)%/.exec(P.why||'');
   out.basis='suspected fading';out.fadingStage1={occRop:occ.rop,occSs:occ.ss,ropR:fr?x.ropR:null,ssR:fs?x.ssR:null,floorBinds:ss>occ.ss+1e-9};
   why.push(zm?`Demand may be fading: ${zm[1]} recorded months with no sales after regular demand`:`Demand may be fading: sales down to ${cm?cm[1]:'?'}% of the typical month`);
   if(zm&&+zm[1]>=12)why.push('12 or more months without sales');
   why.push('Stocked as an occasional seller, never below the approved reorder point; please review whether to keep stocking it');
   if(!fr||!fs){out.floorMissing=true;why.push('the approved '+(!fr&&!fs?'reorder point and safety stock are':!fr?'reorder point is':'safety stock is')+' not calculable, so that floor is skipped: please check this product')}
   else if(ss>occ.ss+1e-9)why.push(`safety stock raised from ${occ.ss.toFixed(1)} to ${ss.toFixed(1)} so neither the approved reorder point (${x.ropR.toFixed(1)}) nor the approved safety stock (${x.ssR.toFixed(1)}) is undercut`);
   occ.why.forEach(w=>why.push('occasional policy: '+w));
   return fin(ltd,ss,{month:occ.monthDemand,exNeed:occ.monthDemand*CFG.excess/DPM+ss})}
  if(seg==='Fading'){out.basis='fading';why.push('demand is fading ('+P.why+'): no safety stock and no reorder suggestion; review whether to keep stocking it');
   /* the approved forecast is kept: on the replay, TSB (alpha 0.1) decayed too slowly and was 18% worse for fading products */
   const rec=F&&F.ok?F.f[0]:0;return fin(rec*L,0,{month:rec,exNeed:rec*CFG.excess/DPM,noOrder:true})}
  if(seg==='New'){const v=(x.hc||[]).filter(q=>q!==null&&q>0),m=v.length?v.slice(-3).reduce((a,b)=>a+b,0)/Math.min(3,v.length):0;out.basis='new';out.estimated=true;
   why.push(`new product: reorder point = recent average (${m.toFixed(1)}/month) x lead time; no automatic safety stock`);return fin(m*L,0,{month:m,exNeed:m*CFG.excess/DPM})}
  /* method selection (Stage 3C Phase 2, brought forward from Phase 3 by owner decision 28 Nov 2026; shadow only): the approved
     method, SBA and TSB are re-run from the same earlier calendar origins (only months known at each origin); the error of each
     one's lead-time total is measured. An alternative replaces the approved method only when its mean absolute lead-time error
     is at least 10% lower over 3+ origins (it must earn its place). */
  const sel=(()=>{if(!F||!F.ok)return null;const O=calObs(x),bm=new Date(lastMs).getUTCMonth(),moy=r=>((bm-(O.T-1-r))%12+12)%12,hc=x.hc||[],off=O.a||0,c={approved:[]};Object.keys(CAND).forEach(k=>{c[k]=[]});
   for(let t=O.T-K,n=0;t>=FMIN[F.best]&&n<MAXO;t--){const need=[];for(let j=0;j<K;j++)need.push(O.p.indexOf(t+j));if(need.some(i=>i<0))continue;const f=fnC(F.best,O,t,K,moy);if(!f)continue;
    const as=need.reduce((a,i)=>a+O.v[i],0),past=hc.slice(off,off+t).filter(q=>q!==null),sc=Math.sqrt(L/K);c.approved.push((f.reduce((a,b)=>a+b,0)-as)*sc);Object.keys(CAND).forEach(k=>{c[k].push((CAND[k](past,K).reduce((a,b)=>a+b,0)-as)*sc)});n++}
   const mae=a=>a.length?a.reduce((q,v)=>q+Math.abs(v),0)/a.length:null,m={};Object.keys(c).forEach(k=>{m[k]=mae(c[k])});let pick='approved';
   /* selection v3 (adaptive; Stage 3C Phase 2, 28 Nov 2026): an alternative must have (1) a mean absolute lead-time error at least
      10% lower than the approved method's over 4+ earlier origins AND (2) a lower error over the 3 MOST RECENT origins, so a method
      that was good before a change in behaviour does not take over after it. Seasonal or level-shift flags keep the approved method. */
   /* (3) except for intermittent demand (whose 3-month averages are too noisy for this test, and where the replay showed it removes
      real gains), a recent change of level (the last 3 recorded months differ from the 9 before by more than 30%) keeps the approved method:
      the faster approved methods follow the change; (4) lumpy demand needs a 25% margin (its lead-time errors are very noisy). */
   const flat=!P.flags.some(f=>f==='seasonal'||/^level-shift/.test(f)),rec=k=>mae(c[k].slice(0,3)),rv=hc.filter(q=>q!==null),l3=rv.slice(-3),p9=rv.slice(-12,-3),av=a=>a.length?a.reduce((q,v)=>q+v,0)/a.length:0,
    moved=P.pattern!=='intermittent'&&p9.length>=6&&av(p9)>0&&Math.abs(av(l3)/av(p9)-1)>0.3,margin=0.9,lumpy=P.pattern==='lumpy';
   /* (4) lumpy demand keeps the approved method: on three seeds every alternative rule tried made lumpy products worse (+2.7% to +5.0%) */
   /* (5) Occasional products keep the approved method (owner decision 29 Nov 2026, after the per-product review: no deployable guard
      kept the gain and caught the regressions). o.selection===false turns selection off everywhere (analysis tools only). */
   const noSel=seg==='Occasional'||(o&&o.selection===false);
   if(flat&&!moved&&!lumpy&&!noSel&&c.approved.length>=4)Object.keys(CAND).forEach(k=>{if(m[k]!==null&&m[k]<=margin*m.approved&&rec(k)<rec('approved')&&m[k]<m[pick])pick=k});return {pick,mae:m,n:c.approved.length,err:c[pick]}})();
  if(sel)out.selection={method:sel.pick==='approved'?F.best:sel.pick,mae:sel.mae,origins:sel.n,rule:seg==='Occasional'?'v4: Occasional keeps the approved method':'v3: 10% lower over 4+ origins and lower over the last 3'};
  if(seg==='Occasional'){const v=(x.hc||[]).slice(P.first>=0?P.first:0).filter(q=>q!==null),rate=sel&&sel.pick!=='approved'?CAND[sel.pick](v,1)[0]:sel&&F&&F.ok?F.f[0]:sba(v),win=[];
   if(sel)why.push(`demand rate by ${sel.pick==='approved'?'the approved method ('+F.best+')':CNAME[sel.pick]}, chosen on lead-time error over ${sel.n} earlier forecasts`);
   for(let i=0;i+K<=v.length;i++){let s=0;for(let j=0;j<K;j++)s+=v[i+j];win.push(s*L/K)}
   /* with the approved method kept, its own month-by-month forecast is summed over the lead time (not its first month times the lead time) */const mean=(!sel||sel.pick==='approved')&&F&&F.ok?F.f.slice(0,Math.ceil(L)+1).reduce((a,b,i)=>a+b*Math.max(0,Math.min(1,L-i)),0):rate*L;out.basis='occasional';out.rate={sba:rate,tsb:tsb(v)};
   if(win.length>=12&&fill){const bs=boot(v.slice(-24),K,x.id,1000).map(t=>t*L/K),q=Math.max(mean,sEmp(bs,qOf(rate),svc),quant(bs,svc));why.push(`occasional demand: reorder point ${q.toFixed(1)} keeps expected shortages within ${Math.round(100*(1-svc)*10)/10}% of each order, judged on 1,000 bootstrap lead-time totals from the last ${Math.min(24,v.length)} months (Willemain bootstrap, no normal assumption)`);
    return fin(mean,Math.max(0,q-mean),{month:rate,exNeed:rate*CFG.excess/DPM+Math.max(0,q-mean)})}
   if(win.length>=12){const q=Math.max(mean,quant(win,svc));why.push(`occasional demand: reorder point = the ${Math.round(svc*100)}th percentile of ${win.length} past lead-time totals (${q.toFixed(1)}); demand rate by SBA ${rate.toFixed(2)}/month`);
    return fin(mean,Math.max(0,q-mean),{month:rate,exNeed:rate*CFG.excess/DPM+Math.max(0,q-mean)})}
   const s=v.length>1?Math.sqrt(v.reduce((a,b)=>a+(b-rate)*(b-rate),0)/(v.length-1)):0,ss=fill?Math.max(0,kFill(s*Math.sqrt(L),qOf(rate),svc)*s*Math.sqrt(L)):z*s*Math.sqrt(L);out.estimated=true;why.push(`occasional demand with only ${win.length} past lead-time totals: SBA rate x lead time with a normal buffer (estimated)`);
   return fin(mean,ss,{month:rate,exNeed:rate*CFG.excess/DPM+ss})}
  /* regular sellers: approved forecast; measured lead-time error */
  if(!F||!F.ok){out.basis='none';why.push('no approved forecast');return out}
  const altV=sel&&sel.pick!=='approved'?CAND[sel.pick]((x.hc||[]).filter(q=>q!==null),Math.ceil(L)+1):null,alt=altV?altV[0]:null,fk=altV||F.f.slice(0,Math.ceil(L)+1),ltd=fk.reduce((a,b,i)=>a+b*Math.max(0,Math.min(1,L-i)),0);
  if(alt!==null)why.push(`${CNAME[sel.pick]} replaces ${F.best}: its lead-time error over ${sel.n} earlier forecasts is ${Math.round(100*(1-sel.mae[sel.pick]/sel.mae.approved))}% lower, and lower over the last 3`);
  const O=calObs(x),bm=new Date(lastMs).getUTCMonth(),moy=r=>((bm-(O.T-1-r))%12+12)%12,e=[];
  for(let t=O.T-K,c=0;t>=FMIN[F.best]&&c<MAXO;t--){const need=[];for(let j=0;j<K;j++)need.push(O.p.indexOf(t+j));if(need.some(i=>i<0))continue;const f=fnC(F.best,O,t,K,moy);if(!f)continue;
   const fs=f.reduce((a,b)=>a+b,0),as=need.reduce((a,i)=>a+O.v[i],0);e.push((fs-as)*Math.sqrt(L/K));c++}
  if(alt!==null){e.length=0;sel.err.forEach(v=>e.push(v))}
  let sig;if(e.length>=3){sig=Math.sqrt(e.reduce((a,b)=>a+b*b,0)/e.length);why.push(`lead-time error measured from ${e.length} earlier forecasts of ${alt!==null?CNAME[sel.pick]:F.best} (${sig.toFixed(1)} units over ${ltD.toFixed(0)} days)`)}
  else{sig=(F.rm||0)*Math.sqrt(L);out.estimated=true;why.push(`only ${e.length} earlier lead-time forecasts could be checked: one-month error x sqrt(lead time) (estimated)`)}
  const dd=ltd/ltD,tot=Math.sqrt(sig*sig+(dd*ltS)*(dd*ltS)),mon0=alt!==null?alt:F.f[0];let ss=fill?Math.max(z*tot,kFill(tot,qOf(mon0),svc)*tot):z*tot;out.basis='forecast';
  /* the replay showed the demand-served formula alone under-protects regular products (measured errors miss within-month variation), so the cycle-service buffer is the floor */
  if(fill&&kFill(tot,qOf(mon0),svc)>z)why.push(`safety stock raised so expected shortages stay within ${Math.round(100*(1-svc)*10)/10}% of each order of about ${qOf(mon0).toFixed(0)} (normal loss function)`);
  /* Variable (erratic) demand is skewed: the normal buffer is not allowed to fall below the product's own empirical lead-time
     quantile over the last 24 recorded months (12+ overlapping windows needed) */
  if(seg==='Variable'){const v=(x.hc||[]).filter(q=>q!==null).slice(-24),win=[];for(let i=0;i+K<=v.length;i++){let s=0;for(let j=0;j<K;j++)s+=v[i+j];win.push(s*L/K)}
   if(win.length>=12){const q=fill?Math.max(sEmp(win,qOf(mon0),svc),quant(win,svc)):quant(win,svc);if(q-ltd>ss){why.push(`variable demand: buffer raised to the ${Math.round(svc*100)}th percentile of ${win.length} past lead-time totals (${q.toFixed(1)})`);ss=q-ltd}}}out.ltErr=sig;out.ltErrN=e.length;if(ltS)why.push(`lead-time spread ${ltS.toFixed(1)} days added`);
  return fin(ltd,ss,{month:alt!==null?alt:F.f[0],exNeed:F.f.slice(0,Math.ceil(CFG.excess/DPM)+1).reduce((a,b,i)=>a+b*Math.max(0,Math.min(1,CFG.excess/DPM-i)),0)+ss})}
 /* blended lead-time spread (Stage 3C Phase 2 M2.2; design simulated in Stage 3C planning): per material, its own spread (sample SD
    of its received orders' lead times) weighted w = (n-1)/(n-1+4) towards a pooled supplier estimate sqrt(pooled absolute SD x
    pooled relative SD x the material's own mean lead time). Fewer than 8 pooled differences at the supplier: the portfolio-wide
    pool ("estimated"); no lead-time history: 20% of the stated lead time ("assumed"). obs: [{m: material, s: supplier, d: days}] */
 function ltBlend(obs,stated){const by={},sup={};obs.forEach(r=>{if(!(r.d>=0))return;(by[r.m]||(by[r.m]={s:r.s,v:[]})).v.push(r.d)});
  const pool=list=>{let a=0,b=0,n=0;list.forEach(m=>{const v=by[m].v;if(v.length<2)return;const mu=v.reduce((p,q)=>p+q,0)/v.length;v.forEach(d=>{a+=(d-mu)*(d-mu);if(mu>0)b+=((d-mu)/mu)*((d-mu)/mu)});n+=v.length-1});return n?{abs:Math.sqrt(a/n),rel:Math.sqrt(b/n),n}:{abs:0,rel:0,n:0}};
  Object.keys(by).forEach(m=>{(sup[by[m].s]||(sup[by[m].s]=[])).push(m)});const all=pool(Object.keys(by)),sp={};Object.keys(sup).forEach(k=>{sp[k]=pool(sup[k])});const out={};
  new Set([...Object.keys(by),...Object.keys(stated||{})]).forEach(m=>{const e=by[m],v=e?e.v:[],n=v.length,mu=n?v.reduce((p,q)=>p+q,0)/n:(stated||{})[m];
   if(!n){out[m]={sd:mu>0?0.2*mu:0,basis:'assumed',n:0,why:'no lead-time history: 20% of the stated lead time (assumed)'};return}
   const own=n>1?Math.sqrt(v.reduce((p,q)=>p+(q-mu)*(q-mu),0)/(n-1)):0,w=(n-1)/(n-1+4),ps=sp[e.s]&&sp[e.s].n>=8?sp[e.s]:all,basis=sp[e.s]&&sp[e.s].n>=8?'supplier pool':'portfolio pool (estimated)',pooled=Math.sqrt(ps.abs*ps.rel*mu),sd=w*own+(1-w)*pooled;
   out[m]={sd,own,pooled,w,n,basis,mean:mu,why:`lead-time spread ${sd.toFixed(1)} days: ${Math.round(w*100)}% own (${own.toFixed(1)} from ${n} orders), ${Math.round((1-w)*100)}% ${basis} (${pooled.toFixed(1)})`}});return out}
 /* raw materials (shadow): lead-time demand = recent usage x lead time; usage spread from the usage history; lead-time spread from
    ltBlend; buffer = max(cycle buffer, demand-served buffer); minimum order quantity from the Materials sheet */
 function rmPolicy(x,lb,o){o=o||{};const svc=o.service||0.95,z=zOf(svc),why=[],out={id:x.id,type:'RM',ver:VER,service:svc,why};
  if(!(x.lt>0)||x.m===null||x.m===undefined||!isFinite(x.m)){out.basis='none';why.push('no usable lead time or usage; the approved figures stand');return out}
  const L=x.lt/DPM,u=(x.hc||[]).filter(q=>q!==null).slice(-24),mu=x.m,sdU=u.length>1?Math.sqrt(u.reduce((a,b)=>a+(b-mu)*(b-mu),0)/(u.length-1)):0,ltd=mu*L,lsd=lb?lb.sd:(x.ltS||0),dd=mu/DPM;
  const tot=Math.sqrt(sdU*sdU*L+(dd*lsd)*(dd*lsd)),Q=Math.max(mu,+x.moq||0),ss=Math.max(z*tot,o.measure==='cycle'?0:kFill(tot,Q,svc)*tot),rop=ltd+ss;
  out.basis='usage';out.ltDemand=ltd;out.ss=ss;out.rop=rop;out.ltSpread=lsd;out.ltSpreadBasis=lb?lb.basis:'approved (supplier-wide)';if(lb)why.push(lb.why);why.push(`usage ${mu.toFixed(1)}/month over ${x.lt.toFixed(0)} days; buffer for ${Math.round(svc*100)}% of demand served`);
  let q=isFinite(x.pos)&&x.pos<=rop?Math.max(0,Math.ceil(rop+mu-x.pos)):0;if(q>0&&+x.moq>q){q=+x.moq;why.push(`order raised to the minimum order quantity ${x.moq}`)}out.order=q;out.orderValue=isFinite(x.cost)?q*x.cost:null;
  out.ssVal=isFinite(x.cost)?ss*x.cost:null;out.exQty=isFinite(x.av)?Math.max(0,x.av-(mu*CFG.excess/DPM+ss)):null;out.exVal=out.exQty!==null&&isFinite(x.cost)?out.exQty*x.cost:null;out.shortRisk=isFinite(x.av)?x.av<ltd:null;return out}
 const memo=typeof WeakMap!=='undefined'?new WeakMap():null;
 /* all finished goods of an analysed result, with totals (the cash view). prof = CGProfile.forResult(...) */
 function forResult(r,F,prof,o){o=o||{};const key=[o.service||0.95,o.reviewDays||0,o.pack||0,o.measure||'fill',o.inputsKey||'',o.ltObs?o.ltObs.length:0,prof?prof.policy:'',o.fadingStage1===false?'s1off':''].join('|');if(memo){const m=memo.get(r);if(m&&m.key===key&&m.prof===prof)return m.out}
  const last=r.months[r.months.length-1],items={},tot={ss:0,ssApproved:0,ex:0,exApproved:0,order:0,shortRisk:0,policies:0,estimated:0};
  const lb=o.ltObs?ltBlend(o.ltObs,o.stated):null,rm={};(r.rm||[]).forEach(x=>{rm[x.id]=rmPolicy(x,lb&&lb[x.id],o)});
  r.fg.forEach(x=>{const p=policy(x,F[x.id],prof&&prof.products[x.id],last,o);items[x.id]=p;if(p.rop===undefined)return;tot.policies++;if(p.estimated)tot.estimated++;
   if(isFinite(x.cost)){tot.ss+=p.ss*x.cost;if(isFinite(x.ssR))tot.ssApproved+=x.ssR*x.cost;tot.ex+=p.exVal||0;if(isFinite(x.exVal))tot.exApproved+=x.exVal;tot.order+=p.orderValue||0}if(p.shortRisk)tot.shortRisk++});
  /* financially informed ranking (advisory): each product's cash effect (approved minus shadow safety stock £, and excess £ the shadow
     would not hold) against its shortage risk; shortage risks come first, then the largest cash release */
  const rank=Object.values(items).filter(p=>p.rop!==undefined).map(p=>{const x=r.fg.find(y=>y.id===p.id),cash=isFinite(x.cost)&&isFinite(x.ssR)?(x.ssR-p.ss)*x.cost:null;
   return {id:p.id,shortRisk:!!p.shortRisk,cashRelease:cash,orderValue:p.orderValue,excessValue:p.exVal}}).sort((a,b)=>(b.shortRisk-a.shortRisk)||((b.cashRelease||0)-(a.cashRelease||0)));
  tot.rmPolicies=Object.values(rm).filter(p=>p.rop!==undefined).length;tot.ssChange=tot.ss-tot.ssApproved;tot.exChange=tot.ex-tot.exApproved;tot.rmSs=Object.values(rm).reduce((a,p)=>a+(p.ssVal||0),0);tot.rmOrder=Object.values(rm).reduce((a,p)=>a+(p.orderValue||0),0);
  const out=Object.freeze({ver:VER,service:o.service||0.95,items,rm,totals:tot,ranking:rank});if(memo)memo.set(r,{key,prof,out});return out}
 return Object.freeze({VER,FADING_S1,CAND,croston,ses,damped,policy,rmPolicy,ltBlend,forResult,sba,tsb,invN,quant,lossG,kFill,sEmp,boot})
})();
