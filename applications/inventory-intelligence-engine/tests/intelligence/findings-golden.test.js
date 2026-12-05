// Golden findings test (Stage 1): what the finders conclude on Northstar, compared field by field with the reviewed golden file.
// Separate from the finder-contract test. Run in several time zones by tests/intelligence/run.js.
'use strict';
const fs=require('fs'),path=require('path'),L=require('./load'),P=require('./golden-projection'),T=L.reporter('findings-golden');
const file=path.join(__dirname,'golden','northstar-findings.json');
if(!fs.existsSync(file)){T.ok(false,'golden file missing: '+file);T.done();return}
const want=JSON.parse(fs.readFileSync(file,'utf8')),got=P(L.runAll(L.NORTHSTAR));
T.eq(got.version,want.version,'findings layer version');T.eq(got.counts,want.counts,'counts per tier');T.eq(got.deduplicated,want.deduplicated,'duplicates removed');
T.eq(got.ranked.map(f=>f.id),want.ranked.map(f=>f.id),'ranked order of all '+want.ranked.length+' findings');
const wm=new Map(want.ranked.map(f=>[f.id,f]));
for(const g of got.ranked){const w=wm.get(g.id);if(!w){T.ok(false,g.id+': not in the golden file');continue}
  for(const k of Object.keys(w))if(JSON.stringify(g[k])!==JSON.stringify(w[k]))T.ok(false,g.id+'.'+k+': expected '+JSON.stringify(w[k])+', got '+JSON.stringify(g[k]));
  T.ok(Object.keys(w).every(k=>JSON.stringify(g[k])===JSON.stringify(w[k])),g.id+' matches the golden file')}
T.eq(got.notAssessed,want.notAssessed,'Not assessed group');
T.eq(got.ranked.slice(0,3).map(f=>f.id),['MAT-ORDER:material:RM022','MAT-ORDER:material:RM079','MAT-ORDER:material:RM067'],'top 3 as reviewed in the Stage 1 scope');
T.done();
