// GS2-3: the definition template and validator enforce the approved GS1 catalogue: every parameter just outside its range is
// refused, unknown fields and families are refused, Wave 2 families are refused as "not built yet", and a held-out definition
// must use a New family (or the new part of a narrowed one).
'use strict';
const cp=require('child_process'),path=require('path');
const H=require('./h'),T=H.reporter('synthetic-validator'),{validate}=require('../lib/validate'),C=require('../lib/catalogue');
const tmpl=require('../template/definition-template.json'),clone=o=>JSON.parse(JSON.stringify(o));
const v0=validate(tmpl);T.ok(v0.ok,'the held-out template is valid'+(v0.ok?'':': '+v0.errors.join('; ')));
T.eq(v0.svEligible,['DM11','DM3','DM4','PM3','PM5','SP2','SP4'],'template: families that could count as SV');
['example-small.json','example-small-b.json','example-fidelity.json'].forEach(f=>{const v=validate(require('../template/'+f));T.ok(v.ok&&v.svEligible.length===0,f+' is valid, and as development data it has no SV families')});
// every numeric parameter of every family, just below and just above its range
const base={DM1:{level:100,cv:0.3,noise:'negbin'},DM2:{level:100,slope1:0.02,dir1:'up',kind:'damped',slope2:0.02,changeAt:20,phi:0.9,cv:0.1},DM3:{level:100,amplitude:0.4,shape:'double',peakMonth:6,peakDrift:0.5,ampChange:0.1,trend:0,cv:0.1},DM4:{pStart:0.2,pEnd:0.6,sizeMean:20,sizeCv:0.5}};
const withDemand=(code,params)=>{const d=clone(tmpl);d.productGroups=[{name:'g',count:5,demand:{family:code,params}}];return d};
let tried=0,refused=0;
for(const [code,spec] of Object.entries(C.DEMAND))for(const [k,r] of Object.entries(spec.params)){if(typeof r[0]==='string')continue;
  for(const bad of [r[0]-(Number.isInteger(r[0])&&Number.isInteger(r[1])&&r[1]-r[0]>=1?1:0.001),r[1]+(Number.isInteger(r[0])&&Number.isInteger(r[1])&&r[1]-r[0]>=1?1:0.001)]){const p=Object.assign({},base[code],{[k]:bad});tried++;
    const v=validate(withDemand(code,p));if(!v.ok&&v.errors.some(e=>e.includes(k)))refused++;else console.log('  not refused: '+code+'.'+k+' = '+bad+' '+JSON.stringify(v.errors))}}
const sBase={SP1:{statedDays:20,spread:0.03},SP2:{statedDays:20,bias:0.3,spread:0.05},SP3:{statedDays:20,qLate:0.1,lateMult:3,spread:0.05},SP4:{statedDays:20,driftMonths:8,change:0.4,spread:0.05},SP5:{statedDays:20,historyDeliveries:2,spread:0.05},SP6:{statedDays:20,fill:0.8,splits:2,spread:0.05},SP8:{statedDays:20,promiseShort:0.2,spread:0.05}};
for(const [code,spec] of Object.entries(C.SUPPLIER))for(const [k,r] of Object.entries(spec.params)){const step=Number.isInteger(r[0])&&Number.isInteger(r[1])&&r[1]-r[0]>=1?1:0.001;
  for(const bad of [r[0]-step,r[1]+step]){const d=clone(tmpl);d.supplierGroups=[{name:'s',count:1,family:code,params:Object.assign({},sBase[code],{[k]:bad})}];tried++;const v=validate(d);if(!v.ok&&v.errors.some(e=>e.includes(k)))refused++;else console.log('  not refused: '+code+'.'+k+' = '+bad)}}
const oBase={PM1:{maxFanOut:5},PM3:{stated:0.02,true:0.1},PM4:{releaseAheadDays:20},PM5:{batchMonths:2},PM8:{shortShare:0.2},IN1:{share:0.2,splits:2},IN4:{moqMonths:3,pack:12}};
for(const [code,spec] of Object.entries(C.OPTIONS))for(const [k,r] of Object.entries(spec.params)){const step=Number.isInteger(r[0])&&Number.isInteger(r[1])&&r[1]-r[0]>=1?1:0.001;
  for(const bad of [r[0]-step,r[1]+step]){const d=clone(tmpl);d.options={[code]:Object.assign({},oBase[code],{[k]:bad})};tried++;const v=validate(d);if(!v.ok&&v.errors.some(e=>e.includes(k)))refused++;else console.log('  not refused: '+code+'.'+k+' = '+bad)}}
for(const [code,spec] of Object.entries(C.OVERLAY))for(const [k,r] of Object.entries(spec.params))for(const bad of [r[0]-0.001,r[1]+0.001]){const d=clone(tmpl);d.productGroups[2].overlays={[code]:Object.assign(code==='DM11'?{rho:0.5,driverCv:0.3}:{fgRopFactor:0.3},{[k]:bad})};tried++;const v=validate(d);if(!v.ok&&v.errors.some(e=>e.includes(k)))refused++;else console.log('  not refused: '+code+'.'+k+' = '+bad)}
T.ok(tried>0&&refused===tried,'every parameter just outside its approved range is refused ('+refused+' of '+tried+')');
// structural refusals
const refuse=(fn,re,m)=>{const d=clone(tmpl);fn(d);const v=validate(d);T.ok(!v.ok&&v.errors.some(e=>re.test(e)),m+(v.ok?' (accepted)':' -> '+v.errors[0]))};
refuse(d=>{d.extra=1},/unknown field "extra"/,'unknown top-level field refused');
refuse(d=>{d.productGroups[0].demand.params.speed=1},/unknown field "speed"/,'unknown parameter refused');
refuse(d=>{d.productGroups[0].demand.family='DM8'},/not built yet/,'a Wave 2 family is refused as not built yet');
refuse(d=>{d.productGroups[0].demand.family='DM99'},/unknown family/,'an unknown family is refused');
refuse(d=>{d.supplierGroups[0].family='SP9'},/not built yet/,'a Wave 2 supplier family is refused');
refuse(d=>{d.generator='scie-synth-9.9.9'},/generator must be/,'a definition for another generator version is refused');
refuse(d=>{d.snapshot='2026-10-30'},/last day of a month/,'a snapshot that is not a month end is refused');
refuse(d=>{d.seed=1.5},/seed/,'a non-integer seed is refused');
refuse(d=>{d.oracle=false},/scale scenarios/,'the oracle cannot be switched off for a small scenario');
refuse(d=>{d.productGroups[2].count=2},/3-20 products/,'a products-move-together group of 2 is refused');
refuse(d=>{d.productGroups[0].demand.params.cv=[0.12,0.15];d.productGroups[0].demand.params.amplitude=0.1},/0\.75 x amplitude/,'DM3 noise too large for its amplitude is refused');
refuse(d=>{d.productGroups[0].demand.params.level=[600,60]},/low <= high/,'a reversed range is refused');
refuse(d=>{d.archetype='distributor'},/only "manufacturer"/,'the distributor archetype is refused (Wave 2)');
refuse(d=>{d.notes='x'.repeat(201)},/200 characters/,'notes over 200 characters are refused');
// held-out definitions need a New family; narrowed families only through their new part
{const d=clone(tmpl);d.productGroups=[{name:'g',count:10,demand:{family:'DM1',params:{level:100,cv:0.2,noise:'normal'}}}];d.supplierGroups=[{name:'s',count:1,family:'SP1',params:{statedDays:20,spread:0.03}}];delete d.options;
 const v=validate(d);T.ok(!v.ok&&v.errors.some(e=>/at least one New family/.test(e)),'a held-out definition with only Variant behaviour is refused')}
{const v=validate(withDemand('DM1',{level:100,cv:0.3,noise:'negbin'}));T.ok(v.svEligible.includes('DM1'),'DM1 with negative-binomial noise at CV 0.3+ is its new part')}
{const v=validate(withDemand('DM1',{level:100,cv:[0.2,0.5],noise:'negbin'}));T.ok(!v.svEligible.includes('DM1'),'DM1 reaching below CV 0.3 is not its new part')}
{const v=validate(withDemand('DM3',{level:100,amplitude:0.4,shape:'single',peakMonth:6,peakDrift:0,ampChange:0,trend:0,cv:0.1}));T.ok(!v.svEligible.includes('DM3'),'DM3 with one fixed seasonal shape is a Variant')}
{const v=validate(withDemand('DM4',{pStart:0.3,pEnd:0.32,sizeMean:20,sizeCv:0.5}));T.ok(!v.svEligible.includes('DM4'),'DM4 without a real drift is a Variant')}
{const d=clone(tmpl);d.purpose='development';const v=validate(d);T.eq(v.svEligible,[],'development definitions never list SV families')}
// stage 1 self-review correction: a group given as ranges is its new part only if every product it can produce is
{const v=validate(withDemand('DM4',{pStart:[0.125,0.76],pEnd:[0.70,0.76],sizeMean:20,sizeCv:0.5}));T.ok(!v.svEligible.includes('DM4'),'DM4 whose ranges include products without drift is not its new part (the low ends alone would have said it was)')}
{const v=validate(withDemand('DM3',{level:100,amplitude:0.4,shape:['single','double'],peakMonth:6,peakDrift:[-1,1],ampChange:[-0.2,0.2],trend:0,cv:0.1}));T.ok(!v.svEligible.includes('DM3'),'DM3 whose ranges include a fixed single peak is not its new part')}
{const v=validate(withDemand('DM3',{level:100,amplitude:0.4,shape:'single',peakMonth:6,peakDrift:[0.3,1],ampChange:0,trend:0,cv:0.1}));T.ok(v.svEligible.includes('DM3'),'DM3 single peak that always drifts by 0.25+ is its new part')}
{const {newPartEverywhere}=require('../lib/validate'),C=require('../lib/catalogue'),{stream}=require('../lib/rng'),R=stream(77,'np-boxes');let bad=0;
 for(let i=0;i<300;i++){const box=()=>{const a=R.U(0.125,0.76),b=R.U(0.125,0.76);return [Math.min(a,b),Math.max(a,b)]},p={pStart:box(),pEnd:box()};
   let all=true;for(let x=0;x<=20;x++)for(let y=0;y<=20;y++){const a=p.pStart[0]+(p.pStart[1]-p.pStart[0])*x/20,b=p.pEnd[0]+(p.pEnd[1]-p.pEnd[0])*y/20;if(!C.DEMAND.DM4.newPart({pStart:a,pEnd:b}))all=false}
   if(all!==newPartEverywhere('DM4',p))bad++}
 T.ok(bad===0,'DM4 worst-case rule agrees with the catalogue rule on a 21x21 grid of products in 300 random range pairs ('+bad+' disagreements)')}
// ranges.json for authors matches the catalogue
{const r=cp.spawnSync(process.execPath,[path.join(H.ROOT,'tools','export-ranges.js'),'--check'],{encoding:'utf8'});T.ok(r.status===0,'template/ranges.json matches the approved catalogue ('+(r.stdout||'').trim()+')')}
T.done();
