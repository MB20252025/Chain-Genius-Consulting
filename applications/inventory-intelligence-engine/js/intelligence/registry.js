/* Intelligence Network Stage 1 — the registry: runs the finders, removes duplicates, adds the approved 2-step links and ranks.
 *
 * Identity: finder code + subject type + subject id (never values), so the same problem keeps its id across runs.
 * De-duplication: one finding per id; later copies are dropped and counted.
 * Links (approved: existing joins only, at most 2 steps): material -> the products that use it (result.bom), shown as
 *   "may be contributing" (basis inferred, never raises confidence); material -> its supplier is context from the finder.
 * Ranking (approved 5 Dec 2026):
 *   1. tier = engine severity: Critical, High, Medium, Low. "Not assessed" is a separate group, never ranked among them.
 *   2. within a tier: act now, then dated act-by (earliest first), then undated.
 *   3. then monthly sales exposure, highest first; exposure not available comes after known exposure.
 *   4. then id. Confidence, PO value and stock value never affect order.
 * Overflow: top(perTier) returns the first N of each tier and how many more there are, so a long Critical list can never hide
 *   that High items exist. No money totals are produced anywhere (measures are never added together).
 * Plain script; requires intelligence/findings.js and the finders.
 */
(function(I){
  'use strict';
  const REGISTRY={code:'REGISTRY',reads:[{path:'result.bom',type:'obj'},{path:'result.bom{}',type:'arr'},{path:'result.bom{}[].SKU',type:'str|num'}]};

  function collect(ctx){
    I.checkContract(REGISTRY,ctx);
    const byId=new Map(),dropped=[];
    for(const fd of I.finders)for(const f of I.runFinder(fd,ctx)){if(byId.has(f.id))dropped.push(f.id);else byId.set(f.id,f)}
    const findings=[...byId.values()];link(findings,ctx);
    return {version:I.VERSION,findings,deduplicated:dropped.length,droppedIds:dropped}}

  function link(findings,ctx){
    const prod=new Map(findings.filter(f=>f.subject.type==='product').map(f=>[f.subject.id,f]));
    findings.filter(f=>f.subject.type==='material').forEach(m=>{
      const parents=[...new Set((ctx.result.bom[m.subject.id]||[]).map(b=>String(b.SKU)))];
      parents.forEach(sku=>{const p=prod.get(sku);if(!p)return;
        if(!m.related.symptoms.includes(p.id))m.related.symptoms.push(p.id);
        if(!p.related.causes.includes(m.id))p.related.causes.push(m.id);
        m.related.linkBasis=p.related.linkBasis='inferred: shared bill of materials (result.bom); the material may be contributing, not proven to be the cause'})});
    findings.forEach(f=>{f.role=f.related.causes.length&&!f.related.symptoms.length?'symptom':f.related.symptoms.length&&!f.related.causes.length?'cause':'standalone'})}

  const tierIdx=s=>I.TIERS.indexOf(s);
  const whenKey=w=>w.kind==='now'?[0,'']:w.kind==='date'?[1,w.date]:[2,''];
  function compare(a,b){
    const t=tierIdx(a.severity)-tierIdx(b.severity);if(t)return t;
    const wa=whenKey(a.when),wb=whenKey(b.when);if(wa[0]!==wb[0])return wa[0]-wb[0];if(wa[1]!==wb[1])return wa[1]<wb[1]?-1:1;
    const sa=a.stake.value,sb=b.stake.value;if(sa===null&&sb!==null)return 1;if(sb===null&&sa!==null)return -1;if(sa!==sb&&sa!==null)return sb-sa;
    return a.id<b.id?-1:a.id>b.id?1:0}

  function rank(findings){
    const assessed=findings.filter(f=>tierIdx(f.severity)>=0).slice().sort(compare);
    const notAssessed=findings.filter(f=>tierIdx(f.severity)<0).slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    return {ranked:assessed,notAssessed}}

  function top(rk,perTier){
    const n=Math.max(0,Math.floor(perTier));
    return {perTier:n,
      tiers:I.TIERS.map(t=>{const all=rk.ranked.filter(f=>f.severity===t);return {tier:t,count:all.length,items:all.slice(0,n),more:Math.max(0,all.length-n)}}),
      notAssessed:{count:rk.notAssessed.length,items:rk.notAssessed.slice(0,n),more:Math.max(0,rk.notAssessed.length-n)}}}

  function run(engineOut,settings,dpm){const ctx=I.contextFrom(engineOut,settings,dpm),c=collect(ctx),rk=rank(c.findings);
    return {version:c.version,ranked:rk.ranked,notAssessed:rk.notAssessed,deduplicated:c.deduplicated,droppedIds:c.droppedIds,
      counts:Object.fromEntries([...I.TIERS,I.NOT_ASSESSED].map(t=>[t,c.findings.filter(f=>f.severity===t).length]))}}

  I.registry={REGISTRY,collect,link,compare,rank,top,run};
})(CGIntel);
