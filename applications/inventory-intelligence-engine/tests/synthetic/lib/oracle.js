// The order-by oracle (GS2-2): catalogue section 8, decision D-G4 (approved 5 Dec 2026).
// For each item at the snapshot, 1,000 joint futures are drawn from the TRUE processes: demand (with the products-move-together
// driver), the arrival of every scheduled receipt, and the lead time of a new order. In each future f the shortage day s_f is the
// first day on which cumulative requirement exceeds stock plus receipts arrived; an order placed on day t succeeds if it arrives
// by s_f, i.e. t <= L_f = s_f - lead_f. The true order-by date T95 is the latest t at which at least 95% of futures succeed:
// with the L_f sorted ascending, T95 = L_(N - ceil(0.95 N)), the 51st smallest of 1,000. T95 < 0 means "already late"; the
// success rate of ordering today is then recorded. No shortage within 365 days in a future gives L_f = infinity.
// The 95% service target, demand uncertainty and lead-time uncertainty are combined in one simulation; no lead-time percentile is used.
// Also recorded: the realised run-out date with no new orders, and the value of sales lost if no action is taken.
'use strict';
const {stream}=require('./rng');
const S=require('./simulate');
const H=365,N_PATHS=1000,TARGET=0.95;

// core decision step, shared by every item. req[t], arr[t] for t = 1..H (index 0 unused); leads[f] per future
function shortageDay(on,req,arr){let s=on;for(let t=1;t<=H;t++){s+=arr[t]-req[t];if(s<-1e-9)return t}return Infinity}
function t95(Ls){const n=Ls.length,a=Ls.slice().sort((x,y)=>x-y),k=n-Math.ceil(TARGET*n),v=a[k];
  const succ0=Ls.filter(L=>L>=0).length/n;return {T95:v===Infinity?null:Math.floor(v),beyondHorizon:v===Infinity,alreadyLate:v<0,successAtToday:succ0,
    band:v===Infinity?'later':v<=0?'act now':v<=14?'within 14 days':'later'}}
// independent brute-force version of the same decision, for the GS2-2 checks: tries every order day and counts successes by
// simulating stock day by day with the new order in place
function t95Brute(futures,from,to){let best=null;for(let t=from===undefined?-60:from;t<=(to===undefined?H:to);t++){let ok=0;
    for(const f of futures){const a=Math.max(1,t+f.lead);let s=f.on,okf=a>H?false:true;if(a<=H)for(let d=1;d<=H;d++){s+=f.arr[d];if(d===a)break;s-=f.req[d];if(s<-1e-9){okf=false;break}}
      if(a>H){okf=true;let s2=f.on;for(let d=1;d<=H;d++){s2+=f.arr[d]-f.req[d];if(s2<-1e-9){okf=false;break}}}if(okf)ok++}
    if(ok>=TARGET*futures.length)best=t}return best}

// per-future paths ---------------------------------------------------------------------------------------------------------
function futureDemand(W,pr,j){const st=stream(W.def.seed,'oracle-dem-'+pr.id+'-'+j),c=pr.corr?W.corr[pr.corr]:null,cDrv=c?Math.sqrt(Math.log(1+c.driverCv*c.driverCv)):0,Z=c?S.driverZ(W.def.seed,pr.corr,j):null;
  const out=[0];for(let m=S.HIST;m<S.MONTHS;m++){const q=S.realise(st,pr,m,pr.mu[m],c,cDrv,Z),d=S.daily(W,pr,m,q,'oracle-day-'+pr.id+'-'+j+'-'+m);out.push(...d)}return out}
// the business's finished-goods policy continued in one future, materials never limiting: production starts (day, qty) and completions
function fgFuture(W,pr,st0,openPR,dem,j){const snap=W.cal.snapDay,T=stream(W.def.seed,'oracle-pr-'+pr.id+'-'+j);let on=st0.on,open=0;
  const starts=[],comp=new Array(H+2).fill(0);
  openPR.forEach(o=>{open+=o.qty;if(o.actualStart!==undefined&&o.actualStart<=snap){const f=o.actualStart+o.dur-snap;if(f>=1&&f<=H)comp[f]+=o.qty}
    else{const s=Math.max(1,o.plannedStart-snap);starts.push({t:s,q:o.qty});const f=s+S.durDraw(W,pr,0,T);if(f<=H)comp[f]+=o.qty}});
  for(let t=1;t<=H;t++){on+=comp[t];open-=comp[t];on-=Math.min(on,dem[t]);let g=0;
    while(on+open<=pr.rop&&g++<5){const s=t+Math.max(1,pr.releaseAhead);starts.push({t:s,q:pr.lot});open+=pr.lot;const f=s+S.durDraw(W,pr,0,T);if(f<=H)comp[f]+=pr.lot}}
  return {starts,comp}}

function oracle(W,R,RU){const snap=W.cal.snapDay,ss=R.snapState,out={};
  const openPR=pr=>R.PRs.filter(o=>o.sku===pr.id&&o.releaseDay<=snap&&!(o.actualFinish!==undefined&&o.actualFinish<=snap));
  const openPO=m=>R.POs.filter(p=>p.mat===m.id&&p.orderDay<=snap&&p.arr.some(a=>a.day>snap));
  // demand paths and finished-goods futures, computed once per product and future
  const paths={},fgf={};
  W.prods.forEach(pr=>{paths[pr.id]=[];fgf[pr.id]=[];const op=openPR(pr);for(let j=0;j<N_PATHS;j++){const d=futureDemand(W,pr,j);paths[pr.id].push(d);fgf[pr.id].push(fgFuture(W,pr,ss.fg[pr.id],op,d,j))}});
  // products: requirement = demand; supply = open production orders; a new "order" = a production order released today
  W.prods.forEach(pr=>{const Ls=[],fut=[];
    for(let j=0;j<N_PATHS;j++){const req=paths[pr.id][j],arr=new Array(H+1).fill(0),T=stream(W.def.seed,'oracle-new-'+pr.id+'-'+j);
      // existing open orders only (the futures' own new orders are not counted as supply for the decision)
      openPR(pr).forEach(o=>{const f=o.actualStart!==undefined&&o.actualStart<=snap?o.actualStart+o.dur-snap:Math.max(1,o.plannedStart-snap)+S.durDraw(W,pr,0,stream(W.def.seed,'oracle-open-'+o.id+'-'+j));if(f>=1&&f<=H)arr[f]+=o.qty});
      const lead=1+S.durDraw(W,pr,0,T),s=shortageDay(ss.fg[pr.id].on,req,arr);Ls.push(s-lead);fut.push({on:ss.fg[pr.id].on,req,arr,lead})}
    out[pr.id]=Object.assign({item:pr.id,type:'product'},t95(Ls),realisedProduct(W,R,pr,openPR(pr)));out[pr.id]._fut=fut});
  // materials: requirement = parents' production starts x quantity per unit x (1 + TRUE scrap); supply = open POs
  W.mats.forEach(m=>{const Ls=[],fut=[],parents=W.prods.filter(pr=>m.parents.includes(pr.id));
    for(let j=0;j<N_PATHS;j++){const req=new Array(H+1).fill(0),arr=new Array(H+1).fill(0);
      parents.forEach(pr=>{const q=pr.bom.find(b=>b.mat===m.id).qty*(1+m.scrapTrue);fgf[pr.id][j].starts.forEach(s=>{if(s.t>=1&&s.t<=H)req[s.t]+=s.q*q})});
      openPO(m).forEach(po=>{const T=stream(W.def.seed,'oracle-po-'+po.id+'-'+j),ld=S.leadDraw(W,m,po.n,po.orderDay,T);let a=po.orderDay+ld.lead-snap;if(a<1)a=1;
        const rest=po.qty-po.arr.filter(x=>x.day<=snap).reduce((u,x)=>u+x.q,0);if(a<=H)arr[a]+=Math.max(0,rest*(ld.fill||1))});
      const T=stream(W.def.seed,'oracle-new-'+m.id+'-'+j),lead=S.leadDraw(W,m,0,snap,T).lead,s=shortageDay(ss.rm[m.id].on,req,arr);Ls.push(s-lead);fut.push({on:ss.rm[m.id].on,req,arr,lead})}
    out[m.id]=Object.assign({item:m.id,type:'material'},t95(Ls),realisedMaterial(W,R,RU,m));out[m.id]._fut=fut});
  return out}

// realised run-out with no new orders, and the value of sales lost if no action is taken ----------------------------------
function realisedProduct(W,R,pr,openPR){const snap=W.cal.snapDay,dem=R.dailyDem[pr.id];let on=R.snapState.fg[pr.id].on,run=null,lost=0;
  const comp=new Array(H+1).fill(0);openPR.forEach(o=>{if(o.actualFinish!==undefined){const f=o.actualFinish-snap;if(f>=1&&f<=H)comp[f]+=o.qty}});
  for(let t=1;t<=H&&snap+t<dem.length;t++){on+=comp[t];const q=dem[snap+t],s=Math.min(on,q);on-=s;if(q>s){lost+=q-s;if(run===null)run=t}}
  return {realisedRunOut:run,lostSalesValueGBP:Math.round(lost*pr.price*100)/100,lostSalesBasis:'realised future demand, existing production orders only, no new orders'}}
function realisedMaterial(W,R,RU,m){const snap=W.cal.snapDay,req=new Array(H+1).fill(0),arr=new Array(H+1).fill(0);
  (RU.attempted[m.id]||[]).forEach(a=>{const t=a.d-snap;if(t>=1&&t<=H)req[t]+=a.q});
  R.POs.filter(p=>p.mat===m.id&&p.orderDay<=snap).forEach(p=>p.arr.forEach(a=>{const t=a.day-snap;if(t>=1&&t<=H)arr[t]+=a.q}));
  const s=shortageDay(R.snapState.rm[m.id].on,req,arr);
  // lost sales: run the business again with no new orders of this material after the snapshot, compare the parents' lost sales
  const CF=S.run(W,{blockPO:m.id});let v=0;W.prods.filter(pr=>m.parents.includes(pr.id)).forEach(pr=>{for(let k=S.HIST;k<S.MONTHS;k++)v+=(CF.L[pr.id][k].lost-R.L[pr.id][k].lost)*pr.price});
  return {realisedRunOut:s===Infinity?null:s,lostSalesValueGBP:Math.round(Math.max(0,v)*100)/100,lostSalesBasis:'parents\' extra lost sales over the 12-month future with no new orders of this material'}}
module.exports={oracle,t95,t95Brute,shortageDay,H,N_PATHS,TARGET,futureDemand};
