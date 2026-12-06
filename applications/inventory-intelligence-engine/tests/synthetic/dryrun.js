// GS2-4 dry run of the held-out procedure with a DUMMY batch: lodge -> freeze -> open -> run -> record -> retire, including every
// refusal the procedure must make. Works on a temporary copy of an empty register; the real register is never touched.
// Writes the record to tests/synthetic/dryrun/DRYRUN-DUMMY-record.json only with --record. Everything here is DUMMY:
// it proves the procedure works and is never evidence about any method.
//   node tests/synthetic/dryrun.js [--record]
'use strict';
const fs=require('fs'),os=require('os'),path=require('path');
const HO=require('./lib/heldout'),{sha256}=require('./lib/sha256'),CLI=require('./heldout-cli');
const APP=path.resolve(__dirname,'..','..');
function dryRun(){const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gs2-dryrun-')),reg=path.join(tmp,'register.json');fs.writeFileSync(reg,JSON.stringify(HO.emptyRegister()));
  const def=JSON.parse(fs.readFileSync(path.join(__dirname,'template','example-small.json'),'utf8'));def.id='DUMMY-DRYRUN-001';def.purpose='dummy';def.seed=777;
  const defPath=path.join(tmp,'dummy-definition.json'),text=JSON.stringify(def,null,1);fs.writeFileSync(defPath,text);
  const log=[],t=k=>new Date(Date.UTC(2026,11,5,10,0,k)).toISOString();
  const tryStep=(name,fn,expectRefusal)=>{try{const r=fn();log.push({step:name,outcome:expectRefusal?'NOT REFUSED (wrong)':'ok',detail:r&&r.state||r&&r.batch&&r.batch.state||''});return r}
    catch(e){log.push({step:name,outcome:e.code==='REFUSED'?(expectRefusal?'refused as required':'REFUSED (wrong)'):'ERROR',detail:e.message.slice(0,160)});if(!expectRefusal||e.code!=='REFUSED')throw e}};
  const hash=sha256(text);
  tryStep('lodge dummy batch',()=>CLI.cmd(reg,'lodge',['--batch','DUMMY-1','--kind','dummy','--sha',hash],t(1)));
  tryStep('open before any freeze',()=>CLI.cmd(reg,'open',['--batch','DUMMY-1','--definition',defPath,'--freeze','dummy-method','--out',path.join(tmp,'out')],t(2)),true);
  const files=['js/intelligence/findings.js','js/intelligence/registry.js','js/intelligence/finders/material-order.js','js/intelligence/finders/product-stock-risk.js'].map(f=>path.join(APP,f));
  tryStep('freeze the dummy "method" (Stage 1 findings layer files)',()=>CLI.cmd(reg,'freeze',['--name','dummy-method','--files',files.join(',')],t(3)));
  const tampered=path.join(tmp,'tampered.json');fs.writeFileSync(tampered,text.replace('"seed": 777','"seed": 778'));
  tryStep('open with a changed definition',()=>CLI.cmd(reg,'open',['--batch','DUMMY-1','--definition',tampered,'--freeze','dummy-method','--out',path.join(tmp,'out')],t(4)),true);
  const opened=tryStep('open with the lodged definition',()=>CLI.cmd(reg,'open',['--batch','DUMMY-1','--definition',defPath,'--freeze','dummy-method','--out',path.join(tmp,'out')],t(5)));
  // run the frozen "method" once on the generated workbook
  const L=require('../intelligence/load'),X=require('xlsx'),e=__CGE.runEngine({workbook:X.readFile(path.join(tmp,'out','DUMMY-DRYRUN-001.xlsx'),{cellDates:true})});
  const run=L.intel.registry.run(e,L.settings(),L.dpm),results={label:'DUMMY - never validation evidence',batch:'DUMMY-1',counts:run.counts,top3:run.ranked.slice(0,3).map(f=>f.id)};
  const resPath=path.join(tmp,'results.json');fs.writeFileSync(resPath,JSON.stringify(results,null,1));
  tryStep('record the results',()=>CLI.cmd(reg,'use',['--batch','DUMMY-1','--results',resPath],t(6)));
  tryStep('open the same batch again',()=>CLI.cmd(reg,'open',['--batch','DUMMY-1','--definition',defPath,'--freeze','dummy-method','--out',path.join(tmp,'out2')],t(7)),true);
  tryStep('retire the batch',()=>CLI.cmd(reg,'retire',['--batch','DUMMY-1','--reason','dry run complete'],t(8)));
  // a second dummy batch lodged AFTER the freeze cannot be opened against that earlier freeze
  const def2=Object.assign({},def,{id:'DUMMY-DRYRUN-002',seed:778}),p2=path.join(tmp,'dummy2.json'),text2=JSON.stringify(def2,null,1);fs.writeFileSync(p2,text2);
  tryStep('lodge a second dummy batch after the freeze',()=>CLI.cmd(reg,'lodge',['--batch','DUMMY-2','--kind','dummy','--sha',sha256(text2)],t(9)));
  tryStep('open it against the earlier freeze',()=>CLI.cmd(reg,'open',['--batch','DUMMY-2','--definition',p2,'--freeze','dummy-method','--out',path.join(tmp,'out3')],t(10)),true);
  tryStep('retire the second batch unopened (as if exposed)',()=>CLI.cmd(reg,'retire',['--batch','DUMMY-2','--reason','dry run: treated as exposed'],t(11)));
  const finalReg=JSON.parse(fs.readFileSync(reg,'utf8'));
  return {label:'DUMMY DRY RUN - proves the held-out procedure works; never evidence about any method',generator:require('./lib/catalogue').VERSION,steps:log,
    counted:HO.countsAsSV(finalReg,'DUMMY-1'),dummyResults:results,manifest:opened.manifest,register:finalReg,tmp}}
if(require.main===module){const r=dryRun();const rec=Object.assign({},r);delete rec.tmp;
  if(process.argv.includes('--record'))fs.writeFileSync(path.join(__dirname,'dryrun','DRYRUN-DUMMY-record.json'),JSON.stringify(rec,null,1)+'\n');
  r.steps.forEach(s=>console.log(s.outcome.padEnd(22),s.step));console.log('counts as SV:',r.counted)}
module.exports={dryRun};
