// Generate one scenario: node tests/synthetic/generate.js <definition.json> <output folder>
// Writes <id>.xlsx (the workbook), <id>.truth.json (ground truth, never read by SCIE) and <id>.manifest.json (hashes).
// Identical definition, seed and generator version give byte-identical files. Refuses an invalid definition.
// GS2 (approved 5 Dec 2026): used by the quality tests on temporary folders. Generating Wave 1 development data (GS2-6) and the
// held-out batches are separate approvals.
'use strict';
const fs=require('fs'),path=require('path');
const {validate}=require('./lib/validate');
const S=require('./lib/simulate'),O=require('./lib/oracle'),Wr=require('./lib/write'),{sha256}=require('./lib/sha256'),C=require('./lib/catalogue');
function generate(defText,opts){opts=opts||{};const def=JSON.parse(defText),v=validate(def);if(!v.ok){const e=new Error('invalid definition:\n  '+v.errors.join('\n  '));e.code='INVALID';throw e}
  const W=S.world(def),R=S.run(W),RU=S.run(W,{unconstrainedAfterSnap:true});
  const wb=Wr.workbook(W,R),xlsx=Wr.toBuffer(wb);
  const ora=def.oracle?O.oracle(W,R,RU):null;
  const tr=Wr.truth(W,R,RU,ora,{definitionSha256:sha256(defText),families:v.families,svEligible:v.svEligible}),truthText=Wr.canonical(tr);
  const manifest={format:'scie-synthetic-manifest',version:1,id:def.id,purpose:def.purpose,generator:C.VERSION,seed:def.seed,
    sha256:{definition:sha256(defText),workbook:sha256(new Uint8Array(xlsx)),truth:sha256(truthText)},files:{workbook:def.id+'.xlsx',truth:def.id+'.truth.json'}};
  return {def,W,R,RU,ora,xlsx,truthText,truth:tr,manifest,manifestText:JSON.stringify(manifest,null,1)+'\n'}}
function writeOut(g,dir){fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,g.def.id+'.xlsx'),g.xlsx);fs.writeFileSync(path.join(dir,g.def.id+'.truth.json'),g.truthText);fs.writeFileSync(path.join(dir,g.def.id+'.manifest.json'),g.manifestText)}
if(require.main===module){const [d,o]=process.argv.slice(2);if(!d||!o){console.log('Usage: node generate.js <definition.json> <output folder>');process.exit(9)}
  try{const g=generate(fs.readFileSync(d,'utf8'));writeOut(g,o);console.log(JSON.stringify(g.manifest.sha256))}catch(e){console.log(e.message);process.exit(e.code==='INVALID'?2:1)}}
module.exports={generate,writeOut};
