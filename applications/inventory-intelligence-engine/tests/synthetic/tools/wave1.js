// GS2-6 Wave 1 development data: generate, check and archive; and verify later.
//   node tests/synthetic/tools/wave1.js generate <archive folder> [definitions folder] [--only <id>]
//     (resumable: a scenario whose archive folder already holds a passing <id>.criteria.json is not regenerated; INDEX.json is
//      rebuilt from all criteria files each time. Large scenarios can be run one per process with --only.)
//   node tests/synthetic/tools/wave1.js verify   <archive folder> [definitions folder]
// Definitions folder defaults to tests/synthetic/scenarios/development. Storage decision (approved): definitions, seeds,
// generator version, manifests and hashes stay in the repository (scenarios/development/, manifests/ and INDEX.json);
// workbooks and truth files go to the archive folder OUTSIDE the repository, one folder per scenario.
// Before anything is generated: the seed-reuse check (every development seed distinct, and none used by the held-out register or
// the test fixtures). Each workbook must meet GS2-5 criteria 1-5 (1 reproducible, 2 closed-loop consistency, 3 pattern fidelity
// of the families it contains, 4 truth complete, 5 imports cleanly into SCIE) and stay sealed (criterion 6).
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process');
const ROOT=path.join(__dirname,'..'),G=require('../generate'),S=require('../lib/simulate'),Wr=require('../lib/write'),C=require('../lib/catalogue'),{validate}=require('../lib/validate');
if(process.argv[2]==='--core'){const [, , ,defPath,dir,manDir]=process.argv,text=fs.readFileSync(defPath,'utf8'),g=G.generate(text);G.writeOut(g,dir);fs.mkdirSync(manDir,{recursive:true});fs.writeFileSync(path.join(manDir,g.def.id+'.manifest.json'),g.manifestText);
  const c=criteria(text,g);fs.writeSync(1,JSON.stringify({c,k:{id:g.def.id,seed:g.def.seed,notes:g.def.notes,sha256:g.manifest.sha256,products:g.W.prods.length,materials:g.W.mats.length,suppliers:g.W.sups.length}}));process.exit(0)}
if(process.argv[2]==='--engine-check'){const out={};engineChecks(fs.readFileSync(process.argv[3]),+process.argv[4],+process.argv[5],out,(k,m)=>{(out[k]=out[k]||[]).push(m)});fs.writeSync(1,JSON.stringify(out));process.exit(0)}
const args=process.argv.slice(2),oi=args.indexOf('--only'),ONLY=oi>=0?args.splice(oi,2)[1]:null,[cmd,archive,defsArg]=args;if(!['generate','verify','index'].includes(cmd)||!archive){console.log('usage: wave1.js generate|verify <archive folder> [definitions folder]');process.exit(9)}
const DEFS=path.resolve(defsArg||path.join(ROOT,'scenarios','development')),MAN=path.join(DEFS,'manifests'),INDEX=path.join(DEFS,'INDEX.json');
const repo=path.resolve(ROOT,'..','..','..','..');if((path.resolve(archive)+path.sep).startsWith(repo+path.sep)){console.log('refused: the archive must be outside the repository');process.exit(2)}
const files=fs.readdirSync(DEFS).filter(f=>f.endsWith('.json')&&f!=='INDEX.json'&&f!=='DECISIONS.json').sort(),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
// ---- seed-reuse check -------------------------------------------------------------------------------------------------------
function seedCheck(defs){const used={};const note=(s,w)=>(used[s]=used[s]||[]).push(w);
  const reg=JSON.parse(fs.readFileSync(path.join(ROOT,'heldout','register.json'),'utf8'));JSON.stringify(reg,(k,v)=>{if(k==='seed'&&typeof v==='number')note(v,'held-out register');return v});
  fs.readdirSync(path.join(ROOT,'template')).filter(f=>f.endsWith('.json')).forEach(f=>{const d=JSON.parse(fs.readFileSync(path.join(ROOT,'template',f),'utf8'));if(typeof d.seed==='number')note(d.seed,'fixture '+f)});
  const clash=[];defs.forEach(d=>{if(used[d.seed])clash.push(d.id+' seed '+d.seed+' also used by '+used[d.seed].join(', '));note(d.seed,d.id)});return clash}
// ---- per-workbook criteria ------------------------------------------------------------------------------------------------------
function criteria(text,g){const out={},fail=(k,m)=>{(out[k]=out[k]||[]).push(m)};
  // 1 reproducible: a second generation must give identical files. Large scenarios regenerate in a separate process (memory) and
  // compare the manifest hashes, which cover the workbook, truth and definition byte for byte.
  const big=g.W.prods.length>1000;
  if(!big){const again=G.generate(text);if(Buffer.compare(g.xlsx,again.xlsx)!==0||g.truthText!==again.truthText||g.manifestText!==again.manifestText)fail(1,'not byte-identical on a second run')}
  for(const [id,a] of Object.entries(g.R.L))a.forEach((l,m)=>{if(Math.abs(l.open+l.rec+l.prod-l.sales-l.cons-l.close)>1e-6||l.close<-1e-9||l.sales>l.dem||l.lost!==l.dem-l.sales||(m&&Math.abs(l.open-a[m-1].close)>1e-6))fail(2,id+'@'+m)});
  // 3: fidelity of the families present (scenario used both for products and suppliers); families without items are skipped
  const F=require('../tests/fidelity-lib'),res=F.evaluate({W:g.W,R:g.R,def:g.def},{W:g.W,R:g.R,def:g.def},{wbA:Wr.workbook(g.W,g.R),only:validate(g.def).families.concat(validate(g.def).families.includes('SP5')?['SP5-window']:[])});
  out.fidelity={};Object.values(res.fam).filter(f=>f.n>0||f.groups.length).forEach(f=>{out.fidelity[f.label]=f.state;if(f.state!=='PASS')fail(3,f.label+' '+f.state+' ('+f.pass+'/'+f.evaluable+')')});
  const t=g.truth;if(!t.header||!g.W.prods.every(p=>t.demand[p.id]&&t.demand[p.id].trueDemand.length===48)||!g.W.mats.every(m=>t.materials[m.id]&&t.suppliers[m.id])||![...g.W.prods,...g.W.mats].every(it=>(g.def.oracle===false?t.decisions.notComputed:t.decisions[it.id])&&t.ledger[it.id]))fail(4,'truth incomplete');
  if(!big)engineChecks(g.xlsx,g.W.prods.length,g.W.mats.length,out,fail);
  out.pass=[1,2,3,4,5,6].every(k=>!out[k]);return out}
// criteria 5 and 6 (SCIE reads every item without a High data-quality issue; no truth visible in the workbook)
function engineChecks(xlsx,np,nm,out,fail){const X=require('xlsx');require('../../intelligence/load');let e=null;try{e=__CGE.runEngine({workbook:X.read(xlsx,{type:'buffer',cellDates:true})})}catch(x){fail(5,'SCIE error: '+x.message)}
  if(e){if(e.result.fg.length!==np||e.result.rm.length!==nm)fail(5,'not every item read');const hi=e.result.dq.filter(d=>d.sev==='High');if(hi.length)fail(5,'High data-quality issue: '+hi[0].msg);
    const na=[...e.result.fg,...e.result.rm].filter(x=>x.sev==null);if(na.length)fail(5,na.length+' items Not Assessed');out.dq=e.result.dq.map(d=>d.sev+': '+d.msg.slice(0,80))}
  e=null;const wb=X.read(xlsx,{type:'buffer'}),txt=wb.SheetNames.map(n=>X.utils.sheet_to_csv(wb.Sheets[n])).join('\n');if(/trueDemand|scrapTrue|T95|futureQuantiles|lostUnits|ground truth for scoring/i.test(txt))fail(6,'truth visible in workbook')}
// large scenarios: criteria 1, 5 and 6 run one after another in separate processes, after the parent has written the files and
// released the generated scenario, so no two large copies are ever in memory together
function largeChecks(defPath,dir,id,sha,np,nm,out){const fail=(k,m)=>{(out[k]=out[k]||[]).push(m)};
  const r=cp.spawnSync(process.execPath,['--max-old-space-size=6500','-e',"const G=require(process.argv[1]);require('fs').writeSync(1,JSON.stringify(G.generate(require('fs').readFileSync(process.argv[2],'utf8')).manifest.sha256))",path.join(ROOT,'generate.js'),defPath],{encoding:'utf8',maxBuffer:1e8});
  let h=null;try{h=JSON.parse(r.stdout)}catch(e){}if(!h||JSON.stringify(h)!==JSON.stringify(sha))fail(1,'second run (separate process) did not reproduce the hashes'+(h?'':': '+String(r.stderr).slice(-200)));
  const q=cp.spawnSync(process.execPath,['--max-old-space-size=6500',__filename,'--engine-check',path.join(dir,id+'.xlsx'),String(np),String(nm)],{encoding:'utf8',maxBuffer:1e8});
  let o=null;try{o=JSON.parse(q.stdout)}catch(e){}if(!o)fail(5,'engine check process failed ('+(q.signal||q.status)+'): '+String(q.stderr).slice(-200));else{Object.assign(out,o)}
  out.pass=[1,2,3,4,5,6].every(k=>!out[k]);return out}
function env(){const lib=fs.readdirSync(path.join(ROOT,'lib')).sort().map(f=>fs.readFileSync(path.join(ROOT,'lib',f)));let head='unknown';try{head=cp.execSync('git rev-parse HEAD',{cwd:ROOT}).toString().trim()}catch(e){}
  return {generator:C.VERSION,generatorCodeSha256:sha(Buffer.concat(lib)),node:process.version,xlsx:require('xlsx/package.json').version,gitHead:head,gitTreeClean:(()=>{try{return cp.execSync('git status --porcelain -- .',{cwd:ROOT}).toString().trim()===''}catch(e){return null}})()}}
// ---- commands ---------------------------------------------------------------------------------------------------------------------
const defs=files.map(f=>({f,text:fs.readFileSync(path.join(DEFS,f),'utf8')})).map(x=>Object.assign(x,{def:JSON.parse(x.text)}));
const invalid=defs.filter(x=>!validate(x.def).ok);if(invalid.length){console.log('refused: invalid definitions: '+invalid.map(x=>x.f).join(', '));process.exit(2)}
if(cmd==='generate'||cmd==='index'){const clash=seedCheck(defs.map(x=>x.def));if(clash.length){console.log('refused: seed reuse\n  '+clash.join('\n  '));process.exit(2)}
  console.log('seed-reuse check: '+defs.length+' development seeds, all distinct, none used by the held-out register or the fixtures');
  fs.mkdirSync(MAN,{recursive:true});let ok=0,done=0;
  for(const x of defs){if(cmd==='index')break;if(ONLY&&x.def.id!==ONLY)continue;const dir=path.join(archive,x.def.id),cf=path.join(dir,x.def.id+'.criteria.json');
    if(fs.existsSync(cf)&&JSON.parse(fs.readFileSync(cf,'utf8')).criteria.pass){console.log('skip '+x.def.id+' (already generated and passing)');continue}
    const t0=Date.now(),defPath=path.join(DEFS,x.f),big=x.def.productGroups.reduce((a,gr)=>a+gr.count,0)>1000;let c,k;done++;
    if(big){// every stage in its own process, one after another; this process never holds the scenario
      const r=cp.spawnSync(process.execPath,['--max-old-space-size=6500',__filename,'--core',defPath,dir,MAN],{encoding:'utf8',maxBuffer:1e8});
      let o=null;try{o=JSON.parse(r.stdout)}catch(e){}if(!o){console.log('FAIL '+x.def.id+': generation process failed '+(r.signal||r.status)+' '+String(r.stderr).slice(-300));continue}
      c=largeChecks(defPath,dir,o.k.id,o.k.sha256,o.k.products,o.k.materials,o.c);k=o.k}
    else{const g=G.generate(x.text);G.writeOut(g,dir);fs.writeFileSync(path.join(MAN,g.def.id+'.manifest.json'),g.manifestText);
      c=criteria(x.text,g);k={id:g.def.id,seed:g.def.seed,notes:g.def.notes,sha256:g.manifest.sha256,products:g.W.prods.length,materials:g.W.mats.length,suppliers:g.W.sups.length}}
    fs.writeFileSync(cf,JSON.stringify({id:k.id,definition:x.f,seed:k.seed,families:validate(x.def).families,sha256:k.sha256,products:k.products,materials:k.materials,suppliers:k.suppliers,criteria:c,seconds:Math.round((Date.now()-t0)/1000),notes:k.notes},null,1));
    console.log((c.pass?'ok   ':'FAIL ')+k.id+' ('+k.products+' products, '+Math.round((Date.now()-t0)/1000)+' s)'+(c.pass?'':': '+[1,2,3,4,5,6].filter(k=>c[k]).map(k=>'criterion '+k+': '+c[k].slice(0,2).join('; ')).join(' | ')))}
  const DEC=path.join(DEFS,'DECISIONS.json'),dec=fs.existsSync(DEC)?JSON.parse(fs.readFileSync(DEC,'utf8')).decisions:[];
  const index={format:'scie-synthetic-development-index',version:1,wave:1,environment:env(),scenarios:[]};
  for(const x of defs){const cf=path.join(archive,x.def.id,x.def.id+'.criteria.json');if(!fs.existsSync(cf))continue;const r=JSON.parse(fs.readFileSync(cf,'utf8'));
    const d=dec.find(y=>y.id===r.id);r.status=r.criteria.pass?'meets criteria 1-6':d?d.status:'FAILS: no owner decision';if(d)r.ownerDecision=d;index.scenarios.push(r);if(r.criteria.pass)ok++}
  fs.writeFileSync(INDEX,JSON.stringify(index,null,1)+'\n');console.log(ok+' of '+defs.length+' scenarios generated and meeting criteria 1-5 (and sealed)'+(index.scenarios.length<defs.length?'; '+(defs.length-index.scenarios.length)+' not generated yet':'')+'; archive: '+path.resolve(archive));process.exitCode=ok===(ONLY?1:defs.length)?0:1}
else{const index=JSON.parse(fs.readFileSync(INDEX,'utf8'));let ok=0;
  for(const x of defs){if(ONLY&&x.def.id!==ONLY)continue;const vf=path.join(archive,x.def.id,x.def.id+'.verify.json');
    if(fs.existsSync(vf)&&JSON.parse(fs.readFileSync(vf,'utf8')).good){ok++;console.log('ok   '+x.def.id+' (verified earlier: '+JSON.parse(fs.readFileSync(vf,'utf8')).at+')');continue}
    const e=index.scenarios.find(s=>s.id===x.def.id),m=JSON.parse(fs.readFileSync(path.join(MAN,x.def.id+'.manifest.json'),'utf8')),g=G.generate(x.text),dir=path.join(archive,x.def.id);
    const arch=fs.existsSync(dir)?{workbook:sha(fs.readFileSync(path.join(dir,x.def.id+'.xlsx'))),truth:sha(fs.readFileSync(path.join(dir,x.def.id+'.truth.json')))}:null;
    const good=e&&JSON.stringify(g.manifest.sha256)===JSON.stringify(m.sha256)&&JSON.stringify(m.sha256)===JSON.stringify(e.sha256)&&(!arch||(arch.workbook===m.sha256.workbook&&arch.truth===m.sha256.truth));
    if(good)ok++;if(arch)fs.writeFileSync(vf,JSON.stringify({id:x.def.id,good,at:new Date().toISOString(),node:process.version,regenerated:g.manifest.sha256,manifest:m.sha256,archive:arch},null,1));console.log((good?'ok   ':'FAIL ')+x.def.id+(arch?'':' (archive copy not present: regenerated only)'))}
  console.log(ok+' of '+(ONLY?1:defs.length)+' scenarios reproduce byte-identically and match their manifests'+(index.environment.node!==process.version?' (generated on node '+index.environment.node+', verified on '+process.version+')':''));process.exitCode=ok===(ONLY?1:defs.length)?0:1}
