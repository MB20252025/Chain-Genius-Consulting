// Read-only report check (20 Dec 2026). Renders the Diagnostic report PDF for a workbook with the SAME code as the hosted
// service (src/lib/report-render.js, second half, with the built dist/ served locally and a local Chrome), then checks:
//   1. the exposure summary in the PDF agrees with the same analysis run in Node (items, amounts, products, basis);
//   2. every reference in the summary (R1, D2 ...) points to the finding it names: the findings appear in the report in the
//      same order as in the analysis, and the label and title are found in the PDF text;
//   3. no double counting: products are counted once within each item, order lines are not counted in two items, and the
//      products shared between items are listed;
//   4. where the summary sits in the PDF.
// The log can be public: it prints only item keys, amounts, counts and pass/fail, never codes, names or titles. The PDF is
// written to a temporary file for pdftotext and deleted. Nothing is written anywhere else.
// Usage: CHROME_PATH=... node scripts/verify-report.mjs <workbook> [package]
import fs from 'node:fs'; import http from 'node:http'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os'; import { join, extname } from 'node:path';
import { loadScie, analyseWorkbook } from './lib-analyse.mjs'; import { renderPrepared } from '../src/lib/report-render.js';
const require = createRequire(import.meta.url), [file, pkg = 'diagnostic-stock'] = process.argv.slice(2), DIST = process.env.SCIE_ROOT ? process.env.SCIE_ROOT.replace(/\/?$/, '/') + 'platform/dist/' : new URL('../dist/', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); };
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();

// 1. the analysis in Node, and the prepared workbook the report is built from
const ctx = loadScie(), b = fs.readFileSync(file), { wb } = ctx.CGIntake.combine([{ name: process.env.FILE_NAME || 'upload.xlsx', buf: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }]);
const res = analyseWorkbook(ctx, wb, { pkg });
if (!res.exposure) { console.log('ANALYSIS_FAILED'); process.exit(1); }

// 2. the report, rendered from the built site by the hosted service's own code
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = join(DIST, p);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const pptr = require('puppeteer-core'), chrome = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium-1243/chrome-linux/chrome', '/usr/bin/chromium'].find(fs.existsSync);
const browser = await pptr.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
let out; try {
  out = await renderPrepared(browser, { base, prep: { b64: Buffer.from(res.built).toString('base64'), name: 'prepared.xlsx', job: { case: { id: 'verify', package: pkg } }, cost: null }, timeoutMs: 240000 });
} finally { await browser.close(); srv.close(); }
const S = out.summary, tmp = join(tmpdir(), 'cg-verify-' + process.pid + '.pdf'); fs.writeFileSync(tmp, out.pdf);
let text; try { text = execFileSync('pdftotext', [tmp, '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }); } finally { fs.rmSync(tmp, { force: true }); }
const pages = text.split('\f'), flat = norm(text.replace(/Chain Genius Consulting · SCIE|Page \d+ of \d+|\f/g, ' ')); // page footers can fall inside a card split over two pages
if (process.env.DEBUG_TEXT_FICTIONAL_ONLY) { fs.writeFileSync(process.env.DEBUG_TEXT_FICTIONAL_ONLY, text); fs.writeFileSync(process.env.DEBUG_TEXT_FICTIONAL_ONLY + '.pdf', out.pdf); } // local debugging with demonstration data only
if (process.env.DEBUG_TEXT_FICTIONAL_ONLY) console.log('NOTES', JSON.stringify(S.notes), 'HC', JSON.stringify(S.hcExposure && S.hcExposure.rows)); console.log('PDF', JSON.stringify({ pages: pages.length - 1, sections: (S.sections || []).map(h => h.replace(/\d{3,}/g, '#')), pageErrors: (S.pageErrors || []).length, notes: (S.notes || []).length }));

// 3. the summary in the PDF agrees with the analysis
const E = res.exposure.items, P = S.exposure || [];
console.log('EXPOSURE', JSON.stringify(E.map(i => [i.key, i.tier, i.value == null ? null : Math.round(i.value), i.basis, i.products, (i.refs || []).join(' ')])));
ok(P.length === E.length && E.every((i, k) => P[k] && P[k].key === i.key && P[k].products === i.products && P[k].basis === i.basis && Math.round(P[k].value || 0) === Math.round(i.value || 0)),
  'V1 the summary in the PDF has the same items, amounts, products and basis as the analysis, in the same order', { pdf: P.map(i => i.key), node: E.map(i => i.key) });
const at = pages.findIndex(p => /At a glance: where the business is exposed/.test(p));
ok(at >= 0 && at <= 3, 'V2 the summary is in the PDF, near the start (page ' + (at + 1) + ')');
// pdftotext reads table cells column by column, so a title wrapped in a cell can come out interleaved with the next column:
// check that all the words of each title appear close together, not the exact phrase
const words = t => norm(t).toLowerCase().split(' ').filter(w => w.length > 2), lower = flat.toLowerCase();
const near = (t, win = 900) => { const w = words(t); if (!w.length) return true; let p = -1; while ((p = lower.indexOf(w[0], p + 1)) >= 0) { const seg = lower.slice(Math.max(0, p - 200), p + win); if (w.every(x => seg.includes(x))) return true; } return false; };
const missing = E.filter(i => !near(i.title)).map(i => i.key);
ok(!missing.length, 'V3 every summary item is in the PDF text (its words together)', missing);

// 4. each reference points to the finding it names
const titles = f => (f || []).map(x => norm(x.title)), rsN = titles(res.resale.findings), dmN = titles(res.demand.findings);
ok(JSON.stringify(titles(S.resale && S.resale.findings)) === JSON.stringify(rsN), 'V4 reseller findings are in the report in the same order as in the analysis (so R1, R2 ... match)', { report: (S.resale && S.resale.findings || []).length, node: rsN.length });
ok(JSON.stringify(titles(S.demand && S.demand.findings)) === JSON.stringify(dmN), 'V5 demand findings are in the report in the same order as in the analysis (so D1, D2 ... match)', { report: (S.demand && S.demand.findings || []).length, node: dmN.length });
const lab = {}; res.resale.findings.forEach((f, i) => { lab['R' + (i + 1)] = f; }); res.demand.findings.forEach((f, i) => { lab['D' + (i + 1)] = f; });
const bad = []; let refs = 0;
E.forEach(i => (i.refs || []).forEach((r, k) => { refs++; const f = lab[r]; if (!f || f.id !== i.findings.filter(id => res.resale.findings.concat(res.demand.findings).some(x => x.id === id))[k]) bad.push([i.key, r, 'wrong finding']);
  else { const inReport = (S.findings || []).filter(x => x.rank === r); // the rendered page: the finding shown under this label
    if (inReport.length !== 1 || norm(inReport[0].title) !== norm(f.title)) bad.push([i.key, r, 'the report shows a different finding under this label']);
    else if (!near(f.title)) bad.push([i.key, r, 'title not in the PDF text']); } }));
console.log('REFS', JSON.stringify(E.map(i => [i.key, (i.refs || []).map(r => r + '=' + (lab[r] || {}).id)])));
ok(!bad.length, `V6 all ${refs} references point to the finding they name, the report shows that finding under the label, and its title is in the PDF`, bad);
const secs = new Set(E.map(i => i.section).filter(Boolean));
ok([...secs].every(s => (S.sections || []).some(h => h.includes(s))), 'V7 every section the summary refers to exists in the report', { refers: [...secs], sections: S.sections });

// 5. double counting
const A = res.resale, D = res.demand, F = id => A.findings.concat(D.findings).find(f => f.id === id), fg = (res.engine.fg || []).filter(x => !x.disc), rows = A.rows || [];
const ids = {}, lines = {}, key = x => (x.po || '') + '|' + x.id;
const g = F('RS-STOCKOUT-GAP'); if (g) ids.stockout = g.items.map(x => x.id);
ids.critical = fg.filter(x => x.sev === 3 && !(ids.stockout || []).includes(x.id)).map(x => x.id);
ids.purchases = rows.filter(r => (r.tier === 'Act now' || r.tier === 'Act this week') && r.qty > 0).map(r => r.id);
[['overdue', 'RS-OVERDUE'], ['old-orders', 'RS-OVERDUE-OLD'], ['orders-into-excess', 'RS-ORDER-INTO-EXCESS']].forEach(([k, id]) => { const f = F(id); if (f) { ids[k] = [...new Set(f.items.map(x => x.id))]; lines[k] = f.items.map(key); } });
ids.excess = fg.filter(x => Number.isFinite(x.exVal) && x.exVal > 0).map(x => x.id);
if (F('DM-FALLING')) ids.falling = F('DM-FALLING').items.map(x => x.id);
const poor = new Set((A.suppliers || []).filter(s => s.orders >= 5 && s.late3Pct != null && s.late3Pct >= 20).map(s => s.id)); ids.dependency = rows.filter(r => r.onlySupplier && poor.has(r.onlySupplier)).map(r => r.id);
const present = E.map(i => i.key).filter(k => ids[k]);
ok(present.every(k => new Set(ids[k]).size === ids[k].length && E.find(i => i.key === k).products === ids[k].length), 'V8 within each item, every product is counted once and the product count matches',
  present.filter(k => new Set(ids[k]).size !== ids[k].length || E.find(i => i.key === k).products !== ids[k].length));
const lk = Object.keys(lines), lineOverlap = [];
lk.forEach((a, i) => lk.slice(i + 1).forEach(b => { const s = new Set(lines[a]), n = lines[b].filter(x => s.has(x)).length; if (n) lineOverlap.push([a, b, n]); }));
lk.forEach(k => { const n = lines[k].length - new Set(lines[k]).size; if (n) lineOverlap.push([k, k, n]); });
ok(!lineOverlap.length, 'V9 no order line is counted in two money items (orders past due, old orders, orders into excess)', lineOverlap);
const ov = []; present.forEach((a, i) => present.slice(i + 1).forEach(b => { const s = new Set(ids[a]), n = ids[b].filter(x => s.has(x)).length; if (n) ov.push([a, b, n]); }));
console.log('PRODUCT_OVERLAPS', JSON.stringify(ov));
{ const ix = F('RS-ORDER-INTO-EXCESS'), od = F('RS-OVERDUE'), pd = ix ? ix.items.filter(x => (A.overdue || []).some(q => q.po === x.po && q.id === x.id)).length : 0;
  console.log('PAST_DUE_LINES', JSON.stringify({ pastDueFinding: od ? od.items.length : 0, pastDueForExcessProducts_listedUnderOrdersIntoExcessOnly: pd, noteInPastDueFinding: !!(od && /already holding excess stock/.test(od.limits)) }));
  const al = rows.flatMap(r => (r.alternatives || []).map(q => q.status + '/' + q.from)), cnt = {}; al.forEach(k => { cnt[k] = (cnt[k] || 0) + 1; });
  const dep = F('RS-DEPENDENCY-RISK');
  console.log('ALTERNATIVES', JSON.stringify({ summary: A.alternatives || null, byStatus: cnt, productsWithApproved: rows.filter(r => r.altApproved > 0).length, dependencyFindingProducts: dep ? dep.items.length : 0, altCheckFinding: !!F('RS-ALT-CHECK'), dependencyLeftOut: !!(dep && /Not included/.test(dep.limits)) })); }
ok(!ov.some(([a, b]) => (a === 'stockout' && b === 'critical') || (a === 'excess' && b === 'falling') || (a === 'falling' && b === 'excess')),
  'V10 the exclusive pairs do not share products (stock-out vs critical; excess vs falling sales)');
console.log(`verify-report: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
