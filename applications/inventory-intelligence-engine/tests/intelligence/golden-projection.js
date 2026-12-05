// The compact, reviewable projection of Northstar findings that the golden file records (Stage 1).
'use strict';
const r2=v=>v===null||v===undefined?null:Math.round(v*100)/100;
const row=f=>({id:f.id,severity:f.severity,when:f.when.kind==='now'?'now'+(f.when.overdueDays!==undefined?' (overdue '+f.when.overdueDays+'d)':''):f.when.kind==='date'?f.when.date:'undated',
  stake:r2(f.stake.value),confidence:f.confidence.data.level+' / '+f.confidence.conclusion.level,role:f.role,action:f.action.code,
  timingFlag:f.timing?f.timing.receiptAfterRunOut:null,causes:f.related.causes,symptoms:f.related.symptoms,supplier:(f.related.context[0]||{}).id||null,
  impact:f.impact?{quantity:r2(f.impact.quantity),valueAtCost:r2(f.impact.valueAtCost)}:null});
module.exports=run=>({version:run.version,counts:run.counts,deduplicated:run.deduplicated,ranked:run.ranked.map(row),notAssessed:run.notAssessed.map(row)});
