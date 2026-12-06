// Held-out loader and register commands (GS2-4).
//   node tests/synthetic/heldout-cli.js <register.json> status
//   node tests/synthetic/heldout-cli.js <register.json> lodge  --batch B1 --kind heldout --sha <64-hex>
//   node tests/synthetic/heldout-cli.js <register.json> freeze --name <name> --files <file1,file2,...>
//   node tests/synthetic/heldout-cli.js <register.json> open   --batch B1 --definition <file outside the repo> --freeze <name> --out <folder>
//   node tests/synthetic/heldout-cli.js <register.json> use    --batch B1 --results <results file>
//   node tests/synthetic/heldout-cli.js <register.json> retire --batch B1 --reason "<why>"
// "open" refuses a definition whose hash does not match the register, a batch already opened, used or retired, and a method
// frozen before the batch was lodged; only then is the scenario generated (workbook, truth and manifest written to --out).
'use strict';
const fs=require('fs'),path=require('path');
const HO=require('./lib/heldout'),{sha256}=require('./lib/sha256'),G=require('./generate');
const arg=(a,k)=>{const i=a.indexOf('--'+k);return i>=0?a[i+1]:undefined};
function cmd(regPath,c,a,now){const reg=JSON.parse(fs.readFileSync(regPath,'utf8')),at=now||new Date().toISOString();let out;
  if(c==='status')return reg;
  if(c==='lodge')out=HO.lodge(reg,{batch:arg(a,'batch'),kind:arg(a,'kind'),definitionSha256:arg(a,'sha'),at});
  else if(c==='freeze')out=HO.freeze(reg,{name:arg(a,'name'),files:String(arg(a,'files')||'').split(',').filter(Boolean).map(f=>({path:f,sha256:sha256(new Uint8Array(fs.readFileSync(f)))})),at});
  else if(c==='open'){const text=fs.readFileSync(arg(a,'definition'),'utf8'),o=HO.open(reg,{batch:arg(a,'batch'),definitionText:text,freezeName:arg(a,'freeze'),at});
    const g=G.generate(text);G.writeOut(g,arg(a,'out'));out={batch:o.batch.batch,state:o.batch.state,manifest:g.manifest}}
  else if(c==='use')out=HO.recordUse(reg,{batch:arg(a,'batch'),resultsSha256:sha256(new Uint8Array(fs.readFileSync(arg(a,'results')))),at});
  else if(c==='retire')out=HO.retire(reg,{batch:arg(a,'batch'),reason:arg(a,'reason'),at});
  else throw new Error('unknown command '+c);
  fs.writeFileSync(regPath,JSON.stringify(reg,null,1)+'\n');return out}
if(require.main===module){const [r,c,...a]=process.argv.slice(2);if(!r||!c){console.log('see the header of heldout-cli.js');process.exit(9)}
  try{console.log(JSON.stringify(cmd(r,c,a),null,1))}catch(e){console.log((e.code==='REFUSED'?'REFUSED: ':'ERROR: ')+e.message);process.exit(e.code==='REFUSED'?2:1)}}
module.exports={cmd};
