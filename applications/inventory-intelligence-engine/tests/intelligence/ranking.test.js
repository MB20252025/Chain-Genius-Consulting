// Ranking, severity-mapping and overflow tests (Stage 1, owner-approved rule): tier = engine severity (Critical > High >
// Medium > Low; Not assessed apart), then act now / earliest act-by / undated, then monthly sales exposure, then id.
'use strict';
const L=require('./load'),I=L.intel,G=I.registry,T=L.reporter('ranking');
const mk=(sub,sev,when,stake,extra)=>{const f={id:I.idOf('TEST','material',sub),rule:{code:'TEST',version:'1'},subject:{type:'material',id:sub,name:sub,area:'test'},role:'standalone',
  severity:I.severityOf(sev),headline:'h',why:'w',action:{code:'MRP_ORDER_NOW',text:I.ACTIONS.MRP_ORDER_NOW.text},evidence:[{label:'l',value:1,trace:'t'}],
  impact:{measure:'suggested order (quantity; value at unit cost)',quantity:1,valueAtCost:(extra&&extra.po)||0,trace:'t'},basis:'calculated',
  confidence:{data:{level:(extra&&extra.conf)||'Low',why:''},conclusion:{level:(extra&&extra.conf)||'Low',why:''}},related:{causes:[],symptoms:[],context:[]},status:'open',history:[],
  when:when==='now'?{kind:'now',text:'now',trace:'t'}:when===null?{kind:'undated',text:'none',trace:'t'}:{kind:'date',date:when,text:when,trace:'t'},
  stake:stake===null?{value:null,measure:I.STAKE_MEASURE,why:'n/a',trace:'t'}:{value:stake,measure:I.STAKE_MEASURE,trace:'t'}};
  T.eq(I.validate(f),[],'synthetic finding '+sub+' is a valid finding');return f};
const ids=list=>list.map(f=>f.subject.id);
// severity mapping (the engine's x.sev is the only severity; fixed labels)
T.eq([3,2,1,0].map(I.severityOf),['Critical','High','Medium','Low'],'severity 3/2/1/0 map to Critical/High/Medium/Low');
T.eq([null,undefined,4,-1,'3',NaN,1.5].map(I.severityOf),Array(7).fill('Not assessed'),'null, missing or out-of-range severity is Not assessed, never a tier');
// R1 competing scenario: Critical later and smaller vs High now and larger -> Critical first
T.eq(ids(G.rank([mk('HIGH_BIG',2,'now',80000),mk('CRIT_LATE',3,'2027-01-20',5000)]).ranked),['CRIT_LATE','HIGH_BIG'],'R1 Critical (act-by later, £5k) stays above High (act now, £80k)');
T.eq(ids(G.rank([mk('H',2,'now',1e9),mk('C',3,null,null)]).ranked),['C','H'],'R1b Critical with no date and no exposure still above High with any exposure');
T.eq(ids(G.rank([mk('L',0,'now',9e9),mk('M',1,'2030-01-01',1)]).ranked),['M','L'],'R1c Medium above Low regardless of date and exposure');
// R2 two Critical, both overdue: higher exposure first whatever the overdue days
{const a=mk('A',3,'now',10000),b=mk('B',3,'now',20000);a.when.overdueDays=40;b.when.overdueDays=2;T.eq(ids(G.rank([a,b]).ranked),['B','A'],'R2 both act now: higher exposure first, overdue days ignored')}
// R3 act now before any date; earlier date first; dated before undated
T.eq(ids(G.rank([mk('D2',2,'2026-12-20',9e6),mk('U',2,null,9e7),mk('N',2,'now',1),mk('D1',2,'2026-12-10',1)]).ranked),['N','D1','D2','U'],'R3 act now, then earliest date, then undated');
// R4 exposure not available: after known exposure in the same group, never treated as 0 or highest
T.eq(ids(G.rank([mk('NULL',3,'now',null),mk('ZERO',3,'now',0),mk('BIG',3,'now',5)]).ranked),['BIG','ZERO','NULL'],'R4 unknown exposure sorts after known exposure (even £0)');
// R5 Not assessed: a separate group, never ranked
{const r=G.rank([mk('NA',null,'now',1e9),mk('LOW',0,null,null)]);T.eq(ids(r.ranked),['LOW'],'R5 Not assessed is not in the ranked list');T.eq(ids(r.notAssessed),['NA'],'R5 Not assessed is listed in its own group')}
// R6 ties by id; deterministic under any input order
{const list=[mk('C3',2,'now',100),mk('A1',2,'now',100),mk('B2',2,'now',100),mk('Z',3,'2026-12-31',1),mk('Y',1,null,null)];const want=['Z','A1','B2','C3','Y'];
 let same=true;for(let s=1;s<=25;s++){const sh=list.map((f,i)=>[((i+1)*s*7919)%101,f]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);if(JSON.stringify(ids(G.rank(sh).ranked))!==JSON.stringify(want))same=false}
 T.ok(same,'R6 equal keys sort by id, and 25 shuffled input orders give the same ranking')}
// R8 confidence alone never changes order; R9 PO value / stock value alone never change order
T.eq(ids(G.rank([mk('LOWC',2,'now',200,{conf:'Low'}),mk('HIGHC',2,'now',100,{conf:'High'})]).ranked),['LOWC','HIGHC'],'R8 higher confidence does not lift a finding');
T.eq(ids(G.rank([mk('BIGPO',2,'now',100,{po:1e9}),mk('SMALLPO',2,'now',200,{po:1})]).ranked),['SMALLPO','BIGPO'],'R9 a larger PO value does not lift a finding');
// R7 Northstar: actual top 3 and tier order of the whole list
const ns=L.runAll(L.NORTHSTAR);
T.eq(ns.ranked.slice(0,3).map(f=>f.subject.id),['RM022','RM079','RM067'],'R7 Northstar top 3 = RM022, RM079, RM067');
T.eq(ns.ranked.slice(0,3).map(f=>Math.round(f.stake.value)),[60997,48033,44623],'R7 Northstar top 3 monthly sales exposure £60,997 / £48,033 / £44,623');
T.ok(ns.ranked.every((f,i,a)=>i===0||G.compare(a[i-1],f)<=0),'Northstar list is in rank order');
T.ok(ns.ranked.every((f,i,a)=>i===0||I.TIERS.indexOf(a[i-1].severity)<=I.TIERS.indexOf(f.severity)),'Northstar: no lower tier ever above a higher tier');
{const hi=ns.ranked.filter(f=>f.severity==='High');T.eq(hi[0].subject.id,'RM038','Northstar: the largest act-now High (RM038, £82,995) still ranks below all 16 Critical');T.eq(ns.ranked.indexOf(hi[0]),16,'RM038 is 17th')}
// overflow: top(perTier) returns N per tier and how many more, so a long tier never hides another
{const t=G.top(ns,3);T.eq(t.tiers.map(x=>[x.tier,x.count,x.items.length,x.more]),[['Critical',16,3,13],['High',13,3,10],['Medium',17,3,14],['Low',11,3,8]],'overflow: 3 per tier with the remaining count for each tier');
 T.eq(t.tiers.reduce((q,x)=>q+x.items.length+x.more,0),ns.ranked.length,'overflow: shown + more = every ranked finding');
 T.eq(t.tiers[1].items.map(f=>f.subject.id),['RM038','RM018','RM008'],'overflow: High items are visible even though Critical overflows');}
{const t=G.top(ns,0);T.ok(t.tiers.every(x=>x.items.length===0&&x.more===x.count),'overflow: perTier 0 shows none and reports all as more')}
{const t=G.top(ns,1000);T.ok(t.tiers.every(x=>x.more===0&&x.items.length===x.count),'overflow: perTier larger than a tier shows all, more = 0')}
{const t=G.top(G.rank([mk('N1',null,'now',1),mk('N2',null,'now',1),mk('N3',null,null,null)]),2);T.eq([t.notAssessed.count,t.notAssessed.items.length,t.notAssessed.more],[3,2,1],'overflow: the Not assessed group has its own count and more')}
{const t=G.top(G.rank([]),5);T.ok(t.tiers.every(x=>x.count===0&&x.more===0)&&t.notAssessed.count===0,'overflow: no findings gives empty tiers, not an error')}
T.done();
