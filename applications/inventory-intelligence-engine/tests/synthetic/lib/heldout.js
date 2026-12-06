// Held-out register and loader (GS2-4; catalogue section 10, D-G2, approved 5 Dec 2026).
// The register lives in the repository and holds only hashes, states and dates; held-out definitions stay outside the repository
// (on the owner's device or in the ChatGPT library) until their authorised use.
// Order enforced:  lodge (hash recorded)  ->  freeze (the method's files hashed, AFTER the lodge)  ->  open (the definition is supplied,
// its hash must match, the batch must never have been opened)  ->  use (results hash recorded)  ->  retire.
// A batch that has been opened, used, retired or exposed can never be opened again, so it can never count as fresh held-out data.
// Dummy batches (kind "dummy") go through the same steps for dry runs; their results are always labelled DUMMY and never count.
'use strict';
const {sha256}=require('./sha256');
const {validate}=require('./validate');
const FORMAT='scie-heldout-register';
const emptyRegister=()=>({format:FORMAT,version:1,note:'Hashes, states and dates only. Held-out definitions are kept outside the repository until used.',batches:[],freezes:[]});
class RefusedError extends Error{constructor(m){super(m);this.code='REFUSED'}}
const refuse=m=>{throw new RefusedError(m)};
const iso=v=>{if(typeof v!=='string'||isNaN(Date.parse(v)))refuse('a time (ISO 8601) is required');return new Date(v).toISOString()};
function check(reg){if(!reg||reg.format!==FORMAT||reg.version!==1||!Array.isArray(reg.batches)||!Array.isArray(reg.freezes))refuse('not a held-out register');return reg}
const find=(reg,b)=>reg.batches.find(x=>x.batch===b);
const step=(x,state,at,note)=>{x.state=state;x.history.push({state,at,note:note||''})};

function lodge(reg,{batch,kind,definitionSha256,at}){check(reg);at=iso(at);
  if(!/^[A-Za-z0-9._-]{1,40}$/.test(batch||''))refuse('batch name: 1-40 letters, digits, dot, dash or underscore');
  if(!['heldout','dummy'].includes(kind))refuse('kind must be heldout or dummy');
  if(!/^[0-9a-f]{64}$/.test(definitionSha256||''))refuse('definitionSha256 must be a SHA-256 hex hash');
  if(find(reg,batch))refuse('batch '+batch+' is already in the register');
  if(reg.batches.some(x=>x.definitionSha256===definitionSha256))refuse('this definition hash is already lodged under another batch');
  const x={batch,kind,definitionSha256,lodgedAt:at,state:'lodged',history:[],freeze:null,result:null};step(x,'lodged',at);reg.batches.push(x);return x}
function freeze(reg,{name,files,at}){check(reg);at=iso(at);
  if(!/^[A-Za-z0-9._-]{1,60}$/.test(name||''))refuse('freeze name: 1-60 letters, digits, dot, dash or underscore');
  if(reg.freezes.some(f=>f.name===name))refuse('freeze '+name+' already exists; a changed method needs a new freeze name');
  if(!Array.isArray(files)||!files.length||files.some(f=>!f.path||!/^[0-9a-f]{64}$/.test(f.sha256||'')))refuse('files: a list of {path, sha256}');
  const sorted=files.slice().sort((a,b)=>a.path<b.path?-1:1),methodSha256=sha256(sorted.map(f=>f.path+':'+f.sha256).join('\n'));
  const f={name,files:sorted,methodSha256,at};reg.freezes.push(f);return f}
function open(reg,{batch,definitionText,freezeName,at}){check(reg);at=iso(at);const x=find(reg,batch);
  if(!x)refuse('batch '+batch+' is not in the register');
  if(x.state!=='lodged')refuse('batch '+batch+' is '+x.state+': it has already been opened or retired and cannot count as fresh held-out data');
  const h=sha256(definitionText);if(h!==x.definitionSha256)refuse('definition hash '+h.slice(0,12)+'... does not match the hash lodged for '+batch+' ('+x.definitionSha256.slice(0,12)+'...): the definition was changed or is the wrong file');
  const f=reg.freezes.find(q=>q.name===freezeName);if(!f)refuse('no freeze named '+freezeName+': freeze the method before opening a batch');
  if(!(f.at>x.lodgedAt))refuse('freeze '+freezeName+' ('+f.at+') is not after the lodge of '+batch+' ('+x.lodgedAt+'): the method must be frozen after the batch is lodged');
  if(!(at>=f.at))refuse('a batch cannot be opened before the freeze it uses');
  let def;try{def=JSON.parse(definitionText)}catch(e){refuse('definition is not valid JSON')}
  const v=validate(def);if(!v.ok)refuse('definition fails validation: '+v.errors.slice(0,3).join('; '));
  const want=x.kind==='dummy'?'dummy':'heldout';if(def.purpose!==want)refuse('a '+x.kind+' batch must contain a definition with purpose "'+want+'"');
  x.freeze={name:f.name,methodSha256:f.methodSha256};step(x,'opened',at,'opened against freeze '+f.name);return {batch:x,definition:def,validation:v}}
function recordUse(reg,{batch,resultsSha256,at}){check(reg);at=iso(at);const x=find(reg,batch);if(!x)refuse('batch '+batch+' is not in the register');
  if(x.state!=='opened')refuse('batch '+batch+' is '+x.state+'; results can be recorded only once, after opening');
  if(!/^[0-9a-f]{64}$/.test(resultsSha256||''))refuse('resultsSha256 must be a SHA-256 hex hash');
  x.result={resultsSha256,evidence:x.kind==='dummy'?'DUMMY - never validation evidence':'held-out run: SV only if the acceptance criteria pass; the batch is now development data'};step(x,'used',at);return x}
function retire(reg,{batch,reason,at}){check(reg);at=iso(at);const x=find(reg,batch);if(!x)refuse('batch '+batch+' is not in the register');
  if(x.state==='retired')refuse('batch '+batch+' is already retired');if(typeof reason!=='string'||!reason.trim())refuse('a reason is required');step(x,'retired',at,reason);return x}
const countsAsSV=(reg,batch)=>{const x=find(check(reg),batch);return !!x&&x.kind==='heldout'&&x.result!==null&&x.history.filter(h=>h.state==='opened').length===1};
module.exports={emptyRegister,lodge,freeze,open,recordUse,retire,countsAsSV,RefusedError,FORMAT};
