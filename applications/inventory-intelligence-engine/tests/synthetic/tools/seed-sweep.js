// False-failure sweep (owner condition 4, 5 Dec 2026). Runs the statistical test files with many OTHER seeds to estimate how often
// a correct generator would fail them, and whether their z-values behave like standard normals. It never changes an acceptance
// result: acceptance is decided once, at each file's fixed seed, with no reruns. Output goes to the directory given; nothing is
// written into the repository.
//   NODE_PATH=<pinned test packages> node tests/synthetic/tools/seed-sweep.js <outdir> [fidelitySeeds=300] [dm4Seeds=300] [largeSeeds=40] [workers=4]
'use strict';
const cp=require('child_process'),path=require('path'),fs=require('fs');
const [out,nF='300',nD='300',nL='40',nW='4']=process.argv.slice(2);if(!out){console.error('usage: seed-sweep.js <outdir> ...');process.exit(2)}
fs.mkdirSync(out,{recursive:true});
const T=path.join(__dirname,'..','tests'),jobs=[];
const add=(file,n,first)=>{for(let s=first;s<first+ +n;s++)jobs.push({file,seed:s})};
add('fidelity',nF,100001);add('dm4drift',nD,200001);add('largesample',nL,300001);
const results=[];let next=0,running=0;
function start(){while(running<+nW&&next<jobs.length){const j=jobs[next++];running++;const zf=path.join(out,'z-'+j.file+'-'+j.seed+'.json');
  const env=Object.assign({},process.env,{TZ:'UTC',SYNTH_SEED:String(j.seed)},j.file==='largesample'?{SYNTH_Z_OUT:zf}:{});
  const p=cp.spawn(process.execPath,['--max-old-space-size=4000',path.join(T,j.file+'.test.js')],{env});let o='';p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>o+=d);
  p.on('close',()=>{running--;const fails=o.split('\n').filter(l=>/^FAIL /.test(l)).map(l=>l.replace(/^FAIL synthetic-[a-z0-9]+: /,'')),ins=o.split('\n').filter(l=>/^INSUFFICIENT/.test(l));
    const m=/(\d+) passed, (\d+) failed\s*$/.exec(o.trim());results.push({file:j.file,seed:j.seed,ok:!!m&&+m[2]===0,errored:!m,fails,insufficient:ins.length,
      shares:j.file==='fidelity'?o.split('\n').filter(l=>/^  [A-Z0-9-]+ +\d+\/\d+$/.test(l)).map(l=>l.trim().split(/ +/)):undefined,
      z:fs.existsSync(zf)?JSON.parse(fs.readFileSync(zf,'utf8')):undefined});
    if(fs.existsSync(zf))fs.unlinkSync(zf);
    if(results.length%50===0)console.log(results.length+'/'+jobs.length);if(next<jobs.length)start();else if(!running)finish()})}}
function finish(){fs.writeFileSync(path.join(out,'sweep-results.json'),JSON.stringify(results));const lines=[];
  for(const f of ['fidelity','dm4drift','largesample']){const r=results.filter(x=>x.file===f),bad=r.filter(x=>!x.ok);lines.push(f+': '+r.length+' seeds, '+bad.length+' with any failure'+(r.some(x=>x.errored)?' ('+r.filter(x=>x.errored).length+' errored)':''));
    const tally={};bad.forEach(x=>x.fails.forEach(l=>{const k=l.replace(/[-\d.]+/g,'#').slice(0,110);tally[k]=(tally[k]||0)+1}));Object.entries(tally).sort((a,b)=>b[1]-a[1]).slice(0,15).forEach(([k,v])=>lines.push('    '+v+'x '+k))}
  // fidelity: lowest share per family across seeds (the 95% rule)
  const fam={};results.filter(x=>x.file==='fidelity').forEach(x=>(x.shares||[]).forEach(([k,v])=>{const [a,b]=v.split('/').map(Number);(fam[k]=fam[k]||[]).push(a/b)}));
  lines.push('fidelity shares by family (lowest / share of seeds below 95%):');Object.entries(fam).sort().forEach(([k,a])=>lines.push('    '+k.padEnd(12)+Math.min(...a).toFixed(3)+'  '+(a.filter(v=>v<0.95).length/a.length*100).toFixed(1)+'%'));
  const z=[].concat(...results.filter(x=>x.z).map(x=>x.z.map(e=>e.z))),m=z.reduce((a,b)=>a+b,0)/z.length,sd=Math.sqrt(z.reduce((a,b)=>a+(b-m)**2,0)/(z.length-1));
  lines.push('large-sample z-values: '+z.length+'; mean '+m.toFixed(3)+', sd '+sd.toFixed(3)+', |z|>3: '+z.filter(v=>Math.abs(v)>3).length+' (normal expects '+(z.length*0.0027).toFixed(1)+'), |z|>4: '+z.filter(v=>Math.abs(v)>4).length);
  fs.writeFileSync(path.join(out,'sweep-summary.txt'),lines.join('\n')+'\n');console.log(lines.join('\n'))}
start();
