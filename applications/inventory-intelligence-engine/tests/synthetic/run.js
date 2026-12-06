// GS2 quality tests for the synthetic generator. Registered in tests/run-all.sh (gate GS2-7, approved 5 Dec 2026) as
// 'synthetic-gs2' in the full tier, run with --registered (through run-registered.js): every GS2 test except protection.test.js, a build-phase check that
// nothing outside tests/synthetic/ changed (it cannot hold once GS2-7 changes the control files; the runner's control-file and
// checksum checks take over that job).
//   NODE_PATH=<pinned test packages> node tests/synthetic/run.js [--quick] [--registered]   (--quick skips the 5-minute scale test)
'use strict';
const cp=require('child_process'),path=require('path');
const list=['validator','generator','fidelity','fidelity-states','dm4drift','largesample','oracle','heldout'].concat(process.argv.includes('--registered')?[]:['protection']).concat(process.argv.includes('--quick')?[]:['scale']);
let P=0,F=0,bad=0;
// the DM4 drift file reports its share of the error budget to the large-sample file, which checks the combined total (<= 1%)
const os=require('os'),fs=require('fs'),budgetFile=path.join(os.tmpdir(),'scie-synth-budget-'+process.pid+'.json');
for(const t of list){const r=cp.spawnSync(process.execPath,['--max-old-space-size=8000',path.join(__dirname,'tests',t+'.test.js')],{env:Object.assign({},process.env,{TZ:'UTC'},t==='dm4drift'?{SYNTH_BUDGET_OUT:budgetFile}:t==='largesample'?{SYNTH_BUDGET_IN:budgetFile}:{}),encoding:'utf8',maxBuffer:256<<20,timeout:1800000});
  const out=(r.stdout||'')+(r.stderr||''),m=/(\d+) passed, (\d+) failed\s*$/.exec(out.trim());
  if(!m){bad++;console.log('ERROR '+t+': '+(out.trim().split('\n').pop()||'no output').slice(0,200));continue}
  P+=+m[1];F+=+m[2];console.log((+m[2]?'FAIL ':'PASS ')+'synthetic-'+t+' '+m[1]+' passed, '+m[2]+' failed');out.split('\n').filter(l=>/^FAIL/.test(l)).slice(0,5).forEach(l=>console.log('   '+l.slice(0,220)))}
if(fs.existsSync(budgetFile))fs.unlinkSync(budgetFile);   // created by this run only (its name carries this process id)
console.log('synthetic '+P+' passed, '+(F+bad)+' failed'+(bad?' ('+bad+' test file(s) errored)':''));process.exitCode=F+bad?1:0;
