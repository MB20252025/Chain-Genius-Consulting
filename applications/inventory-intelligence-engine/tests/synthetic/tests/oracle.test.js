// GS2-2 independent checks of the order-by oracle (catalogue section 8, D-G4):
//   exact small cases whose answers are worked out by hand below; an independent brute-force implementation (tries every order
//   day and counts successful futures by simulating stock day by day) on 10 items of a generated scenario; and sanity checks of
//   the simulated futures against the true processes.
// node tests/synthetic/tests/oracle.test.js [--record]   (--record writes ORACLE-CHECKS.md with the 10-item table)
'use strict';
const fs=require('fs'),path=require('path');
const H=require('./h'),T=H.reporter('synthetic-oracle'),O=require('../lib/oracle'),S0=require('../lib/simulate');
const N=O.N_PATHS,flat=(v,arr)=>{const a=new Array(O.H+1).fill(v);a[0]=0;if(arr)for(const [d,q] of arr)a[d]+=q;return a};
const fut=(on,req,arr,leads)=>leads.map(lead=>({on,req,arr,lead}));
const fast=f=>O.t95(f.map(x=>O.shortageDay(x.on,x.req,x.arr)-x.lead));
// Case 1 (by hand): 100 in stock, 10 a day, no receipts, every lead time 5 days. Stock is short on day 11 (110 > 100), so an
// order must arrive by day 11 and be placed by day 11 - 5 = 6. T95 = 6, "within 14 days".
{const f=fut(100,flat(10),flat(0),new Array(N).fill(5)),r=fast(f);T.eq([r.T95,r.band,r.alreadyLate,r.successAtToday],[6,'within 14 days',false,1],'case 1: T95 = 6 days');T.eq(O.t95Brute(f,-10,40),6,'case 1: brute force agrees')}
// Case 2 (by hand): as case 1, but 50 futures have a 15-day lead time. Ordering on day 6 still succeeds in 950 of 1,000 = 95%,
// so T95 = 6. With 51 slow futures only 949 succeed on day 6; the latest day with 95% is then day 11 - 15 = -4: already late,
// and ordering today succeeds in 949 of 1,000.
{const l=new Array(N).fill(5);for(let i=0;i<50;i++)l[i]=15;const f=fut(100,flat(10),flat(0),l),r=fast(f);T.eq([r.T95,r.alreadyLate],[6,false],'case 2: exactly 5% slow futures -> T95 = 6');T.eq(O.t95Brute(f,-10,40),6,'case 2: brute force agrees');
 l[50]=15;const f2=fut(100,flat(10),flat(0),l),r2=fast(f2);T.eq([r2.T95,r2.alreadyLate,r2.band,r2.successAtToday],[-4,true,'act now',0.949],'case 2b: 5.1% slow futures -> already late, T95 = -4, 94.9% success today');T.eq(O.t95Brute(f2,-10,40),-4,'case 2b: brute force agrees')}
// Case 3 (by hand): 50 in stock, 10 a day, a receipt of 100 arrives on day 4, lead time 3. Supply is 50 until day 3 and 150 from
// day 4; demand reaches 160 on day 16, so the order must arrive by day 16 and be placed by day 13.
{const f=fut(50,flat(10),flat(0,[[4,100]]),new Array(N).fill(3)),r=fast(f);T.eq(r.T95,13,'case 3: a receipt inside the window -> T95 = 13');T.eq(O.t95Brute(f,-10,40),13,'case 3: brute force agrees')}
// Case 4 (by hand): a receipt arriving after the run-out does not help: 30 in stock, 10 a day, 100 arriving on day 8, lead 2.
// Short on day 4 (40 > 30) before the receipt: T95 = 4 - 2 = 2.
{const f=fut(30,flat(10),flat(0,[[8,100]]),new Array(N).fill(2)),r=fast(f);T.eq(r.T95,2,'case 4: a receipt after run-out does not delay the order-by date');T.eq(O.t95Brute(f,-10,40),2,'case 4: brute force agrees')}
// Case 5: never short within 365 days -> beyond the horizon, "later"
{const f=fut(1e9,flat(10),flat(0),new Array(N).fill(5)),r=fast(f);T.eq([r.T95,r.beyondHorizon,r.band],[null,true,'later'],'case 5: no shortage in a year -> beyond horizon')}
// 10 items of a generated scenario: fast method against the independent brute force, and the 95% boundary checked directly
const g=H.scenario('example-small.json'),ora=g.ora,all=[...g.W.prods,...g.W.mats].filter(it=>ora[it.id].T95!==null);
// ten items spread over the three bands, products and materials, including items that are already late
const pickBand=(b,n)=>all.filter(it=>ora[it.id].band===b).sort((x,y)=>(ora[x.id].type<ora[y.id].type?-1:1)).filter((it,i,a)=>i%Math.max(1,Math.floor(a.length/n))===0).slice(0,n);
const items=[...pickBand('act now',4),...pickBand('within 14 days',3),...pickBand('later',3)];
T.ok(items.length===10&&items.some(it=>ora[it.id].alreadyLate)&&items.some(it=>ora[it.id].type==='product')&&items.some(it=>ora[it.id].type==='material'),'the 10 checked items cover all three bands, products, materials and already-late items');
const table=[];
items.forEach(it=>{const o=ora[it.id],f=o._fut;if(o.T95===null){T.ok(false,it.id+': expected a finite T95 for this check');return}
  const b=O.t95Brute(f,o.T95-25,o.T95+25);T.eq(b,o.T95,it.id+' ('+o.type+'): brute force gives the same order-by day ('+o.T95+')');
  const succ=t=>f.filter(x=>O.shortageDay(x.on,x.req,x.arr)-x.lead>=t).length/N;T.ok(succ(o.T95)>=0.95&&succ(o.T95+1)<0.95,it.id+': ordering on day '+o.T95+' succeeds in '+(succ(o.T95)*100).toFixed(1)+'%, one day later in '+(succ(o.T95+1)*100).toFixed(1)+'%');
  const L=f.map(x=>x.lead).sort((a,c)=>a-c),Sd=f.map(x=>O.shortageDay(x.on,x.req,x.arr)).sort((a,c)=>a-c),q=(a,p)=>a[Math.floor(p*(a.length-1))];
  table.push({item:it.id,type:o.type,stockAtSnapshot:Math.round(f[0].on),openSupply:Math.round(f[0].arr.reduce((u,v)=>u+v,0)),leadP5:q(L,.05),leadP50:q(L,.5),leadP95:q(L,.95),
    shortageDayP5:q(Sd,.05),shortageDayP50:q(Sd,.5),T95:o.T95,brute:b,band:o.band,successToday:o.successAtToday,realisedRunOut:o.realisedRunOut})});
// futures follow the true processes: total demand over the 12 future months, averaged over the futures, against its exact
// expectation, with a 4-standard-error limit from the exact variance (false-failure chance 6.3e-5 per product). Final review,
// 5 Dec 2026: the GS2-2 version compared ONE month against a fixed 5%, which a correct generator would fail about 1.2% of the
// time for these high-CV products; over 12 months the limit is both fairer and tighter (about 2-3% instead of 5%).
{const St=require('./stats');g.W.prods.filter(p=>p.family==='DM1'&&!p.corr).slice(0,6).forEach(p=>{const cv=p.p.cv,noise=p.p.noise||'normal';let em=0,ev=0;
  for(let m=S0.HIST;m<S0.MONTHS;m++){const mu=p.mu[m];let mo;if(noise==='negbin'){const ex=cv*cv-1/mu;mo={mean:mu,var:ex>0?mu*mu*cv*cv:mu}}else if(noise==='lognormal')mo=St.roundedLognormal(mu,cv,0);else mo=St.roundedMoments(St.normalCdf(mu,mu*cv),0,mu-12*mu*cv,mu+12*mu*cv);em+=mo.mean;ev+=mo.var}
  const tots=ora[p.id]._fut.map(x=>x.req.reduce((u,v)=>u+v,0)),avg=tots.reduce((u,v)=>u+v,0)/tots.length,se=Math.sqrt(ev/tots.length),z=(avg-em)/se;
  T.ok(Math.abs(z)<=4&&4*se<=0.05*em,p.id+': average simulated 12-month demand '+avg.toFixed(0)+' vs exact expected '+em.toFixed(0)+' (z '+z.toFixed(2)+', limit +/-4 SE = '+(400*se/em).toFixed(2)+'%)')})}
{const grp=g.W.prods.filter(p=>p.corr==='together');const days=(g.W.cal.monthStart[37]-g.W.cal.monthStart[36])/864e5,tot=p=>ora[p.id]._fut.map(x=>x.req.slice(1,days+1).reduce((u,v)=>u+v,0));
 const a=tot(grp[0]),b=tot(grp[1]),ma=a.reduce((u,v)=>u+v,0)/N,mb=b.reduce((u,v)=>u+v,0)/N;let c=0,da=0,db=0;a.forEach((x,i)=>{c+=(x-ma)*(b[i]-mb);da+=(x-ma)**2;db+=(b[i]-mb)**2});const r=c/Math.sqrt(da*db);
 T.ok(r>=0.3,'products that move together also move together in the futures (correlation '+r.toFixed(2)+', target 0.6)')}
// realised quantities are consistent
Object.values(ora).forEach(o=>{if(o.lostSalesValueGBP<0)T.ok(false,o.item+': negative lost-sales value')});
T.ok(Object.values(ora).every(o=>o.type!=='product'||o.realisedRunOut!==null||o.lostSalesValueGBP===0),'a product that never runs out loses no sales');
T.ok(Object.values(ora).every(o=>['act now','within 14 days','later'].includes(o.band)),'every item has one of the three MRP urgency bands');
if(process.argv.includes('--record')){const md=['# GS2-2 oracle checks (record)','','Generated by `node tests/synthetic/tests/oracle.test.js --record` from `template/example-small.json` (a test definition, not development data).',
  'Each row: the fast T95 (the 51st smallest of 1,000 values "shortage day minus lead time") and an independent brute-force search that tries every order day and counts the futures in which stock never runs short before the order arrives. Days count from the snapshot.','',
  '| Item | Type | Stock | Open supply | Lead p5 / p50 / p95 | Shortage day p5 / p50 | T95 | Brute force | Band | Success if ordered today | Realised run-out (no new orders) |','|---|---|---|---|---|---|---|---|---|---|---|'];
  table.forEach(r=>md.push('| '+[r.item,r.type,r.stockAtSnapshot,r.openSupply,r.leadP5+' / '+r.leadP50+' / '+r.leadP95,r.shortageDayP5+' / '+r.shortageDayP50,r.T95,r.brute,r.band,(r.successToday*100).toFixed(1)+'%',r.realisedRunOut===null?'none in 365 days':'day '+r.realisedRunOut].join(' | ')+' |'));
  md.push('','Exact cases 1-5 (worked by hand in the test file comments) all agree with both methods.','');fs.writeFileSync(path.join(H.ROOT,'ORACLE-CHECKS.md'),md.join('\n'))}
T.done();
