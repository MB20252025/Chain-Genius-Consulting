// Customer Resources, Stage 1 (owner approval 12 Dec 2026): the data template with instructions and the requirements guide.
// Targeted checks only:
//   R1 one source of truth: the resources file names exactly the sheets and columns of the matching screen's field list;
//   R2 the template: Read me first, Examples, then the eight data sheets with SCIE's exact headings and no rows (examples never on
//      a data sheet);
//   R3 data integrity: a completed template (Northstar data) gives exactly the same analysis as the Northstar workbook itself;
//      a retailer filling only Products, Demand History and Inventory gets an analysis, not an error;
//   R4 the guide's statements about missing data match what the engine does (so the guide cannot drift from the engine);
//   R5 the guide escapes its text; the page loads the resources after the field list;
//   R6 Excel output keeps text that looks like a formula as text (no formula cells), so a customer cell such as "=HYPERLINK(...)"
//      cannot run when the export is opened.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-customer-resources.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..'), FIX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const ok = (c, m) => { let v = false, why = '';
  try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message ? e.message : String(e)) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};globalThis.__mrp=()=>mrp();globalThis.__R=()=>R;', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
vm.runInContext(read('js/import/customer-matching.js'), ctx, { filename: 'customer-matching.js' });
vm.runInContext(read('js/resources/customer-resources.js'), ctx, { filename: 'customer-resources.js' });
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S, SPEC = ctx.CGMap.SPEC, CR = ctx.CGResources;
const NS = path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const load = () => X.read(fs.readFileSync(NS), { cellDates: true });
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
const rows = (wb, n) => X.utils.sheet_to_json(wb.Sheets[n], { defval: null, raw: true });
const heads = ws => (X.utils.sheet_to_json(ws, { header: 1, defval: null })[0] || []);
const put = (wb, n, rs, h) => { wb.Sheets[n] = rs.length ? X.utils.json_to_sheet(rs, { cellDates: true, header: h }) : X.utils.aoa_to_sheet([h]); };
const run = wb => { const e = E.runEngine({ workbook: rt(wb) }); ctx.__setR(e.result); const mr = ctx.__mrp(); return { e, mr, F: SH.findingsModel(), R: ctx.__R() }; };
const sig = r => JSON.stringify({ mrp: r.mr.map(x => [x.x.id, x.st, x.qty, x.val, x.by, x.act]), fg: r.e.result.fg.map(x => [x.id, x.sev, x.cat, x.oh]), t: r.F.totals, f: r.F.rows.map(x => x.id + ':' + x.title) });
const ids = r => r.F.rows.map(x => x.id);

// R1
ok(() => CR.check(SPEC).length === 0, 'R1: every sheet, column, example and guide reference matches the field list' + (CR.check(SPEC).length ? ' — ' + CR.check(SPEC).slice(0, 3).join(' | ') : ''));
ok(() => CR.check(SPEC.map(s => s.sheet === 'Inventory' ? Object.assign({}, s, { cols: s.cols.filter(c => c.name !== 'Safety_Stock_Qty') }) : s)).length > 0, 'R1: a column removed from the field list is caught (the check is not empty by accident)');

// R2
const T = CR.buildTemplate(X, SPEC), TR = rt(T);
ok(() => JSON.stringify(TR.SheetNames) === JSON.stringify(['Read me first', 'Examples', ...SPEC.map(s => s.sheet)]), 'R2: sheets are Read me first, Examples, then the eight data sheets in the field-list order');
ok(() => SPEC.every(s => JSON.stringify(heads(TR.Sheets[s.sheet])) === JSON.stringify(s.cols.map(c => c.name)) && rows(TR, s.sheet).length === 0), 'R2: each data sheet has exactly SCIE\'s column headings and no rows');
ok(() => { const t = JSON.stringify(X.utils.sheet_to_json(TR.Sheets.Examples, { header: 1 })); return /EX-1001/.test(t) && /EX-PO-501/.test(t) && /fictional/i.test(t); }, 'R2: the Examples sheet holds the fictional example rows and says they are fictional');
ok(() => { const t = JSON.stringify(X.utils.sheet_to_json(TR.Sheets['Read me first'], { header: 1 })); return SPEC.every(s => t.includes(s.sheet)) && /never as zero/.test(t) && CR.ANALYSES.every(a => t.includes(a.name)); }, 'R2: Read me first lists every sheet, the blank-is-not-zero rule and every analysis');

// R3
const base = run(load());
const filled = (() => { const t = rt(CR.buildTemplate(X, SPEC)), n = load(); SPEC.forEach(s => put(t, s.sheet, rows(n, s.sheet), s.cols.map(c => c.name).filter(c => heads(n.Sheets[s.sheet]).includes(c)))); return t; })();
ok(() => sig(run(filled)) === sig(base), 'R3: a completed template gives exactly the same analysis as the Northstar workbook');
const retail = (() => { const t = rt(CR.buildTemplate(X, SPEC)), n = load(), fg = new Set(rows(n, 'Products').map(r => r.SKU)), keep = ['Products', 'Demand History'];
  keep.forEach(sh => put(t, sh, rows(n, sh), heads(n.Sheets[sh]))); put(t, 'Inventory', rows(n, 'Inventory').filter(r => fg.has(r.Item_ID)), heads(n.Sheets.Inventory)); return t; })();
ok(() => { const r = run(retail); return ids(r).includes('FG-CRITICAL') && ids(r).includes('DATA-NOTSUPPLIED') && r.mr.length === 0; }, 'R3: a retailer filling only Products, Demand History and Inventory gets an analysis (product risks; no materials advice)');

// R4: statements in the guide, checked against the engine
const without = (mod) => { const w = load(); mod(w); return run(w); };
const drop = (w, n, cols) => { const h = heads(w.Sheets[n]).filter(c => !cols.includes(c)); put(w, n, rows(w, n).map(r => { const o = {}; h.forEach(k => { o[k] = r[k]; }); return o; }), h); };
const empty = (w, n) => put(w, n, [], heads(w.Sheets[n]));
const A = n => CR.ANALYSES.find(a => a.name === n).without;
ok(() => { const r = without(w => drop(w, 'Inventory', ['Safety_Stock_Qty'])); return /no ordering advice/.test(A('Ordering advice for materials (what to order and when)')) && ids(r).includes('DATA-NOORDERING') && !r.mr.some(x => /order/i.test(String(x.act || ''))); }, 'R4: without safety stock there is no ordering advice (guide and engine agree)');
ok(() => { const r = without(w => { drop(w, 'Products', ['Standard_Cost_GBP']); drop(w, 'Materials', ['Standard_Cost_GBP']); drop(w, 'Inventory', ['Unit_Cost_GBP']); drop(w, 'Purchase Orders', ['Unit_Cost_GBP']); });
  const ex = r.F.rows.find(x => x.id === 'EXCESS'); return /number of items, not in pounds/.test(A('Excess and slow-moving stock')) && ex && ex.stakeGBP === null && /Value not available/.test(A('Stock position and value')) && !isFinite(r.R.exV); }, 'R4: without unit costs excess is reported as a number of items, with no money total (guide and engine agree; financial safeguards 12 Dec 2026)');
ok(() => { const r = without(w => empty(w, 'BOM')); return /withholds or qualifies material figures/.test(A('Excess and slow-moving stock')) && ids(r).includes('DATA-BOM') && !ids(r).some(i => /^SUPPLY-/.test(i)); }, 'R4: without a bill of materials, material figures are withheld (guide and engine agree; financial safeguards 12 Dec 2026)');
ok(() => { const r = without(w => empty(w, 'Purchase Orders')); return /Not assessed/.test(A('Supplier reliability')) && !ids(r).includes('SUP-RELIABILITY') && (r.R.sup || []).every(s => !(typeof s.score === 'number' && isFinite(s.score))); }, 'R4: without purchase orders suppliers are not assessed (guide and engine agree)');
ok(() => { const r = without(w => { const po = rows(w, 'Purchase Orders'), fg = rows(w, 'Products').map(x => x.SKU), f = new Set(fg); empty(w, 'Materials'); empty(w, 'BOM'); empty(w, 'Production Orders'); put(w, 'Inventory', rows(w, 'Inventory').filter(x => f.has(x.Item_ID)), heads(w.Sheets.Inventory)); put(w, 'Purchase Orders', po.map((x, i) => Object.assign({}, x, { Material_ID: fg[i % fg.length] })), Object.keys(po[0])); });
  return /for products work/.test(A('Supplier reliability')) && ids(r).includes('SUP-RELIABILITY'); }, 'R4: purchase orders for products give supplier reliability for a retailer (guide and engine agree)');
ok(() => { const r = without(w => drop(w, 'Inventory', ['Reorder_Point_Qty'])); return /Ordering advice is not affected/.test(A('Reorder point comparison')) && !ids(r).includes('POLICY-ROP') && r.mr.filter(x => /order/i.test(String(x.act || ''))).length === base.mr.filter(x => /order/i.test(String(x.act || ''))).length; }, 'R4: without reorder points the comparison is skipped and ordering advice is unchanged (guide and engine agree)');
ok(() => { const r = without(w => empty(w, 'Demand History')); return /cannot be judged/.test(A('Excess and slow-moving stock')) && !isFinite(r.R.exV); }, 'R4: without sales history excess cannot be judged (guide and engine agree)');

// R5
ok(() => { const h = CR.guideHTML(SPEC); return CR.ANALYSES.every(a => h.includes(a.name.replace(/&/g, '&amp;').replace(/\(/g, '('))) && !/<script/i.test(h) && /never guessed or filled with zero/.test(h); }, 'R5: the guide lists every analysis and the no-guessing rule');
// R5 behavioural since 20 Dec 2026 (were source-text checks): hostile text in the field list comes out of the guide escaped;
// and the resources work whichever order the two scripts are loaded in, so the page's loading order cannot break them
ok(() => { const bad = '<img src=x onerror="alert(1)"> & \'q\'', S2 = JSON.parse(JSON.stringify(SPEC)); const sh = Object.values(S2)[0], col = (sh.cols || sh.fields || sh.columns || [])[0];
  Object.keys(col).filter(k => typeof col[k] === 'string' && k !== 'name').forEach(k => { col[k] = bad; }); if (sh.label != null) sh.label = bad; if (sh.desc != null) sh.desc = bad;
  const h = CR.guideHTML(S2); return h.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;') && !/<img/i.test(h) && !/onerror="/.test(h); }, 'R5: hostile text in the field list is escaped in the guide (no tag or attribute gets through)');
ok(() => { const c2 = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); c2.globalThis = c2; c2.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
  vm.runInContext(read('assets/xlsx.mini.min.js'), c2); vm.runInContext(read('js/resources/customer-resources.js'), c2); vm.runInContext(read('js/import/customer-matching.js'), c2);
  const h = c2.CGResources.guideHTML(c2.CGMap.SPEC), t = c2.CGResources.buildTemplate(c2.XLSX, c2.CGMap.SPEC); return h === CR.guideHTML(SPEC) && t.SheetNames.join() === CR.buildTemplate(X, SPEC).SheetNames.join(); }, 'R5: loaded before the field list, the resources still give the same guide and template (loading order cannot break them)');
ok(() => { const h = read('index.html'); return /id="tplFull"/.test(h) && /id="tpl"/.test(h) && /id="scie-req"/.test(h); }, 'R5: the welcome screen has the new template button, keeps the headings-only template, and has the guide container');

// R6
ok(() => { const ws = X.utils.json_to_sheet([{ a: '=HYPERLINK("http://example.invalid","x")', b: '+1+2', c: '@SUM(A1)', d: '-3+4' }]); const w = X.utils.book_new(); X.utils.book_append_sheet(w, ws, 'S');
  const back = X.read(X.write(w, { type: 'buffer', bookType: 'xlsx' }), { cellFormula: true }).Sheets.S; return ['A2', 'B2', 'C2', 'D2'].every(k => back[k] && back[k].t === 's' && !back[k].f); }, 'R6: text that looks like a formula is written as text, never as a formula');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
