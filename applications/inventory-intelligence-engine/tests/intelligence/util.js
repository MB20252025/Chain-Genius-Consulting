// Intelligence Network Stage 1 test utilities: a clone that keeps shared references, NaN and Dates (functions dropped),
// a read-recording proxy (for the undeclared-read check) and a mutator for declared paths.
'use strict';
function clone(root){const seen=new Map();const c=v=>{if(v===null||typeof v!=='object')return typeof v==='function'?undefined:v;if(v instanceof Date)return new Date(+v);
  if(seen.has(v))return seen.get(v);const o=Array.isArray(v)?[]:{};seen.set(v,o);for(const k of Object.keys(v)){const x=c(v[k]);if(x!==undefined||!(typeof v[k]==='function'))o[k]=x}return o};return c(root)}
const SKIP=new Set(['length','constructor','toJSON','then',...Object.getOwnPropertyNames(Array.prototype),...Object.getOwnPropertyNames(Object.prototype)]);
// maps: declared id-keyed objects, recorded as '{}'
function recorder(root,maps){const seen=new Set(),cache=new WeakMap();
  const wrap=(v,p)=>{if(v===null||typeof v!=='object'||v instanceof Date)return v;const key=p;let byPath=cache.get(v);if(!byPath){byPath=new Map();cache.set(v,byPath)}if(byPath.has(key))return byPath.get(key);
    const px=new Proxy(v,{get(t,k,rcv){const val=Reflect.get(t,k,rcv);if(typeof k==='symbol'||(SKIP.has(k)&&!Object.prototype.hasOwnProperty.call(t,k)))return val;if(k==='length')return val;
      const np=Array.isArray(t)&&/^\d+$/.test(k)?p+'[]':maps.includes(p)?p+'{}':(p?p+'.':'')+k;seen.add(np);return wrap(val,np)}});byPath.set(key,px);return px};
  return {proxy:wrap(root,''),seen}}
// paths allowed by a declaration list: each declared path and all its prefixes
function allowed(reads){const a=new Set();for(const r of reads){const parts=r.path.match(/[^.[\]{}]+|\[\]|\{\}/g);let p='';parts.forEach(k=>{p=k==='[]'||k==='{}'?p+k:(p?p+'.':'')+k;a.add(p)})}return a}
// set the value at the first concrete location of a declared path; returns false when the path has no instance
function mutate(root,path,val){const parts=path.match(/[^.[\]{}]+|\[\]|\{\}/g);let v=root;
  for(let i=0;i<parts.length-1;i++){const k=parts[i];if(k==='[]'){if(!Array.isArray(v)||!v.length)return false;v=v[0]}else if(k==='{}'){const ks=Object.keys(v||{}).filter(j=>!Array.isArray(v[j])||v[j].length);if(!ks.length)return false;v=v[ks[0]]}else{if(v==null)return false;v=v[k]}}
  const last=parts[parts.length-1];if(v===null||typeof v!=='object')return false;
  if(last==='[]'){if(!Array.isArray(v)||!v.length)return false;v[0]=val;return true}
  if(last==='{}'){const ks=Object.keys(v);if(!ks.length)return false;v[ks[0]]=val;return true}
  if(val===undefined)delete v[last];else v[last]=val;return true}
const stringify=o=>JSON.stringify(o,(k,v)=>typeof v==='number'&&!isFinite(v)?'#'+String(v):v instanceof Date?'D'+v.toISOString():v);
module.exports={clone,recorder,allowed,mutate,stringify};
