// GS2-4: the held-out register, loader and phone hash page.
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const H=require('./h'),T=H.reporter('synthetic-heldout'),HO=require('../lib/heldout'),{sha256}=require('../lib/sha256');
// the hash page: one file, no network, same SHA-256 as Node
{const html=fs.readFileSync(path.join(H.ROOT,'tools','hash.html'),'utf8'),code=html.slice(html.indexOf('function sha256'),html.indexOf('document.getElementById')),f=new Function(code+';return sha256')();
 const samples=['',"abc",'x'.repeat(100000),'£ test \u{1F600}',fs.readFileSync(path.join(H.ROOT,'template','definition-template.json'),'utf8')];
 T.ok(samples.every(s=>f(new TextEncoder().encode(s))===crypto.createHash('sha256').update(s).digest('hex')),'hash page gives the same SHA-256 as Node for '+samples.length+' samples (including a 100 kB file)');
 T.ok(/Content-Security-Policy" content="default-src 'none'/.test(html),'hash page blocks all network access by its security policy');
 T.ok(!/https?:\/\/|fetch\(|XMLHttpRequest|<script src|<link /.test(html),'hash page loads nothing and sends nothing');
 T.ok(sha256('abc')===crypto.createHash('sha256').update('abc').digest('hex'),'library SHA-256 agrees with Node')}
// the repository register starts empty
{const r=JSON.parse(fs.readFileSync(path.join(H.ROOT,'heldout','register.json'),'utf8'));T.ok(r.format==='scie-heldout-register'&&r.batches.length===0&&r.freezes.length===0,'the repository register is empty: no held-out batch exists yet')}
// procedure rules on an in-memory register
const reg=HO.emptyRegister(),text=JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(path.join(H.ROOT,'template','definition-template.json'),'utf8')),{id:'HO-TEST-1'})),h=sha256(text);
const R=(fn,re,m)=>{try{fn();T.ok(false,m+' (not refused)')}catch(e){T.ok(e.code==='REFUSED'&&re.test(e.message),m+' -> '+e.message.slice(0,90))}};
HO.lodge(reg,{batch:'B1',kind:'heldout',definitionSha256:h,at:'2026-12-05T10:00:00Z'});T.ok(reg.batches[0].state==='lodged','lodge records the hash with state "lodged"');
R(()=>HO.lodge(reg,{batch:'B1',kind:'heldout',definitionSha256:'0'.repeat(64),at:'2026-12-05T10:01:00Z'}),/already in the register/,'the same batch name cannot be lodged twice');
R(()=>HO.lodge(reg,{batch:'B9',kind:'heldout',definitionSha256:h,at:'2026-12-05T10:01:00Z'}),/already lodged/,'the same definition cannot be lodged under two names');
HO.freeze(reg,{name:'early',files:[{path:'a.js',sha256:'1'.repeat(64)}],at:'2026-12-05T09:00:00Z'});
R(()=>HO.open(reg,{batch:'B1',definitionText:text,freezeName:'early',at:'2026-12-05T11:00:00Z'}),/must be frozen after the batch is lodged/,'a method frozen BEFORE the lodge cannot open the batch');
R(()=>HO.open(reg,{batch:'B1',definitionText:text,freezeName:'missing',at:'2026-12-05T11:00:00Z'}),/no freeze named/,'opening needs a recorded freeze');
HO.freeze(reg,{name:'m1',files:[{path:'b.js',sha256:'2'.repeat(64)},{path:'a.js',sha256:'1'.repeat(64)}],at:'2026-12-05T10:30:00Z'});
R(()=>HO.freeze(reg,{name:'m1',files:[{path:'a.js',sha256:'1'.repeat(64)}],at:'2026-12-05T10:31:00Z'}),/already exists/,'a freeze name cannot be reused for a changed method');
T.ok(reg.freezes[1].methodSha256===sha256('a.js:'+'1'.repeat(64)+'\nb.js:'+'2'.repeat(64)),'the method hash covers every frozen file, in a fixed order');
R(()=>HO.open(reg,{batch:'B1',definitionText:text+' ',freezeName:'m1',at:'2026-12-05T11:00:00Z'}),/does not match/,'a changed definition (one extra space) is refused');
R(()=>HO.open(reg,{batch:'B1',definitionText:text,freezeName:'m1',at:'2026-12-05T10:20:00Z'}),/before the freeze/,'a batch cannot be opened before its freeze time');
const o=HO.open(reg,{batch:'B1',definitionText:text,freezeName:'m1',at:'2026-12-05T11:00:00Z'});T.ok(o.batch.state==='opened'&&o.validation.svEligible.length>0,'the lodged definition opens against a later freeze');
R(()=>HO.open(reg,{batch:'B1',definitionText:text,freezeName:'m1',at:'2026-12-05T11:05:00Z'}),/already been opened/,'an opened batch can never be opened again');
HO.recordUse(reg,{batch:'B1',resultsSha256:'3'.repeat(64),at:'2026-12-05T12:00:00Z'});T.ok(HO.countsAsSV(reg,'B1'),'a held-out batch opened once and used is eligible to count (if its criteria pass)');
R(()=>HO.recordUse(reg,{batch:'B1',resultsSha256:'4'.repeat(64),at:'2026-12-05T12:01:00Z'}),/only once/,'results can be recorded only once');
HO.retire(reg,{batch:'B1',reason:'used',at:'2026-12-05T12:02:00Z'});R(()=>HO.open(reg,{batch:'B1',definitionText:text,freezeName:'m1',at:'2026-12-05T13:00:00Z'}),/retired/,'a retired batch can never be opened');
// exposure: a lodged batch retired as exposed cannot be opened
{const t2=text.replace('HO-TEST-1','HO-TEST-2');HO.lodge(reg,{batch:'B2',kind:'heldout',definitionSha256:sha256(t2),at:'2026-12-05T10:05:00Z'});HO.retire(reg,{batch:'B2',reason:'exposed in chat',at:'2026-12-05T10:06:00Z'});
 R(()=>HO.open(reg,{batch:'B2',definitionText:t2,freezeName:'m1',at:'2026-12-05T11:00:00Z'}),/retired/,'an exposed batch, retired unopened, can never be opened');T.ok(!HO.countsAsSV(reg,'B2'),'an exposed batch never counts')}
// purpose must match kind; dummies never count
{const t3=JSON.stringify(Object.assign(JSON.parse(text),{id:'HO-TEST-3',purpose:'development'}));HO.lodge(reg,{batch:'B3',kind:'heldout',definitionSha256:sha256(t3),at:'2026-12-05T10:07:00Z'});
 R(()=>HO.open(reg,{batch:'B3',definitionText:t3,freezeName:'m1',at:'2026-12-05T11:00:00Z'}),/purpose "heldout"/,'a held-out batch must contain a definition marked heldout')}
// full dummy dry run: lodge -> freeze -> open -> run -> record -> retire, with every refusal
{const r=require('../dryrun').dryRun();const want=['ok','refused as required','ok','refused as required','ok','ok','refused as required','ok','ok','refused as required','ok'];
 T.eq(r.steps.map(s=>s.outcome),want,'dummy dry run: every step and every refusal as required');T.ok(r.counted===false,'the dummy batch never counts as validation');
 T.ok(/DUMMY/.test(r.label)&&/DUMMY/.test(r.dummyResults.label)&&r.register.batches.every(b=>b.kind==='dummy'&&(!b.result||/DUMMY/.test(b.result.evidence))),'dummy results and register entries are labelled DUMMY');
 T.ok(r.manifest&&r.manifest.purpose==='dummy','the dummy scenario was generated through the loader, marked dummy')}
T.done();
