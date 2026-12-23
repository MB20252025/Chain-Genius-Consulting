// DIAGNOSTIC ONLY (23 Dec 2026), not a test and not counted: repeats test-paging-chrome.js's phone steps and prints the layout
// (positions of the pager buttons and of #scie-advhead, the element that intercepted the tap in CI), and which element is on top
// at the button's centre. Run by .github/workflows/scie-one-test.yml.
const {chromium}=require('playwright'),path=require('path'),os=require('os'),fs=require('fs'),{spawnSync}=require('child_process');
const ROOT=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pg-')),BIG=path.join(tmp,'items-1500.xlsx');
(async()=>{spawnSync('node',[path.join(__dirname,'gen-large-workbook.js'),BIG,'--items=1500']);
 const b=await chromium.launch();
 for(const vp of [{width:360,height:740,s:3}]){const ctx=await b.newContext({viewport:{width:vp.width,height:vp.height},deviceScaleFactor:vp.s,isMobile:true,hasTouch:true}),p=await ctx.newPage();
  await p.goto('file://'+ROOT+'/index.html');await p.setInputFiles('#f',BIG);await p.waitForFunction(()=>document.querySelector('#st').textContent==='Analysed.',null,{timeout:120000});
  const info=async label=>console.log(label,JSON.stringify(await p.evaluate(()=>{const box=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),cs=getComputedStyle(e);return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),pos:cs.position,z:cs.zIndex,disp:cs.display}};
   const top=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t?(t.id||t.tagName)+'.'+(t.className||'')+' in '+(t.closest('[id]')||{}).id:null};
   const scrollable=e=>{for(let x=e.parentElement;x;x=x.parentElement){const o=getComputedStyle(x).overflowX;if(o==='auto'||o==='scroll'||o==='hidden')return true}return false};
   const forcing=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.right>361&&r.width>0&&!scrollable(e)&&getComputedStyle(e).display!=='none'}).map(e=>({el:(e.id||e.tagName)+'.'+String(e.className).slice(0,40),parent:(e.parentElement.id||e.parentElement.tagName)+'.'+String(e.parentElement.className).slice(0,30),x:Math.round(e.getBoundingClientRect().x),right:Math.round(e.getBoundingClientRect().right),w:Math.round(e.getBoundingClientRect().width),pos:getComputedStyle(e).position,ws:getComputedStyle(e).whiteSpace,minw:getComputedStyle(e).minWidth,kids:e.children.length,text:(e.children.length?'':e.textContent.slice(0,60))})).slice(0,12);
   const wide=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.right>innerWidth+1&&r.width>0&&getComputedStyle(e).position!=='fixed'}).slice(0,6).map(e=>(e.id||e.tagName)+'.'+String(e.className).slice(0,30)+'@'+Math.round(e.getBoundingClientRect().right));
   return {forcing,scrollW:document.documentElement.scrollWidth,innerW:innerWidth,vvScale:visualViewport&&Math.round(visualViewport.scale*1000)/1000,vvW:visualViewport&&Math.round(visualViewport.width),navScrollW:(document.querySelector('#nav')||{}).scrollWidth,wide,bodyClass:document.body.className,scrollY:Math.round(scrollY),advhead:box('#scie-advhead'),app:box('#app')||null,nav:box('#nav'),navMaterials:box('#nav [data-t="Materials"]'),onTopOfMaterials:top('#nav [data-t="Materials"]'),more:box('#v [data-more]:not([data-all])'),all:box('#v [data-more][data-all]'),onTopOfAll:top('#v [data-more][data-all]'),fonts:[...document.fonts].filter(f=>f.status==='loaded').length};})));
  await info('['+vp.width+'] after analysis:');
  try{await p.locator('#nav [data-t="Materials"]').tap({timeout:5000});console.log('['+vp.width+'] Materials tap: ok')}catch(e){console.log('['+vp.width+'] Materials tap FAILED:',String(e.message).split('\n')[0])}
  await info('['+vp.width+'] after Materials:');
  const all=p.locator('#v [data-more][data-all]');await all.scrollIntoViewIfNeeded().catch(()=>{});await info('['+vp.width+'] after scrolling Show all into view:');
  try{await all.tap({timeout:5000});console.log('['+vp.width+'] Show all tap: ok')}catch(e){console.log('['+vp.width+'] Show all tap FAILED:',String(e.message).split('\n')[0])}
  await ctx.close()}
 await b.close()})();
