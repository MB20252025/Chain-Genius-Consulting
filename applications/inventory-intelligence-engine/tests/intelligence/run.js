// Intelligence Network Stage 1 test runner (separate from tests/run-all.sh until the owner approves registering these tests there).
//   NODE_PATH=<pinned test packages> node tests/intelligence/run.js
// The golden and ranking tests run in the five registry time zones; the others in UTC. Writes nothing.
'use strict';
const cp=require('child_process'),path=require('path');
const A=require('../accepted-results.json'),FIVE=A.zones_five;
const PLAN=[['finder-contract',['UTC']],['findings-golden',FIVE],['ranking',FIVE],['confidence',['UTC']],['registry',['UTC']],['boundaries',['UTC']],['hardening',['UTC']]];
let P=0,F=0,bad=0;
for(const [t,zones] of PLAN)for(const tz of zones){const r=cp.spawnSync(process.execPath,[path.join(__dirname,t+'.test.js')],{env:{...process.env,TZ:tz},encoding:'utf8',maxBuffer:64<<20,timeout:900000});
  const out=(r.stdout||'')+(r.stderr||''),m=/(\d+) passed, (\d+) failed\s*$/.exec(out.trim());
  if(!m||r.status!==0&&!(m&&+m[2]>0)){bad++;console.log('ERROR '+t+' ['+tz+']: '+(out.trim().split('\n').pop()||'no output').slice(0,200));continue}
  P+=+m[1];F+=+m[2];console.log((+m[2]?'FAIL ':'PASS ')+t+' ['+tz+'] '+m[1]+' passed, '+m[2]+' failed');if(+m[2])out.split('\n').filter(l=>/^FAIL/.test(l)).slice(0,5).forEach(l=>console.log('   '+l.slice(0,200)))}
console.log('intelligence '+P+' passed, '+(F+bad)+' failed'+(bad?' ('+bad+' test file(s) errored)':''));process.exitCode=F+bad?1:0;
