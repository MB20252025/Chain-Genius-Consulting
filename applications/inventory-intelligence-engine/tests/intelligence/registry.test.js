// Registry tests (Stage 1): stable ids, de-duplication, the approved 2-step links, roles, and valid findings on every fixture.
'use strict';
const L=require('./load'),U=require('./util'),I=L.intel,G=I.registry,T=L.reporter('registry');
const path=require('path'),XLSX=require('xlsx');
const ns=L.runAll(L.NORTHSTAR),all=[...ns.ranked,...ns.notAssessed],byId=new Map(all.map(f=>[f.id,f]));
// identity
T.ok(all.every(f=>f.id===f.rule.code+':'+f.subject.type+':'+f.subject.id),'id = rule code + subject type + subject id');
T.eq(byId.size,all.length,'ids are unique');
T.eq(all.length,57,'Northstar: 54 material findings (26 ORDER NOW + 28 Order soon) + 3 product findings');
{const fresh=__CGE.runEngine({workbook:XLSX.readFile(path.join(L.APP,'tests','fixtures',L.NORTHSTAR),{cellDates:true})}),again=I.registry.run(fresh,L.settings(),L.dpm);
 T.eq(again.ranked.map(f=>f.id),ns.ranked.map(f=>f.id),'a second, independent engine run gives the same ids in the same order');
 T.eq(U.stringify(again.ranked),U.stringify(ns.ranked),'and identical findings')}
{const c=U.clone(I.contextFrom(L.engine(L.NORTHSTAR),L.settings(),L.dpm));c.mrp.forEach(r=>{r.x.exposed=1;r.x.av=r.x.av+1});c.result.fg.forEach(x=>{x.price=1});
 const ids=I.registry.collect(c).findings.map(f=>f.id).sort();T.eq(ids,all.map(f=>f.id).sort(),'ids do not change when values change (identity never includes values)')}
// de-duplication: a second finder emitting the same id is dropped and counted; the first copy is kept
{const MAT=I.finders.find(f=>f.code==='MAT-ORDER');I.finders.push({code:'TEST-DUP',version:'1',subjectType:'material',reads:[],find:(c,api)=>MAT.find(c,api).slice(0,2).map(f=>Object.assign(f,{headline:'DUPLICATE'}))});
 try{const r=I.registry.run(L.engine(L.NORTHSTAR),L.settings(),L.dpm);T.eq(r.deduplicated,2,'duplicates are counted');T.eq(r.ranked.length+r.notAssessed.length,57,'duplicates are removed');
   T.ok(r.ranked.every(f=>f.headline!=='DUPLICATE'),'the first copy is kept')}finally{I.finders.pop()}}
T.throws(()=>I.addFinder({code:'MAT-ORDER',version:'9',subjectType:'x',reads:[],find:()=>[]}),e=>/duplicate finder code/.test(e.message),'two finders cannot share a code');
// links: material -> products that use it (result.bom), symmetric, both ends exist, at most these 2 steps
const R=L.engine(L.NORTHSTAR).result;
T.eq(byId.get('PROD-STOCK:product:FG027').related.causes,['MAT-ORDER:material:RM079'],'FG027 is linked to RM079 (its material with an order finding)');
T.eq(byId.get('PROD-STOCK:product:FG003').related.causes,['MAT-ORDER:material:RM018'],'FG003 is linked to RM018');
T.eq(byId.get('PROD-STOCK:product:FG048').related.causes.slice().sort(),['MAT-ORDER:material:RM008','MAT-ORDER:material:RM034'],'FG048 is linked to RM008 and RM034');
T.ok(all.every(f=>f.related.causes.every(c=>byId.has(c)&&byId.get(c).related.symptoms.includes(f.id))&&f.related.symptoms.every(s=>byId.has(s)&&byId.get(s).related.causes.includes(f.id))),'every link exists at both ends');
T.ok(all.every(f=>f.related.causes.every(c=>byId.get(c).subject.type==='material'&&f.subject.type==='product')),'links run only material -> product');
T.ok(all.filter(f=>f.subject.type==='material').every(f=>f.related.symptoms.every(s=>(R.bom[f.subject.id]||[]).some(b=>'PROD-STOCK:product:'+b.SKU===s))),'every link is backed by a bill-of-materials row');
T.ok(all.every(f=>f.related.context.every(c=>c.type==='supplier')),'context is only the material\'s supplier (step 2), no further steps');
T.ok(all.every(f=>!(f.related.causes.length||f.related.symptoms.length)||/^inferred/.test(f.related.linkBasis)),'links are labelled inferred, "may be contributing"');
T.ok(all.every(f=>f.role===(f.related.symptoms.length&&!f.related.causes.length?'cause':f.related.causes.length&&!f.related.symptoms.length?'symptom':'standalone')),'roles follow the links (set by the registry)');
{const raw=I.finders.flatMap(fd=>I.runFinder(fd,I.contextFrom(L.engine(L.NORTHSTAR),L.settings(),L.dpm))),m=new Map(raw.map(f=>[f.id,f]));
 T.ok(all.every(f=>JSON.stringify(f.confidence)===JSON.stringify(m.get(f.id).confidence)&&f.severity===m.get(f.id).severity),'linking never changes confidence or severity')}
// every finding valid on every fixture workbook; only material and product subjects
for(const rel of L.fixtures()){let r=null,err=null;try{r=L.runAll(rel)}catch(e){err=e}
  T.ok(err===null,rel+': runs'+(err?': '+err.message:''));if(!r)continue;const fs=[...r.ranked,...r.notAssessed];
  T.ok(fs.every(f=>I.validate(f).length===0),rel+': all '+fs.length+' findings valid');
  T.ok(fs.every(f=>f.subject.type==='material'||f.subject.type==='product'),rel+': no production-order findings')}
T.done();
