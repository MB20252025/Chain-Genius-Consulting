// Writes template/ranges.json from lib/catalogue.js, so held-out authors get exactly the approved ranges.
// node tests/synthetic/tools/export-ranges.js [--check]   (--check: exit 1 if template/ranges.json is out of date)
'use strict';
const fs=require('fs'),path=require('path'),C=require('../lib/catalogue'),{IMPL}=require('../lib/validate');
const pick=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,{name:v.name,status:v.status,params:v.params,newPart:v.newPartText||null,implementationChoices:v.impl||[]}]));
const out={format:'scie-synthetic-ranges',generator:C.VERSION,note:'Approved GS1 ranges (5 Dec 2026). A value may be one number inside the range or [low, high] inside it; a choice may be one option or a list.',
  demand:pick(C.DEMAND),overlays:pick(C.OVERLAY),suppliers:pick(C.SUPPLIER),options:pick(C.OPTIONS),groupFields:IMPL,notBuiltYet:C.NOT_BUILT};
const text=JSON.stringify(out,null,1)+'\n',f=path.join(__dirname,'..','template','ranges.json');
if(process.argv.includes('--check')){const ok=fs.existsSync(f)&&fs.readFileSync(f,'utf8')===text;console.log(ok?'ranges.json up to date':'ranges.json OUT OF DATE');process.exit(ok?0:1)}
fs.writeFileSync(f,text);console.log('wrote',f);
