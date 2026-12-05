/* Intelligence Network Stage 1 — finder PROD-STOCK: finished products the engine rates High or Critical (x.sev 2 or 3).
 * Source: result.fg (js/calculations.js). Severity, reasons and confidence are the engine's own.
 * Act-by: the engine gives products a severity, not an order-by date. A product is "act now" when the engine's own facts say
 * so (no available stock, or the engine flag fLTp: position cover below lead time); otherwise it is undated. No date is invented.
 * Stake: the product's monthly sales value m x price, the same exposure definition the management summary uses
 * (js/app.js summaryModel, critical items). Plain script; requires intelligence/findings.js.
 */
CGIntel.addFinder({
  code:'PROD-STOCK',version:'1',subjectType:'product',
  reads:[
    {path:'result.fg',type:'arr'},
    {path:'result.fg[].id',type:'str'},{path:'result.fg[].name',type:'str|undef|null'},{path:'result.fg[].sev',type:'fin|null'},
    {path:'result.fg[].av',type:'num'},{path:'result.fg[].fLTp',type:'bool|null'},{path:'result.fg[].m',type:'num|null'},
    {path:'result.fg[].price',type:'num|undef|null'},{path:'result.fg[].conf',type:'str|undef'},{path:'result.fg[].confWhy',type:'str|undef'},
    {path:'result.fg[].why',type:'str'}],

  find(ctx,I){
    const fin=I.isFin,out=[];
    ctx.result.fg.forEach(x=>{
      if(x.sev!==2&&x.sev!==3)return;
      const id=x.id,noStock=fin(x.av)&&x.av<=0,when=noStock?{kind:'now',text:'act now: no available stock',trace:'result.fg[id='+id+'].av'}
        :x.fLTp===true?{kind:'now',text:'act now: position cover is below lead time',trace:'result.fg[id='+id+'].fLTp'}
        :{kind:'undated',text:'no act-by date: the engine rates products by severity, not by an order-by date',trace:'result.fg[id='+id+'].sev'};
      const expo=fin(x.m)&&fin(x.price)?x.m*x.price:null,data=I.dataConfidence(x.conf,x.confWhy),code=when.kind==='now'?'EXPEDITE_OR_ORDER':'REVIEW_STOCK_POSITION';
      out.push({
        id:I.idOf('PROD-STOCK','product',id),rule:{code:'PROD-STOCK',version:'1'},
        subject:{type:'product',id,name:x.name==null?id:String(x.name),area:'Stock health'},
        role:'standalone',severity:I.severityOf(x.sev),
        headline:I.severityOf(x.sev)+' stock risk: '+id+(x.name?' ('+x.name+')':'')+' — '+when.text,
        why:x.why||'severity '+x.sev+' from the engine',
        action:{code,text:I.ACTIONS[code].text},
        evidence:[{label:'Severity',value:x.sev,trace:'result.fg[id='+id+'].sev'},{label:'Severity reasons',value:x.why,trace:'result.fg[id='+id+'].why'},
          {label:'Available stock',value:x.av,trace:'result.fg[id='+id+'].av'}],
        impact:null,basis:'calculated',
        confidence:{data,conclusion:data.level===I.NOT_ASSESSED?{level:I.NOT_ASSESSED,why:'data confidence not assessed'}:I.conclusionConfidence(data,null)},
        related:{causes:[],symptoms:[],context:[]},status:'open',history:[],when,
        stake:expo===null?{value:null,measure:I.STAKE_MEASURE,unit:'GBP per month',why:'monthly demand or price unavailable',trace:'result.fg[id='+id+'].m x price'}
          :{value:expo,measure:I.STAKE_MEASURE,unit:'GBP per month',note:'monthly sales value of this product; exposure, not a loss',trace:'result.fg[id='+id+'].m x price (as js/app.js summaryModel)'}})});
    return out}
});
