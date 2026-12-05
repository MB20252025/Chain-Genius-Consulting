// Finder-contract tests (Stage 1): the engine still supplies every field each finder and the registry read, with the declared
// type and shape; a finder reads nothing it has not declared; a missing or retyped field stops the finder with a clear error.
// Separate from the golden findings test, which checks what the finders conclude.
'use strict';
const L=require('./load'),U=require('./util'),I=L.intel,T=L.reporter('finder-contract');
const users=[...I.finders,I.registry.REGISTRY];
const FIXT=[L.NORTHSTAR,'edge/scenario-combined.xlsx','edge/scenario-partial.xlsx','structure/scenario-willow.xlsx'];
// 1. every declared path has the declared type on real engine output (Northstar, two edge workbooks, one structure workbook)
for(const rel of FIXT){const ctx=I.contextFrom(L.engine(rel),L.settings(),L.dpm);
  for(const u of users){let err=null;try{I.checkContract(u,ctx)}catch(e){err=e}T.ok(err===null,u.code+' contract holds on '+rel+(err?': '+err.message:''))}}
// every declared path has at least one instance on Northstar, so the declarations are exercised, not vacuous
{const ctx=I.contextFrom(L.engine(L.NORTHSTAR),L.settings(),L.dpm);
  for(const u of users)for(const r of u.reads){let n=0;I.visit(ctx,r.path,()=>n++);T.ok(n>0,u.code+' declared path '+r.path+' has at least one instance on Northstar')}}
// 2. undeclared reads fail: run each finder (and the registry links) on a read-recording copy
const MAPS=['result.sched','result.bom'];
for(const rel of [L.NORTHSTAR,'edge/scenario-combined.xlsx']){
  for(const fd of I.finders){const rec=U.recorder(U.clone(I.contextFrom(L.engine(rel),L.settings(),L.dpm)),MAPS),ok=U.allowed(fd.reads);
    I.runFinder(fd,rec.proxy);const bad=[...rec.seen].filter(p=>!ok.has(p));T.ok(bad.length===0,fd.code+' reads only declared fields on '+rel+(bad.length?': undeclared '+bad.slice(0,5).join(', '):''))}
  {const base=I.contextFrom(L.engine(rel),L.settings(),L.dpm),findings=I.finders.flatMap(fd=>I.runFinder(fd,base));
   const rec=U.recorder(U.clone(base),MAPS),ok=U.allowed(I.registry.REGISTRY.reads);I.registry.link(findings,rec.proxy);
   const bad=[...rec.seen].filter(p=>!ok.has(p));T.ok(bad.length===0,'REGISTRY links read only declared fields on '+rel+(bad.length?': undeclared '+bad.slice(0,5).join(', '):''))}}
// 3. mutation: each declared field, removed or given a wrong type, stops the finder with a contract error naming the path
const CANDS=['X',12345,NaN,{},[],true,null,undefined,new Date(0)];
const base=I.contextFrom(L.engine(L.NORTHSTAR),L.settings(),L.dpm);
for(const u of users){const runU=c=>u===I.registry.REGISTRY?I.registry.collect(c):I.runFinder(u,c);
  for(const r of u.reads){
    const wrong=CANDS.filter(v=>!I.typeOk(v,r.type)),pick=[...(wrong.includes(undefined)?[undefined]:[]),wrong.find(v=>v!==undefined)];   // missing (when not allowed) and one wrong type
    T.ok(wrong.length>0,u.code+' '+r.path+': some value must be rejected');
    for(const v of pick){const c=U.clone(base);if(!U.mutate(c,r.path,v)){T.ok(false,u.code+' '+r.path+': no instance to mutate');continue}
      T.throws(()=>runU(c),e=>e.code==='CONTRACT'&&e.path===r.path,u.code+' stops with a contract error when '+r.path+' is '+(v===undefined?'missing':'a '+(Array.isArray(v)?'array':v===null?'null':v instanceof Date?'date':typeof v)))}}}
// 4. the contract error message is explicit
T.throws(()=>{const c=U.clone(base);U.mutate(c,'mrp[].x.exposed','text');I.runFinder(I.finders.find(f=>f.code==='MAT-ORDER'),c)},
  e=>/finder MAT-ORDER reads mrp\[\]\.x\.exposed: expected num\|undef, got string/.test(e.message),'contract error names the finder, the field, the expected and the actual type');
T.done();
