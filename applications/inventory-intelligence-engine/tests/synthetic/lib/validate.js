// Scenario definition validator (GS2-3). A definition is the only input the generator takes; held-out definitions will be
// written by ChatGPT from template/definition-template.json, so this validator is the guard on the approved catalogue:
// unknown fields, unknown families, Wave 2 families not yet built and every value outside its approved range are refused.
// validate(def) -> { ok, errors[], families[], svEligible[] }
//   families   : every family the scenario uses (for the truth header)
//   svEligible : the families whose results can count as synthetic validation, IF the definition is a held-out batch:
//                status New, or a Narrowed family used within its genuinely new part (catalogue section 14)
'use strict';
const C=require('./catalogue');
const KEYS={top:['format','version','generator','id','purpose','seed','archetype','snapshot','historyMonths','oracle','productGroups','supplierGroups','materials','options','notes'],
  group:['name','count','demand','overlays','productionLeadDays','ropFactor'],demand:['family','params'],supplier:['name','count','family','params'],materials:['perProduct','costGBP']};
const IMPL={productionLeadDays:[2,15],ropFactor:[0.6,1.5],perProduct:[1,6],costGBP:[0.5,50]};   // IMPL ranges (README.md)

// A Narrowed family counts as its genuinely new part only if EVERY product the group can produce lies in the new part (catalogue
// section 14). A group is given as ranges and choices, so the test is the worst case over them, not the catalogue predicate at
// the low ends (the GS2-3 version tested only the low ends; corrected in the stage 1 self-review, 5 Dec 2026).
const minAbs=v=>{const a=C.lo(v),b=C.hi(v);return a<=0&&b>=0?0:Math.min(Math.abs(a),Math.abs(b))};
const choices=v=>Array.isArray(v)&&typeof v[0]==='string'?v:[v];
function newPartEverywhere(code,p){
  if(code==='DM1')return choices(p.noise).every(n=>n==='negbin')&&C.lo(p.cv)>=0.30;
  if(code==='DM3')return !choices(p.shape).includes('single')||minAbs(p.peakDrift)>=0.25||minAbs(p.ampChange)>=0.05;
  if(code==='DM4'){// average gap 1/p changes by at least 30% of the shorter gap, for every pStart and pEnd in the ranges
    const a0=C.lo(p.pStart),a1=C.hi(p.pStart),b0=C.lo(p.pEnd),b1=C.hi(p.pEnd);if(a0<=b1&&b0<=a1)return false;   // ranges overlap: some products do not drift
    const f=(a,b)=>Math.abs(1/a-1/b)-0.3*Math.min(1/a,1/b);return a1<b0?f(a1,b0)>=0:f(a0,b1)>=0}   // nearest corners are the worst case
  return false}

function validate(def){
  const e=[],fam=new Set(),sv=new Set(),err=m=>e.push(m);
  const isObj=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
  const keys=(o,allowed,where)=>{if(!isObj(o)){err(where+': must be an object');return false}Object.keys(o).forEach(k=>{if(!allowed.includes(k))err(where+': unknown field "'+k+'"')});return true};
  // a numeric value or [lo,hi] inside an approved [min,max]; integers where the range is integral and named so
  const num=(v,range,where,int)=>{const ok1=x=>typeof x==='number'&&isFinite(x)&&(!int||Number.isInteger(x));
    if(Array.isArray(v)){if(v.length!==2||!ok1(v[0])||!ok1(v[1])||v[0]>v[1]){err(where+': must be a number or [low, high] with low <= high'+(int?' (whole numbers)':''));return}
      if(v[0]<range[0]||v[1]>range[1])err(where+': ['+v+'] is outside the approved range ['+range+']');return}
    if(!ok1(v)){err(where+': must be a number'+(int?' (whole number)':''));return}
    if(v<range[0]||v>range[1])err(where+': '+v+' is outside the approved range ['+range+']')};
  const choice=(v,allowed,where)=>{const a=Array.isArray(v)?v:[v];if(!a.length||a.some(x=>!allowed.includes(x)))err(where+': must be one of '+allowed.join(', ')+' (or a list of them)')};
  const params=(p,spec,where)=>{if(!keys(p,Object.keys(spec.params),where))return;
    for(const [k,r] of Object.entries(spec.params)){if(p[k]===undefined){err(where+': missing parameter "'+k+'"');continue}
      if(typeof r[0]==='string')choice(p[k],r,where+'.'+k);else num(p[k],r,where+'.'+k,['peakMonth','changeAt','historyDeliveries','splits','driftMonths','maxFanOut','pack','releaseAheadDays'].includes(k))}
    if(spec.rule&&!e.length){const m=spec.rule(p);if(m)err(where+': '+m)}};
  const famOf=(code,where)=>{if(C.NOT_BUILT.includes(code)){err(where+': family '+code+' is in the catalogue but not built yet (Wave 2)');return null}return null};

  if(!keys(def,KEYS.top,'definition'))return {ok:false,errors:e,families:[],svEligible:[]};
  if(def.format!=='scie-synthetic-definition')err('format must be "scie-synthetic-definition"');
  if(def.version!==1)err('version must be 1');
  if(def.generator!==C.VERSION)err('generator must be "'+C.VERSION+'" (the generator version this definition was written for)');
  if(typeof def.id!=='string'||!/^[A-Za-z0-9._-]{1,64}$/.test(def.id))err('id: 1-64 letters, digits, dot, dash or underscore');
  if(!['development','heldout','dummy'].includes(def.purpose))err('purpose must be development, heldout or dummy');
  if(!Number.isInteger(def.seed)||def.seed<1||def.seed>2147483647)err('seed must be a whole number from 1 to 2147483647');
  if(def.archetype!=='manufacturer')err('archetype: only "manufacturer" is built in Wave 1 (distributor PM9 and mixed PM10 are Wave 2)');
  if(typeof def.snapshot!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(def.snapshot)||(()=>{const d=new Date(def.snapshot+'T00:00:00Z');return isNaN(d)||new Date(d.getTime()+864e5).getUTCDate()!==1})())err('snapshot must be the last day of a month, YYYY-MM-DD');
  if(![12,18,24,36].includes(def.historyMonths))err('historyMonths must be 12, 18, 24 or 36');
  if(typeof def.oracle!=='boolean')err('oracle must be true or false');
  if(def.notes!==undefined&&(typeof def.notes!=='string'||def.notes.length>200))err('notes: text of at most 200 characters');
  let total=0;const corr={};
  if(!Array.isArray(def.productGroups)||!def.productGroups.length)err('productGroups: at least one group');
  else def.productGroups.forEach((g,i)=>{const w='productGroups['+i+']';if(!keys(g,KEYS.group,w))return;
    if(typeof g.name!=='string'||!/^[A-Za-z0-9_-]{1,32}$/.test(g.name))err(w+'.name: 1-32 letters, digits, dash or underscore');
    if(!Number.isInteger(g.count)||g.count<1||g.count>5000)err(w+'.count: 1-5000');else total+=g.count;
    if(keys(g.demand,KEYS.demand,w+'.demand')){const code=g.demand.family,spec=C.DEMAND[code];
      if(!spec){famOf(code,w+'.demand');if(!C.NOT_BUILT.includes(code))err(w+'.demand.family: unknown family "'+code+'"')}
      else{const n0=e.length;params(g.demand.params,spec,w+'.demand('+code+')');fam.add(code);
        if(e.length===n0&&(spec.status==='New'||(spec.status==='Narrowed'&&newPartEverywhere(code,g.demand.params))))sv.add(code)}}
    if(g.overlays!==undefined&&keys(g.overlays,Object.keys(C.OVERLAY),w+'.overlays'))for(const [code,p] of Object.entries(g.overlays)){const n0=e.length;params(p,C.OVERLAY[code],w+'.overlays.'+code);fam.add(code);if(e.length===n0)sv.add(code);
      if(code==='DM11'){if(!['DM1','DM2','DM3'].includes(g.demand&&g.demand.family))err(w+'.overlays.DM11: products that move together need a DM1, DM2 or DM3 demand process');corr[g.name]=g.count}}
    if(g.productionLeadDays!==undefined)num(g.productionLeadDays,IMPL.productionLeadDays,w+'.productionLeadDays',true);
    if(g.ropFactor!==undefined)num(g.ropFactor,IMPL.ropFactor,w+'.ropFactor');});
  Object.entries(corr).forEach(([n,c])=>{if(c<3||c>20)err('DM11 group "'+n+'": 3-20 products (catalogue)')});
  if(total>5000)err('total products: at most 5000');
  if(def.oracle===false&&total<=1000)err('oracle may be switched off only for scale scenarios (more than 1000 products)');
  if(!Array.isArray(def.supplierGroups)||!def.supplierGroups.length)err('supplierGroups: at least one group');
  else def.supplierGroups.forEach((s,i)=>{const w='supplierGroups['+i+']';if(!keys(s,KEYS.supplier,w))return;
    if(typeof s.name!=='string'||!/^[A-Za-z0-9_-]{1,32}$/.test(s.name))err(w+'.name: 1-32 letters, digits, dash or underscore');
    if(!Number.isInteger(s.count)||s.count<1||s.count>50)err(w+'.count: 1-50');
    const spec=C.SUPPLIER[s.family];if(!spec){famOf(s.family,w);if(!C.NOT_BUILT.includes(s.family))err(w+'.family: unknown family "'+s.family+'"');return}
    const n0=e.length;params(s.params,spec,w+'('+s.family+')');fam.add(s.family);if(e.length===n0&&spec.status==='New')sv.add(s.family)});
  if(def.materials!==undefined&&keys(def.materials,KEYS.materials,'materials')){if(def.materials.perProduct!==undefined)num(def.materials.perProduct,IMPL.perProduct,'materials.perProduct',true);if(def.materials.costGBP!==undefined)num(def.materials.costGBP,IMPL.costGBP,'materials.costGBP')}
  if(def.options!==undefined&&keys(def.options,Object.keys(C.OPTIONS),'options'))for(const [code,p] of Object.entries(def.options)){const n0=e.length;params(p,C.OPTIONS[code],'options.'+code);
    if(e.length>n0)continue;fam.add(code);const st=C.OPTIONS[code].status;
    const genuinely=code==='PM3'?Math.abs(C.lo(p.true)-C.hi(p.stated))>=0.02||Math.abs(C.hi(p.true)-C.lo(p.stated))>=0.02:code==='PM5'?C.hi(p.batchMonths)>1:code==='IN1'?C.hi(p.share)>0:true;
    if(st==='New'&&genuinely)sv.add(code)}
  if(def.purpose==='heldout'&&!e.length&&!sv.size)err('a held-out definition must use at least one New family (or the new part of a narrowed family); otherwise it cannot give synthetic validation');
  return {ok:e.length===0,errors:e,families:[...fam].sort(),svEligible:def.purpose==='heldout'?[...sv].sort():[]}}
module.exports={validate,IMPL,newPartEverywhere};
