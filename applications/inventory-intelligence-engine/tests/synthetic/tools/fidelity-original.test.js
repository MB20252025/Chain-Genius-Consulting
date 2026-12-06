// ORIGINAL fidelity test (GS2-5 as approved), kept unchanged for comparison only (FID-1R, 5 Dec 2026): not run by run.js.
// Known defects: about 40% false failures at random seeds; the staggering offset of split orders is counted as lateness.
// GS2-5 criterion 3, pattern fidelity: at least 95% of the items of each Wave 1 family show the behaviour their family is meant to
// generate, measured on the simulated output (48 months), never on the generator's own parameters alone.
// Simulated in memory from template/example-fidelity.json (about 40 products per demand family, every Wave 1 supplier and option).
'use strict';
const H=require('../tests/h'),T=H.reporter('synthetic-fidelity'),S=require('../lib/simulate'),def=Object.assign({},require('../template/example-fidelity.json'),process.env.SYNTH_SEED?{seed:+process.env.SYNTH_SEED}:{});   // SYNTH_SEED: false-failure sweep only
const W=S.world(def),R=S.run(W),snap=W.cal.snapDay;
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length,sd=a=>{const m=mean(a);return Math.sqrt(a.reduce((x,y)=>x+(y-m)*(y-m),0)/(a.length-1))};
const slope=(ys,xs)=>{const mx=mean(xs),my=mean(ys);let n=0,d=0;xs.forEach((x,i)=>{n+=(x-mx)*(ys[i]-my);d+=(x-mx)*(x-mx)});return n/d};
const corr=(a,b)=>{const ma=mean(a),mb=mean(b);let n=0,da=0,db=0;a.forEach((x,i)=>{n+=(x-ma)*(b[i]-mb);da+=(x-ma)**2;db+=(b[i]-mb)**2});return n/Math.sqrt(da*db)};
const rows={};const rec=(fam,id,pass,why)=>{(rows[fam]=rows[fam]||[]).push({id,pass,why})};
W.prods.forEach(p=>{const D=p.dem,mu=p.mu,t=D.map((_,i)=>i);
  if(p.corr)return;   // products that move together are checked as groups below
  if(p.overlays.includes('DM10')){const lost=R.L[p.id].slice(0,S.HIST).filter(l=>l.lost>0).length;rec('DM10',p.id,lost>0,lost+' history months with hidden lost sales');return}
  if(p.family==='DM1'){const r=D.map((d,i)=>d/mu[i]),cv=sd(r),want=p.p.noise==='negbin'?Math.sqrt(Math.max(p.p.cv*p.p.cv,1/mu[0])):p.p.cv;rec('DM1',p.id,cv>=0.6*want&&cv<=1.5*want,'CV '+cv.toFixed(2)+' vs '+want.toFixed(2))}
  if(p.family==='DM2'){const k=p.p.changeAt,l=D.map(d=>Math.log(d+1)),b1=slope(l.slice(0,k+1),t.slice(0,k+1)),b2=slope(l.slice(k),t.slice(k));
    const ok=p.p.kind==='reversal'?Math.sign(b1)!==Math.sign(b2)&&Math.sign(b1)===Math.sign(p.p.slope1):p.p.kind==='damped'?Math.abs(b2)<Math.abs(b1):Math.sign(b1)===Math.sign(b2)&&Math.sign(b1)===Math.sign(p.p.slope1);
    rec('DM2',p.id,ok,p.p.kind+': slope before '+b1.toFixed(3)+', after '+b2.toFixed(3))}
  if(p.family==='DM3'){const base=mu.map((_,i)=>p.p.level*Math.pow(1+p.p.trend,i)),y=D.map((d,i)=>d/base[i]-1);
    const amp=per=>{let c=0,s=0;y.forEach((v,i)=>{const x=2*Math.PI*W.cal.calMonth(i)/per;c+=v*Math.cos(x);s+=v*Math.sin(x)});return 2*Math.sqrt(c*c+s*s)/y.length};
    const a12=amp(12),a6=amp(6),A=p.p.amplitude*(1+p.p.ampChange*2);  // average amplitude over 48 months
    const ok=p.p.shape==='single'?a12>=0.4*A&&a12>a6:p.p.shape==='halfyear'?a6>=0.4*A&&a6>a12:a12>=0.2*A&&a6>=0.2*A;
    rec('DM3',p.id,ok,p.p.shape+': 12-month '+a12.toFixed(3)+', 6-month '+a6.toFixed(3)+', amplitude '+A.toFixed(2))}
  if(p.family==='DM4'){const nz=D.filter(d=>d>0),share=nz.length/D.length,want=mean(D.map((_,i)=>S.pOf(p.p,i))),cvs=nz.length>2?sd(nz)/mean(nz):p.p.sizeCv;
    rec('DM4',p.id,Math.abs(share-want)<=0.15&&cvs>=0.4*p.p.sizeCv&&cvs<=1.8*p.p.sizeCv,'demand in '+(share*100).toFixed(0)+'% of months vs '+(want*100).toFixed(0)+'%; size CV '+cvs.toFixed(2)+' vs '+p.p.sizeCv.toFixed(2))}});
// DM11: each product's average correlation (of demand relative to its expected level) with the rest of its group
Object.keys(W.corr).forEach(g=>{const ps=W.prods.filter(p=>p.corr===g),rho=W.corr[g].rho,res=ps.map(p=>p.dem.map((d,i)=>Math.log((d+1)/(p.mu[i]+1))));
  ps.forEach((p,i)=>{const c=mean(res.filter((_,j)=>j!==i).map(r=>corr(res[i],r)));rec('DM11',p.id,Math.abs(c-rho)<=0.3,'group '+g+': correlation '+c.toFixed(2)+' vs '+rho)})});
// supplier families, per supplier, over every delivery in the 48 months
W.sups.forEach(s=>{const ms=W.mats.filter(m=>m.sup===s),pos=R.POs.filter(p=>ms.some(m=>m.id===p.mat)),S0=s.p.statedDays,ratio=pos.map(p=>(Math.max(...p.arr.map(a=>a.day))-p.orderDay-(p.arr.length>1?p.arr.slice(1).reduce((u,a,i)=>u+(a.day-p.arr[i].day),0):0))/S0);
  if(!pos.length){rec(s.family,s.id,false,'no deliveries');return}
  const f=s.family,p=s.p;let ok=true,why='';
  if(f==='SP1'||f==='SP5'){const m=mean(ratio);ok=Math.abs(m-1)<=0.05+1/S0;why='mean actual/stated '+m.toFixed(3)}
  if(f==='SP2'){const m=mean(ratio);ok=Math.abs(m-(1+p.bias))<=0.1;why='mean '+m.toFixed(3)+' vs '+(1+p.bias).toFixed(2)}
  if(f==='SP3'){const late=ratio.filter(r=>r>=1.8).length/ratio.length;ok=late>=p.qLate/3&&late<=3*p.qLate;why='very late '+(late*100).toFixed(1)+'% vs '+(p.qLate*100).toFixed(1)+'%'}
  if(f==='SP4'){const d0=snap-p.driftMonths*30.44,before=pos.filter(q=>q.orderDay<d0).map(q=>ratio[pos.indexOf(q)]),late=pos.filter(q=>q.orderDay>snap-60&&q.orderDay<=snap).map(q=>ratio[pos.indexOf(q)]);
    const ch=late.length&&before.length?mean(late)/mean(before)-1:NaN;ok=Math.sign(ch)===Math.sign(p.change)&&Math.abs(ch)>=Math.abs(p.change)/2;why='change '+(ch*100).toFixed(0)+'% vs '+(p.change*100).toFixed(0)+'%'}
  if(f==='SP6'){const short=pos.filter(q=>q.arr.reduce((u,a)=>u+a.q,0)<q.qty).length/pos.length,split=pos.every(q=>q.arr.length===p.splits);ok=short>=0.9&&split;why='short '+(short*100).toFixed(0)+'%, splits '+p.splits}
  if(f==='SP8'){// promises shorter than the real lead time, so orders run past their promised date (overdue while open)
    const pr=Math.max(1,Math.round(S0*(1-p.promiseShort))),okP=pos.every(q=>{const x=q.promisedDay-q.orderDay-pr;return x>=0&&x%7===0}),late=pos.filter(q=>Math.max(...q.arr.map(a=>a.day))>q.promisedDay).length/pos.length;
    const overdue=pos.filter(q=>q.orderDay<=snap&&q.arr.some(a=>a.day>snap)&&q.promisedDay<=snap).length,open=pos.filter(q=>q.orderDay<=snap&&q.arr.some(a=>a.day>snap)).length;
    ok=okP&&late>=0.9;why='promised lead '+pr+' days; '+(late*100).toFixed(0)+'% of deliveries after the promised date; at the snapshot '+overdue+' of '+open+' open POs overdue'}
  rec(f,s.id,ok,why);if(f==='SP8')console.log('  SP8 '+s.id+': '+why)});
// SP5 is about what the workbook shows: at most k received orders per material
{const Wr=require('../lib/write');Wr.workbook(W,R);W.mats.filter(m=>m.sup.family==='SP5').forEach(m=>{const t=W.poTrunc[m.id];rec('SP5-window',m.id,!!t&&t.kept<=m.sup.p.historyDeliveries,t?'kept '+t.kept+' of '+t.receivedInHistory:'no window')})}
// options
W.mats.forEach(m=>{const pos=R.POs.filter(p=>p.mat===m.id);rec('IN4',m.id,pos.every(p=>p.qty%m.pack===0||m.staggered)&&pos.every(p=>p.qty>=Math.min(m.moq,m.orderQty)||m.staggered),'pack '+m.pack+', MOQ '+m.moq)});
{const fan=W.mats.map(m=>m.parents.length);rec('PM1','all',Math.max(...fan)<=def.options.PM1.maxFanOut&&fan.some(f=>f>=3),'fan-out max '+Math.max(...fan))}
{const late=R.PRs.filter(o=>o.actualStart!==undefined&&o.actualStart>o.plannedStart).length;rec('PM8','all',late>0,late+' production orders started late because materials were short')}
{const open=R.PRs.filter(o=>o.releaseDay<=snap&&o.plannedStart>snap).length;rec('PM4','all',open>0,open+' released production orders planned to start after the snapshot')}
{const stag=W.mats.filter(m=>m.staggered),ok=stag.filter(m=>{const ds=R.POs.filter(p=>p.mat===m.id&&p.orderDay>=snap-45&&p.orderDay<=snap).map(p=>p.orderDay);return ds.some(d=>ds.filter(x=>x===d).length>=2)}).length;rec('IN1','all',stag.length>0&&ok>0,ok+' of '+stag.length+' staggered materials placed split orders before the snapshot')}
// PM3 consumption follows the TRUE scrap: material consumption equals production starts x quantity x (1 + true scrap)
{let bad=0;W.mats.forEach(m=>{let want=0;R.PRs.filter(o=>o.actualStart!==undefined).forEach(o=>{const b=W.prodById[o.sku].bom.find(x=>x.mat===m.id);if(b)want+=o.qty*b.qty*(1+m.scrapTrue)});
  const got=R.L[m.id].reduce((u,l)=>u+l.cons,0);if(Math.abs(want-got)>1e-6*Math.max(1,want))bad++});rec('PM3','all',bad===0,bad+' materials whose consumption does not follow the true scrap')}
// PM5 lot sizes follow the batch months
rec('PM5','all',W.prods.every(p=>p.lot===Math.max(1,Math.round(p.batchMonths*p.base))),'lot = batch months x base demand');
for(const [fam,list] of Object.entries(rows).sort()){const n=list.filter(r=>r.pass).length,share=n/list.length;
  T.ok(share>=0.95,fam+': '+n+' of '+list.length+' ('+(share*100).toFixed(0)+'%) show the intended behaviour'+(share<0.95?' - failures: '+list.filter(r=>!r.pass).slice(0,4).map(r=>r.id+' '+r.why).join('; '):''));
  console.log('  '+fam.padEnd(16)+n+'/'+list.length)}
// DM4 drift direction is tested properly in dm4drift.test.js (strong drifts product by product, moderate and weak in aggregate):
// with random drifts, most products here cannot show their direction individually.
T.done();
