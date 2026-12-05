// Stage 1 hardening tests (gate G1a, approved 5 Dec 2026). Three known weaknesses that need engine changes (E1-E3) to remove
// are made to fail loudly instead of quietly:
//   H1 the act-by is read from MRP's `by` text: an unrecognised format stops the finder (it never quietly becomes "undated");
//   H2 the late-delivery warning repeats mrpCalc's horizon rule: any disagreement with MRP's own rq stops the finder;
//   H3 product exposure (m x price) is computed in the findings layer: it must equal the management summary's own figure.
'use strict';
const L=require('./load'),U=require('./util'),I=L.intel,T=L.reporter('hardening');
const MAT=I.finders.find(f=>f.code==='MAT-ORDER'),PROD=I.finders.find(f=>f.code==='PROD-STOCK');
const ctxOf=rel=>I.contextFrom(L.engine(rel),L.settings(),L.dpm);
// H1 -------------------------------------------------------------------------------------------------------------
{const seen=new Set();for(const rel of L.fixtures()){let err=null;try{I.runFinder(MAT,ctxOf(rel))}catch(e){err=e}T.ok(err===null,'H1 every MRP "by" text is in a recognised format on '+rel+(err?': '+err.message:''));
  L.engine(rel).mrp.forEach(r=>seen.add(/^overdue/.test(r.by)?'overdue':/^\d{4}/.test(r.by)?'date':r.by))}
 T.eq([...seen].sort(),['date','overdue','–'].sort(),'H1 the fixtures exercise all three formats (overdue, date, dash)')}
for(const bad of ['Overdue: 17 days','overdue by 17 days','17d overdue','2026/11/30','','n/a','-']){const c=U.clone(ctxOf(L.NORTHSTAR)),row=c.mrp.find(r=>r.st==='ORDER NOW');row.by=bad;
  T.throws(()=>I.runFinder(MAT,c),e=>e.code==='CONTRACT'&&e.path==='mrp[].by'&&/expected format/.test(e.message),'H1 a reworded act-by '+JSON.stringify(bad)+' stops the finder, naming mrp[].by')}
{const c=U.clone(ctxOf(L.NORTHSTAR));c.mrp.find(r=>r.x.id==='RM022').by='overdue by 1,234d';const f=I.runFinder(MAT,c).find(f=>f.subject.id==='RM022');
 T.eq([f.when.kind,f.when.overdueDays],['now',1234],'H1 thousands separators are read correctly')}
// H2 -------------------------------------------------------------------------------------------------------------
for(const rel of L.fixtures()){const c=ctxOf(rel);let n=0,bad=[];c.mrp.forEach(r=>{if(typeof r.rq!=='number'||!isFinite(r.rq))return;n++;const s=MAT.receiptsCounted(c,r.x.id).reduce((q,x)=>q+x.q,0);if(Math.abs(s-r.rq)>1e-9*Math.max(1,Math.abs(r.rq)))bad.push(r.x.id)});
  T.ok(bad.length===0&&n>0,'H2 '+rel+': receipts counted equal MRP rq for all '+n+' materials'+(bad.length?' (differ: '+bad.slice(0,5).join(', ')+')':''))}
// Northstar's receipts all fall within about a month, so to exercise a horizon disagreement one receipt is placed on day 50:
// still inside MRP's 3-month horizon (so MRP's rq stays right), but outside a 1-month or a halved-month horizon.
const day50=()=>{const c=U.clone(ctxOf(L.NORTHSTAR)),id=Object.keys(c.result.sched).find(k=>c.result.sched[k].length&&c.mrp.some(r=>r.x.id===k&&typeof r.rq==='number'));
  c.result.sched[id][0].d=+c.result.snap+50*864e5;return c};
{const c=day50();let err=null;try{I.runFinder(MAT,c)}catch(e){err=e}T.ok(err===null,'H2 control: a receipt on day 50 is consistent with MRP\'s 3-month horizon')}
{const c=day50();c.settings.hor=1;T.throws(()=>I.runFinder(MAT,c),e=>e.code==='CONTRACT'&&e.path==='mrp[].rq'&&/horizon rule has changed/.test(e.message),'H2 a changed horizon rule is caught (warning horizon 1 month vs MRP 3 months)')}
{const c=day50();c.dpm=c.dpm/2;T.throws(()=>I.runFinder(MAT,c),e=>e.code==='CONTRACT'&&e.path==='mrp[].rq','H2 a changed days-per-month constant is caught')}
{const c=U.clone(ctxOf(L.NORTHSTAR));const r=c.mrp.find(r=>(c.result.sched[r.x.id]||[]).length);r.rq=r.rq+1;T.throws(()=>I.runFinder(MAT,c),e=>e.code==='CONTRACT'&&e.path==='mrp[].rq','H2 an MRP rq that disagrees with the receipts is caught')}
{const c=U.clone(ctxOf(L.NORTHSTAR));c.settings.sup=1;let err=null;try{I.runFinder(MAT,c)}catch(e){err=e}T.ok(err===null,'H2 not applied under the On_Order setting (sup = 1), where MRP uses On_Order_Qty instead of dated receipts')}
// H3 -------------------------------------------------------------------------------------------------------------
for(const rel of [L.NORTHSTAR,'edge/scenario-combined.xlsx','edge/scenario-partial.xlsx']){const out=L.engine(rel);
  const summary=__withR(out.result,()=>__summary()),fs=I.runFinder(PROD,ctxOf(rel)).filter(f=>f.severity==='Critical');
  const sum=fs.reduce((q,f)=>q+f.stake.value,0),allCrit=out.result.fg.filter(x=>x.sev===3).length;
  T.eq(fs.length,allCrit,'H3 '+rel+': every Critical product has a finding ('+allCrit+')');
  T.ok(Math.abs(sum-summary.expo)<=1e-6*Math.max(1,Math.abs(summary.expo)),'H3 '+rel+': Critical product stakes sum to the management summary exposure (findings '+sum.toFixed(2)+', summary '+summary.expo.toFixed(2)+')')}
{const c=U.clone(ctxOf(L.NORTHSTAR));c.result.fg.find(x=>x.id==='FG003').price=NaN;const f=I.runFinder(PROD,c).find(f=>f.subject.id==='FG003');
 T.eq([f.stake.value,typeof f.stake.why],[null,'string'],'H3 a missing price gives "exposure not available" with a reason, never 0')}
T.done();
