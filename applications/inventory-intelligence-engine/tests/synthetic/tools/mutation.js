// Mutation testing, original vs revised fidelity test (FID-1R, owner condition 4). Every mutant makes the generator's output wrong
// for one family (tools/mutate-preload.js); both tests are run at the same seeds. "Detected" = the target family does not pass.
//   NODE_PATH=<pinned test packages> node tests/synthetic/tools/mutation.js <outdir> [seeds=10] [workers=1]
'use strict';
const cp=require('child_process'),path=require('path'),fs=require('fs');
const [out,nS='10',nW='1']=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const {MUTANTS}=require('./mutate-preload'),pre=path.join(__dirname,'mutate-preload.js');
const target=m=>m==='none'?null:m==='sp5-no-truncation'?'SP5-window':m.split('-')[0].toUpperCase();
const tests={original:path.join(__dirname,'fidelity-original.test.js'),revised:path.join(__dirname,'..','tests','fidelity.test.js')};
const jobs=[];MUTANTS.forEach(m=>{for(let s=0;s<+nS;s++)for(const t of ['original','revised'])jobs.push({m,seed:200001+s,t})});
const res=[];let next=0,run=0;
function start(){while(run<+nW&&next<jobs.length){const j=jobs[next++];run++;const jf=path.join(out,'m-'+j.m+'-'+j.seed+'-'+j.t+'.json');
  const p=cp.spawn(process.execPath,['--max-old-space-size=4000','-r',pre,tests[j.t]],{env:Object.assign({},process.env,{TZ:'UTC',SYNTH_SEED:String(j.seed),SYNTH_MUTANT:j.m,SYNTH_FID_OUT:jf})});let o='';p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>o+=d);
  p.on('close',()=>{run--;let states={};
    if(j.t==='revised'){try{JSON.parse(fs.readFileSync(jf,'utf8')).fam.forEach(f=>states[f.label]=f.state);fs.unlinkSync(jf)}catch(e){states.__error=o.slice(-300)}}
    else{if(!/passed, \d+ failed\s*$/.test(o.trim()))states.__error=o.slice(-300);o.split('\n').forEach(l=>{const m=/^FAIL synthetic-fidelity: ([A-Z0-9-]+):/.exec(l);if(m)states[m[1]]='FAIL'})}
    res.push(Object.assign({},j,{states}));if(res.length%40===0){console.log(res.length+'/'+jobs.length);fs.writeFileSync(path.join(out,'mutation-results.json'),JSON.stringify(res))}
    if(next<jobs.length)start();else if(!run)finish()})}}
function finish(){fs.writeFileSync(path.join(out,'mutation-results.json'),JSON.stringify(res));const L=['mutant                    family      original detected   revised detected (FAIL / INSUFFICIENT)   other families not passing (revised)'];
  MUTANTS.forEach(m=>{const t=target(m),o=res.filter(r=>r.m===m&&r.t==='original'),v=res.filter(r=>r.m===m&&r.t==='revised'),err=[...o,...v].filter(r=>r.states.__error).length;
    const st=(r,f)=>r.states[f]||'PASS',od=t?o.filter(r=>st(r,t)!=='PASS').length:o.filter(r=>Object.keys(r.states).length).length,vf=t?v.filter(r=>st(r,t)==='FAIL').length:v.filter(r=>Object.values(r.states).some(s=>s!=='PASS')).length,vi=t?v.filter(r=>st(r,t)==='INSUFFICIENT').length:0;
    const coll={};v.forEach(r=>Object.entries(r.states).forEach(([k,s])=>{if(k!==t&&s!=='PASS'&&k!=='__error')coll[k]=(coll[k]||0)+1}));
    L.push(m.padEnd(26)+(t||'(none)').padEnd(12)+(od+'/'+o.length).padStart(8)+'          '+(vf+'/'+v.length+' ('+vi+' insufficient)').padEnd(28)+Object.entries(coll).map(([k,n])=>k+' '+n).join(', ')+(err?'  ['+err+' runs errored]':''))});
  fs.writeFileSync(path.join(out,'mutation-summary.txt'),L.join('\n')+'\n');console.log(L.join('\n'))}
start();
