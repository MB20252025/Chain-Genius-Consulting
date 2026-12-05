// Confidence tests (Stage 1): data confidence = the engine's x.conf unchanged; missing or unknown -> Not assessed, never High;
// conclusion confidence = data confidence lowered one step only by the receipt-timing flag.
'use strict';
const L=require('./load'),U=require('./util'),I=L.intel,T=L.reporter('confidence');
for(const c of ['High','Medium','Low'])T.eq(I.dataConfidence(c,'r').level,c,'engine '+c+' is reused unchanged');
for(const [v,why] of [[undefined,'confidence not supplied by the engine'],[null,'confidence not supplied by the engine'],['',null],['high',null],['Very high',null],[3,null],['Cannot assess',null]]){
  const d=I.dataConfidence(v);T.eq(d.level,'Not assessed',JSON.stringify(v)+' -> Not assessed');T.ok(d.level!=='High','missing confidence '+JSON.stringify(v)+' is never High');if(why)T.eq(d.why,why,'reason given for '+JSON.stringify(v))}
T.eq(I.conclusionConfidence({level:'High'},true).level,'Medium','timing flag: High -> Medium');
T.eq(I.conclusionConfidence({level:'Medium'},true).level,'Low','timing flag: Medium -> Low');
T.eq(I.conclusionConfidence({level:'Low'},true).level,'Low','timing flag: Low stays Low');
T.eq(I.conclusionConfidence({level:'Not assessed'},true).level,'Not assessed','timing flag: Not assessed stays Not assessed');
for(const fl of [false,null,undefined])for(const c of ['High','Medium','Low'])T.eq(I.conclusionConfidence({level:c},fl).level,c,'no flag ('+fl+'): '+c+' unchanged');
// through the finders, on Northstar copies
const base=I.contextFrom(L.engine(L.NORTHSTAR),L.settings(),L.dpm),MAT=I.finders.find(f=>f.code==='MAT-ORDER'),PROD=I.finders.find(f=>f.code==='PROD-STOCK');
{const c=U.clone(base),x=c.mrp.find(r=>r.x.id==='RM079').x;delete x.conf;delete x.confWhy;const f=I.runFinder(MAT,c).find(f=>f.subject.id==='RM079');
 T.eq([f.confidence.data.level,f.confidence.conclusion.level],['Not assessed','Not assessed'],'material with no engine confidence: data and conclusion Not assessed');T.eq(f.confidence.data.why,'confidence not supplied by the engine','its reason is shown')}
{const c=U.clone(base),x=c.result.fg.find(x=>x.id==='FG003');x.conf='Cannot assess';const f=I.runFinder(PROD,c).find(f=>f.subject.id==='FG003');T.eq(f.confidence.conclusion.level,'Not assessed','product the engine cannot assess: Not assessed')}
{const c=U.clone(base),x=c.mrp.find(r=>r.x.id==='RM022').x;x.conf='High';const f=I.runFinder(MAT,c).find(f=>f.subject.id==='RM022');
 T.eq([f.timing.receiptAfterRunOut,f.confidence.data.level,f.confidence.conclusion.level],[true,'High','Medium'],'flagged RM022 with High data confidence -> conclusion Medium')}
{const c=U.clone(base),x=c.mrp.find(r=>r.x.id==='RM067').x;x.conf='High';const f=I.runFinder(MAT,c).find(f=>f.subject.id==='RM067');
 T.eq([f.timing.receiptAfterRunOut,f.confidence.conclusion.level],[false,'High'],'unflagged material keeps its High confidence')}
// real Northstar: exactly one flagged finding (RM022), every finding's conclusion <= data
const ns=L.runAll(L.NORTHSTAR),all=[...ns.ranked,...ns.notAssessed],rank={High:0,Medium:1,Low:2,'Not assessed':3};
T.eq(all.filter(f=>f.timing&&f.timing.receiptAfterRunOut===true).map(f=>f.subject.id),['RM022'],'Northstar: only RM022 carries the receipt-timing flag');
T.ok(all.every(f=>rank[f.confidence.conclusion.level]>=rank[f.confidence.data.level]),'conclusion confidence never exceeds data confidence');
T.ok(all.every(f=>f.confidence.data.level!=='High'||f.confidence.data.source==='engine x.conf'),'High only ever comes from the engine');
// timing flag not judged under the On_Order_Qty setting
{const c=U.clone(base);c.settings.sup=1;T.ok(I.runFinder(MAT,c).every(f=>f.timing.receiptAfterRunOut===null),'sup=1: timing flag is not judged (null), never false')}
T.done();
