// One-off (19 Dec 2026): run the portal's matching on the owner's own fictional test upload of 17 Dec 2026, as a fresh upload
// and as the assessment already saved. Prints headings and outcomes only (no values).
import fs from 'node:fs'; import vm from 'node:vm';
const [file, savedPath, pkg] = process.argv.slice(2);
const ctx = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, console, Date }); ctx.globalThis = ctx; ctx.window = ctx;
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
ctx.CG = { esc: s => String(s), api: async () => ({ rules: [] }) };
for (const f of ['dist/vendor/xlsx.mini.min.js', 'dist/vendor/customer-matching.js', 'dist/vendor/data-intel.js', 'dist/vendor/resale-ordering.js', 'dist/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
const IN = ctx.CGIntake, L = ctx.CGMap.logic, M = ctx.CGMap;
const b = fs.readFileSync(file), { wb } = IN.combine([{ name: process.env.FILE_NAME || 'upload.xlsx', buf: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }]);
console.log('SHEETS', JSON.stringify(wb.SheetNames));
const report = (label, st) => { const out = { label, from: st.from, changes: st.changes, sheets: [] };
  for (const p of st.plan) { const sp = M.SPEC.find(s => s.sheet === p.sheet);
    if (!p.src || p.src === L.SKIP) { out.sheets.push({ scie: p.sheet, source: p.src === L.SKIP ? '(not supplied)' : '(not chosen)' }); continue; }
    const used = new Set(p.cols.map(c => c.src).filter(Boolean)), hs = L.headersOf(wb.Sheets[p.src]);
    out.sheets.push({ scie: p.sheet, source: p.src, sheetAccepted: p.srcAccepted !== false,
      automatic: p.cols.filter(c => c.src && c.accepted && c.conf === 'Certain' && c.how !== 'chosen').map(c => `${c.src}->${c.name}`),
      waitingForPerson: p.cols.filter(c => c.src && !c.accepted).map(c => `${c.src}->${c.name} (${c.conf})`),
      setByPerson: p.cols.filter(c => (c.src && c.how === 'chosen') || c.unavailable).map(c => c.unavailable ? `${c.name}: not in data` : `${c.src}->${c.name}`),
      stillNeeded: p.cols.map((c, j) => [c, sp.cols[j]]).filter(([c, sc]) => !c.src && !c.unavailable && sc.need !== 'optional').map(([c, sc]) => `${c.name} (${sc.need})`),
      unusedHeadings: hs.filter(h => !used.has(h)).map(h => `${h}: ${L.whyNotNeeded(h) ? 'not needed' : 'NOT RECOGNISED'}`) }); }
  const r = IN.check(wb, st.plan, IN.defaultOpts(pkg)); out.toConfirm = r.toConfirm; out.readiness = r.readiness && r.readiness.overall; out.errors = r.errors.slice(0, 6);
  console.log('RESULT', JSON.stringify(out)); };
report('as a fresh upload today', IN.plan(wb, null, null, pkg));
if (savedPath && fs.existsSync(savedPath)) report('the assessment already saved on the live site', IN.plan(wb, JSON.parse(fs.readFileSync(savedPath, 'utf8')), null, pkg));
// goods received in a separate sheet (19 Dec 2026): which sheet would be offered, how it links, and what linking would give.
// Headings and counts only: no values are printed (the log is public).
{ const W = ctx, I = W.CGIntel, found = wb.SheetNames.map(n => I.receiptLinks(wb, n)).filter(Boolean);
  console.log('RECEIPTS_OFFERED', JSON.stringify(found.map(m => ({ sheet: m.sheet, target: m.target, on: m.on, qty: m.qty, date: m.date, receipts: m.receipts, orders: m.orders, matched: m.matched }))));
  if (!found.length) wb.SheetNames.forEach(n => console.log('SHEET_HEADINGS', n, JSON.stringify(W.CGMap.logic.headersOf(wb.Sheets[n]))));
  for (const m of found) { const r = I.addReceipts(wb, m); console.log('RECEIPTS_LINKED', JSON.stringify({ lines: r.lines, partDeliveries: r.parts, unmatchedReceipts: r.unmatched, datesUnclear: r.dateUnclear }));
    const p = IN.plan(wb, null, null, pkg).plan.find(q => q.sheet === 'Purchase Orders'); if (p) { [['Received_Qty', r.qty], ['Received_Date', r.date]].forEach(([f, h]) => { const c = p.cols.find(x => x.name === f); if (h && c && !c.src) Object.assign(c, { src: h, how: 'linked', accepted: false }); });
      I.assess(wb, [p]); console.log('RECEIPT_FIELDS', JSON.stringify(p.cols.filter(c => /^Received_/.test(c.name)).map(c => [c.name, c.src, c.conf]))); } } }
