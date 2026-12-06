// Builds the GS2-6 Wave 1 DEVELOPMENT definitions (GS1 section 12: the 30 Wave 1 items = 20 families + 10 combinations).
// Every parameter range is the approved catalogue range (template/ranges.json) unless a combination needs a narrower part of it.
// Seeds are recorded here (61001-61030) and are checked against the held-out register before generation (tools/wave1.js).
//   node tests/synthetic/tools/build-wave1-defs.js     -> writes tests/synthetic/scenarios/development/*.json (definitions only)
'use strict';
const fs=require('fs'),path=require('path'),C=require('../lib/catalogue'),{validate}=require('../lib/validate');
const R=require('../template/ranges.json'),OUT=path.join(__dirname,'..','scenarios','development');
const P=(sec,f)=>JSON.parse(JSON.stringify(R[sec][f].params||R[sec][f]));
const dm=(f,o)=>({family:f,params:Object.assign(P('demand',f),o||{})});
const base=(n,o)=>({name:'steady',count:n,demand:dm('DM1',Object.assign({noise:'normal',cv:[0.1,0.4]},o||{}))});
const sup=(f,n,o,name)=>({name:name||f.toLowerCase(),count:n,family:f,params:Object.assign(P('suppliers',f),o||{})});
const opt=(f,o)=>({[f]:Object.assign(P('options',f),o||{})});
const S1=[sup('SP1',4)];
// DM3: the catalogue requires cv <= 0.75 x amplitude; amplitude 0.2-0.6 with cv 0.05-0.15 satisfies it for every product
const DM3=()=>dm('DM3',{amplitude:[0.2,0.6]});
// SP4: a drift range may not straddle zero, so rising and falling suppliers are separate groups
const SP4=n=>[sup('SP4',n,{change:[0.2,0.8]},'sp4-rising'),sup('SP4',n,{change:[-0.8,-0.2]},'sp4-falling')];
let seed=61001;const defs=[];
function add(id,title,productGroups,supplierGroups,options,notes,extra){defs.push(Object.assign({format:'scie-synthetic-definition',version:1,generator:C.VERSION,id:'DEV-W1-'+id,purpose:'development',seed:seed++,
  archetype:'manufacturer',snapshot:'2026-10-31',historyMonths:36,oracle:true,productGroups,supplierGroups:supplierGroups||S1,options,notes:title+(notes?' '+notes:'')},extra||{}))}
// ---- 20 Wave 1 families ----
add('DM1','DM1 stable demand: normal, lognormal and negative-binomial noise across the approved range.',[{name:'normal',count:20,demand:dm('DM1',{noise:'normal'})},{name:'lognormal',count:20,demand:dm('DM1',{noise:'lognormal'})},{name:'negbin',count:20,demand:dm('DM1',{noise:'negbin',cv:[0.3,0.8]})}]);
add('DM2','DM2 trend that changes: reversal, damped and piecewise.',[{name:'trend',count:60,demand:dm('DM2')}]);
add('DM3','DM3 complex seasonality: single, double and 6-month peaks, drifting peaks and changing amplitude.',[{name:'seasonal',count:60,demand:DM3()}]);
add('DM4','DM4 drifting intermittent demand.',[{name:'intermittent',count:60,demand:dm('DM4')}]);
add('DM10','DM10 hidden lost sales: low finished-goods reorder points.',[{name:'lostsales',count:40,demand:dm('DM1',{noise:'normal',cv:[0.1,0.4]}),overlays:{DM10:P('overlays','DM10')}},base(20)]);
add('DM11','DM11 products that move together: groups across the approved correlation range.',[0,0.3,0.6,0.8].map((rho,i)=>({name:'together'+(i+1),count:10,demand:dm('DM1',{noise:'normal',cv:[0.1,0.4]}),overlays:{DM11:{rho,driverCv:[0.2,0.4]}}})).concat([base(20)]));
for(const f of ['SP1','SP2','SP3','SP4','SP5','SP6','SP8'])add(f,f+' supplier behaviour: every material supplied by '+f+' suppliers.',[base(60)],f==='SP4'?SP4(4):[sup(f,8)]);
add('IN1','IN1 staggered receipts: orders near the snapshot split into parts a week apart.',[base(60)],S1,opt('IN1',{share:0.5}));
add('IN4','IN4 minimum order quantities and pack sizes.',[base(60)],S1,opt('IN4'));
add('PM1','PM1 shared materials: high fan-out.',[base(60)],S1,opt('PM1',{maxFanOut:20}));
add('PM3','PM3 scrap gap: true scrap differs from the stated BOM scrap.',[base(60)],S1,opt('PM3'));
add('PM4','PM4 production orders released ahead (open orders at the snapshot).',[base(60)],S1,opt('PM4'));
add('PM5','PM5 batched production.',[base(60)],S1,opt('PM5'));
add('PM8','PM8 production waiting for short materials.',[base(60)],S1,opt('PM8',{shortShare:0.5}));
// ---- 10 Wave 1 combinations (GS1 section 7) ----
add('C1','C1 seasonal peak inside the lead time (DM3) with systematically late suppliers (SP2).',[{name:'seasonal',count:60,demand:DM3()}],[sup('SP2',8)]);
add('C2','C2 one material shared by products that move together (PM1 + DM11).',[{name:'together',count:10,demand:dm('DM1',{noise:'normal',cv:[0.1,0.4]}),overlays:{DM11:{rho:[0.5,0.8],driverCv:[0.2,0.4]}}},base(30)],S1,opt('PM1',{maxFanOut:20}),
  'PARTIAL IN WAVE 1: the launching product (DM6) is a Wave 2 family and is added when Wave 2 is built.');
add('C3','C3 hidden lost sales (DM10) with large minimum orders (IN4).',[{name:'lostsales',count:40,demand:dm('DM1',{noise:'normal',cv:[0.1,0.4]}),overlays:{DM10:P('overlays','DM10')}},base(20)],S1,opt('IN4',{moqMonths:[6,12]}));
add('C4','C4 open production orders overlapping the forecast (PM4) with a scrap gap (PM3).',[base(60)],S1,Object.assign(opt('PM4'),opt('PM3',{stated:[0,0.04],true:[0.06,0.2]})));
add('C5','C5 drifting suppliers (SP4) alongside thin delivery history (SP5).',[base(60)],SP4(3).concat([sup('SP5',6)]),undefined,
  'The generator gives each supplier one family, so drift and thin history are on different suppliers in the same scenario.');
add('C6','C6 growing products (DM2) sharing materials (PM1).',[{name:'growing',count:40,demand:dm('DM2',{dir1:'up'})},base(20)],S1,opt('PM1',{maxFanOut:12}),
  'PARTIAL IN WAVE 1: the fading high-stock product (DM7) is a Wave 2 family and is added when Wave 2 is built.');
add('C8','C8 staggered receipts (IN1) with slipping promises (SP8).',[base(60)],[sup('SP8',8)],opt('IN1',{share:0.5}));
add('C10','C10 steady product sales with batched production (PM5).',[base(60,{cv:[0.1,0.2]})],S1,opt('PM5',{batchMonths:[2,3]}));
add('C12','C12 scale: 5,000 products, about 10,000 materials, 50 suppliers (performance; Variant).',[{name:'steady',count:4000,demand:dm('DM1',{noise:'normal',cv:[0.1,0.5]})},{name:'seasonal',count:1000,demand:DM3()}],
  [sup('SP1',25),sup('SP2',25)],undefined,'Truth has no order-by oracle (oracle: false, the approved treatment for scale scenarios above 1,000 products).',{oracle:false,materials:{perProduct:[2,6],costGBP:[0.5,50]}});
add('C14','C14 degenerate case the generator can express: a single product with a single supplier (Variant).',[{name:'single',count:1,demand:dm('DM1',{noise:'normal',level:100,cv:0.2})}],[sup('SP1',1)],undefined,
  'Single-month, all-zero and unused-material cases are covered by the existing import edge fixtures.');
// ---- write ----
fs.mkdirSync(OUT,{recursive:true});let bad=0;
defs.forEach(d=>{Object.keys(d).forEach(k=>d[k]===undefined&&delete d[k]);const v=validate(d);if(!v.ok){bad++;console.log('INVALID '+d.id+': '+v.errors.join('; '))}
  fs.writeFileSync(path.join(OUT,d.id+'.json'),JSON.stringify(d,null,1)+'\n')});
console.log(defs.length+' definitions written to '+OUT+(bad?', '+bad+' INVALID':', all valid'));
