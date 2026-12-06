// Unit tests of the fidelity family decision (fidelity-lib.js decide): insufficient evidence can never become a pass, and the
// 95% rule is applied exactly as approved. Built from hand-made families; no simulation.
'use strict';
const H=require('./h'),T=H.reporter('synthetic-fidelity-states'),{decide}=require('./fidelity-lib');
const fam=(states,groups,dataInsuff)=>decide({items:states.map((s,i)=>({id:'i'+i,state:s,f:s==='INSUFF_DESIGN'?0:0.001})),groups:groups||[],dataInsuff:!!dataInsuff});
const rep=(s,n)=>Array(n).fill(s);
// the 95% rule
T.eq(fam(rep('PASS',40)).state,'PASS','40 of 40 pass: PASS');
T.eq(fam([...rep('PASS',38),...rep('FAIL',2)]).state,'PASS','38 of 40 pass (95%): PASS');
T.eq(fam([...rep('PASS',37),...rep('FAIL',3)]).state,'FAIL','37 of 40 pass (92.5%): FAIL');
T.eq(fam([...rep('PASS',19),'FAIL']).state,'PASS','19 of 20 pass: PASS');
T.eq(fam([...rep('PASS',18),...rep('FAIL',2)]).state,'FAIL','18 of 20 pass: FAIL');
// insufficient evidence never adds to the pass count
{const f=fam([...rep('PASS',36),...rep('INSUFF_DATA',4)],null,true);T.eq([f.pass,f.state],[36,'PASS'],'4 of 40 without data (10%): passes counted 36, not 40; family PASS within the 10% allowance')}
{const f=fam([...rep('PASS',35),...rep('INSUFF_DATA',5)],null,true);T.eq([f.pass,f.state],[35,'INSUFFICIENT'],'5 of 40 without data (12.5%): INSUFFICIENT, never PASS')}
T.eq(fam(rep('INSUFF_DATA',20),null,true).state,'INSUFFICIENT','every item without data: INSUFFICIENT');
T.eq(fam([]).state,'INSUFFICIENT','a family with no items and no groups: INSUFFICIENT, not a vacuous PASS');
T.eq(fam(rep('INSUFF_DESIGN',20)).state,'INSUFFICIENT','every item judged together but no group test: INSUFFICIENT');
// groups
T.eq(fam(rep('INSUFF_DESIGN',20),[{state:'PASS',alpha:1e-4}]).state,'PASS','all items judged together, group passes and can tell the behaviour apart: PASS');
T.eq(fam(rep('INSUFF_DESIGN',20),[{state:'PASS',alpha:1e-4,unverified:20}]).state,'INSUFFICIENT','group consistent but unable to tell the behaviour from its absence: INSUFFICIENT');
T.eq(fam([...rep('PASS',37),...rep('INSUFF_DESIGN',3)],[{state:'PASS',alpha:1e-4,unverified:3}]).state,'PASS','3 of 40 unverified (7.5%): PASS within the allowance');
T.eq(fam([...rep('PASS',35),...rep('INSUFF_DESIGN',5)],[{state:'PASS',alpha:1e-4,unverified:5}]).state,'INSUFFICIENT','5 of 40 unverified (12.5%): INSUFFICIENT');
T.eq(fam([...rep('PASS',36),...rep('INSUFF_DATA',2),...rep('INSUFF_DESIGN',3)],[{state:'PASS',alpha:1e-4,unverified:3}],true).state,'INSUFFICIENT','no data and unverified add up: 5 of 41 (12.2%): INSUFFICIENT');
T.eq(fam(rep('PASS',40),[{state:'FAIL',alpha:1e-4}]).state,'FAIL','a failing group fails the family even if every item passes');
T.eq(fam(rep('PASS',40),[{state:'INSUFFICIENT',alpha:1e-4}]).state,'INSUFFICIENT','an insufficient group makes the family INSUFFICIENT');
T.eq(fam([...rep('PASS',36),...rep('FAIL',4)],[{state:'INSUFFICIENT'}]).state,'FAIL','a failure is reported as FAIL even when evidence is also insufficient');
// the calculated bound
{const f=fam(rep('PASS',40));T.ok(f.bound>0&&f.bound<1e-5,'bound for 40 independent items at f = 0.001 is the exact chance of 3 or more failures ('+f.bound.toExponential(2)+')')}
{const f=fam(rep('PASS',20),null,true);T.ok(Math.abs(f.bound-0.02)<1e-12,'where items can lack data the bound is the union sum (20 x 0.001 = 0.02)')}
T.done();
