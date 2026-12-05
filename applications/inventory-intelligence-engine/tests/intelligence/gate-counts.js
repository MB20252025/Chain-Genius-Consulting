// Stage 1.5 real-data gate helper. Runs ON THE OWNER'S MACHINE ONLY, on a consented workbook kept outside the repository.
//   NODE_PATH=<pinned test packages> node tests/intelligence/gate-counts.js <workbook.xlsx> [--review <file.csv>]
// Prints counts and pass/fail lines only: no product names, no customer names, no £ values (safe to paste into the gate record).
// --review writes the top 20 findings, with their real values, to a CSV for the consultant's review (criteria G3, G5-G9).
//   That file must be outside the repository; the script refuses a path inside it. Never commit or send it.
// Makes no network request, writes nothing else, and never changes the workbook.
'use strict';
const fs=require('fs'),path=require('path'),XLSX=require('xlsx');
const L=require('./load'),I=L.intel;
const args=process.argv.slice(2),wbPath=args[0],ri=args.indexOf('--review'),review=ri>=0?path.resolve(args[ri+1]||''):null;
if(!wbPath||!fs.existsSync(wbPath)){console.log('Usage: node gate-counts.js <workbook.xlsx> [--review <file.csv outside the repository>]');process.exit(9)}
const REPO=path.resolve(L.APP,'..','..');
if(path.resolve(wbPath).startsWith(REPO+path.sep)){console.log('REFUSED: the workbook is inside the repository folder. Move it outside first; real data never enters the repository.');process.exit(9)}
if(review&&review.startsWith(REPO+path.sep)){console.log('REFUSED: the review file would be inside the repository folder.');process.exit(9)}
const wb=()=>XLSX.readFile(wbPath,{cellDates:true});
const e1=__CGE.runEngine({workbook:wb()}),e2=__CGE.runEngine({workbook:wb()});
const r1=I.registry.run(e1,L.settings(),L.dpm),r2=I.registry.run(e2,L.settings(),L.dpm),all=[...r1.ranked,...r1.notAssessed],top20=r1.ranked.slice(0,20);
const line=(id,st,txt)=>console.log(id.padEnd(6)+st.padEnd(9)+txt);
console.log('Stage 1.5 gate counts (no names, no values). Findings layer '+r1.version+'.');
console.log('Findings: '+all.length+' | per tier '+JSON.stringify(r1.counts)+' | duplicates removed '+r1.deduplicated);
line('G1','MANUAL','no network use: check the browser network tab when run in the app; this script makes no network request');
const invalid=all.filter(f=>I.validate(f).length).length;line('G2',invalid===0?'PASS':'FAIL','findings failing the structure check: '+invalid+' of '+all.length);
const highNoEngine=all.filter(f=>f.confidence.data.level==='High'&&f.confidence.data.source!=='engine x.conf').length;
line('G2b',highNoEngine===0?'PASS':'FAIL','High confidence without engine support: '+highNoEngine);
line('G3','REVIEW','figures trace: compare each top-20 row in the review file with the screen it names');
line('G4',Object.keys(r1).includes('total')?'FAIL':'PASS','no money totals produced by the findings layer');
line('G5-9','REVIEW','consultant review of the top '+top20.length+' (accuracy, clarity, usefulness, actions, honesty)');
const same=JSON.stringify(r1.ranked.map(f=>f.id))===JSON.stringify(r2.ranked.map(f=>f.id));line('G10',same?'PASS':'FAIL','two runs give identical ids and order');
const flagged=top20.filter(f=>f.timing&&f.timing.receiptAfterRunOut===true).length,pct=top20.length?Math.round(flagged/top20.length*100):0;
line('G11','INFO','receipt-timing flag in top 20: '+flagged+' ('+pct+'%)'+(pct>5?' -> above 5%: triggers the MRP option B review':''));
const R=e1.result,open=(R.prRows||[]).filter(o=>!['complete','completed','closed','cancelled'].includes(String(o.Order_Status).toLowerCase())).length;
line('PO','INFO','open production orders in the workbook: '+open+(e1.feas&&e1.feas.sim?' (engine is SIMULATING orders: production-order behaviour is NOT TESTED by this workbook -> REDUCED)':''));
console.log('Not assessed findings: '+r1.notAssessed.length+' | stake not available: '+all.filter(f=>f.stake.value===null).length);
if(review){const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
  const rows=[['rank','id','severity','when','monthly sales exposure (GBP)','confidence (data / conclusion)','headline','why','action','accurate Y/N','clear Y/N','useful Y/N/U','action sensible Y/N','honest Y/N','notes / reason code']]
    .concat(top20.map((f,i)=>[i+1,f.id,f.severity,f.when.text,f.stake.value==null?'not available':Math.round(f.stake.value),f.confidence.data.level+' / '+f.confidence.conclusion.level,f.headline,f.why,f.action.text,'','','','','','']));
  fs.writeFileSync(review,rows.map(r=>r.map(q).join(',')).join('\n')+'\n');console.log('Review file written (contains real data; keep it off the repository): '+review)}
