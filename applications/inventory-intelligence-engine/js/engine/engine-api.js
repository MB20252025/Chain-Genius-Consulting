/* Chain Genius – Inventory Intelligence Engine, v0.7 checkpoint A1
 * engine/engine-api.js
 * Phase 1 engine wrapper: the single entry point new (v0.7) code uses to run the existing v0.6 engine.
 *
 * Why it exists: the v0.6 engine reads its settings (CFG), its input (WB) and its last result (R) from shared globals.
 * runEngine() puts a copy of the requested settings (and optionally another workbook) in place, runs exactly the same
 * calculation sequence as app.js run(), collects the results, and then restores CFG, R and WB, also when an error occurs.
 *
 * Safe only because the engine is synchronous: nothing else can run while runEngine() is running.
 * tests/test-a1-no-async.js fails if calculations.js, forecasting.js or this file ever contain asynchronous code.
 *
 * It does not change any v0.6 formula, file or screen. The 17 tabs keep using R exactly as before.
 * Plain script (no build step). Loaded last in index.html, after excel-import.js.
 */
const CGEngine=(()=>{
  'use strict';
  let busy=false;

  const fail=(code,message)=>{const e=new Error(message);e.code=code;return e};

  // Freeze a result and everything inside it, so callers cannot change it by accident.
  // (A Date inside stays changeable through its own methods, e.g. setTime(); results are read-only by convention for those.)
  const deepFreeze=root=>{const seen=new Set(),stack=[root];
    while(stack.length){const o=stack.pop();if(o===null||typeof o!=='object'||seen.has(o))continue;seen.add(o);Object.freeze(o);
      for(const k of Object.keys(o))stack.push(o[k])}
    return root};

  // Settings overrides: only existing setting names, only finite numbers. Range checks belong to the approved calculation list (A2).
  const checkSettings=s=>{if(s===undefined||s===null)return {};
    if(typeof s!=='object'||Array.isArray(s))throw fail('BAD_ARGS','settings must be an object of setting names and numbers');
    for(const [k,v] of Object.entries(s)){
      if(!Object.prototype.hasOwnProperty.call(CFG0,k))throw fail('BAD_ARGS','unknown setting: '+k);
      if(typeof v!=='number'||!isFinite(v))throw fail('BAD_ARGS','setting '+k+' must be a finite number')}
    return s};

  // runEngine({settings, workbook})
  //   settings: optional partial overrides of the current settings, e.g. {z:1.9}. The current CFG values are the base.
  //   workbook: optional SheetJS workbook to analyse instead of the currently loaded one (WB).
  // Returns a frozen object: {result, mrp, feas, forecasts, forecastCredibility, clientQuestions, confidence}.
  //   result is what app.js run() would put in R for the same workbook and settings.
  function runEngine(opts){
    opts=opts||{};
    if(busy)throw fail('ENGINE_BUSY','a calculation is already running');
    const over=checkSettings(opts.settings);
    const wb=opts.workbook===undefined?WB:opts.workbook;
    if(!wb||!wb.Sheets)throw fail('NO_WORKBOOK','no workbook is loaded');
    busy=true;
    const keys=Object.keys(over),savedVals=keys.map(k=>CFG[k]),savedR=typeof R==='undefined'?undefined:R,savedWB=WB;
    try{
      keys.forEach(k=>{CFG[k]=over[k]});
      WB=wb;
      // --- the calculation sequence of app.js run(), without the screen updates ---
      R=analyse();CGShared.markDiscontinued(R,WB);
      const p0=CFG.pol;CFG.pol=p0?0:1;try{R.alt=analyse()}finally{CFG.pol=p0}
      const s0=CFG.sup;CFG.sup=s0===1?0:1;try{R.altS=analyse()}finally{CFG.sup=s0}
      link();
      // --- results the tabs work out on demand, collected while this result is in place ---
      const out={result:R,mrp:mrp(),feas:feas(),forecasts:fcAll(),forecastCredibility:R.hasF?fcCredAll():null,clientQuestions:qs(),confidence:confAreas()}; /* X1 WP4 (20 Nov 2026): when js/validation/x1-integrity.js is loaded, attach field states, provenance, calendar history and dependency assessment as out.integrity (outside result, so route comparisons are unaffected). opts.integrity: a record built by CGValidation.fromImport on the import route. It changes no figure; a failure of the check itself is reported, never hidden as success. */const V=globalThis.CGValidation;if(V&&typeof V.forRun==='function'){if(opts.integrity!==undefined&&!(opts.integrity&&opts.integrity.route==='import'&&Array.isArray(opts.integrity.records)))throw fail('BAD_INTEGRITY','opts.integrity must be a record from CGValidation.fromImport');try{out.integrity=V.forEngineResult({workbook:wb,XLSX:globalThis.XLSX,imported:opts.integrity,result:R,sup:CFG.sup,pol:CFG.pol})}catch(e){out.integrity=Object.freeze({status:'integrity check failed',error:String(e&&e.message||e)})}}
      return deepFreeze(out);
    }finally{
      keys.forEach((k,i)=>{CFG[k]=savedVals[i]});
      R=savedR;WB=savedWB;busy=false;
    }
  }

  // current() (Stage 3B Phase 0, 22 Nov 2026): the results ALREADY calculated for the screen, for the view layer
  //   (js/views/contract.js). It runs no calculation and changes nothing. Unlike runEngine() the objects are not frozen,
  //   because app.js still memoises into R; the view layer only reads them, and tests/test-view-contract.js proves that.
  //   Returns {result, settings (a frozen copy of CFG), settingDefs, mrp, feas, forecasts, forecastCredibility,
  //   clientQuestions, confidence, x1Sum (the X1/D4 partial-total helper), shared (CGShared: the shared derived figures
  //   that the existing tabs also use; Stage 3B N-4, 23 Nov 2026)}.
  function current(){
    if(typeof R==='undefined'||!R||!R.fg)throw fail('NO_RESULT','no analysis has been run');
    return Object.freeze({result:R,settings:Object.freeze(Object.assign({},CFG)),settingDefs:SETDEF,mrp:mrp(),feas:feas(),forecasts:fcAll(),forecastCredibility:R.hasF?fcCredAll():null,clientQuestions:qs(),confidence:confAreas(),x1Sum:x1Sum,shared:CGShared,coverBands:bucket,methodNames:FNAME});
  }

  // currentResult() (Stage 3B, 23 Nov 2026): the result object now on screen, or null; lets the new interface notice a new
  //   analysis cheaply (no MRP/forecast collection). Read-only by convention, like current().
  function currentResult(){return typeof R==='undefined'||!R||!R.fg?null:R}

  /* duplicates (Stage 3B Phase 3, owner rules A–C, 25 Nov 2026): the customer's decisions on product-months recorded on more
   * than one row. Stored in this browser only (localStorage key below), under the dataset fingerprint of the loaded workbook
   * (calculations.js prepDemand: dsId), so one dataset's decisions never touch another's. A decision records the exact records it
   * was made on (group fingerprint) and, for a chosen record, that record's own fingerprint: it applies only while the group still
   * holds exactly those records, whatever their order; otherwise the engine returns the group for review. Kept in this browser;
   * the customer can download them as a file and load it again (another browser, or after site data is cleared). When browser
   * storage is unavailable they last only until the page is closed (storageOK() says which). KNOWN-LIMITATIONS 22. */
  /* Storage format v2 (Phase 3 follow-up, owner decision 27 Nov 2026): {version:2, sets:{datasetId:{key:decision}}, meta:{datasetId:{label,
     saved,products}}}. A decision is {v:2, g:group fingerprint, n:records, c:'accept'|'row'|'exclude', f:record fingerprint, at:date}.
     The 25 Nov 2026 key (v1) is still read, so nothing saved then is lost; the next save writes v2 and removes v1. */
  const DKEY='scie.duplicateDecisions.v2',DKEY1='scie.duplicateDecisions.v1',FORMAT='scie-duplicate-decisions';
  let storeOK=false;DUPDEC.meta=DUPDEC.meta||{};
  const isObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
  const okDec=d=>isObj(d)&&typeof d.g==='string'&&d.g.length<=64&&Number.isInteger(d.n)&&d.n>1&&d.n<100000&&['accept','row','exclude'].includes(d.c)&&(d.f===null||d.f===undefined||(typeof d.f==='string'&&d.f.length<=64));
  /* keep only well-formed entries: a damaged or hand-edited store can never apply a decision it does not describe exactly */
  const clean=sets=>{const out={};if(!isObj(sets))return out;Object.keys(sets).forEach(ds=>{if(typeof ds!=='string'||ds.length>64||!isObj(sets[ds]))return;const o={};Object.keys(sets[ds]).forEach(k=>{if(k.length<=200&&okDec(sets[ds][k]))o[k]=Object.assign({},sets[ds][k])});if(Object.keys(o).length)out[ds]=o});return out};
  const loadDec=()=>{try{if(typeof localStorage==='undefined'){DUPDEC.sets={};storeOK=false;return}
    const s2=localStorage.getItem(DKEY),s1=localStorage.getItem(DKEY1),o2=s2?JSON.parse(s2):null,o1=s1?JSON.parse(s1):null;
    DUPDEC.sets=Object.assign({},clean(o1),clean(o2&&o2.sets));DUPDEC.meta=isObj(o2&&o2.meta)?o2.meta:{};storeOK=true}catch(e){DUPDEC.sets={};DUPDEC.meta={};storeOK=false}};
  const saveDec=()=>{try{if(typeof localStorage==='undefined')return false;localStorage.setItem(DKEY,JSON.stringify({version:2,sets:DUPDEC.sets,meta:DUPDEC.meta}));localStorage.removeItem(DKEY1);return true}catch(e){return false}};
  loadDec();
  const need=()=>{const r=currentResult();if(!r)throw fail('NO_RESULT','no analysis has been run');return r};
  const touch=r=>{DUPDEC.meta[r.dsId]={label:String(r.title||'').slice(0,120),saved:new Date().toISOString().slice(0,10),products:(r.fg||[]).length}};
  /* decide(key, choice, recordFp): choice 'accept' (the first row, as shown by default), 'row' (the record with fingerprint
     recordFp) or 'exclude' (no value for the month). Records the decision only: the caller re-runs the analysis (the screen calls run()). */
  function decide(key,choice,fp){
    const r=need(),g=(r.dups||[]).find(x=>x.key===key);if(!g)throw fail('BAD_ARGS','no duplicate group '+key);
    if(!['accept','row','exclude'].includes(choice))throw fail('BAD_ARGS','choice must be accept, row or exclude');
    const f=choice==='accept'?g.rows[0].fp:choice==='row'?fp:null;
    if(choice==='row'&&!g.rows.some(x=>x.fp===fp))throw fail('BAD_ARGS','that record is not in this group');
    const set=DUPDEC.sets[r.dsId]||(DUPDEC.sets[r.dsId]={});
    set[key]={v:2,g:g.gfp,n:g.rows.length,c:choice,f,at:new Date().toISOString().slice(0,10)};
    if(r.dsId0&&DUPDEC.sets[r.dsId0]){delete DUPDEC.sets[r.dsId0][key];if(!Object.keys(DUPDEC.sets[r.dsId0]).length)delete DUPDEC.sets[r.dsId0]}
    touch(r);return {saved:saveDec()}}
  /* forget(key): remove the decision; the group returns to review with the first-row default. */
  function forget(key){const r=need();[r.dsId,r.dsId0].forEach(ds=>{const set=DUPDEC.sets[ds];if(set&&set[key]){delete set[key];if(!Object.keys(set).length)delete DUPDEC.sets[ds]}});return {saved:saveDec()}}
  /* related(): decisions saved for OTHER datasets (e.g. this workbook before a product was added) that match one of this workbook's
     duplicate groups EXACTLY (same product, month and record fingerprints). Nothing is applied until the customer adopts them. */
  function related(){const r=need(),out=[];Object.keys(DUPDEC.sets).forEach(ds=>{if(ds===r.dsId||ds===r.dsId0)return;const set=DUPDEC.sets[ds],keys=(r.dups||[]).filter(g=>{const d=set[g.key];return d&&d.v===2&&d.g===g.gfp&&!(DUPDEC.sets[r.dsId]||{})[g.key]}).map(g=>g.key);if(keys.length)out.push({dataset:ds,label:(DUPDEC.meta[ds]||{}).label||'',saved:(DUPDEC.meta[ds]||{}).saved||'',matches:keys.length,keys})});return out.sort((a,b)=>b.matches-a.matches)}
  /* adopt(dataset): copy into this dataset only the decisions from that dataset whose records match exactly. */
  function adopt(ds){const r=need(),rel=related().find(x=>x.dataset===ds);if(!rel)throw fail('BAD_ARGS','no matching decisions from that dataset');const set=DUPDEC.sets[r.dsId]||(DUPDEC.sets[r.dsId]={});rel.keys.forEach(k=>{set[k]=Object.assign({},DUPDEC.sets[ds][k])});touch(r);return {adopted:rel.keys.length,saved:saveDec()}}
  /* exportText(): every saved decision (all datasets) as a JSON file, so they can be restored after browser storage is cleared or
     carried to another browser. importText(text): merge a file made by exportText; per decision the later date wins. A malformed
     file changes nothing. Imported decisions still apply only where the records match exactly. */
  function exportText(){return JSON.stringify({format:FORMAT,version:2,exported:new Date().toISOString(),sets:DUPDEC.sets,meta:DUPDEC.meta},null,1)}
  function importText(text){let o;try{o=JSON.parse(String(text))}catch(e){throw fail('BAD_ARGS','this is not a decisions file (not valid JSON)')}
    if(!isObj(o)||o.format!==FORMAT||o.version!==2)throw fail('BAD_ARGS','this is not a decisions file made by this tool');
    const inc=clean(o.sets);let added=0,kept=0;Object.keys(inc).forEach(ds=>{const set=DUPDEC.sets[ds]||(DUPDEC.sets[ds]={});Object.keys(inc[ds]).forEach(k=>{const a=set[k],b=inc[ds][k];if(!a||String(b.at||'')>String(a.at||'')){set[k]=b;added++}else kept++});if(isObj(o.meta)&&isObj(o.meta[ds])&&!DUPDEC.meta[ds])DUPDEC.meta[ds]={label:String(o.meta[ds].label||'').slice(0,120),saved:String(o.meta[ds].saved||'').slice(0,10),products:Number(o.meta[ds].products)||0}});
    return {added,kept,saved:saveDec()}}
  const count=()=>Object.values(DUPDEC.sets).reduce((a,s)=>a+Object.keys(s).length,0);
  const duplicates=Object.freeze({decide,forget,related,adopt,exportText,importText,count,reload:loadDec,storageOK:()=>storeOK,key:DKEY});
  /* blank months (Stage 3C Phase 1 D; stage3-design/stage3c/ROADMAP.md, frozen 28 Nov 2026). The customer is asked whether a
   * blank month means zero sales or is unknown. The answer is kept per dataset (dataset fingerprint, as for duplicates) with
   * per-product overrides, in this browser (key below). It is NEVER applied automatically and, until the separately approved Phase
   * 4 switch-over, it changes demand PROFILES only (CGEngine.profiles(), shadow): every approved calculation keeps treating a
   * blank month as unknown. Format v1 (new in Stage 3C; flagged for the owner at the Phase 1 exit): {version:1, sets:{datasetId:
   * {c:'zero'|'unknown'|null, at, label, o:{productId:{c:'zero'|'unknown', at}}}}}. */
  const BKEY='scie.blankMonthPolicy.v1',BFORMAT='scie-blank-month-answers',BLANK={sets:{}},CH=['zero','unknown'];let bOK=false;
  const okB=e=>isObj(e)&&(e.c===null||e.c===undefined||CH.includes(e.c))&&(e.o===undefined||isObj(e.o));
  const cleanB=sets=>{const out={};if(!isObj(sets))return out;Object.keys(sets).forEach(ds=>{const e=sets[ds];if(ds.length>64||!okB(e))return;const o={};
   Object.keys(e.o||{}).forEach(k=>{const x=e.o[k];if(k.length<=200&&isObj(x)&&CH.includes(x.c))o[k]={c:x.c,at:String(x.at||'').slice(0,10)}});
   out[ds]={c:CH.includes(e.c)?e.c:null,at:String(e.at||'').slice(0,10),label:String(e.label||'').slice(0,120),o}});return out};
  const loadB=()=>{try{if(typeof localStorage==='undefined'){BLANK.sets={};bOK=false;return}const t=localStorage.getItem(BKEY),o=t?JSON.parse(t):null;BLANK.sets=cleanB(o&&o.sets);bOK=true}catch(e){BLANK.sets={};bOK=false}};
  const saveB=()=>{try{if(typeof localStorage==='undefined')return false;localStorage.setItem(BKEY,JSON.stringify({version:1,sets:BLANK.sets}));return true}catch(e){return false}};
  loadB();
  const bset=r=>BLANK.sets[r.dsId]||null,today=()=>new Date().toISOString().slice(0,10);
  const blankPol=r=>{const e=bset(r),c=e&&e.c==='zero'?'zero':'unknown',o=(e&&e.o)||{};return {fn:id=>o[id]?o[id].c:c,key:JSON.stringify(e||null)}};
  /* status(): the question, the current answer and the products it concerns. A product "has blanks" when a month between its
     first and last recorded month, or after its last one, is blank (months before its first record are not asked about). */
  function bStatus(){const r=need(),e=bset(r),rows=(r.fg||[]).map(x=>({id:x.id,interior:(x.gap&&x.gap.interior)||0,trailing:(x.gap&&x.gap.trailing)||0})).filter(x=>x.interior+x.trailing>0);
   return {answer:e&&e.c?e.c:null,answeredAt:e&&e.c?e.at:null,overrides:Object.keys((e&&e.o)||{}).map(id=>({id,c:e.o[id].c,at:e.o[id].at})),products:rows.length,
    blankMonths:rows.reduce((q,x)=>q+x.interior+x.trailing,0),list:rows,storageOK:bOK,appliesTo:'demand profiles only (preview), and only to blank months between recorded months; blank months after a product\'s last recorded month always stay unknown; approved figures still treat blank months as unknown'}}
  /* answer(choice): 'zero' (a blank month means no sales), 'unknown' (the month is not known), or null (clear the answer). */
  function bAnswer(c){const r=need();if(c!==null&&!CH.includes(c))throw fail('BAD_ARGS','answer must be zero, unknown or null');
   const e=BLANK.sets[r.dsId]||(BLANK.sets[r.dsId]={c:null,at:'',label:'',o:{}});e.c=c;e.at=today();e.label=String(r.title||'').slice(0,120);
   if(c===null&&!Object.keys(e.o).length)delete BLANK.sets[r.dsId];return {saved:saveB()}}
  /* override(productId, choice): a different answer for one product ('zero' or 'unknown'), or null to follow the general answer. */
  function bOverride(id,c){const r=need();if(!(r.fg||[]).some(x=>x.id===id))throw fail('BAD_ARGS','no finished good '+id);if(c!==null&&!CH.includes(c))throw fail('BAD_ARGS','override must be zero, unknown or null');
   const e=BLANK.sets[r.dsId]||(BLANK.sets[r.dsId]={c:null,at:'',label:String(r.title||'').slice(0,120),o:{}});if(c===null)delete e.o[id];else e.o[id]={c,at:today()};
   if(e.c===null&&!Object.keys(e.o).length)delete BLANK.sets[r.dsId];return {saved:saveB()}}
  function bExport(){return JSON.stringify({format:BFORMAT,version:1,exported:new Date().toISOString(),sets:BLANK.sets},null,1)}
  function bImport(text){let o;try{o=JSON.parse(String(text))}catch(e){throw fail('BAD_ARGS','this is not a blank-month answers file (not valid JSON)')}
   if(!isObj(o)||o.format!==BFORMAT||o.version!==1)throw fail('BAD_ARGS','this is not a blank-month answers file made by this tool');
   const inc=cleanB(o.sets);let added=0,kept=0;Object.keys(inc).forEach(ds=>{const a=BLANK.sets[ds];if(!a||String(inc[ds].at)>String(a.at)){BLANK.sets[ds]=inc[ds];added++}else kept++});return {added,kept,saved:saveB()}}
  /* related(): answers saved for OTHER datasets (for example this workbook before a product was added, which changes the dataset
     fingerprint). Never applied automatically and never deleted: the customer chooses to use them (adopt). */
  function bRelated(){const r=need(),ids=new Set((r.fg||[]).map(x=>x.id));return Object.keys(BLANK.sets).filter(ds=>ds!==r.dsId).map(ds=>{const e=BLANK.sets[ds],o=Object.keys(e.o||{});
    return {dataset:ds,label:e.label,at:e.at,answer:e.c,overrides:o.length,matching:o.filter(id=>ids.has(id)).length}}).filter(x=>x.answer||x.matching).sort((a,b)=>String(b.at).localeCompare(String(a.at)))}
  /* adopt(dataset): copy that dataset's general answer (only if this one has none) and its overrides for products in this workbook
     (only where this one has none): what the customer has already decided here always wins. The source entry is kept. */
  function bAdopt(ds){const r=need();if(ds===r.dsId||!BLANK.sets[ds])throw fail('BAD_ARGS','no saved answers for that dataset');const src=BLANK.sets[ds],ids=new Set((r.fg||[]).map(x=>x.id));
   const e=BLANK.sets[r.dsId]||(BLANK.sets[r.dsId]={c:null,at:'',label:String(r.title||'').slice(0,120),o:{}});let general=false,over=0;
   if(!e.c&&src.c){e.c=src.c;e.at=today();general=true}Object.keys(src.o||{}).forEach(id=>{if(ids.has(id)&&!e.o[id]){e.o[id]={c:src.o[id].c,at:today()};over++}});
   if(e.c===null&&!Object.keys(e.o).length)delete BLANK.sets[r.dsId];return {general,overrides:over,saved:saveB()}}
  const blanks=Object.freeze({related:bRelated,adopt:bAdopt,status:bStatus,answer:bAnswer,override:bOverride,exportText:bExport,importText:bImport,reload:loadB,storageOK:()=>bOK,key:BKEY});
  /* profiles() (Stage 3C Phase 1 C, shadow): demand profiles of the analysed result (forecasting.js CGProfile), with each product's
     excluded duplicate months and blank-month answer. Calculated on request and memoised; runs nothing else and changes nothing. */
  function profiles(){const r=need(),p=blankPol(r);return CGProfile.forResult(r,p.fn,p.key)}
  /* forecast history v1 (Stage 3C Phase 2; stage3-design/stage3c/FORECAST_HISTORY_SPEC.md, frozen 28 Nov 2026). Pure, synchronous
   * functions over a history OBJECT that the customer keeps as a file (the screen layer compresses it with gzip). Nothing here is
   * stored in the repository or sent anywhere. Rule numbers refer to the specification. */
  const HFMT='scie-forecast-history',HVER=1,EVALV='stage3c-p2-eval-v1';
  /* SHA-256 (FIPS 180-4), synchronous, UTF-8 input; hex output */
  const sha256=str=>{const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
   const b=[];for(let i=0;i<str.length;i++){let c=str.charCodeAt(i);if(c>=0xd800&&c<0xdc00&&i+1<str.length){const d=str.charCodeAt(i+1);if(d>=0xdc00&&d<0xe000){c=0x10000+((c-0xd800)<<10)+(d-0xdc00);i++}}
    if(c<0x80)b.push(c);else if(c<0x800)b.push(0xc0|c>>6,0x80|c&63);else if(c<0x10000)b.push(0xe0|c>>12,0x80|c>>6&63,0x80|c&63);else b.push(0xf0|c>>18,0x80|c>>12&63,0x80|c>>6&63,0x80|c&63)}
   const l=b.length;b.push(0x80);while(b.length%64!==56)b.push(0);const hi=Math.floor(l/0x20000000),lo=(l*8)>>>0;b.push(hi>>>24&255,hi>>>16&255,hi>>>8&255,hi&255,lo>>>24,lo>>>16&255,lo>>>8&255,lo&255);
   const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Array(64),r=(x,n)=>x>>>n|x<<32-n;
   for(let o=0;o<b.length;o+=64){for(let i=0;i<16;i++)w[i]=b[o+4*i]<<24|b[o+4*i+1]<<16|b[o+4*i+2]<<8|b[o+4*i+3];for(let i=16;i<64;i++){const s0=r(w[i-15],7)^r(w[i-15],18)^w[i-15]>>>3,s1=r(w[i-2],17)^r(w[i-2],19)^w[i-2]>>>10;w[i]=w[i-16]+s0+w[i-7]+s1|0}
    let[a,bb,c,d,e,f,g,h]=H;for(let i=0;i<64;i++){const t1=h+(r(e,6)^r(e,11)^r(e,25))+(e&f^~e&g)+K[i]+w[i]|0,t2=(r(a,2)^r(a,13)^r(a,22))+(a&bb^a&c^bb&c)|0;h=g;g=f;f=e;e=d+t1|0;d=c;c=bb;bb=a;a=t1+t2|0}
    H[0]=H[0]+a|0;H[1]=H[1]+bb|0;H[2]=H[2]+c|0;H[3]=H[3]+d|0;H[4]=H[4]+e|0;H[5]=H[5]+f|0;H[6]=H[6]+g|0;H[7]=H[7]+h|0}
   return H.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('')};
  /* canonical JSON (rule 12): keys sorted, non-finite numbers as null; numbers are rounded to 2 decimals when the snapshot is built */
  const canon=v=>v===null||v===undefined?'null':typeof v==='number'?(isFinite(v)?JSON.stringify(v):'null'):typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canon).join(',')+']':'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
  const r2=v=>typeof v==='number'&&isFinite(v)?Math.round(v*100)/100:null,ym=t=>new Date(t).toISOString().slice(0,7),addM=(s,k)=>{const[y,m]=s.split('-').map(Number),d=new Date(Date.UTC(y,m-1+k,1));return d.toISOString().slice(0,7)};
  const shOf=o=>{const c=Object.assign({},o);delete c.contentHash;return c};
  function hSnapshot(){
   const r=need(),fc=fcAll(),pr=profiles(),sw=CGShadow.forResult(r,fc,pr,{service:0.95}),pol=blankPol(r),e=bset(r),ids=r.fg.map(x=>x.id),last=r.months[r.months.length-1];
   const sheetFp={};try{['Demand History','Inventory','Purchase Orders','BOM','Products','Materials','Suppliers','Production Orders'].forEach(n=>{if(typeof WB!=='undefined'&&WB&&WB.Sheets&&WB.Sheets[n])sheetFp[n]=sha256(JSON.stringify(XLSX.utils.sheet_to_json(WB.Sheets[n],{defval:null,raw:true}))).slice(0,16)})}catch(err){}
   const identity={datasetId:r.dsId,boundary:ym(last),inputFp:sheetFp,decisionsFp:sha256(canon(DUPDEC.sets[r.dsId]||{})).slice(0,16),
    blankPolicy:{customer:e&&e.c?e.c:'unknown',overrides:e?Object.keys(e.o).length:0,overridesFp:sha256(canon((e&&e.o)||{})).slice(0,16)},
    settings:Object.assign({},CFG,{serviceLevel:0.95}),engine:'SCIE v0.7 '+(typeof CGEngine!=='undefined'?'':'')+'a1',methodSets:{current:'approved-v0.7',shadow:CGShadow.VER},profileAlgorithm:CGProfile.ALG,leadTimeEstimator:'approved-v0.7',replaySeed:null};
   const col=f=>ids.map(f),F=id=>fc[id]&&fc[id].ok?fc[id]:null,start=addM(identity.boundary,1),S=id=>sw.items[id];
   const shadowVals=id=>{const p=S(id);if(p&&p.basis==='occasional')return new Array(12).fill(r2(p.rate.sba));const f=F(id);return f?f.f.slice(0,12).map(r2):null};
   const snap={snapshotId:sha256(canon(identity)).slice(0,16),identity,createdAt:new Date().toISOString(),revisionOf:null,state:'full',products:ids,
    profile:{segment:col(id=>pr.products[id].segment),flags:col(id=>pr.products[id].flags.slice()),reliability:col(id=>pr.products[id].reliability),recorded:col(id=>pr.products[id].U),missing:col(id=>pr.products[id].window.months-pr.products[id].U),trailingMissing:col(id=>pr.products[id].trailingMissing)},
    series:{current:{start,method:col(id=>F(id)?F(id).best:null),tier:col(id=>F(id)?F(id).tier:null),confidence:col(id=>F(id)?F(id).conf:null),testedError:col(id=>F(id)?r2(F(id).wbBest):null),values:col(id=>F(id)?F(id).f.slice(0,12).map(r2):null),lo80:col(id=>F(id)?F(id).lo.slice(0,12).map(r2):null),hi80:col(id=>F(id)?F(id).hi.slice(0,12).map(r2):null)},
     shadow:{start,method:col(id=>{const p=S(id);return p&&p.basis==='occasional'?'sba':F(id)?F(id).best:null}),tier:col(id=>F(id)?F(id).tier:null),confidence:col(id=>F(id)?F(id).conf:null),testedLeadTimeError:col(id=>S(id)&&S(id).ltErr!==undefined?r2(S(id).ltErr):null),values:col(shadowVals),lo80:col(()=>null),hi80:col(()=>null)},
     customer:{start,values:col(()=>null)}},
    inventory:{shadow:{ss:col(id=>S(id)&&S(id).ss!==undefined?r2(S(id).ss):null),rop:col(id=>S(id)&&S(id).rop!==undefined?r2(S(id).rop):null),leadTimeDays:col(id=>r2(r.fg.find(x=>x.id===id).lt)),leadTimeSpread:col(id=>r2(r.fg.find(x=>x.id===id).ltS||0)),ltReliability:col(id=>S(id)?(S(id).estimated?'estimated':'measured'):null)}}};
   snap.contentHash=sha256(canon(shOf(snap)));return snap}
  const newFile=()=>({format:HFMT,version:HVER,createdBy:{app:'SCIE v0.7',engine:'a1'},datasets:{}});
  const evCols=['evaluationId','snapshotId','snapshotHash','product','month','horizon','series','forecast','actual','status','actualSourceFp','evaluatedAt','evaluator','supersedes','supersededBy','reason'];
  const newDs=label=>({label,firstSeen:new Date().toISOString().slice(0,10),lastSeen:new Date().toISOString().slice(0,10),snapshots:[],evaluations:Object.fromEntries(evCols.map(c=>[c,[]])),archive:[]});
  /* add the current analysis to a history file (rules 7-8 of the snapshot rules): identical identity -> no new snapshot */
  function hCapture(file){const f=file||newFile(),r=need(),s=hSnapshot(),d=f.datasets[r.dsId]||(f.datasets[r.dsId]=newDs(String(r.title||'').slice(0,120)));d.lastSeen=new Date().toISOString().slice(0,10);
   const all=d.snapshots.concat(d.archive);if(all.some(x=>x.snapshotId===s.snapshotId))return {file:f,added:false,snapshotId:s.snapshotId};
   const prev=all.filter(x=>x.identity.boundary===s.identity.boundary).sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt)))[0];if(prev){s.revisionOf=prev.snapshotId;s.contentHash=sha256(canon(shOf(s)))}
   d.snapshots.push(s);return {file:f,added:true,snapshotId:s.snapshotId,revisionOf:s.revisionOf}}
  /* evaluate (rules 6, 7, 10): score every recorded forecast whose month is now known, append-only. A blank month is not scored
     unless the customer's answer for that product says blanks mean zero AND the month lies between recorded months (Round 6, 30 Nov
     2026: a month after the product's last recorded month is always missing, never zero). A corrected actual appends a new record
     that supersedes. */
  const interiorBlank=(hc,i)=>{let a=false,b=false;for(let j=0;j<i;j++)if(typeof hc[j]==='number'&&hc[j]>0){a=true;break}if(!a)return false;for(let j=i+1;j<hc.length;j++)if(typeof hc[j]==='number'&&hc[j]>=0){b=true;break}return b};
  function hEvaluate(f){const r=need(),d=f&&f.datasets&&f.datasets[r.dsId];if(!d)return {added:0,superseded:0};const E=d.evaluations,ix={},pol=blankPol(r),src=sha256(r.dsId+'|'+((hSnapshot().identity.inputFp||{})['Demand History']||'')).slice(0,16);
   const mi={};r.months.forEach((t,i)=>{mi[ym(t)]=i});const fgi={};r.fg.forEach(x=>{fgi[x.id]=x});
   E.evaluationId.forEach((id,i)=>{if(E.supersededBy[i]===null)ix[[E.snapshotId[i],E.product[i],E.month[i],E.horizon[i],E.series[i]].join('|')]=i});let added=0,sup=0;const now=new Date().toISOString();
   const push=(o,old)=>{const id=sha256(canon(o)+'|'+E.evaluationId.length).slice(0,16);evCols.forEach(c=>E[c].push(c==='evaluationId'?id:o[c]===undefined?null:o[c]));if(old!==undefined){E.supersededBy[old]=id;sup++}added++};
   const srcs=d.snapshots.map(s=>({id:s.snapshotId,hash:s.contentHash,b:s.identity.boundary,products:s.products,series:s.series})).concat(d.archive.map(a=>({id:a.snapshotId,hash:a.originalHash,b:a.identity.boundary,products:a.kept.products,arch:a.kept.series})));
   srcs.forEach(s=>{['current','shadow','customer'].forEach(k=>{s.products.forEach((p,j)=>{const x=fgi[p];if(!x)return;for(let h=1;h<=12;h++){const m=addM(s.b,h),i=mi[m];if(i===undefined)continue;
     const fv=s.series?(s.series[k]&&s.series[k].values&&s.series[k].values[j]?s.series[k].values[j][h-1]:null):(s.arch[k]&&s.arch[k].evaluated&&s.arch[k].evaluated[m+'|'+h]?s.arch[k].evaluated[m+'|'+h][j]:null);if(fv===null||fv===undefined)continue;
     let a=x.hc[i],st='recorded',why=null;if(a===null){if(pol.fn(p)==='zero'&&interiorBlank(x.hc,i)){a=0;why='blank treated as zero by customer answer'}else st='missing'}
     const key=[s.id,p,m,h,k].join('|'),old=ix[key],o={snapshotId:s.id,snapshotHash:s.hash,product:p,month:m,horizon:h,series:k,forecast:fv,actual:st==='missing'?null:a,status:st,actualSourceFp:src,evaluatedAt:now,evaluator:EVALV,supersedes:null,supersededBy:null,reason:why};
     if(old===undefined){push(o);continue}if(E.actual[old]===o.actual&&E.status[old]===o.status)continue;o.supersedes=E.evaluationId[old];o.reason=(why?why+'; ':'')+'actual changed in a later upload';push(o,old)}})})});
   return {added,superseded:sup}}
  /* accuracy report (rule 9): like for like, >= 10 products per segment and >= 3 overlapping months, else "insufficient data" */
  function hReport(f,series){const r=need(),d=f&&f.datasets&&f.datasets[r.dsId];if(!d)return {segments:{}};const E=d.evaluations,seg={},segOf={};
   d.snapshots.forEach(s=>s.products.forEach((p,j)=>{segOf[s.snapshotId+'|'+p]=s.profile.segment[j]}));d.archive.forEach(a=>a.kept.products.forEach((p,j)=>{segOf[a.snapshotId+'|'+p]=a.kept.segment[j]}));
   const earliest={};d.snapshots.concat(d.archive).forEach(s=>{const b=s.identity.boundary;if(!earliest[b]||String(s.createdAt)<String(earliest[b].createdAt))earliest[b]=s});const ok=new Set(Object.values(earliest).map(s=>s.snapshotId));
   E.evaluationId.forEach((id,i)=>{if(E.supersededBy[i]!==null||E.status[i]!=='recorded'||!ok.has(E.snapshotId[i]))return;const sg=segOf[E.snapshotId[i]+'|'+E.product[i]]||'unknown',k=E.product[i]+'|'+E.month[i]+'|'+E.horizon[i]+'|'+E.snapshotId[i];
    const g=seg[sg]||(seg[sg]={rows:{}}),row=g.rows[k]||(g.rows[k]={p:E.product[i],m:E.month[i],a:E.actual[i]});row[E.series[i]]=E.forecast[i]});
   const out={};Object.entries(seg).forEach(([sg,g])=>{const rows=Object.values(g.rows).filter(x=>series.every(s=>typeof x[s]==='number'));const P=new Set(rows.map(x=>x.p)),Mo=new Set(rows.map(x=>x.m));
    if(P.size<10||Mo.size<3){out[sg]={status:'insufficient data',products:P.size,months:Mo.size};return}const res={};series.forEach(s=>{let ae=0,ac=0;rows.forEach(x=>{ae+=Math.abs(x[s]-x.a);ac+=x.a});res[s]=ac?ae/ac:null});out[sg]={status:'ok',products:P.size,months:Mo.size,wape:res}});return {segments:out}}
  /* retention (rule 14): keep the last `keep` boundaries in full; older snapshots become verifiable archive records */
  function hArchive(f,keep){keep=keep||12;const r=need(),d=f.datasets[r.dsId];if(!d)return {archived:0};const bs=[...new Set(d.snapshots.map(s=>s.identity.boundary))].sort(),old=new Set(bs.slice(0,Math.max(0,bs.length-keep)));let n=0;
   const E=d.evaluations;d.snapshots=d.snapshots.filter(s=>{if(!old.has(s.identity.boundary))return true;const kept={products:s.products.slice(),segment:s.profile.segment.slice(),profileAlgorithm:s.identity.profileAlgorithm,series:{}};
    ['current','shadow','customer'].forEach(k=>{const ser=s.series[k],ev={};E.evaluationId.forEach((id,i)=>{if(E.snapshotId[i]!==s.snapshotId||E.series[i]!==k)return;const key=E.month[i]+'|'+E.horizon[i];if(!ev[key])ev[key]=s.products.map(()=>null);ev[key][s.products.indexOf(E.product[i])]=E.forecast[i]});kept.series[k]={method:ser.method?ser.method.slice():null,tier:ser.tier?ser.tier.slice():null,evaluated:ev}});
    const a={snapshotId:s.snapshotId,originalHash:s.contentHash,identity:s.identity,createdAt:s.createdAt,archivedAt:new Date().toISOString(),kept,dropped:['lo80','hi80','inventory','unevaluated horizons','profile details']};a.archiveHash=sha256(canon(a));d.archive.push(a);n++;return false});return {archived:n}}
  /* verification (rule 12): recompute every hash; a mismatch marks the record unverified */
  function hVerify(f){const out={verified:0,unverified:[]};Object.values(f.datasets||{}).forEach(d=>{(d.snapshots||[]).forEach(s=>{sha256(canon(shOf(s)))===s.contentHash?out.verified++:out.unverified.push(s.snapshotId)});
    (d.archive||[]).forEach(a=>{const c=Object.assign({},a);delete c.archiveHash;sha256(canon(c))===a.archiveHash?out.verified++:out.unverified.push(a.snapshotId)})});return out}
  function hImport(text){let f;try{f=JSON.parse(String(text))}catch(e){throw fail('BAD_ARGS','this is not a forecast history file (not valid JSON)')}
   /* History V2 (Round 8): version 1 and 2 are read; a higher version is refused with its number, and nothing is changed */
   if(isObj(f)&&f.format===HFMT&&typeof f.version==='number'&&f.version>HVER2)throw fail('BAD_ARGS',`this history file was made by a newer SCIE version (history format ${f.version}; this version reads 1 and 2). It was not loaded and your current history is unchanged.`);
   if(!isObj(f)||f.format!==HFMT||(f.version!==HVER&&f.version!==HVER2)||!isObj(f.datasets))throw fail('BAD_ARGS','this is not a forecast history file made by this tool (format/version)');
   if(f.version===HVER2){if(!isObj(f.compat)||f.compat.format!==HVER2)throw fail('BAD_ARGS','damaged version-2 history file (compat header missing)');
    Object.values(f.datasets).forEach(d=>{const v=d&&d.v2;if(!isObj(v)||!Array.isArray(v.signals)||!isObj(v.statusEvents)||!Array.isArray(v.log))throw fail('BAD_ARGS','damaged version-2 dataset entry');const n=(v.statusEvents.eventId||[]).length;
     evCols2.forEach(c=>{if(!Array.isArray(v.statusEvents[c])||v.statusEvents[c].length!==n)throw fail('BAD_ARGS','damaged status columns')});
     v.signals.forEach(g=>{const m=(g&&g.products||[]).length;if(!m||['activeYN','forecastLast','forecastNext','allocatedQty','openOrderQty','noDataMonths','unitCost'].some(k=>!Array.isArray(g[k])||g[k].length!==m))throw fail('BAD_ARGS','damaged signal snapshot')})})}
   Object.values(f.datasets).forEach(d=>{if(!isObj(d)||!Array.isArray(d.snapshots)||!Array.isArray(d.archive)||!isObj(d.evaluations))throw fail('BAD_ARGS','damaged dataset entry');const n=(d.evaluations.evaluationId||[]).length;
    evCols.forEach(c=>{if(!Array.isArray(d.evaluations[c])||d.evaluations[c].length!==n)throw fail('BAD_ARGS','damaged evaluation columns')});
    d.snapshots.forEach(s=>{const n=(s.products||[]).length;if(!s.identity||!s.series||['current','shadow'].some(k=>!s.series[k]||!Array.isArray(s.series[k].values)||s.series[k].values.length!==n))throw fail('BAD_ARGS','damaged snapshot '+String(s.snapshotId).slice(0,16))})});
   return {file:f,verify:hVerify(f),verify2:hVerify2(f)}}
  /* monitoring (Stage 3C Phase 2, owner instruction 28 Nov 2026; shadow): from the evaluation trail, per product and series, using
     one-month-ahead forecasts from the earliest snapshot of each boundary (rule 8):
       - bias alert: tracking signal |sum of errors / mean absolute error| > 4 with 6+ months (Brown's tracking signal);
       - deteriorating: mean absolute error of the last 3 months > 1.5 x that of the earlier months (6+ months in all);
       - alternative better: over the same 6+ months, the shadow series' absolute error is at least 10% lower than the current one.
     Advisory only: it changes no method; a product with fewer months says "not enough months yet". */
  function hMonitor(f){const r=need(),d=f&&f.datasets&&f.datasets[r.dsId];if(!d)return {products:{}};const E=d.evaluations,earliest={};
   d.snapshots.concat(d.archive).forEach(s=>{const b=s.identity.boundary;if(!earliest[b]||String(s.createdAt)<String(earliest[b].createdAt))earliest[b]=s});const ok=new Set(Object.values(earliest).map(s=>s.snapshotId)),g={};
   E.evaluationId.forEach((id,i)=>{if(E.supersededBy[i]!==null||E.status[i]!=='recorded'||E.horizon[i]!==1||!ok.has(E.snapshotId[i]))return;const p=g[E.product[i]]||(g[E.product[i]]={});(p[E.series[i]]||(p[E.series[i]]=[])).push({m:E.month[i],e:E.forecast[i]-E.actual[i]})});
   const out={};Object.entries(g).forEach(([p,ser])=>{const res={};Object.entries(ser).forEach(([k,a])=>{a.sort((x,y)=>x.m<y.m?-1:1);const n=a.length,mad=n?a.reduce((q,x)=>q+Math.abs(x.e),0)/n:0,ts=mad?a.reduce((q,x)=>q+x.e,0)/mad:0;
     const last=a.slice(-3),early=a.slice(0,-3),ml=last.length?last.reduce((q,x)=>q+Math.abs(x.e),0)/last.length:0,me=early.length?early.reduce((q,x)=>q+Math.abs(x.e),0)/early.length:0;
     res[k]={months:n,trackingSignal:n?Math.round(ts*100)/100:null,biasAlert:n>=6&&Math.abs(ts)>4,deteriorating:n>=6&&me>0&&ml>1.5*me,status:n<6?'not enough months yet':'monitored'}});
    const c=ser.current||[],sh=ser.shadow||[],cm={};c.forEach(x=>{cm[x.m]=x.e});const both=sh.filter(x=>cm[x.m]!==undefined);
    if(both.length>=6){const ac=both.reduce((q,x)=>q+Math.abs(cm[x.m]),0),as=both.reduce((q,x)=>q+Math.abs(x.e),0);res.alternativeBetter=ac>0&&as<=0.9*ac;res.compareMonths=both.length}else{res.alternativeBetter=null;res.compareMonths=both.length}
    out[p]=res});return {products:out,rules:'tracking signal > 4; last-3 error > 1.5 x earlier; alternative >= 10% lower error over 6+ shared months'}}
  /* summary(f): counts for the screen (no arithmetic on screens): snapshots, archived, evaluation records, advisory alerts */
  function hSummary(f){const ds=Object.values((f&&f.datasets)||{});let mo=null;try{mo=hMonitor(f)}catch(e){mo=null}const P=mo?Object.values(mo.products):[];
   return {snapshots:ds.reduce((a,d)=>a+d.snapshots.length,0),archived:ds.reduce((a,d)=>a+d.archive.length,0),evaluations:ds.reduce((a,d)=>a+d.evaluations.evaluationId.length,0),biasAlerts:P.filter(p=>p.current&&p.current.biasAlert).length,deteriorating:P.filter(p=>p.current&&p.current.deteriorating).length,
    /* History V2 (Round 8): the format version and V2 counts, counted here so screens do no arithmetic */
    version:f&&f.version===2?2:1,signalSnapshots:ds.reduce((a,d)=>a+(d.v2?d.v2.signals.length:0),0),statusStatements:ds.reduce((a,d)=>a+(d.v2?d.v2.statusEvents.eventId.length:0),0)}}
  /* ---- History V2 (FORECAST_HISTORY_SPEC_V2.md; owner authority Round 8, 30 Nov 2026). ADDITIVE: every V1 field, rule and hash is
     unchanged. A V2 file is a V1 file with version 2, a `compat` header, an optional `migration` record and, per dataset, a `v2`
     block holding (A) signal snapshots per upload and (B) an append-only customer status log. The V2 blocks carry their own hashes,
     so removing them (toV1) always gives a valid V1 file: that is the recovery path. No free text is stored in the status log:
     sources are roles from a fixed list and reasons are codes, so the first version holds no personal names. Nothing here changes
     any calculation; statuses are never used by any policy (owner decision 5). */
  const HVER2=2,SIGV='hv2-signals-1',ROLES=['sales','customer-service','operations','planning','supply-chain','finance','management','product-management','customer-system','other-role'],
   REASONS=['','end-of-life','replaced','seasonal','supply-issue','demand-pause','customer-request','correction','other'],STATUSES=['active','paused','discontinued','unknown'],
   evCols2=['eventId','product','status','effectiveMonth','lastIntendedSaleMonth','pauseStartMonth','expectedReturnMonth','sourceRole','reasonCode','statedOn','recordedAt','method','inputFp','supersedes','supersededBy','eventHash','chain'];
  const isYM=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v),isYMD=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v);
  const newV2=()=>({signals:[],statusEvents:Object.fromEntries(evCols2.map(c=>[c,[]])),statusChainHead:null,log:[]});
  /* upgrade a V1 file in place to V2 (only when V2 data is first written). The V1 content is untouched; its canonical hash is
     recorded so the downgrade can be checked against it. */
  function hUpgrade(f){if(!isObj(f)||f.format!==HFMT)throw fail('BAD_ARGS','not a forecast history file');if(f.version===HVER2)return f;if(f.version!==HVER)throw fail('BAD_ARGS','unknown history version '+f.version);
   const v1Hash=sha256(canon(f));f.version=HVER2;f.compat={format:HVER2,readableBy:'SCIE v0.7 (History V2 build, 30 Nov 2026) or later',olderVersions:'refuse this file; use history.toV1 to make a copy they can read',v1Fields:'unchanged'};
   f.migration={from:HVER,to:HVER2,at:new Date().toISOString(),v1CanonicalHash:v1Hash};Object.values(f.datasets).forEach(d=>{if(!d.v2)d.v2=newV2()});return f}
  /* recovery: a V1 copy (V2 blocks, compat and migration removed). The original file is not changed. */
  function hToV1(f){const c=JSON.parse(JSON.stringify(f));if(c.version===HVER)return c;delete c.compat;delete c.migration;c.version=HVER;Object.values(c.datasets||{}).forEach(d=>{delete d.v2});return c}
  const sigHash=g=>{const c=Object.assign({},g);delete c.signalsHash;return sha256(canon(c))};
  /* (A) record the status signals of the current upload for the snapshot that capture() made for it. One entry per snapshotId. */
  function hSignals(f){const r=need(),d=f&&f.datasets&&f.datasets[r.dsId];if(!d)throw fail('BAD_ARGS','capture the analysis into the history first');hUpgrade(f);
   const sid=hSnapshot().snapshotId,snap=d.snapshots.find(s=>s.snapshotId===sid)||d.archive.find(a=>a.snapshotId===sid);if(!snap)throw fail('BAD_ARGS','capture the analysis into the history first');
   if(d.v2.signals.some(g=>g.snapshotId===sid))return {file:f,added:false,snapshotId:sid};
   const sh=n=>{try{return typeof WB!=='undefined'&&WB&&WB.Sheets&&WB.Sheets[n]?XLSX.utils.sheet_to_json(WB.Sheets[n],{defval:null,raw:true}):null}catch(e){return null}},hdr=n=>{try{const ws=WB.Sheets[n];return ws?(XLSX.utils.sheet_to_json(ws,{header:1,raw:true})[0]||[]).map(x=>String(x).trim()):[]}catch(e){return []}};
   const ids=r.fg.map(x=>x.id),last=ym(r.months[r.months.length-1]),next=addM(last,1),P=sh('Products')||[],pm={};P.forEach(p=>{if(p&&p.SKU!==null&&p.SKU!==undefined)pm[String(p.SKU)]=p});
   /* month of a sheet date by the engine's own rule (calculations.js mk: +12 hours, then the UTC month), so every time zone agrees */
   const mkY=v=>{const t=v instanceof Date?+v:typeof v==='number'?v:typeof v==='string'?Date.parse(v):NaN;if(!isFinite(t))return null;const q=new Date(t+43200000);return ym(Date.UTC(q.getUTCFullYear(),q.getUTCMonth(),1))};
   const DH=sh('Demand History')||[],fcAt=(id,mo)=>{let v=null;DH.forEach(x=>{if(String(x.SKU)===String(id)&&mkY(x.Month_Start)===mo&&x.Forecast_Units!==null&&x.Forecast_Units!==''&&isFinite(+x.Forecast_Units))v=(v||0)+(+x.Forecast_Units)});return v};
   const PO=sh('Production Orders'),open={};(PO||[]).forEach(x=>{const st=String(x.Order_Status||'').toLowerCase(),due=x.Planned_Finish_Date?mkY(x.Planned_Finish_Date):null;
    if(x.SKU!==null&&x.SKU!==undefined&&!/complete|closed|cancel/.test(st)&&(!due||due>=last)&&isFinite(+x.Planned_Qty))open[String(x.SKU)]=(open[String(x.SKU)]||0)+(+x.Planned_Qty)});
   const nd=CGProfile.noDataForResult(r)||{},cP=hdr('Products'),cD=hdr('Demand History'),cI=hdr('Inventory');
   const g={snapshotId:sid,boundary:last,recordedAt:new Date().toISOString(),version:SIGV,products:ids.slice(),
    columnsPresent:{Active_YN:cP.includes('Active_YN'),Forecast_Units:cD.includes('Forecast_Units'),Allocated_Qty:cI.includes('Allocated_Qty'),ProductionOrders:!!PO},
    activeYN:ids.map(id=>{const v=pm[String(id)]?pm[String(id)].Active_YN:null;return v===null||v===undefined||String(v).trim()===''?null:String(v).trim().toUpperCase().slice(0,12)}),
    forecastLast:ids.map(id=>r2(fcAt(id,last))),forecastNext:ids.map(id=>r2(fcAt(id,next))),
    allocatedQty:ids.map(id=>{const x=r.fg.find(y=>y.id===id);return x&&typeof x.al==='number'&&isFinite(x.al)?r2(x.al):null}),
    openOrderQty:ids.map(id=>PO?r2(open[String(id)]||0):null),noDataMonths:ids.map(id=>nd[id]?nd[id].months:null),
    unitCost:ids.map(id=>{const x=r.fg.find(y=>y.id===id);return x&&typeof x.cost==='number'&&isFinite(x.cost)?r2(x.cost):null})};
   g.signalsHash=sigHash(g);d.v2.signals.push(g);return {file:f,added:true,snapshotId:sid}}
  /* (B) customer status statements: append-only. text = CSV with columns product,status,effective_month,stated_on,source_role
     [,last_intended_sale_month,pause_start_month,expected_return_month,reason_code,supersedes]. Rows that fail are refused with
     their row number; nothing is added unless every row is valid (all or nothing). */
  const csvRows=t=>{const rows=[];let row=[],cell='',q=false;t=String(t).replace(/^﻿/,'');for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}else if(c==='"')q=true;else if(c===','){row.push(cell);cell=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}else cell+=c}if(cell!==''||row.length){row.push(cell);rows.push(row)}
   const h=(rows.shift()||[]).map(x=>x.trim().toLowerCase());return rows.filter(r=>r.some(x=>x.trim()!=='')).map(r=>Object.fromEntries(h.map((k,i)=>[k,(r[i]||'').trim()])))};
  const evHash=(E,i)=>sha256(canon(Object.fromEntries(evCols2.filter(c=>!['eventHash','chain','supersededBy'].includes(c)).map(c=>[c,E[c][i]]))));
  function hStatusImport(f,text){const r=need(),d=f&&f.datasets&&f.datasets[r.dsId];if(!d)throw fail('BAD_ARGS','capture the analysis into the history first');
   const rows=csvRows(text),probs=[],known=new Set(r.fg.map(x=>String(x.id))),inFp=sha256(String(text)).slice(0,16),today=new Date().toISOString().slice(0,10);
   if(!rows.length)throw fail('BAD_ARGS','no status rows');
   const need5=['product','status','effective_month','stated_on','source_role'];const miss=need5.filter(c=>!(c in rows[0]));if(miss.length)throw fail('BAD_ARGS','missing column(s): '+miss.join(', '));
   const allow=['product','status','effective_month','stated_on','source_role','last_intended_sale_month','pause_start_month','expected_return_month','reason_code','supersedes'],extra=Object.keys(rows[0]).filter(c=>!allow.includes(c));
   if(extra.length)throw fail('BAD_ARGS','column(s) not accepted (free text is not stored, so no personal names can be): '+extra.join(', '));
   hUpgrade(f);const E=d.v2.statusEvents,ids=new Set(E.eventId),pend=[];
   rows.forEach((x,i)=>{const n=i+2,st=x.status.toLowerCase(),role=x.source_role.toLowerCase(),rc=(x.reason_code||'').toLowerCase();
    if(!known.has(x.product))return probs.push(`row ${n}: product "${x.product.slice(0,40)}" is not in this workbook`);
    if(!STATUSES.includes(st))return probs.push(`row ${n}: status must be one of ${STATUSES.join(', ')}`);
    if(!isYM(x.effective_month))return probs.push(`row ${n}: effective_month must be YYYY-MM`);
    if(!isYMD(x.stated_on)||x.stated_on>today)return probs.push(`row ${n}: stated_on must be a date YYYY-MM-DD, not in the future`);
    if(!ROLES.includes(role))return probs.push(`row ${n}: source_role must be a role from the list (${ROLES.join(', ')}); names are not stored`);
    if(!REASONS.includes(rc))return probs.push(`row ${n}: reason_code must be blank or one of ${REASONS.filter(Boolean).join(', ')}`);
    for(const c of ['last_intended_sale_month','pause_start_month','expected_return_month'])if(x[c]&&!isYM(x[c]))return probs.push(`row ${n}: ${c} must be YYYY-MM`);
    if(st==='discontinued'&&!x.last_intended_sale_month)return probs.push(`row ${n}: a discontinued product needs last_intended_sale_month`);
    if(x.supersedes){const k=E.eventId.indexOf(x.supersedes);if(k<0)return probs.push(`row ${n}: supersedes ${x.supersedes.slice(0,20)}: no such event`);if(E.supersededBy[k]!==null||pend.some(p=>p.supersedes===x.supersedes))return probs.push(`row ${n}: event ${x.supersedes} is already superseded`);if(E.product[k]!==x.product)return probs.push(`row ${n}: supersedes an event of another product`)}
    pend.push({product:x.product,status:st,effectiveMonth:x.effective_month,lastIntendedSaleMonth:x.last_intended_sale_month||null,pauseStartMonth:x.pause_start_month||null,expectedReturnMonth:x.expected_return_month||null,sourceRole:role,reasonCode:rc,statedOn:x.stated_on,supersedes:x.supersedes||null})});
   if(probs.length)throw fail('BAD_ARGS','status file refused, nothing added:\n'+probs.slice(0,20).join('\n')+(probs.length>20?`\n... and ${probs.length-20} more`:''));
   /* identical statements already in the log are not added again (re-importing the same file adds nothing) */
   const live=i=>E.supersededBy[i]===null,same=(p,i)=>['product','status','effectiveMonth','lastIntendedSaleMonth','pauseStartMonth','expectedReturnMonth','sourceRole','reasonCode','statedOn'].every(c=>E[c][i]===p[c]);
   let added=0,dup=0,sup=0;const now=new Date().toISOString();
   pend.forEach(p=>{if(!p.supersedes&&E.eventId.some((_,i)=>live(i)&&same(p,i))){dup++;return}
    const i=E.eventId.length;Object.assign(p,{recordedAt:now,method:'status-file',inputFp:inFp,supersededBy:null});evCols2.forEach(c=>{if(!['eventId','eventHash','chain'].includes(c))E[c].push(p[c]===undefined?null:p[c])});
    E.eventId.push(null);E.eventHash.push(null);E.chain.push(null);E.eventId[i]=sha256(canon(p)+'|'+i).slice(0,16);E.eventHash[i]=evHash(E,i);E.chain[i]=sha256((i?E.chain[i-1]:'')+E.eventHash[i]);
    if(p.supersedes){E.supersededBy[E.eventId.indexOf(p.supersedes)]=E.eventId[i];sup++}added++});
   d.v2.statusChainHead=E.chain.length?E.chain[E.chain.length-1]:null;d.v2.log.push({at:now,action:'status-import',inputFp:inFp,rows:rows.length,added,duplicates:dup,superseded:sup});
   return {file:f,added,duplicates:dup,superseded:sup}}
  /* verification of the V2 blocks (V1 verification is unchanged and separate) */
  function hVerify2(f){const out={signals:{verified:0,unverified:[]},events:{verified:0,unverified:[],chainOK:true}};if(!f||f.version!==HVER2)return out;
   Object.values(f.datasets||{}).forEach(d=>{const v=d.v2;if(!v)return;(v.signals||[]).forEach(g=>{sigHash(g)===g.signalsHash?out.signals.verified++:out.signals.unverified.push(g.snapshotId)});
    const E=v.statusEvents;let prev='';E.eventId.forEach((id,i)=>{if(evHash(E,i)===E.eventHash[i])out.events.verified++;else out.events.unverified.push(id);const ch=sha256(prev+E.eventHash[i]);if(ch!==E.chain[i])out.events.chainOK=false;prev=E.chain[i]});
    if((E.chain.length?E.chain[E.chain.length-1]:null)!==v.statusChainHead)out.events.chainOK=false;
    E.supersededBy.forEach((s,i)=>{if(s!==null){const k=E.eventId.indexOf(s);if(k<=i||E.supersedes[k]!==E.eventId[i])out.events.chainOK=false}})});return out}
  const v2ok=(f,d)=>{const v=hVerify2({version:HVER2,datasets:{x:d}});return v.events.unverified.length===0&&v.events.chainOK};
  /* status at a month: the latest effective, non-superseded statement. Two or more different statuses with the same effective month
     are a CONFLICT and are reported as such: no status is guessed. No statement = unknown. Signals are compared, never used to decide. */
  function hStatusAt(f,product,month){const r=need(),d=f&&f.datasets&&f.datasets[r.dsId];if(!d||!d.v2)return {status:'unknown',basis:'no statement'};if(!v2ok(f,d))throw fail('BAD_ARGS','the status log does not verify: statuses are not reported');
   const E=d.v2.statusEvents,mo=month||ym(r.months[r.months.length-1]),c=[];E.eventId.forEach((id,i)=>{if(E.product[i]===String(product)&&E.supersededBy[i]===null&&E.effectiveMonth[i]<=mo)c.push(i)});
   if(!c.length){const fut=E.eventId.some((id,i)=>E.product[i]===String(product)&&E.supersededBy[i]===null&&E.effectiveMonth[i]>mo);return {status:'unknown',basis:fut?'statement scheduled for a later month':'no statement'}}
   const top=c.reduce((m,i)=>E.effectiveMonth[i]>m?E.effectiveMonth[i]:m,''),at=c.filter(i=>E.effectiveMonth[i]===top),sts=[...new Set(at.map(i=>E.status[i]))];
   const ev=i=>({eventId:E.eventId[i],status:E.status[i],effectiveMonth:E.effectiveMonth[i],statedOn:E.statedOn[i],sourceRole:E.sourceRole[i]});
   if(sts.length>1)return {status:'conflict',basis:'different statuses stated for the same effective month; not resolved automatically',statements:at.map(ev)};
   const i=at.map(j=>j).sort((a,b)=>String(E.statedOn[b]).localeCompare(String(E.statedOn[a])))[0];return {status:sts[0],basis:'customer statement',statement:ev(i),competing:at.length>1?at.length:0}}
  /* review list: every product's status with conflicts and outdated statements against the signals. Advisory only. */
  function hStatusReview(f,month){const r=need(),d=f&&f.datasets&&f.datasets[r.dsId],mo=month||ym(r.months[r.months.length-1]),out=[];if(!d||!d.v2)return {month:mo,products:out};
   const sigs=d.v2.signals.filter(g=>g.boundary<=mo&&sigHash(g)===g.signalsHash).sort((a,b)=>a.boundary<b.boundary?-1:1),lastSig=sigs[sigs.length-1]||null,addY=(m,k)=>addM(m,k);
   r.fg.forEach(x=>{const s=hStatusAt(f,x.id,mo),flags=[];const j=lastSig?lastSig.products.indexOf(x.id):-1,yn=j>=0?lastSig.activeYN[j]:null,fwd=j>=0&&((lastSig.forecastNext[j]||0)>0||(lastSig.forecastLast[j]||0)>0||(lastSig.allocatedQty[j]||0)>0||(lastSig.openOrderQty[j]||0)>0),nd=j>=0?lastSig.noDataMonths[j]:null;
    if(s.status==='conflict')flags.push('conflicting statements');
    if(s.status==='discontinued'&&yn==='Y')flags.push('Active_YN is Y but the customer stated discontinued');
    if((s.status==='active'||s.status==='paused')&&yn==='N')flags.push('Active_YN is N but the customer stated '+s.status);
    if(s.status==='discontinued'&&fwd)flags.push('stated discontinued but a forward signal exists (forecast, allocation or open order)');
    if(s.status==='active'&&nd>0)flags.push(`stated active but no data for ${nd} month(s)`);
    if(s.statement&&s.statement.statedOn<addY(mo,-12)+'-01'){const changed=sigs.filter(g=>g.boundary>s.statement.statedOn.slice(0,7)).some((g,k,a)=>{const q=g.products.indexOf(x.id),p0=k?a[k-1].products.indexOf(x.id):-1;return k&&q>=0&&p0>=0&&a[k-1].activeYN[p0]!==g.activeYN[q]});flags.push('not re-confirmed for more than 12 months'+(changed?' and Active_YN has changed since':''))}
    if(flags.length||s.status!=='unknown')out.push({product:x.id,status:s.status,basis:s.basis,flags})});return {month:mo,products:out,note:'advisory: statuses are never used by any calculation (owner decision 5); conflicts are reported, not resolved'}}
  /* exports in the T7 formats (t7-evaluate.js --status-history and --truth). Unverified signal entries are left out; products with a
     conflict or no statement are left out of the truth export and listed. */
  function hExport(f,kind){const r=need(),d=f&&f.datasets&&f.datasets[r.dsId];if(!d||!d.v2)throw fail('BAD_ARGS','no V2 data for this workbook');const q=v=>{v=v===null||v===undefined?'':String(v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
   if(kind==='status-history'){const L=['sku,month,active_yn,forecast_units,allocated_qty,open_po_qty'];d.v2.signals.filter(g=>sigHash(g)===g.signalsHash).sort((a,b)=>a.boundary<b.boundary?-1:1).forEach(g=>g.products.forEach((p,j)=>L.push([p,g.boundary,g.activeYN[j],g.forecastLast[j],g.allocatedQty[j],g.openOrderQty[j]].map(q).join(','))));return {text:L.join('\n')+'\n'}}
   if(kind==='truth'){if(!v2ok(f,d))throw fail('BAD_ARGS','the status log does not verify: nothing exported');const L=['sku,class,last_intended_sale_month,pause_start_month,return_month,reason,source,recorded_on'],left=[];
    r.fg.forEach(x=>{const s=hStatusAt(f,x.id);if(!s.statement){left.push({product:x.id,why:s.status==='conflict'?'conflict':s.basis});return}const E=d.v2.statusEvents,i=E.eventId.indexOf(s.statement.eventId);
     L.push([x.id,s.status,E.lastIntendedSaleMonth[i],E.pauseStartMonth[i],E.expectedReturnMonth[i],E.reasonCode[i],'customer statement ('+E.sourceRole[i]+')',E.statedOn[i]].map(q).join(','))});return {text:L.join('\n')+'\n',leftOut:left}}
   throw fail('BAD_ARGS','kind must be status-history or truth')}
  const history=Object.freeze({summary:hSummary,monitor:hMonitor,snapshot:hSnapshot,capture:hCapture,evaluate:hEvaluate,report:hReport,archive:hArchive,verify:hVerify,importText:hImport,exportText:f=>JSON.stringify(f),newFile,sha256,canon,format:HFMT,version:HVER,
   v2:Object.freeze({version:HVER2,upgrade:hUpgrade,toV1:hToV1,recordSignals:hSignals,importStatuses:hStatusImport,statusAt:hStatusAt,review:hStatusReview,verify:hVerify2,exportFor:hExport,roles:ROLES.slice(),reasons:REASONS.slice(),statuses:STATUSES.slice()})});
  /* shadow(service) (Stage 3C Phase 2, shadow): inventory recommendations from the profiles and approved forecasts (forecasting.js
     CGShadow). Calculated on request; changes nothing. service: 0.5-0.999, default 0.95 (what-if only). */
  /* optional shadow inputs read from the workbook (owner approval 28 Nov 2026; customer data format addition): Products columns
     Minimum_Order_Qty, Pack_Size, Launch_Month, Launch_Expected_Monthly_Demand, Launch_Ramp_Profile ("25,50,100" = % of the expected
     monthly demand in launch months 1, 2, 3...; the last value continues). Purchase Orders lead times per material for the blended
     lead-time spread. Read once per analysed result; approved calculations do not use them. */
  const inMemo=typeof WeakMap!=='undefined'?new WeakMap():null,wrapMemo=typeof WeakMap!=='undefined'?new WeakMap():null;
  function shadowInputs(r){if(inMemo&&inMemo.has(r))return inMemo.get(r);const out={inputs:{},ltObs:[],stated:{},key:'',issues:[]};
   try{const rows=n=>typeof WB!=='undefined'&&WB&&WB.Sheets&&WB.Sheets[n]?XLSX.utils.sheet_to_json(WB.Sheets[n],{defval:null,raw:true}):[],num=v=>v===null||v===undefined||v===''?undefined:(isFinite(+v)&&+v>=0?+v:undefined);
    /* supplied values that cannot be used are listed in out.issues (shadow only; the approved data-quality list is unchanged) */
    const bad=(id,col,v,why)=>out.issues.push({sku:String(id),column:col,value:v instanceof Date?v.toISOString().slice(0,10):v,problem:why}),
     chk=(p,col)=>{const v=p[col];if(v!==null&&v!==undefined&&v!==''&&num(v)===undefined)bad(p.SKU,col,v,'not a number of 0 or more; ignored')};
    rows('Products').forEach(p=>{const id=p.SKU;if(id===null||id===undefined)return;['Minimum_Order_Qty','Pack_Size','Launch_Expected_Monthly_Demand'].forEach(c=>chk(p,c));
     const lmv=p.Launch_Month,rpv=p.Launch_Ramp_Profile,has=v=>v!==null&&v!==undefined&&v!=='';
     if(has(lmv)&&!(Object.prototype.toString.call(lmv)==='[object Date]'&&isFinite(+lmv))&&!(typeof lmv==='string'&&/^\d{4}-\d{2}/.test(lmv)))bad(id,'Launch_Month',lmv,'not a date; launch month ignored');
     if(has(rpv)&&String(rpv).split(/[,;\s]+/).filter(Boolean).some(x=>!/^\d+(\.\d+)?$/.test(x)))bad(id,'Launch_Ramp_Profile',rpv,'entries that are not numbers of 0 or more are ignored');
     if((has(lmv)||has(rpv))&&num(p.Launch_Expected_Monthly_Demand)===undefined)bad(id,has(lmv)?'Launch_Month':'Launch_Ramp_Profile',has(lmv)?lmv:rpv,'no usable Launch_Expected_Monthly_Demand; launch plan ignored');
     const e={},moq=num(p.Minimum_Order_Qty),pack=num(p.Pack_Size),ex=num(p.Launch_Expected_Monthly_Demand);if(moq)e.moq=moq;if(pack)e.pack=pack;
     if(ex!==undefined){let lm=p.Launch_Month,idx=null;const d=Object.prototype.toString.call(lm)==='[object Date]'?lm:typeof lm==='string'&&/^\d{4}-\d{2}/.test(lm)?new Date(lm.slice(0,7)+'-01T00:00:00Z'):null;
      /* month index on the analysis calendar (0 = first month; may be beyond the last month for a planned launch); the date is read at noon UTC so a midnight date in any time zone gives its own month */
      if(d&&isFinite(+d)){const q=new Date(+d+12*36e5),f=new Date(r.months[0]);idx=(q.getUTCFullYear()-f.getUTCFullYear())*12+(q.getUTCMonth()-f.getUTCMonth())}
      const ramp=String(p.Launch_Ramp_Profile===null||p.Launch_Ramp_Profile===undefined?'':p.Launch_Ramp_Profile).split(/[,;\s]+/).filter(Boolean).map(Number).filter(v=>isFinite(v)&&v>=0).map(v=>v>1.5?v/100:v);
      e.launch={expected:ex,monthIndex:idx,ramp}}if(Object.keys(e).length)out.inputs[id]=e});
    rows('Materials').forEach(m=>{const v=num(m.Standard_Lead_Time_Days);if(m.Material_ID&&v!==undefined)out.stated[m.Material_ID]=v});
    rows('Purchase Orders').forEach(q=>{const a=q.Order_Date,b=q.Received_Date,isD=v=>Object.prototype.toString.call(v)==='[object Date]'&&isFinite(+v);if(q.Material_ID&&isD(a)&&isD(b)&&+b>=+a)out.ltObs.push({m:q.Material_ID,s:q.Supplier_ID,d:Math.round((+b-+a)/864e5)})});
    out.key=sha256(canon(out.inputs)).slice(0,12)}catch(e){}if(inMemo)inMemo.set(r,out);return out}
  function shadow(service,opt){const r=need();if(typeof service==='string'&&service.trim()!=='')service=+service;if(service!==undefined&&!(service>=0.5&&service<0.9995))throw fail('BAD_ARGS','service level must be between 0.5 and 0.999');const si=shadowInputs(r);
   const res=CGShadow.forResult(r,fcAll(),profiles(),Object.assign({service:service||0.95,inputs:si.inputs,inputsKey:si.key,ltObs:si.ltObs,stated:si.stated},opt||{}));
   if(!Object.isFrozen(res))return Object.assign(res,{inputIssues:si.issues.slice(),dataReview:dataReview(r)});if(wrapMemo&&wrapMemo.has(res))return wrapMemo.get(res);
   const w=Object.freeze(Object.assign({},res,{inputIssues:Object.freeze(si.issues.slice()),dataReview:dataReview(r)}));if(wrapMemo)wrapMemo.set(res,w);return w}
  /* dataReview(r) (owner decision 4, Round 5, 29 Nov 2026): products whose data has not arrived for one or more consecutive months at
     the end of the workbook. A review warning only, beside the shadow results: nothing in res (profiles, segments, forecasts, reorder
     points, safety stock, orders) is changed by it, and the missing months are never treated as zero demand. */
  /* Round 6 (30 Nov 2026): months after a product's last recorded month always stay unknown, whatever the blank-month answer (the
     answer applies only between recorded months), so one wording holds for every product. Where the customer has answered "blanks
     mean zero", the wording adds that the answer does not apply to these months. */
  function dataReview(r){const nd=CGProfile.noDataForResult(r)||{},ym=t=>new Date(t).toISOString().slice(0,7),list=[],bp=blankPol(r);
   r.fg.forEach(x=>{const d=nd[x.id];if(!d||!d.active)return;const since=r.months[r.months.length-d.months],zero=bp.fn(x.id)==='zero';
    list.push(Object.freeze({id:x.id,months:d.months,since:ym(since),lastWithData:d.lastWithData===null?null:ym(r.months[d.lastWithData]),blankAnswer:zero?'zero':'unknown',
     text:zero&&!d.never?`No data received for ${d.months} consecutive month(s), since ${ym(since)} (last month with data: ${ym(r.months[d.lastWithData])}). Please check whether this product's rows are still being sent. These months are treated as not known: your answer that blank months mean zero applies only to blank months between recorded months, not to months after the last one. They are not treated as zero demand, do not mark the product as fading and do not change any replenishment figure.`
     :d.never?`No data received for this product in any of the ${d.months} month(s) of the workbook. Please check whether its rows are being sent. Missing months are not treated as zero demand and do not change any replenishment figure.`
      :`No data received for ${d.months} consecutive month(s), since ${ym(since)} (last month with data: ${ym(r.months[d.lastWithData])}). Please check whether this product's rows are still being sent. Missing months are not treated as zero demand, do not mark the product as fading and do not change any replenishment figure.`}))});
   list.sort((a,b)=>(b.months-a.months)||String(a.id).localeCompare(String(b.id)));return Object.freeze({count:list.length,list:Object.freeze(list)})}
  return Object.freeze({runEngine,current,currentResult,duplicates,blanks,profiles,shadow,history,isBusy:()=>busy,version:'v0.7-a1'});
})();
