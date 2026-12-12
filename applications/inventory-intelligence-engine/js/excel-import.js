/* Chain Genius – Inventory Intelligence Engine v0.6
 * excel-import.js
 * Excel import (file checks, SheetJS reading) and export of results to a copy of the workbook.
 * Plain script (no build step). Load order in index.html: calculations → forecasting → app → excel-import.
 */
let WB;
let WBNAME='';
// SheetJS returns date cells as local-time midnight; the engine reads dates as UTC. Re-express each as the same calendar date at UTC midnight
// (rounded to the nearest day, which also absorbs SheetJS's few-second offset in some zones) so dates do not shift by a day in non-UTC browsers.
const calDate=d=>new Date(Math.round((d.getTime()-d.getTimezoneOffset()*6e4)/864e5)*864e5);
// Column names of a sheet's header row, spelled as sheet_to_json spells them (a repeated name becomes Name_1, Name_2 ...). Blank header cells are skipped.
const sheetHeaders=n=>{if(!WB.Sheets[n])return[];const ws=WB.Sheets[n],rg=ws['!ref']?XLSX.utils.decode_range(ws['!ref']):null;if(rg)rg.e.r=rg.s.r;/* Stage 3C Phase 2 (performance only): read the header row alone, not the whole sheet; the same first row */const h=(XLSX.utils.sheet_to_json(ws,rg?{header:1,raw:true,range:rg}:{header:1,raw:true})[0]||[]),seen={},out=[];for(let i=0;i<h.length;i++){let v=h[i];if(v===undefined||v===null||String(v).trim()==='')continue;v=String(v);const k=seen[v]=(seen[v]===undefined?-1:seen[v])+1;out.push(k?v+'_'+k:v)}return out};
/* Stage 3C Phase 2 (performance only; owner approval 28 Nov 2026): the workbook is read with cellText:false and cellHTML:false (RD below). The
   engine reads cell VALUES only, never Excel's formatted display text or rich-text HTML, so the reader no longer builds them; dense:true
   stores each sheet as rows of cells (faster to read and to convert; no code addresses cells of an uploaded sheet directly); results proven identical on every workbook (stage3-design/stage3c/phase1/equivalence.js). */
/* Stage 3C Phase 2 incremental import (owner approval 28 Nov 2026; performance only): one raw conversion of each sheet per uploaded
   workbook, shared by the engine (rows below) and the X1 integrity check. rawCopy(ws) returns fresh copies of
   XLSX.utils.sheet_to_json(ws, {raw:true, cellDates:true}) (hidden row number kept, dates copied), so no caller can change another's
   rows. Cached per sheet object, so a new upload is always read afresh. */
const CGSheetRows=(()=>{/* only sheets of a workbook the page has just read from a file are cached (trust): code that builds or edits a workbook
   in place (the import route, tests) is never served a stale conversion */
 const C=typeof WeakMap!=='undefined'?new WeakMap():null,TR=typeof WeakSet!=='undefined'?new WeakSet():null,trusted=ws=>!!(TR&&ws&&TR.has(ws)),cp=r=>{const o={};for(const k in r)o[k]=r[k] instanceof Date?new Date(+r[k]):r[k];if(r.__rowNum__!==undefined)Object.defineProperty(o,'__rowNum__',{value:r.__rowNum__,enumerable:false,writable:false,configurable:false});return o};
 const raw=ws=>{if(!C||!trusted(ws))return XLSX.utils.sheet_to_json(ws,{raw:true,cellDates:true});let a=C.get(ws);if(!a){a=XLSX.utils.sheet_to_json(ws,{raw:true,cellDates:true});C.set(ws,a)}return a};
 /* optional Stage 3C shadow input columns (owner approval 28 Nov 2026; read only by CGEngine.shadow, never by approved calculations; not yet in
    the import route's canonical model or engine map, which is a separate data-contract decision) */
 const optionalColumns=Object.freeze({Products:Object.freeze(['Minimum_Order_Qty','Pack_Size','Launch_Month','Launch_Expected_Monthly_Demand','Launch_Ramp_Profile'])});
 return Object.freeze({optionalColumns,rawCopy:ws=>C&&trusted(ws)?raw(ws).map(cp):raw(ws),copy:cp,trusted,trust:wb=>{if(TR&&wb&&wb.Sheets)Object.keys(wb.Sheets).forEach(n=>{const ws=wb.Sheets[n];if(ws&&typeof ws==='object')TR.add(ws)});return wb}})})();
const rows=(()=>{/* Stage 3C Phase 2 incremental import (owner approval 28 Nov 2026; performance only): each sheet is converted ONCE per uploaded workbook (cache keyed by the sheet object; only workbooks read from a file by the page are trusted, see CGSheetRows). Every analysis gets a fresh ARRAY of the same row objects: the engine never writes to its input rows (proven for every
 test workbook and kept so by tests/test-stage3c-performance.js, which fails on any write), so sharing them is safe. The X1 integrity
 check, which normalises dates in its rows, always gets its own copies (CGSheetRows.rawCopy). Same rows, same order, same values. */
 const C=typeof WeakMap!=='undefined'?new WeakMap():null,conv=ws=>CGSheetRows.rawCopy(ws).map(r=>{for(const k in r)if(r[k]===null||(typeof r[k]==='string'&&r[k].trim()===''))delete r[k];else if(r[k] instanceof Date&&!isNaN(r[k]))r[k]=calDate(r[k]);return r});
 return n=>{const ws=WB.Sheets[n];if(!ws)return null;if(!C||!CGSheetRows.trusted(ws))return conv(ws);let a=C.get(ws);if(!a){a=conv(ws);C.set(ws,a)}return a.slice()}})(); // DR-4: a null cell or text that is empty after trimming spaces is read as an empty cell (absent), as Stage 1 reads it; numbers, 0 and other text are unchanged.
// v0.7 A1: page bindings run only when a page is present, so this file can also be loaded without one (tests, a worker). In the browser the behaviour is unchanged.
if(typeof document!=='undefined'){
/* Stage 3C Phase 2 Web Worker (owner approval 28 Nov 2026): the workbook is read in a background thread (js/engine/read-worker.js)
   with these same reader options, so the page stays responsive, shows progress and can cancel. Results are identical: the same
   library and options produce the same workbook; the analysis is unchanged and runs on the page. If a worker cannot be used
   (an old browser, a page opened from a file, an error), the workbook is read on the page as before (the synchronous fallback).
   localStorage 'scie.readOnPage' = '1' forces the page path (used for measurements). */
(()=>{const RD={cellDates:true,cellText:false,cellHTML:false,dense:true};let readJob=null;
const onPage=()=>{try{return localStorage.getItem('scie.readOnPage')==='1'}catch(e){return false}};
const readBg=(buf,stage)=>new Promise((res,rej)=>{let w;try{if(typeof Worker==='undefined'||location.protocol==='file:'||onPage())throw 0;w=new Worker('js/engine/read-worker.js?v=3c2')}catch(err){rej({fallback:true});return}
 let over=false;const end=()=>{over=true;readJob=null;try{w.terminate()}catch(e){}};readJob={cancel:()=>{if(!over){end();rej({cancelled:true})}}};
 w.onmessage=m=>{const d=m.data||{};if(over)return;if(d.stage==='done'){end();res(d.wb)}else if(d.stage==='error'){end();rej({message:d.message})}else stage(d.stage)};
 w.onerror=ev=>{if(ev&&ev.preventDefault)ev.preventDefault();if(!over){end();rej({fallback:true})}};
 try{w.postMessage({buf,opts:RD,lib:new URL('assets/xlsx.mini.min.js?v=0.6',location.href).href},[buf])}catch(err){end();rej({fallback:true})}});
document.addEventListener('click',ev=>{const b=ev.target&&ev.target.closest&&ev.target.closest('#stCancel');if(b&&readJob){ev.preventDefault();readJob.cancel()}});
$('#f').onchange=async e=>{const inp=e.target,fl=inp.files&&inp.files[0];if(!fl)return;if(readJob)readJob.cancel();if(!/\.xlsx?$/i.test(fl.name)){$('#st').textContent='Please choose an .xlsx file.';return}if(fl.size>30e6){$('#st').textContent='File too large (over 30MB).';return}
 $('#st').textContent='Reading…';const prevWB=WB,prevName=WBNAME,prevR=typeof R==='undefined'?undefined:R;let buf;try{buf=await fl.arrayBuffer()}catch(err){$('#st').textContent='The file could not be read from your device. Try choosing it again, or copy it to local storage first.';return}
 const bad=()=>{WB=prevWB;$('#st').textContent='Could not read this workbook (corrupted or not Excel).'+(prevR?' Your previous analysis ('+prevName+') is unchanged.':'')};let wb=null;
 const t0=Date.now(),tick=setInterval(()=>{if(readJob)$('#st').innerHTML=`Reading ${esc(fl.name)} in the background… ${Math.round((Date.now()-t0)/1000)} s <button type="button" id="stCancel" class="scie-link">Cancel</button>`},1000);
 let readPath='worker';try{$('#st').innerHTML=`Reading ${esc(fl.name)} in the background… <button type="button" id="stCancel" class="scie-link">Cancel</button>`;wb=await readBg(buf,()=>{})}
 catch(err){if(err&&err.cancelled){clearInterval(tick);$('#st').textContent='Reading cancelled.'+(prevR?' Your previous analysis ('+prevName+') is unchanged.':'');return}
  if(err&&err.message!==undefined){clearInterval(tick);bad();return}
  /* the synchronous fallback: read on the page, as before (the buffer may have been handed to the worker, so it is read again) */
  readPath='page';$('#st').textContent='Reading…';try{buf=await fl.arrayBuffer()}catch(e2){clearInterval(tick);$('#st').textContent='The file could not be read from your device. Try choosing it again, or copy it to local storage first.';return}
  try{wb=XLSX.read(buf,RD)}catch(e3){clearInterval(tick);bad();return}}
 clearInterval(tick);WB=CGSheetRows.trust(wb);try{document.body.dataset.readPath=readPath}catch(e){}
 WBNAME=fl.name;try{inp.value=''}catch(err){}
 /* the analysis runs app.js run()'s own steps, pausing between them so the page can show progress and the customer can cancel; a
    cancelled or failed run restores the previous workbook and analysis */
 const steps=typeof run==='function'&&Array.isArray(run.steps)?run.steps:null;
 if(!steps){run()}else{let stop=false;readJob={cancel:()=>{stop=true}};const lab=['Analysing','Setting up the policy comparison (calculated when you open it)','Comparing the alternative supply source','Checking the data','Preparing the screens'];
  try{for(let i=0;i<steps.length;i++){$('#st').innerHTML=`${esc(lab[i]||'Analysing')} (${i+1} of ${steps.length})… <button type="button" id="stCancel" class="scie-link">Cancel</button>`;await new Promise(r=>setTimeout(r,0));
    if(stop){readJob=null;WB=prevWB;WBNAME=prevName;if(prevR!==undefined)R=prevR;$('#st').textContent='Cancelled.'+(prevR?' Your previous analysis ('+prevName+') is unchanged.':'');return}steps[i]()}}
  catch(err){$('#st').textContent='Error: '+err.message}readJob=null}
 if(prevR&&R===prevR){WB=prevWB;WBNAME=prevName;$('#st').textContent+=' Your previous analysis ('+prevName+') is unchanged.'}};})();
}
function exportWorkbook(){const w=Object.assign({},WB,{SheetNames:[...WB.SheetNames],Sheets:Object.assign({},WB.Sheets)}),add=(n,a,c)=>XLSX.utils.book_append_sheet(w,XLSX.utils.json_to_sheet(a.map(x=>Object.fromEntries(c.map(([h,fn])=>[h,(v=>typeof v==='number'&&!isFinite(v)?null:v)(fn(x))])))),n); /* Tag-6 r4 defect A (owner-authorised, 22 Nov 2026): every ENG_ sheet writes an unknown (NaN or ±Infinity) as an EMPTY cell, never 'NaN' and never 0; finite values unchanged. Before, only ENG_FG/ENG_RM did this (X1 WP7), so ENG_POReconciliation.GapValueGBP exported NaN for materials with unknown cost */
  const c=[['Item',x=>x.id],['Name',x=>x.name],['Group',x=>x.grp],['OnHand',x=>x.oh],['Allocated',x=>x.al],['Usable',x=>typeof x.ua==='number'&&isFinite(x.ua)?x.ua:x.oh],['Uncommitted',x=>{const v=x.al;return v!==undefined&&v!==null&&!(typeof v==='string'&&v.trim()==='')&&isFinite(+v)&&+v>=0?x.uncomm:NaN}],['Available',x=>x.av],['OnOrder',x=>x.oo],['Position',x=>x.pos],['AvgMonthly(est for RM)',x=>x.m],['AvgDaily',x=>x.d],['CoverDays',x=>x.cover],['PosCoverDays',x=>x.pcover],['LeadTimeUsed',x=>x.lt],['LTSource',x=>x.ltInfo.label],['LTBasis',x=>x.ltInfo.basis],['SafetyStock',x=>x.ss],['ROP',x=>x.rop],['SafetyRecalc',x=>x.ssR],['ROPRecalc',x=>x.ropR],['Value',x=>x.val],['ExcessQty',x=>x.exQty],['ExcessValue',x=>x.exVal],['Risk',x=>sv(x.sev)],['ABC',x=>x.abc],['XYZ',x=>x.xyz],['Why',x=>x.why],['HealthScore',x=>x.score],['HealthCategory',x=>x.cat],['StockClass',x=>CGShared.clsText(x)],['Action',x=>x.act],['ABC cum%',x=>x.cum],['PolicyCheck',x=>x.verdict]].map(([h,fn])=>[h,x=>{const v=fn(x);return typeof v==='number'&&!isFinite(v)?null:v}]).concat([['Assessment',x=>x.assess||'Assessed'],['AssessmentReason',x=>x.sev==null?x1Why(x):'']]); /* X1 WP7 (owner, export option (a)): a figure that cannot be assessed is exported as an EMPTY cell, never NaN or a plausible number, and the same row carries its Assessment status and reason */
  ['ENG_FG','ENG_RM','ENG_Forecast','ENG_Suppliers','ENG_DataQuality','ENG_Assumptions','ENG_Attainment','ENG_POReconciliation','ENG_ForecastCredibility','ENG_Confidence'].forEach(n=>{if(w.Sheets[n]){delete w.Sheets[n];w.SheetNames=w.SheetNames.filter(s=>s!==n)}});
  add('ENG_FG',R.fg,c);add('ENG_RM',R.rm,c);add('ENG_Forecast',R.fg.filter(x=>fcAll()[x.id].ok),[['SKU',x=>x.id],['Method',x=>FNAME[fcAll()[x.id].best]],['Last12m',x=>fcAll()[x.id].act12],['Next3m_est',x=>fcAll()[x.id].s3],['Next6m_est',x=>fcAll()[x.id].s6],['Next12m_est',x=>fcAll()[x.id].s12],['Trend',x=>fcAll()[x.id].trend],['Uncertainty',x=>fcAll()[x.id].unc],['Recommendation',x=>fcAll()[x.id].rec]]);add('ENG_Suppliers',R.sup,[['Supplier',x=>x.id],['POs',x=>x.n],['OnTime%',x=>x.otd],['AvgDaysLate',x=>x.late],['ObservedLT',x=>x.ltA],['LT_SD',x=>x.ltS],['Fill%',x=>x.fill],['OverDeliveredUnits',x=>x.over],['OverDeliveredLines',x=>x.overN],['Score',x=>x.score],['Risk',x=>x.cat],['Delayed',x=>x.delayed],['Short',x=>x.shortN],['OutstandingAtSnapshot',x=>x.excl],['AtRiskMaterials',x=>x.risk],['MaterialsSupplied',x=>x.mats],['RiskRank',x=>R.supRisk.indexOf(x)+1],['Assessment',x=>x.assess],['InvalidQuantityLines',x=>x.invQ],['InvalidDateLines',x=>x.invD]]);
  add('ENG_DataQuality',R.dq,[['Severity',x=>x.sev],['Kind',x=>x.kind],['Sheet',x=>x.sheet],['Issue',x=>x.msg],['Examples',x=>x.ex]]);
  add('ENG_Assumptions',Object.entries(CFG),[['Setting',x=>x[0]],['Value',x=>x[1]]]);add('ENG_Confidence',confAreas(),[['Area',x=>x.area],['Rating',x=>x.rating],['Why',x=>x.why],['WhatWouldRaiseIt',x=>x.improve]]);
  add('ENG_Attainment',R.pr,[['SKU',x=>x.id],['Orders',x=>x.n],['OrdersUsed',x=>x.nQ],['Excluded',x=>x.exQ],['TotalPlanned',x=>x.planned],['TotalActual',x=>x.actual],['AvgOrderAttainment%',x=>x.att],['OverallWeightedAttainment%',x=>x.wAtt],['LateOrders',x=>x.lateN],['Late%',x=>x.late]]);
  add('ENG_POReconciliation',R.recon,[['Material',x=>x.id],['InventoryOnOrder',x=>x.inv],['POOutstandingAtSnapshot',x=>x.po],['Gap',x=>x.gap],['GapValueGBP',x=>x.val],['POsOnFile',x=>x.n]]);
  if(R.hasF){const cc=fcCredAll();add('ENG_ForecastCredibility',R.fg,[['SKU',x=>x.id],['Accuracy%',x=>cc[x.id].acc],['Bias%',x=>cc[x.id].bias],['Direction',x=>cc[x.id].dir],['Verdict',x=>cc[x.id].verdict],['DataQuality',x=>cc[x.id].dq],['MissingPeriods',x=>cc[x.id].missing],['ZeroDemand',x=>cc[x.id].zeros],['Outliers',x=>cc[x.id].out],['ForecastGaps',x=>cc[x.id].fcMiss],['Confidence',x=>cc[x.id].conf],['ConfidenceWhy',x=>cc[x.id].confWhy],['Finding',x=>cc[x.id].finding]])}
  try{XLSX.writeFile(w,'Chain_Genius_Engine_Output.xlsx');$('#st').textContent='Export created: Chain_Genius_Engine_Output.xlsx (check your Downloads folder).'}catch(err){$('#st').textContent='Export failed: '+err.message}}

if(typeof XLSX==='undefined'&&typeof document!=='undefined'){$('#st').textContent='The Excel library did not load. Check that assets/xlsx.mini.min.js is uploaded next to index.html.'}
// Tag-6 B1 (owner, 22 Nov 2026): the item export adds Usable (usable on-hand, or physical when none is supplied) and Uncommitted (empty when the allocation is unknown), after Allocated
