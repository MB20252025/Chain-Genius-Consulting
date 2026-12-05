/* Chain Genius – Inventory Intelligence Engine, Intelligence Network Stage 1
 * intelligence/findings.js
 * The finding structure, codes, severity and confidence mapping, validation and the finder-contract check.
 *
 * Stage 1 scope (owner approval, 5 Dec 2026): a read-only findings layer over results the engine has ALREADY calculated
 * (CGEngine.runEngine() or CGEngine.current()). It changes no engine calculation, value, screen or file, and is not loaded
 * by index.html. Load order (tests only in Stage 1): findings.js, finders/*.js, registry.js.
 *
 * A finding = the 12 blueprint fields (id, rule, subject, role, severity, headline + why + action, evidence, impact, basis,
 * confidence, related, status + history) plus `when` (act-by, taken from the engine) and `stake` (one measure only:
 * monthly sales exposure, never added to any other money figure). `action` is a code referring to existing engine wording.
 * Plain script (no build step, no require/import/export), like the other js files.
 */
const CGIntel=(()=>{
  'use strict';
  const VERSION='intel-s1-1';

  /* ---- severity: the engine's x.sev is the only severity. Fixed label mapping, no second scale. ---- */
  const SEV_LABEL={3:'Critical',2:'High',1:'Medium',0:'Low'};
  const TIERS=['Critical','High','Medium','Low'];
  const NOT_ASSESSED='Not assessed';
  const severityOf=sev=>(sev===0||sev===1||sev===2||sev===3)?SEV_LABEL[sev]:NOT_ASSESSED;

  /* ---- confidence: data confidence = the engine's x.conf, unchanged. Anything missing or unknown is "Not assessed",
     never High. Conclusion confidence = data confidence, one step lower when the receipt-timing flag is set. ---- */
  const CONF=['High','Medium','Low'];
  const dataConfidence=(conf,why)=>{
    if(CONF.includes(conf))return {level:conf,why:typeof why==='string'&&why?why:'',source:'engine x.conf'};
    if(conf==='Cannot assess')return {level:NOT_ASSESSED,why:typeof why==='string'&&why?why:'the engine cannot assess this item',source:'engine x.conf'};
    return {level:NOT_ASSESSED,why:'confidence not supplied by the engine',source:'missing'}};
  const lowerOneStep=level=>level==='High'?'Medium':level==='Medium'?'Low':level;
  const conclusionConfidence=(data,timingFlag)=>timingFlag===true
    ?{level:lowerOneStep(data.level),why:'lowered one step: a scheduled receipt arrives after projected run-out, so the act-by date may be earlier'}
    :{level:data.level,why:'same as data confidence'};

  /* ---- action codes: each refers to wording the engine (or the existing management summary) already uses ---- */
  const ACTIONS={
    MRP_ORDER_NOW:{text:'Place the order now (MRP: ORDER NOW)',source:'js/calculations.js mrpCalc() status "ORDER NOW"'},
    MRP_ORDER_SOON:{text:'Place the order within 14 days (MRP: Order soon)',source:'js/calculations.js mrpCalc() status "Order soon"'},
    EXPEDITE_OR_ORDER:{text:'Expedite or place orders for this item; confirm supplier dates.',source:'js/app.js summaryModel() critical-items recommendation'},
    REVIEW_STOCK_POSITION:{text:'Review the stock position against safety stock and lead time.',source:'js/calculations.js x.why (severity reasons)'}};

  /* ---- the finding structure ---- */
  const FIELDS=['id','rule','subject','role','severity','headline','why','action','evidence','impact','basis','confidence','related','status','history','when','stake'];
  const ROLES=['cause','symptom','standalone'],BASES=['observed','calculated','inferred'],WHEN_KINDS=['now','date','undated'];
  const STAKE_MEASURE='monthly sales exposure';
  const idOf=(rule,type,subjectId)=>rule+':'+type+':'+subjectId;
  const isFin=v=>typeof v==='number'&&isFinite(v);

  function validate(f){
    const e=[],need=(c,m)=>{if(!c)e.push(m)};
    need(f&&typeof f==='object','not an object');if(e.length)return e;
    FIELDS.forEach(k=>need(Object.prototype.hasOwnProperty.call(f,k),'missing field '+k));
    need(typeof f.id==='string'&&f.id===idOf(f.rule&&f.rule.code,f.subject&&f.subject.type,f.subject&&f.subject.id),'id must be rule code + subject type + subject id');
    need(f.rule&&typeof f.rule.code==='string'&&typeof f.rule.version==='string','rule needs code and version');
    need(f.subject&&typeof f.subject.id==='string'&&typeof f.subject.type==='string','subject needs type and id');
    need(ROLES.includes(f.role),'role must be one of '+ROLES.join('/'));
    need(TIERS.includes(f.severity)||f.severity===NOT_ASSESSED,'severity label not in the fixed mapping');
    ['headline','why'].forEach(k=>need(typeof f[k]==='string'&&f[k].length>0,k+' must be text'));
    need(f.action&&ACTIONS[f.action.code]&&f.action.text===ACTIONS[f.action.code].text,'action must be a known code with its catalogue text');
    need(Array.isArray(f.evidence)&&f.evidence.length>0&&f.evidence.every(x=>x&&typeof x.trace==='string'),'evidence needs traced values');
    need(BASES.includes(f.basis),'basis must be observed/calculated/inferred');
    const c=f.confidence;
    need(c&&c.data&&c.conclusion&&[...CONF,NOT_ASSESSED].includes(c.data.level)&&[...CONF,NOT_ASSESSED].includes(c.conclusion.level),'confidence levels invalid');
    if(c&&c.data&&c.data.level===NOT_ASSESSED)need(c.conclusion.level===NOT_ASSESSED,'conclusion confidence cannot exceed Not assessed data confidence');
    need(f.related&&Array.isArray(f.related.causes)&&Array.isArray(f.related.symptoms)&&Array.isArray(f.related.context),'related needs causes, symptoms, context');
    need(f.status==='open'&&Array.isArray(f.history),'Stage 1 status is open with an empty history (session-only status is a later stage)');
    const w=f.when;need(w&&WHEN_KINDS.includes(w.kind)&&typeof w.text==='string'&&typeof w.trace==='string','when needs kind, text and trace');
    if(w&&w.kind==='date')need(/^\d{4}-\d{2}-\d{2}$/.test(w.date||''),'dated when needs an ISO date');
    const s=f.stake;need(s&&s.measure===STAKE_MEASURE&&(s.value===null||isFin(s.value))&&typeof s.trace==='string','stake must be monthly sales exposure (number or null) with a trace');
    if(s&&s.value===null)need(typeof s.why==='string'&&s.why.length>0,'a missing stake needs its reason');
    need(f.impact===null||(typeof f.impact==='object'&&typeof f.impact.measure==='string'&&f.impact.measure!==STAKE_MEASURE),'impact must be a different, labelled measure (never added to stake)');
    return e}

  /* ---- finder contracts: every engine field a finder reads is declared with its type; checked before the finder runs ----
     Path notation: a.b = property, a[] = every array element, a{} = every value of an id-keyed map.
     Types (any of, separated by |): fin (finite number), num (any number, NaN allowed), str, bool, null, undef, arr, obj, date, fn. */
  class ContractError extends Error{constructor(finder,path,msg){super('finder '+finder+' reads '+path+': '+msg);this.code='CONTRACT';this.finder=finder;this.path=path}}
  const typeOk=(v,t)=>t.split('|').some(k=>k==='fin'?isFin(v):k==='num'?typeof v==='number':k==='str'?typeof v==='string':k==='bool'?typeof v==='boolean'
    :k==='null'?v===null:k==='undef'?v===undefined:k==='arr'?Array.isArray(v):k==='obj'?(v!==null&&typeof v==='object'&&!Array.isArray(v)):k==='date'?v instanceof Date&&isFinite(+v):k==='fn'?typeof v==='function':false);
  const describe=v=>v===null?'null':v===undefined?'missing':Array.isArray(v)?'array':v instanceof Date?'date':typeof v==='number'&&!isFinite(v)?'NaN/Infinity':typeof v;
  const splitPath=p=>p.match(/[^.[\]{}]+|\[\]|\{\}/g);
  // visit every value at a declared path: cb(value, concretePath)
  function visit(root,path,cb){const parts=splitPath(path);
    const go=(v,i,cp)=>{if(i===parts.length){cb(v,cp);return}const k=parts[i];
      if(k==='[]'){if(!Array.isArray(v))return;v.forEach((x,j)=>go(x,i+1,cp+'['+j+']'));return}
      if(k==='{}'){if(v===null||typeof v!=='object')return;Object.keys(v).forEach(j=>go(v[j],i+1,cp+'{'+j+'}'));return}
      if(v===null||typeof v!=='object'){cb(undefined,cp+'.'+k);return}
      go(v[k],i+1,cp+'.'+k)};
    go(root,0,'')}
  // A declaration may also carry `match` (a RegExp) and `formats` (its plain-English name): a text field is then accepted only in
  // those formats (Stage 1 hardening H1: the act-by text must fail loudly, not quietly become "undated", if its wording changes).
  function checkContract(finder,ctx){
    for(const r of finder.reads)visit(ctx,r.path,(v,cp)=>{if(!typeOk(v,r.type))throw new ContractError(finder.code,r.path,'expected '+r.type+', got '+describe(v)+' at '+cp);
      if(r.match&&typeof v==='string'&&!r.match.test(v))throw new ContractError(finder.code,r.path,'expected format '+(r.formats||String(r.match))+', got '+JSON.stringify(v.slice(0,40))+' at '+cp)})}

  /* ---- finder registration ---- */
  const finders=[];
  function addFinder(def){
    ['code','version','subjectType','reads','find'].forEach(k=>{if(def[k]===undefined)throw new Error('finder definition needs '+k)});
    if(finders.some(f=>f.code===def.code))throw new Error('duplicate finder code '+def.code);
    finders.push(Object.freeze(def))}

  /* Context for finders: the engine output plus the two settings and the one constant the timing flag needs. */
  function contextFrom(engineOut,settings,dpm){return {result:engineOut.result,mrp:engineOut.mrp,settings:{hor:settings.hor,sup:settings.sup},dpm}}

  function runFinder(finder,ctx){checkContract(finder,ctx);const out=finder.find(ctx,api);
    out.forEach(f=>{const e=validate(f);if(e.length)throw new Error('finder '+finder.code+' produced an invalid finding '+(f&&f.id)+': '+e.join('; '))});return out}

  const api={VERSION,SEV_LABEL,TIERS,NOT_ASSESSED,CONF,ACTIONS,FIELDS,STAKE_MEASURE,severityOf,dataConfidence,conclusionConfidence,lowerOneStep,
    idOf,isFin,validate,ContractError,checkContract,visit,typeOk,addFinder,finders,contextFrom,runFinder};
  return api})();
