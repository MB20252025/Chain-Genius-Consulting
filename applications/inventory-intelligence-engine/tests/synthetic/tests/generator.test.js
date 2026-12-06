// GS2-5 criteria 1, 2, 4, 5 and 6 on two small scenarios (generated in memory and temporary folders only; GS2-6 development data
// is not generated). 1 reproducible; 2 closed-loop consistency; 4 truth complete; 5 imports cleanly into SCIE; 6 truth sealed.
'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
const H=require('./h'),T=H.reporter('synthetic-generator'),G=require('../generate'),S=require('../lib/simulate');
const files=['example-small.json','example-small-b.json'];
for(const file of files){const g=H.scenario(file),again=G.generate(g.text);
  // 1 reproducible
  T.ok(Buffer.compare(g.xlsx,again.xlsx)===0,file+': workbook byte-identical on a second run');
  T.ok(g.truthText===again.truthText,file+': truth byte-identical on a second run');
  T.ok(g.manifestText===again.manifestText,file+': manifest identical on a second run');
  const other=JSON.parse(g.text);other.seed+=1;const g2=G.generate(JSON.stringify(other));T.ok(g2.manifest.sha256.workbook!==g.manifest.sha256.workbook,file+': a different seed gives a different workbook');
  const tz=cp.spawnSync(process.execPath,['-e',"const G=require('"+path.join(H.ROOT,'generate.js').replace(/\\/g,'/')+"');const fs=require('fs');process.stdout.write(JSON.stringify(G.generate(fs.readFileSync('"+path.join(H.ROOT,'template',file).replace(/\\/g,'/')+"','utf8')).manifest.sha256))"],{env:Object.assign({},process.env,{TZ:'Pacific/Auckland'}),encoding:'utf8',maxBuffer:64<<20});
  T.eq(JSON.parse(tz.stdout||'{}'),g.manifest.sha256,file+': identical hashes when generated in another time zone (Pacific/Auckland)');
  // 2 closed loop: opening + receipts + production - sales - consumption = closing, every item, every month
  let n=0,bad=[];for(const [id,a] of Object.entries(g.R.L))a.forEach((l,m)=>{n++;if(Math.abs(l.open+l.rec+l.prod-l.sales-l.cons-l.close)>1e-6)bad.push(id+'@'+m)});
  T.ok(bad.length===0,file+': stock balances for all '+n+' item-months'+(bad.length?' (fails: '+bad.slice(0,5)+')':''));
  let cont=[];for(const [id,a] of Object.entries(g.R.L))for(let m=1;m<a.length;m++)if(Math.abs(a[m].open-a[m-1].close)>1e-6)cont.push(id+'@'+m);
  T.ok(cont.length===0,file+': each month opens with the previous month\'s closing stock');
  T.ok(Object.values(g.R.L).every(a=>a.every(l=>l.close>=-1e-9)),file+': stock never negative');
  T.ok(Object.values(g.R.L).every(a=>a.every(l=>l.sales<=l.dem&&l.lost===l.dem-l.sales)),file+': sales never exceed demand, and lost = demand - sales');
  const snapM=S.HIST-1,ss=g.R.snapState;T.ok(g.W.prods.every(p=>ss.fg[p.id].on===g.R.L[p.id][snapM].close)&&g.W.mats.every(m=>Math.abs(ss.rm[m.id].on-g.R.L[m.id][snapM].close)<1e-6),file+': snapshot stock equals the ledger at the end of month 36');
  // 4 truth complete (catalogue section 8)
  const t=g.truth,miss=[],need=(c,w)=>{if(!c)miss.push(w)};
  ['format','label','id','purpose','evidence','generator','seed','definitionSha256','families','svEligible','snapshot','snapshotDay','calendarStart','futureMonths','oracleFutures'].forEach(k=>need(t.header[k]!==undefined,'header.'+k));
  g.W.prods.forEach(p=>{const d=t.demand[p.id];need(d&&d.expected.length===48&&d.trueDemand.length===48&&d.recordedSales.length===48&&d.lostUnits.length===48,'demand '+p.id);
    need(d&&Object.keys(d.futureQuantiles).length===12&&Object.values(d.futureQuantiles).every(q=>['p5','p10','p25','p50','p75','p90','p95'].every(k=>typeof q[k]==='number')),'futureQuantiles '+p.id);
    need(d&&['next1months','next2months','next3months'].every(k=>d.futureTotals[k]),'futureTotals '+p.id)});
  g.W.mats.forEach(m=>{const s=t.suppliers[m.id],x=t.materials[m.id];need(s&&s.deliveries.length>0&&s.deliveries.every(d=>Array.isArray(d.arrivals)),'deliveries '+m.id);need(s&&(s.family!=='SP4'||s.regime),'SP4 regime '+m.id);
    need(x&&x.trueConsumption.length===48&&Array.isArray(x.firmRequirements)&&x.futureRequirements.length===12&&typeof x.scrapTrue==='number','materials '+m.id)});
  [...g.W.prods,...g.W.mats].forEach(it=>{const o=t.decisions[it.id];need(o&&['band','successAtToday','realisedRunOut','lostSalesValueGBP'].every(k=>k in o)&&('T95' in o),'decision '+it.id);need(t.ledger[it.id]&&t.ledger[it.id].length===48,'ledger '+it.id)});
  need(Array.isArray(t.hidden),'hidden facts list');
  T.ok(miss.length===0,file+': every required truth field present'+(miss.length?' (missing: '+miss.slice(0,5)+')':''));
  // 5 imports cleanly into SCIE (engine route, as the app reads an uploaded workbook)
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gs2-gen-'));G.writeOut(g,tmp);
  const L=require('../../intelligence/load'),X=require('xlsx');let e=null,err=null;
  try{e=__CGE.runEngine({workbook:X.readFile(path.join(tmp,g.def.id+'.xlsx'),{cellDates:true})})}catch(x){err=x}
  T.ok(err===null,file+': SCIE analyses the workbook without error'+(err?' ('+err.message+')':''));
  if(e){T.eq([e.result.fg.length,e.result.rm.length,e.result.months.length],[g.W.prods.length,g.W.mats.length,g.def.historyMonths],file+': every product, material and history month read');
    const high=e.result.dq.filter(d=>d.sev==='High');T.ok(high.length===0,file+': no High-severity data-quality issue'+(high.length?' ('+high.map(d=>d.msg).join('; ')+')':''));
    const na=[...e.result.fg,...e.result.rm].filter(x=>x.sev==null);T.ok(na.length===0,file+': no item Not Assessed'+(na.length?' ('+na.slice(0,3).map(x=>x.id+': '+x.naWhy).join('; ')+')':''));
    T.ok(e.feas.sim===false,file+': production orders are read as recorded orders (SCIE does not simulate them)');
    console.log('  data-quality notes ('+file+'): '+e.result.dq.map(d=>d.sev+': '+d.msg.slice(0,60)).join(' | '))}
  // 6 truth sealed: nothing from the truth in the workbook; SCIE never opens the truth file
  const X2=require('xlsx'),wb=X2.read(g.xlsx,{type:'buffer'});
  T.eq(wb.SheetNames,['START HERE','Products','Materials','BOM','Demand History','Inventory','Suppliers','Purchase Orders','Production Orders'],file+': the workbook has only the upload-format sheets (plus the label sheet)');
  const allText=wb.SheetNames.map(n=>X2.utils.sheet_to_csv(wb.Sheets[n])).join('\n');
  T.ok(!/trueDemand|scrapTrue|T95|futureQuantiles|lostUnits|ground truth for scoring/i.test(allText),file+': no truth field names or values labelled as truth appear in the workbook');
  const realRead=fs.readFileSync;let touched=[];fs.readFileSync=function(p){if(String(p).endsWith('.truth.json'))touched.push(p);return realRead.apply(fs,arguments)};
  try{__CGE.runEngine({workbook:X.readFile(path.join(tmp,g.def.id+'.xlsx'),{cellDates:true})});require('../../intelligence/load').runAll}finally{fs.readFileSync=realRead}
  T.ok(touched.length===0,file+': analysing the workbook never reads a truth file')}
const engineSrc=['calculations','forecasting','app','excel-import','engine/engine-api','intelligence/findings','intelligence/registry'].map(n=>fs.readFileSync(path.join(H.APP,'js',n+'.js'),'utf8')).join('\n');
T.ok(!/truth\.json|tests\/synthetic/.test(engineSrc),'no engine or findings-layer file refers to truth files or the synthetic generator');
T.done();
