// False-failure sweep for the revised fidelity test (FID-1R). Runs tests/fidelity.test.js at many other seeds and records every
// family's outcome. Acceptance is never decided here: the suite's fixed seeds decide it. Output goes outside the repository.
//   NODE_PATH=<pinned test packages> node tests/synthetic/tools/fid-sweep.js <outdir> <first seed> <count> [workers=2]
'use strict';
const cp=require('child_process'),path=require('path'),fs=require('fs');
const [out,first,count,nW='2']=process.argv.slice(2);if(!out||!first||!count){console.error('usage: fid-sweep.js <outdir> <first seed> <count> [workers]');process.exit(2)}
fs.mkdirSync(out,{recursive:true});const test=path.join(__dirname,'..','tests','fidelity.test.js'),res=[];let next=0,running=0;const N=+count;
function start(){while(running<+nW&&next<N){const seed=+first+next++;running++;const jf=path.join(out,'fid-'+seed+'.json');
  const p=cp.spawn(process.execPath,['--max-old-space-size=4000',test],{env:Object.assign({},process.env,{TZ:'UTC',SYNTH_SEED:String(seed),SYNTH_FID_OUT:jf})});let o='';p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>o+=d);
  p.on('close',()=>{running--;const m=/(\d+) passed, (\d+) failed\s*$/.exec(o.trim());let r=null;try{r=JSON.parse(fs.readFileSync(jf,'utf8'));fs.unlinkSync(jf)}catch(e){}
    res.push({seed,ok:!!m&&+m[2]===0,errored:!m||!r,fails:o.split('\n').filter(l=>/^FAIL /.test(l)),r});if(res.length%50===0){console.log(res.length+'/'+N);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(res))}
    if(next<N)start();else if(!running)finish()})}}
function finish(){fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(res));const L=[],ok=res.filter(r=>r.ok).length,err=res.filter(r=>r.errored).length;
  L.push('seeds '+first+'..'+(+first+N-1)+': '+N+' runs, '+(N-ok)+' with any non-pass'+(err?' ('+err+' errored)':''));
  const fams={};res.filter(r=>r.r).forEach(r=>r.r.fam.forEach(f=>{const a=fams[f.label]=fams[f.label]||{FAIL:0,INSUFFICIENT:0,PASS:0,items:0,fails:0,insuff:0,design:0,bound:0};a[f.state]++;a.items+=f.tested;a.fails+=f.fail;a.insuff+=f.insuffData;a.unver=(a.unver||0)+(f.unverified||0);a.design+=f.design;a.bound=Math.max(a.bound,f.bound)}));
  L.push('family        PASS  FAIL  INSUFF   item failures / tested   no-data items   too-weak items   judged together   largest bound');
  Object.entries(fams).sort().forEach(([k,a])=>L.push(k.padEnd(12)+String(a.PASS).padStart(6)+String(a.FAIL).padStart(6)+String(a.INSUFFICIENT).padStart(8)+('   '+a.fails+' / '+a.items).padEnd(25)+String(a.insuff).padStart(10)+String(a.unver||0).padStart(16)+String(a.design).padStart(18)+'   '+a.bound.toExponential(2)));
  const tb=res.filter(r=>r.r).map(r=>r.r.total);L.push('calculated family-wide bound across seeds: largest '+(100*Math.max(...tb)).toFixed(3)+'%, mean '+(100*tb.reduce((a,b)=>a+b,0)/tb.length).toFixed(3)+'%');
  res.filter(r=>!r.ok).slice(0,20).forEach(r=>L.push('  seed '+r.seed+': '+r.fails.slice(0,3).join(' | ').slice(0,300)));
  fs.writeFileSync(path.join(out,'summary.txt'),L.join('\n')+'\n');console.log(L.join('\n'))}
start();
