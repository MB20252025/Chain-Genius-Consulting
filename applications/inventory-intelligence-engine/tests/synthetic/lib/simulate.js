// Closed-loop business simulator (GS2-1). The simulated business operates day by day for 48 months:
//   demand arrives -> sales = min(demand, stock), the rest is lost (so recorded sales can hide true demand, DM10);
//   the business releases production orders with its OWN reorder settings (possibly poor);
//   production starts when its materials are in stock (material-blocked production, PM8), consumes materials with the TRUE
//   scrap (PM3), and finishes after a variable duration;
//   the business buys materials with its own settings; suppliers deliver with their TRUE behaviour (SP families).
// Months 1-36 become the workbook; months 37-48 are the realised future kept in the truth file.
// Every random draw comes from a named stream (rng.stream) keyed by the entity and a counter, never by simulation order, so a
// counterfactual run (for example "no new orders of material X after the snapshot") reuses the same draws wherever it can.
'use strict';
const {stream}=require('./rng');
const C=require('./catalogue');
const DAY=864e5,MONTHS=48,HIST=36;

const utc=s=>Date.parse(s+'T00:00:00Z');
function calendar(def){
  const snap=utc(def.snapshot),s=new Date(snap),start=Date.UTC(s.getUTCFullYear(),s.getUTCMonth()-(HIST-1),1);
  const monthStart=[];for(let m=0;m<=MONTHS;m++){const d=new Date(start);monthStart.push(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+m,1))}
  const dayOfMonth=[];const days=(monthStart[MONTHS]-start)/DAY;for(let m=0;m<MONTHS;m++)for(let t=monthStart[m];t<monthStart[m+1];t+=DAY)dayOfMonth.push(m);
  return {start,snap,snapDay:(snap-start)/DAY,days,monthStart,dayOfMonth,date:d=>new Date(start+d*DAY),calMonth:m=>new Date(monthStart[m]).getUTCMonth()}}

// draw one value from a parameter given as a number, [low, high] or a list of choices
const INT=new Set(['peakMonth','changeAt','historyDeliveries','splits','driftMonths','maxFanOut','pack','releaseAheadDays','productionLeadDays','perProduct']);
function resolve(T,params,int){const o={};for(const [k,v] of Object.entries(params||{})){
  if(Array.isArray(v)&&typeof v[0]==='string')o[k]=T.pick(v);else if(Array.isArray(v))o[k]=(INT.has(k)||int)?T.I(v[0],v[1]):T.U(v[0],v[1]);else o[k]=v}return o}

function build(def){
  const cal=calendar(def),S=def.seed,opt=def.options||{},st=label=>stream(S,label);
  // suppliers
  const sups=[];def.supplierGroups.forEach(g=>{for(let i=0;i<g.count;i++){const id='SUP'+String(sups.length+1).padStart(3,'0'),T=st('sup-'+id),p=resolve(T,g.params);
    p.statedDays=Math.round(p.statedDays);sups.push({id,group:g.name,family:g.family,p})}});
  // products
  const prods=[],corr={};
  def.productGroups.forEach(g=>{const ov=g.overlays||{};
    if(ov.DM11){const T=st('corr-'+g.name);corr[g.name]=resolve(T,ov.DM11)}
    for(let i=0;i<g.count;i++){const id='FG'+String(prods.length+1).padStart(4,'0'),T=st('prod-'+id);
      const p=resolve(T,g.demand.params),pr={id,group:g.name,family:g.demand.family,p,overlays:Object.keys(ov).sort(),corr:ov.DM11?g.name:null};
      if(p.dir1!==undefined&&p.dir1==='down')p.slope1=-p.slope1;
      pr.lead=g.productionLeadDays!==undefined?resolve(T,{productionLeadDays:g.productionLeadDays}).productionLeadDays:T.I(2,15);
      pr.ropFactor=ov.DM10?resolve(T,ov.DM10).fgRopFactor:g.ropFactor!==undefined?resolve(T,{ropFactor:g.ropFactor}).ropFactor:T.U(0.6,1.5);
      pr.releaseAhead=opt.PM4?resolve(T,opt.PM4).releaseAheadDays:0;
      pr.batchMonths=opt.PM5?resolve(T,opt.PM5).batchMonths:T.U(0.5,1.0);
      pr.ssMonths=T.U(0.2,0.6);prods.push(pr)}});
  // materials and BOM
  const mp=def.materials||{},kRange=mp.perProduct||[1,4],kArr=Array.isArray(kRange)?kRange:[kRange,kRange];
  const fan=opt.PM1?C.hi(opt.PM1.maxFanOut):2,meanK=(kArr[0]+kArr[1])/2;
  const M=Math.max(kArr[1],Math.round(prods.length*meanK/Math.max(1,(2+fan)/2)));
  const mats=[];for(let j=0;j<M;j++)mats.push({id:'RM'+String(j+1).padStart(4,'0'),parents:[]});
  const bom=[];const TB=st('bom');
  prods.forEach(pr=>{const k=TB.I(kArr[0],kArr[1]),chosen=new Set();let guard=0;
    while(chosen.size<Math.min(k,M)&&guard++<1000){// uneven shares: earlier materials are picked more often (preferential), fan-out capped
      const j=Math.min(M-1,Math.floor(M*Math.pow(TB.r(),opt.PM1?1.8:1)));if(mats[j].parents.length>=fan&&guard<900)continue;chosen.add(j)}
    pr.bom=[...chosen].sort((a,b)=>a-b).map(j=>{const q=Math.round(TB.U(0.5,5)*100)/100;mats[j].parents.push(pr.id);return {mat:mats[j].id,qty:q}});
    pr.bom.forEach(b=>bom.push({SKU:pr.id,Material_ID:b.mat,qty:b.qty}))});
  const used=mats.filter(m=>m.parents.length);
  used.forEach((m,j)=>{const T=st('mat-'+m.id);m.sup=sups[j%sups.length];m.cost=Math.round(T.U(...(Array.isArray(mp.costGBP)?mp.costGBP:[0.5,50]))*100)/100;
    if(opt.PM3){const r=resolve(T,opt.PM3);m.scrapStated=Math.round(r.stated*1000)/1000;m.scrapTrue=Math.round(r.true*1000)/1000}else{m.scrapStated=Math.round(T.U(0,0.05)*1000)/1000;m.scrapTrue=m.scrapStated}
    if(opt.IN4){const r=resolve(T,opt.IN4);m.moqMonths=r.moqMonths;m.pack=r.pack}else{m.moqMonths=0;m.pack=1}
    m.short=opt.PM8?T.r()<resolve(T,opt.PM8).shortShare:false;m.ropFactor=m.short?T.U(0.1,0.4):T.U(0.6,1.5);m.orderMonths=T.U(0.5,3);m.ssMonths=T.U(0.3,0.6);
    if(opt.IN1){const r=resolve(T,opt.IN1);m.staggered=T.r()<r.share?r.splits:0}else m.staggered=0});
  const matById=Object.fromEntries(used.map(m=>[m.id,m]));
  // demand: true expected and realised monthly demand, months 0-47
  prods.forEach(pr=>{const D=demandSeries(S,pr,cal,corr);pr.mu=D.mu;pr.dem=D.dem;pr.base=D.base});
  // costs and prices; the business's own (static) reorder settings
  prods.forEach(pr=>{const T=st('price-'+pr.id);const mc=pr.bom.reduce((q,b)=>q+b.qty*(1+matById[b.mat].scrapStated)*matById[b.mat].cost,0);
    pr.cost=Math.round((mc+T.U(2,20))*100)/100;pr.price=Math.round(pr.cost*T.U(1.2,2.0)*100)/100;
    const mu0=pr.base,dd=mu0/30.44,ss0=Math.round(pr.ssMonths*mu0);pr.rop=Math.max(1,Math.round(pr.ropFactor*(dd*(pr.lead+pr.releaseAhead)+ss0)));pr.ss=Math.min(ss0,pr.rop);pr.lot=Math.max(1,Math.round(pr.batchMonths*mu0))});
  used.forEach(m=>{const use=prods.filter(pr=>m.parents.includes(pr.id)).reduce((q,pr)=>q+pr.base*pr.bom.find(b=>b.mat===m.id).qty*(1+m.scrapStated),0);m.use=use;
    const dd=use/30.44,ss0=Math.round(m.ssMonths*use);m.rop=Math.max(1,Math.round(m.ropFactor*(dd*m.sup.p.statedDays+ss0)));m.ss=Math.min(ss0,m.rop);
    m.orderQty=Math.max(1,Math.round(m.orderMonths*use));m.moq=Math.round(m.moqMonths*use)});
  return {def,cal,sups,prods,mats:used,matById,bom,corr}}

// one product's demand: expected (mu) and realised (dem) for months 0-47 (history 0-35, future 36-47)
function demandSeries(S,pr,cal,corr){const T=stream(S,'dem-'+pr.id),p=pr.p,mu=[],dem=[];let base=p.level||p.sizeMean*p.pStart;
  for(let m=0;m<MONTHS;m++)mu.push(expected(pr,m,cal));
  base=pr.family==='DM4'?p.pStart*p.sizeMean:mu.slice(0,12).reduce((a,b)=>a+b,0)/12;
  const c=pr.corr?corr[pr.corr]:null,cDrv=c?Math.sqrt(Math.log(1+c.driverCv*c.driverCv)):0,Z=c?driverZ(S,pr.corr):null;
  for(let m=0;m<MONTHS;m++)dem.push(realise(T,pr,m,mu[m],c,cDrv,Z));
  return {mu,dem,base}}
function driverZ(S,group,path){const T=stream(S,'drv-'+group+(path===undefined?'':'-p'+path));const z=[];for(let m=0;m<MONTHS;m++)z.push(T.N());return z}
function pOf(p,m){return m>=HIST-1?p.pEnd:p.pStart+(p.pEnd-p.pStart)*m/(HIST-1)}
function expected(pr,m,cal){const p=pr.p;
  switch(pr.family){
    case 'DM1':return p.level;
    case 'DM2':{let v=p.level;for(let t=1;t<=m;t++){const g=t<=p.changeAt?p.slope1:p.kind==='damped'?p.slope1*Math.pow(p.phi,t-p.changeAt):p.kind==='reversal'?-Math.sign(p.slope1)*p.slope2:Math.sign(p.slope1)*p.slope2;v*=1+g}return v}
    case 'DM3':{const amp=Math.min(0.95,Math.max(0,p.amplitude*(1+p.ampChange*m/12))),ph=(p.peakMonth-1)+p.peakDrift*m/12,x=cal.calMonth(m)-ph;
      const s=p.shape==='single'?Math.cos(2*Math.PI*x/12):p.shape==='halfyear'?Math.cos(2*Math.PI*x/6):0.5*Math.cos(2*Math.PI*x/12)+0.5*Math.cos(2*Math.PI*x/6);
      return p.level*Math.pow(1+p.trend,m)*(1+amp*s)}
    case 'DM4':return pOf(p,m)*p.sizeMean}
  throw new Error('unknown demand family '+pr.family)}
function realise(T,pr,m,mu,c,cDrv,Z){const p=pr.p;
  if(pr.family==='DM4')return T.r()<pOf(p,m)?Math.max(1,Math.round(T.LN(p.sizeMean,p.sizeCv))):0;
  if(c){// products that move together: a common lognormal driver shared by the group, plus an individual part
    const e=T.N(),lz=Math.sqrt(c.rho)*cDrv*Z[m]+Math.sqrt(1-c.rho)*cDrv*e-cDrv*cDrv/2;return Math.max(0,Math.round(mu*Math.exp(lz)))}
  const cv=p.cv,noise=p.noise||'normal';
  return noise==='negbin'?T.NB(mu,cv):noise==='lognormal'?Math.max(0,Math.round(T.LN(mu,cv))):Math.max(0,Math.round(mu*(1+cv*T.N())))}

// supplier lead time (days) for the n-th order of a material placed on day d; also fill and split behaviour
function leadDraw(W,m,n,d,Tx){const T=Tx||stream(W.def.seed,'lt-'+m.id+'-'+n),s=m.sup,p=s.p,S0=p.statedDays,sp=p.spread||0.05;let mult=1+sp*T.N();
  if(s.family==='SP2')mult*=1+p.bias;
  if(s.family==='SP3'&&T.r()<p.qLate)mult=T.U(2,p.lateMult);
  if(s.family==='SP4'){const d0=W.cal.snapDay-p.driftMonths*30.44;mult*=d<=d0?1:1+p.change*Math.min(1,(d-d0)/(W.cal.snapDay-d0))}
  const lead=Math.max(1,Math.round(S0*mult));
  let fill=1,splits=1,gaps=[];if(s.family==='SP6'){fill=T.U(p.fill,1);splits=p.splits;for(let i=1;i<splits;i++)gaps.push(T.I(2,10))}
  const promised=s.family==='SP8'?Math.max(1,Math.round(S0*(1-p.promiseShort))):S0;
  return {lead,fill,splits,gaps,promised}}
// production duration for the n-th order of a product
const durDraw=(W,pr,n,Tx)=>{const T=Tx||stream(W.def.seed,'pd-'+pr.id+'-'+n);return Math.max(1,Math.round(pr.lead*(1+0.1*T.N())))};
// daily split of a month's demand (deterministic per product and month)
function daily(W,pr,m,q,label){const days=(W.cal.monthStart[m+1]-W.cal.monthStart[m])/DAY,base=Math.floor(q/days),out=new Array(days).fill(base);let r=q-base*days;
  const T=stream(W.def.seed,label||('day-'+pr.id+'-'+m));while(r-->0)out[Math.floor(T.r()*days)]++;return out}

// run the simulation. opts: {blockPO: material id (no new orders of it after the snapshot),
//                           unconstrainedAfterSnap: production after the snapshot never waits for materials,
//                           noNewProdAfterSnap: no new production orders after the snapshot}
function run(W,opts){opts=opts||{};const {cal,prods,mats,matById}=W,snap=cal.snapDay;
  const fg=Object.fromEntries(prods.map(pr=>[pr.id,{on:pr.rop+Math.round(pr.lot/2),open:0,nProd:0}]));
  const rm=Object.fromEntries(mats.map(m=>[m.id,{on:m.rop+Math.round(m.orderQty/2),open:0,reserved:0,nPO:0}]));
  const L={};const led=id=>L[id]||(L[id]=Array.from({length:MONTHS},()=>({open:0,rec:0,prod:0,sales:0,cons:0,close:0,dem:0,lost:0})));
  const arrivals={},completions={},pending=[],POs=[],PRs=[],attempted={};
  const dailyDem=Object.fromEntries(prods.map(pr=>[pr.id,[].concat(...pr.dem.map((q,m)=>daily(W,pr,m,q)))]));
  let snapState=null;
  for(let d=0;d<cal.days;d++){const m=cal.dayOfMonth[d];
    if(d===0||cal.dayOfMonth[d-1]!==m){prods.forEach(pr=>{led(pr.id)[m].open=fg[pr.id].on});mats.forEach(x=>{led(x.id)[m].open=rm[x.id].on})}
    (arrivals[d]||[]).forEach(a=>{rm[a.po.mat].on+=a.q;rm[a.po.mat].open-=a.ordered;led(a.po.mat)[m].rec+=a.q;a.po.received+=a.q;a.po.lastArrival=d});
    (completions[d]||[]).forEach(o=>{fg[o.sku].on+=o.qty;fg[o.sku].open-=o.qty;led(o.sku)[m].prod+=o.qty;o.actualFinish=d;o.completed=o.qty});
    // production starts (FIFO by planned start); constrained by material stock unless running unconstrained after the snapshot
    for(let i=0;i<pending.length;i++){const o=pending[i];if(o.plannedStart>d)continue;const pr=W.prodById[o.sku],free=opts.unconstrainedAfterSnap&&d>snap;
      const need=pr.bom.map(b=>({mat:b.mat,q:o.qty*b.qty*(1+matById[b.mat].scrapTrue)}));
      if(!free&&need.some(n=>rm[n.mat].on<n.q-1e-9))continue;
      need.forEach(n=>{rm[n.mat].on-=n.q;rm[n.mat].reserved-=n.q;led(n.mat)[m].cons+=n.q;if(d>snap)(attempted[n.mat]=attempted[n.mat]||[]).push({d,q:n.q})});
      o.actualStart=d;const f=d+o.dur;(completions[f]=completions[f]||[]).push(o);pending.splice(i,1);i--}
    // demand and sales
    prods.forEach(pr=>{const q=dailyDem[pr.id][d],s=Math.min(q,fg[pr.id].on);fg[pr.id].on-=s;const l=led(pr.id)[m];l.sales+=s;l.dem+=q;l.lost+=q-s});
    // the business's own ordering
    prods.forEach(pr=>{if(opts.noNewProdAfterSnap&&d>=snap)return;let guard=0;const f=fg[pr.id];
      while(f.on+f.open<=pr.rop&&guard++<5){const n=f.nProd++,o={id:pr.id+'-PR'+String(n+1).padStart(4,'0'),sku:pr.id,n,qty:pr.lot,releaseDay:d,plannedStart:d+Math.max(1,pr.releaseAhead),dur:durDraw(W,pr,n),completed:0};
        o.plannedFinish=o.plannedStart+pr.lead;f.open+=o.qty;pending.push(o);PRs.push(o);pr.bom.forEach(b=>{rm[b.mat].reserved+=o.qty*b.qty*(1+matById[b.mat].scrapTrue)})}});
    mats.forEach(x=>{if(opts.blockPO===x.id&&d>=snap)return;const r=rm[x.id];let guard=0;
      while(r.on+r.open-r.reserved<=x.rop&&guard++<5){let qty=Math.max(x.orderQty,x.moq);qty=Math.ceil(qty/x.pack)*x.pack;
        const k=x.staggered&&d>=snap-45&&d<=snap?x.staggered:1;
        for(let s=0;s<k;s++){const n=r.nPO++,ld=leadDraw(W,x,n,d),q=Math.round(qty/k),po={id:'PO'+x.id.slice(2)+'-'+String(n+1).padStart(4,'0'),mat:x.id,sup:x.sup.id,n,orderDay:d,promisedDay:d+ld.promised+s*7,qty:q,received:0,arr:[]};
          const total=Math.round(q*ld.fill);let left=total;for(let a=0;a<ld.splits;a++){const qa=a===ld.splits-1?left:Math.round(total/ld.splits);left-=qa;
            const day=d+ld.lead+s*7+ld.gaps.slice(0,a).reduce((u,v)=>u+v,0);po.arr.push({day,q:qa})}
          // what is still "on order" is the ordered quantity; each arrival takes its share off (the last one takes the remainder)
          let rest=q;po.arr.forEach((a,ai)=>{const take=ai===po.arr.length-1?rest:Math.min(rest,a.q);rest-=take;(arrivals[a.day]=arrivals[a.day]||[]).push({po,q:a.q,ordered:take})});
          r.open+=q;POs.push(po)}}});
    if(d===cal.days-1||cal.dayOfMonth[d+1]!==m){prods.forEach(pr=>{led(pr.id)[m].close=fg[pr.id].on});mats.forEach(x=>{led(x.id)[m].close=rm[x.id].on})}
    if(d===snap)snapState={fg:JSON.parse(JSON.stringify(fg)),rm:JSON.parse(JSON.stringify(rm)),pending:pending.map(o=>o.id)}}
  return {L,POs,PRs,snapState,dailyDem,attempted}}

function world(def){const W=build(def);W.prodById=Object.fromEntries(W.prods.map(p=>[p.id,p]));return W}
module.exports={world,run,calendar,demandSeries,driverZ,expected,realise,pOf,leadDraw,durDraw,daily,MONTHS,HIST,DAY};
