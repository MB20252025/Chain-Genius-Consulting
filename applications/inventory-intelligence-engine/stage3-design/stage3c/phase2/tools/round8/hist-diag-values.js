// DIAGNOSTIC ONLY (not a test): which calculated fields differ between two engine trees, using the same loader as test-fglt-note.
const fs=require('fs'),path=require('path');global.XLSX=require('xlsx');global.document={querySelector:()=>({textContent:'',innerHTML:''}),addEventListener(){},querySelectorAll:()=>[]};
const load=root=>{const src=['calculations','forecasting','app','excel-import'].map(n=>fs.readFileSync(root+'/js/'+n+'.js','utf8')).join('\n'),A={};new Function('XLSX','document','out',src+';out.go=(wb,pol)=>{WB=wb;CFG.pol=pol;R=analyse();CFG.pol=pol?0:1;try{R.alt=analyse()}finally{CFG.pol=pol}const s0=CFG.sup;CFG.sup=s0===1?0:1;try{R.altS=analyse()}finally{CFG.sup=s0}link();return R}')(XLSX,document,A);return A};
const [oldRoot,newRoot,...files]=process.argv.slice(2),O=load(oldRoot),N=load(newRoot);
const norm=v=>JSON.parse(JSON.stringify(v,(k,x)=>typeof x==='number'&&!isFinite(x)?String(x):x));
for(const f of files){const wb=XLSX.readFile(f,{cellDates:true});const a=norm(O.go(wb,0)),b=norm(N.go(wb,0));const cnt={};
 for(const part of ['fg','rm']){const am=Object.fromEntries((a[part]||[]).map(x=>[x.id,x])),bm=Object.fromEntries((b[part]||[]).map(x=>[x.id,x]));
  for(const id of new Set([...Object.keys(am),...Object.keys(bm)])){const x=am[id]||{},y=bm[id]||{};
   for(const k of new Set([...Object.keys(x),...Object.keys(y)])){const key=part+'.'+k;if(!(k in x))cnt[key+' (NEW field)']=(cnt[key+' (NEW field)']||0)+1;else if(!(k in y))cnt[key+' (REMOVED)']=(cnt[key+' (REMOVED)']||0)+1;else if(JSON.stringify(x[k])!==JSON.stringify(y[k]))cnt[key]=(cnt[key]||0)+1}}}
 for(const k of new Set([...Object.keys(a.tot||{}),...Object.keys(b.tot||{})]))if(JSON.stringify((a.tot||{})[k])!==JSON.stringify((b.tot||{})[k]))cnt['tot.'+k+' '+JSON.stringify((a.tot||{})[k])+' -> '+JSON.stringify((b.tot||{})[k])]=1;
 console.log('== '+path.basename(f)+' (fg '+(a.fg||[]).length+'/'+(b.fg||[]).length+', rm '+(a.rm||[]).length+'/'+(b.rm||[]).length+')');for(const [k,v] of Object.entries(cnt))console.log('  '+k+': '+v)}
