/* Intelligence Network Stage 1 — finder MAT-ORDER: materials the existing MRP says to order (ORDER NOW / Order soon).
 * Source: mrp() rows (js/calculations.js mrpCalc). Everything shown is the engine's own value; the act-by is the engine's
 * `by` text, parsed, never recalculated (owner decision: MRP option A+).
 * The only new logic (approved 5 Dec 2026): the receipt-timing flag. mrpCalc() counts every receipt inside the horizon as
 * available at once. When a scheduled receipt arrives after the stock would already have run out, the finding says so and its
 * conclusion confidence is lowered one step. No second date is produced and the flag never changes ranking.
 * Plain script; requires intelligence/findings.js.
 */
CGIntel.addFinder({
  code:'MAT-ORDER',version:'1',subjectType:'material',
  reads:[
    {path:'mrp',type:'arr'},
    {path:'mrp[].st',type:'str'},{path:'mrp[].by',type:'str',match:/^(overdue by [\d,.]+d|\d{4}-\d{2}-\d{2}|\u2013)$/,formats:'"overdue by N d", YYYY-MM-DD or "\u2013"'},{path:'mrp[].out',type:'str'},
    {path:'mrp[].rq',type:'num|null'},
    {path:'mrp[].qty',type:'num|null'},{path:'mrp[].val',type:'num|null'},{path:'mrp[].aff',type:'str'},
    {path:'mrp[].x',type:'obj'},{path:'mrp[].x.id',type:'str'},{path:'mrp[].x.name',type:'str|undef|null'},
    {path:'mrp[].x.sev',type:'fin|null'},{path:'mrp[].x.conf',type:'str|undef'},{path:'mrp[].x.confWhy',type:'str|undef'},
    {path:'mrp[].x.why',type:'str'},{path:'mrp[].x.av',type:'num'},{path:'mrp[].x.d',type:'num|null'},
    {path:'mrp[].x.exposed',type:'num|undef'},{path:'mrp[].x.sup',type:'str|undef|null|num'},
    {path:'result.sched',type:'obj'},{path:'result.sched{}',type:'arr'},{path:'result.sched{}[].d',type:'fin'},{path:'result.sched{}[].q',type:'num'},
    {path:'result.snap',type:'date'},
    {path:'result.sup',type:'arr'},{path:'result.sup[].id',type:'str|num'},{path:'result.sup[].cat',type:'str|undef|null'},
    {path:'settings.hor',type:'fin'},{path:'settings.sup',type:'fin'},{path:'dpm',type:'fin'}],

  // The receipts mrpCalc counts for a material: promised within the horizon (the same rule as js/calculations.js mrpCalc).
  // Shared by the timing flag and by the H2 cross-check, so the check covers exactly what the flag uses.
  receiptsCounted(ctx,id){const t0=+ctx.result.snap,H=Math.min(12,Math.max(1,ctx.settings.hor));return (ctx.result.sched[id]||[]).filter(r=>(r.d-t0)/864e5<=H*ctx.dpm)},

  find(ctx,I){
    const {mrp,result:res,settings:S}=ctx,t0=+res.snap,fin=I.isFin,self=I.finders.find(f=>f.code==='MAT-ORDER');
    // Stage 1 hardening H2: the late-delivery warning repeats mrpCalc's horizon rule. If the two ever disagree for any material,
    // stop with a contract error instead of producing warnings from a different set of receipts than MRP used.
    if(S.sup!==1)mrp.forEach(r=>{if(!fin(r.rq))return;const sum=self.receiptsCounted(ctx,r.x.id).reduce((q,x)=>q+x.q,0);
      if(Math.abs(sum-r.rq)>1e-9*Math.max(1,Math.abs(r.rq)))throw new I.ContractError('MAT-ORDER','mrp[].rq','receipts counted by the late-delivery warning ('+sum+') differ from MRP\'s rq ('+r.rq+') for '+r.x.id+': the horizon rule has changed')});
    // the engine's `by`: "overdue by N d" -> act now; "YYYY-MM-DD" -> that date; anything else -> undated
    const whenOf=r=>{const m=/^overdue by ([\d,.]+)d$/.exec(r.by),tr='mrp[x.id='+r.x.id+'].by';
      if(m)return {kind:'now',overdueDays:+m[1].replace(/,/g,''),text:'act now: '+r.by,trace:tr};
      if(/^\d{4}-\d{2}-\d{2}$/.test(r.by))return {kind:'date',date:r.by,text:'act by '+r.by,trace:tr};
      return {kind:'undated',text:'no act-by date from the engine ('+r.by+')',trace:tr}};
    // receipt-timing flag: true / false, or null with a reason when it cannot be judged
    const timing=x=>{
      if(S.sup===1)return {flag:null,why:'not judged: the setting uses On_Order_Qty, which has no delivery dates'};
      if(!fin(x.d)||!(x.d>0)||!fin(x.av))return {flag:null,why:'not judged: daily usage or available stock unavailable'};
      const rc=self.receiptsCounted(ctx,x.id).slice().sort((a,b)=>a.d-b.d);   // the same receipts mrpCalc counts (checked by H2 above)
      let cum=x.av;for(const r of rc){const day=(r.d-t0)/864e5;if(day>0&&x.d*day>cum)return {flag:true,why:'a receipt due '+new Date(r.d).toISOString().slice(0,10)+' arrives after the stock is projected to run out'};cum+=r.q}
      return {flag:false,why:rc.length?'every scheduled receipt arrives before projected run-out':'no scheduled receipts in the horizon'}};
    const out=[];
    mrp.forEach(r=>{
      if(r.st!=='ORDER NOW'&&r.st!=='Order soon')return;
      const x=r.x,id=x.id,sev=I.severityOf(x.sev),when=whenOf(r),tm=timing(x),data=I.dataConfidence(x.conf,x.confWhy),supp=(res.sup||[]).find(s=>s.id===x.sup);
      const stake=fin(x.exposed)?{value:x.exposed,measure:I.STAKE_MEASURE,unit:'GBP per month',note:'monthly sales of the products that use this material; exposure, not a loss',trace:'result.rm[id='+id+'].exposed'}
        :{value:null,measure:I.STAKE_MEASURE,unit:'GBP per month',why:'not calculated by the engine (for example a parent product\'s bill of materials is incomplete)',trace:'result.rm[id='+id+'].exposed'};
      out.push({
        id:I.idOf('MAT-ORDER','material',id),rule:{code:'MAT-ORDER',version:'1'},
        subject:{type:'material',id,name:x.name==null?id:String(x.name),area:'Materials / MRP'},
        role:'standalone',severity:sev,
        headline:(r.st==='ORDER NOW'?'Order now: ':'Order soon: ')+id+(x.name?' ('+x.name+')':'')+' — '+when.text,
        why:(x.why||'MRP net requirement is positive')+(r.aff?'. Used by '+r.aff:'')+(tm.flag===true?'. Act-by may be earlier: '+tm.why:''),
        action:{code:r.st==='ORDER NOW'?'MRP_ORDER_NOW':'MRP_ORDER_SOON',text:I.ACTIONS[r.st==='ORDER NOW'?'MRP_ORDER_NOW':'MRP_ORDER_SOON'].text},
        evidence:[
          {label:'MRP status',value:r.st,trace:'mrp[x.id='+id+'].st'},
          {label:'Order by',value:r.by,trace:'mrp[x.id='+id+'].by'},
          {label:'Projected stock-out',value:r.out,trace:'mrp[x.id='+id+'].out'},
          {label:'Available stock',value:x.av,trace:'result.rm[id='+id+'].av'},
          {label:'Severity reasons',value:x.why,trace:'result.rm[id='+id+'].why'}],
        impact:{measure:'suggested order (quantity; value at unit cost)',quantity:fin(r.qty)?r.qty:null,valueAtCost:fin(r.val)?r.val:null,trace:'mrp[x.id='+id+'].qty / .val',note:'purchase value, not sales exposure; never added to the stake'},
        basis:'calculated',
        confidence:{data,conclusion:data.level===I.NOT_ASSESSED?{level:I.NOT_ASSESSED,why:'data confidence not assessed'}:I.conclusionConfidence(data,tm.flag)},
        related:{causes:[],symptoms:[],context:supp?[{type:'supplier',id:String(supp.id),cat:supp.cat==null?null:String(supp.cat),trace:'result.sup[id='+supp.id+']'}]:[]},
        status:'open',history:[],when,stake,
        timing:{receiptAfterRunOut:tm.flag,why:tm.why,basis:'engine date kept (MRP option A+); flag only'}})});
    return out}
});
