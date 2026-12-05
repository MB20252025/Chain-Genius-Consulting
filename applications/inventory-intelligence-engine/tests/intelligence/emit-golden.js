// Writes tests/intelligence/golden/northstar-findings.json. Run only to create or, with the owner's approval, replace the golden file:
//   NODE_PATH=<packages> TZ=UTC node emit-golden.js
'use strict';
const fs=require('fs'),path=require('path'),L=require('./load'),P=require('./golden-projection');
const out=path.join(__dirname,'golden','northstar-findings.json');fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,JSON.stringify({about:'Intelligence Network Stage 1 golden findings for the Northstar fixture. A NEW accepted result: it takes effect only with the owner\'s approval; never regenerate it to make a test pass.',
  fixture:L.NORTHSTAR,...P(L.runAll(L.NORTHSTAR))},null,1)+'\n');console.log('wrote',out);
