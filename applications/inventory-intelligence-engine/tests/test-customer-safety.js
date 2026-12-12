// Customer-safety review (12 Dec 2026). Presentation only: no calculation, quantity, tier or ranking changes.
//   1. When a material's on-order quantity in the stock records disagrees with the open purchase orders, its ordering finding
//      says "Verify before ordering", gives both figures and the reason, and words the order as conditional. A reconciled
//      workbook keeps the plain wording. Quantities, values, tiers and ranks are exactly as before.
//   2. Act-by dates and "overdue" are stated relative to the stock snapshot, never as "ago".
//   3. The executive summary groups findings into Act now / Act this week / Verify first / Monitor, lists the five most
//      important in rank order, and warns when the stock figures are old.
//   4. Customer-facing screens define data confidence as the quality of the evidence, not a rating of a supplier, product or team.
// Fictional Northstar data, in memory. Run: NODE_PATH=<node_modules with the pinned test packages> node test-customer-safety.js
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
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};globalThis.__mrp=()=>mrp();', ctx, { filename: 'engine' });
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S, CDate = vm.runInContext('Date', ctx);
const NS = path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const load = () => X.read(fs.readFileSync(NS), { cellDates: true });
const rows = (wb, n) => X.utils.sheet_to_json(wb.Sheets[n], { defval: null, raw: true });
const setSheet = (wb, n, rs) => { wb.Sheets[n] = X.utils.json_to_sheet(rs, { cellDates: true }); };
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
const run = wb => { const e = E.runEngine({ workbook: rt(wb) }); ctx.__setR(e.result); return { R: e.result, F: SH.findingsModel(), M: ctx.__mrp(), X: SH.execSummary() }; };
const find = (r, id) => r.F.rows.find(x => x.id === id);
const supply = r => r.F.rows.filter(x => /^SUPPLY-/.test(x.id));

const base = run(load()), s1 = find(base, 'SUPPLY-ACTNOW'), recon = new Map(base.R.recon.map(q => [q.id, q]));
// ---- 1. verify before ordering ---------------------------------------------------------------------------------------------
ok(s1.status === 'Verify before ordering' && / verify on-order quantities first$/.test(s1.title) && /^42 materials need ordering now \(15 suppliers\)/.test(s1.title), 'Northstar: the Act-now ordering finding says "Verify before ordering" and its title says to verify on-order first');
ok(/^Verify before ordering\./.test(s1.action) && /Then place the orders that are still needed: up to 42 new orders/.test(s1.action) && !/^Place 42/.test(s1.action), 'the action asks for the on-order position to be confirmed first, and words the orders as conditional');
ok(s1.items.every(i => i.verify && i.verify.inv === recon.get(i.id).inv && i.verify.po === recon.get(i.id).po) && s1.verify.count === 42 && s1.verify.inv === s1.items.reduce((a, i) => a + i.verify.inv, 0), 'every material carries its two on-order figures (stock records, purchase orders), and the finding totals them');
ok(new RegExp(`stock records show ${Number(s1.verify.inv).toLocaleString('en-GB')} units on order`).test(s1.action) && /SCIE counted only the open purchase orders/.test(s1.action), 'the reason names the supply source SCIE used and both figures');
ok(/so the shortage is indicative until that is checked/.test(s1.why) && /indicative until the on-order position is confirmed/.test(s1.limits), 'why it matters and the limitations say the shortage and quantities are indicative');
ok(() => { const m = new Map(base.M.map(r => [r.x.id, r])); return supply(base).every(f => f.items.every(i => i.qty === (Number.isFinite(m.get(i.id).qty) ? m.get(i.id).qty : null) && i.act === m.get(i.id).act)); }, 'suggested quantities and actions are exactly the ordering calculation (unchanged)');
ok(base.F.rows.map(x => x.id + ':' + x.tier + ':' + x.rank).join() === 'SUPPLY-ACTNOW:Act now:1,FG-CRITICAL:Act now:2,DATA-HIGH:Act this week:3,DATA-ONORDER:Act this week:4,SUPPLY-ACTTHISWEEK:Act this week:5,SUP-RELIABILITY:Monitor:6,EXCESS:Monitor:7,POLICY-ROP:Monitor:8,SUPPLY-MONITOR:Monitor:9', 'tiers and ranking of every finding are unchanged');
ok(Math.abs(base.F.totals.newOrderSpendGBP - 1497960 - 379324 - 110823) < 5, 'suggested purchasing total is unchanged (about £1,988,107)');
// reconciled: inventory on-order equal to the outstanding purchase orders
const snap = base.R.snap, poRows = rows(load(), 'Purchase Orders');
const agree = load(); setSheet(agree, 'Purchase Orders', poRows.map(r => Object.assign({}, r, { Received_Date: r.Received_Date instanceof CDate && r.Received_Date > snap ? r.Order_Date : r.Received_Date })));
setSheet(agree, 'Inventory', rows(agree, 'Inventory').map(r => (r.Item_Type === 'Raw_Material' ? Object.assign({}, r, { On_Order_Qty: 0 }) : r)));
const ag = run(agree);
ok(ag.R.po.gap === 0 && supply(ag).length && supply(ag).every(f => !f.status && !f.verify && !/verify/.test(f.title) && f.items.every(i => !i.verify)) && supply(ag).some(f => /^Place \d+ new order/.test(f.action)), 'reconciled workbook: no verify label, plain "Place N new orders" wording');
// partial: one material reconciled
const part = load(), rm = s1.items[0].id; setSheet(part, 'Inventory', rows(part, 'Inventory').map(r => (r.Item_ID === rm ? Object.assign({}, r, { On_Order_Qty: recon.get(rm).po }) : r)));
ok(() => { const p = find(run(part), 'SUPPLY-ACTNOW'); return p.items.find(i => i.id === rm) && !p.items.find(i => i.id === rm).verify && p.verify.count === p.items.length - 1 && new RegExp(`: verify on-order quantities first for ${p.items.length - 1}$`).test(p.title); }, 'one material reconciled: it loses the verify mark and the title says how many still need checking');
// no purchase orders: nothing to compare, so no verify claim either way
const noPO = load(); noPO.Sheets['Purchase Orders'] = X.utils.aoa_to_sheet([Object.keys(poRows[0])]);
ok(() => supply(run(noPO)).every(f => !f.verify), 'no purchase orders: no verify claim is made (the on-order check is reported as not possible elsewhere)');

// ---- 2. dates relative to the snapshot -------------------------------------------------------------------------------------
ok(/At the stock snapshot \(31 Oct 2026\) the act-by date had already passed for 42 of them \(the earliest \d+ days before it\)/.test(s1.why) && !/ ago\b/.test(base.F.rows.map(x => x.why + x.action + (x.items || []).map(i => i.when + i.byText).join('')).join(' ')), 'act-by dates are stated relative to the stock snapshot (31 Oct 2026), never as "ago"');
ok(s1.items.every(i => (i.obDays < 0 ? / days? before the snapshot$/.test(i.byText) && / before the snapshot \(31 Oct 2026\)$/.test(i.when) : true)), 'each overdue material reads "N days before the snapshot"');
ok(/counted from the stock snapshot \(31 Oct 2026\)/.test(s1.limits), 'the limitations say act-by dates are counted from the snapshot');

// ---- 3. executive summary --------------------------------------------------------------------------------------------------
const x = base.X;
ok(x.top.length === 5 && x.top.map(t => t.rank).join() === '1,2,3,4,5' && x.top[0].id === 'SUPPLY-ACTNOW' && x.top[0].status === 'Verify first', 'the five most important findings follow the existing ranking; the first is marked Verify first');
ok(x.counts.now + x.counts.week + x.counts.verify + x.counts.monitor === base.F.rows.length && x.counts.verify === 5 && x.counts.now === 1, 'every finding is in exactly one group (Act now 1, Verify first 5, Monitor 3 for Northstar)');
ok(x.lead.some(l => /on-order position needs checking/.test(l)) && x.lead.some(l => /sales at risk, not a loss/.test(l)), 'the summary leads with the need to check the on-order position and labels money as exposure, not loss');
ok(x.steps[0].startsWith('Confirm the open-order position') && x.steps.some(s => /an upper bound, not a saving/.test(s)), 'next steps start with verification and describe excess as an upper bound');
ok(x.stale === true && x.ageDays > 14 && x.snapshot === '31 October 2026', 'old stock figures are flagged (the snapshot is more than 14 days before today)');
ok(ag.X.counts.verify === 0 && !ag.X.lead.some(l => /on-order position needs checking/.test(l)) && ag.X.steps[0].startsWith('For materials confirmed as short'), 'reconciled workbook: nothing to verify, no on-order warning, and the first step is to order');

// ---- 4. evidence quality wording -------------------------------------------------------------------------------------------
const scr = read('js/ui/screens.js');
ok(/Data confidence is the quality of the evidence behind this finding/.test(scr) && /is the quality of the evidence: how complete and reliable the data behind the finding is\. It is not a rating of a supplier, product or team/.test(scr) && /data-confidence label, which describes the quality of the evidence, not performance/.test(scr), 'data confidence is defined as the quality of the evidence, not a rating of a supplier, product or team, on the cards, the findings screen and the report');

console.log(`\ncustomer safety: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
