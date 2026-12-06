// Track S catalogue (GS1, approved 5 Dec 2026): the Wave 1 families this generator implements, their approved parameter
// ranges, their New / Variant status after the repository audit (catalogue section 14), and the test that decides whether a
// particular use of a "narrowed" family is its genuinely new part. The validator (validate.js) enforces all of this.
// Ranges marked IMPL are implementation choices where the catalogue left a value open (for example the noise level of DM3);
// they are listed in README.md and reported to the owner.
'use strict';
const VERSION='scie-synth-0.1.0';

// demand processes (one per product group)
const DEMAND={
  DM1:{name:'Regular, realistic noise',status:'Narrowed',params:{level:[20,2000],cv:[0.10,0.80],noise:['normal','lognormal','negbin']},
       newPart:p=>p.noise==='negbin'&&lo(p.cv)>=0.30,newPartText:'negative-binomial noise with CV 0.3-0.8'},
  DM2:{name:'Trend that changes',status:'New',params:{level:[20,2000],slope1:[0.01,0.05],dir1:['up','down'],kind:['reversal','damped','piecewise'],slope2:[0.01,0.05],changeAt:[12,30],phi:[0.80,0.95],cv:[0.05,0.25]},
       impl:['cv 0.05-0.25 (noise level not set by the catalogue)','phi 0.80-0.95 (damping factor per month)']},
  DM3:{name:'Complex seasonality',status:'Narrowed',params:{level:[20,2000],amplitude:[0.10,0.60],shape:['single','double','halfyear'],peakMonth:[1,12],peakDrift:[-1,1],ampChange:[-0.20,0.20],trend:[-0.01,0.015],cv:[0.05,0.15]},
       rule:p=>hi(p.cv)<=0.75*lo(p.amplitude)?null:'DM3: cv must be at most 0.75 x amplitude, so the seasonal pattern is identifiable',
       newPart:p=>p.shape!=='single'||Math.abs(lo(p.peakDrift))>=0.25||Math.abs(lo(p.ampChange))>=0.05,newPartText:'double peak, 6-month cycle, drifting peak or changing amplitude',
       impl:['cv 0.05-0.15 and cv <= 0.75 x amplitude (identifiability)']},
  DM4:{name:'Drifting intermittent',status:'Narrowed',params:{pStart:[0.125,0.76],pEnd:[0.125,0.76],sizeMean:[5,200],sizeCv:[0.32,1.22]},
       newPart:p=>Math.abs(1/lo(p.pStart)-1/lo(p.pEnd))>=0.3*Math.min(1/lo(p.pStart),1/lo(p.pEnd)),newPartText:'average gap between demands changing by at least 30% over the history',
       impl:['demand probability 0.125-0.76 per month = average gap 1.32-8 months; size CV 0.32-1.22 = squared variability 0.1-1.5','the future continues at pEnd']}};
// overlays on a product group
const OVERLAY={
  DM10:{name:'Hidden lost sales',status:'New',params:{fgRopFactor:[0.20,0.60]},impl:['the business keeps finished-goods reorder points at 20-60% of need, so stock-outs hide demand']},
  DM11:{name:'Products that move together',status:'New',params:{rho:[0,0.8],driverCv:[0.20,0.40]},impl:['common lognormal driver with CV 0.2-0.4; groups of 3-20 products']}};
// supplier behaviour (one per supplier group)
const SUPPLIER={
  SP1:{name:'Reliable',status:'Variant',params:{statedDays:[5,60],spread:[0.02,0.05]}},
  SP2:{name:'Systematically late',status:'New',params:{statedDays:[5,60],bias:[0.10,0.60],spread:[0.03,0.10]}},
  SP3:{name:'Heavy-tailed',status:'New',params:{statedDays:[5,60],qLate:[0.05,0.15],lateMult:[2,4],spread:[0.03,0.08]}},
  SP4:{name:'Drifting',status:'New',params:{statedDays:[5,60],driftMonths:[6,12],change:[-0.80,0.80],spread:[0.03,0.08]},
       rule:p=>Math.abs(lo(p.change))>=0.2&&Math.abs(hi(p.change))>=0.2&&Math.sign(lo(p.change))===Math.sign(hi(p.change))?null:'SP4: change must lie within 0.2-0.8 or -0.8 to -0.2 (both ends of a range on the same side)'},
  SP5:{name:'Thin history',status:'Variant',params:{statedDays:[5,60],historyDeliveries:[0,4],spread:[0.03,0.08]}},
  SP6:{name:'Partial and split deliveries',status:'Variant',params:{statedDays:[5,60],fill:[0.60,0.95],splits:[2,3],spread:[0.03,0.08]}},
  SP8:{name:'Overdue open POs',status:'Variant',params:{statedDays:[5,60],promiseShort:[0.10,0.40],spread:[0.03,0.08]}}};
// materials, inventory and production options (scenario level)
const OPTIONS={
  PM1:{name:'Shared materials',status:'Variant',params:{maxFanOut:[2,20]}},
  PM3:{name:'Scrap gap',status:'New',params:{stated:[0,0.10],true:[0,0.20]}},
  PM4:{name:'Open production orders',status:'New',params:{releaseAheadDays:[7,60]}},
  PM5:{name:'Batched production',status:'New',params:{batchMonths:[1,3]}},
  PM8:{name:'Material-blocked production',status:'Variant',params:{shortShare:[0,0.5]}},
  IN1:{name:'Staggered receipts after run-out',status:'New',params:{share:[0,0.5],splits:[2,3]}},
  IN4:{name:'Minimum order and pack size',status:'Variant',params:{moqMonths:[1,12],pack:[6,1000]}}};
const lo=v=>Array.isArray(v)?v[0]:v,hi=v=>Array.isArray(v)?v[1]:v;
// Wave 2 and later families are recognised but not built yet (the validator refuses them with this message)
const NOT_BUILT=['DM5','DM6','DM7','DM8','DM9','DM12','DM13','SP7','SP9','IN2','IN3','IN5','IN6','PM2','PM6','PM7','PM9','PM10','PM11','DQ1','DQ2','DQ3','DQ4','DQ5','DQ6'];
module.exports={VERSION,DEMAND,OVERLAY,SUPPLIER,OPTIONS,NOT_BUILT,lo,hi};
