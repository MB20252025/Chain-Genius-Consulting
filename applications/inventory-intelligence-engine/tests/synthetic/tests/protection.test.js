// GS2-5 criterion 7: nothing existing changes. The GS2 work adds files under tests/synthetic/ only.
'use strict';
const cp=require('child_process'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const H=require('./h'),T=H.reporter('synthetic-protection');
const git=(...a)=>cp.spawnSync('git',a,{cwd:H.APP,encoding:'utf8'});
const base=(process.env.GS2_BASE||'12e1522ac213dce466fadbbdb43e878483e3d527');
const tracked=git('diff','--name-only',base,'--','.').stdout.split('\n').filter(Boolean);
T.ok(tracked.every(f=>f.startsWith('applications/inventory-intelligence-engine/tests/synthetic/')),'no tracked file outside tests/synthetic/ differs from the Stage 1 commit'+(tracked.length?' ('+tracked.filter(f=>!f.includes('tests/synthetic/')).slice(0,5)+')':''));
const status=git('status','--porcelain','--untracked-files=all','--','.').stdout.split('\n').filter(Boolean).map(l=>l.slice(3));
T.ok(status.every(f=>f.includes('tests/synthetic/')),'every new or changed file is under tests/synthetic/'+(status.filter(f=>!f.includes('tests/synthetic/')).length?' ('+status.filter(f=>!f.includes('tests/synthetic/')).slice(0,5)+')':''));
for(const f of ['tests/stage3c/demand-library.js','tests/stage3c/make-library-workbook.js','tests/gen-large-workbook.js','tests/mkscen.js','tests/mkedge.js','tests/mkstructure.js','tests/accepted-results.json','tests/checksums.txt','tests/run-all.sh','index.html','js/calculations.js','js/forecasting.js','js/app.js'])
  T.ok(git('diff','--quiet',base,'--',f).status===0,f+' unchanged');
// protected files (fixtures, Northstar, snapshots) still match the checksum list
{const lines=fs.readFileSync(path.join(H.APP,'tests','checksums.txt'),'utf8').split('\n').filter(l=>l.startsWith('file '));let bad=[];
 lines.forEach(l=>{const [,h,p]=l.split(' ');const f=path.join(H.APP,p);if(!fs.existsSync(f)||crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')!==h)bad.push(p)});
 T.ok(bad.length===0,'all '+lines.length+' protected files match tests/checksums.txt'+(bad.length?' ('+bad.slice(0,3)+')':''))}
T.ok(git('rev-parse','--abbrev-ref','HEAD').stdout.trim()==='tracks/synthetic-gs2','working on branch tracks/synthetic-gs2');
T.done();
