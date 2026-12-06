// shared helpers for the GS2 quality tests: a reporter in the existing runner's format, and a per-process scenario cache
'use strict';
const fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),APP=path.resolve(ROOT,'..','..');
function reporter(name){let p=0,f=0;const ok=(c,m)=>{if(c)p++;else{f++;console.log('FAIL '+name+': '+m)}};
  const eq=(a,b,m)=>ok(JSON.stringify(a)===JSON.stringify(b),m+' (expected '+JSON.stringify(b).slice(0,200)+', got '+JSON.stringify(a).slice(0,200)+')');
  const throws=(fn,pred,m)=>{try{fn();ok(false,m+' (did not throw)')}catch(e){ok(pred(e),m+' (threw: '+e.message.slice(0,200)+')')}};
  const done=()=>{console.log(name+' '+p+' passed, '+f+' failed');process.exitCode=f?1:0};return {ok,eq,throws,done}}
const cache={};
function scenario(file){if(cache[file])return cache[file];const G=require('../generate');const text=fs.readFileSync(path.join(ROOT,'template',file),'utf8');return cache[file]=Object.assign(G.generate(text),{text})}
module.exports={ROOT,APP,reporter,scenario};
