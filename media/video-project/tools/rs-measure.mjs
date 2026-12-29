// Measures item positions on the results pages (same CSS, same fictional data) relative to the tab bar, for the film's highlights.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), DIST = '/home/claude/scie/platform/dist';
const { forCustomer } = await import('/home/claude/scie/platform/src/lib/results.js');
const R = { s: JSON.parse(fs.readFileSync('/home/claude/video/data/r-paws.pdf.results.json')), m: JSON.parse(fs.readFileSync('/home/claude/video/data/r-ns.pdf.results.json')) }, PKG = { s: 'diagnostic-stock', m: 'diagnostic-manufacturing' };
const T = { s: 'SCIE Diagnostic: Stock', m: 'SCIE Diagnostic: Manufacturing' };
const html = k => `<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/css/portal.css"></head><body><main class="cg-wrap"><div id="view"></div></main><script src="/js/common.js"></script><script>CG.api = async p => p.includes('/results') ? ${JSON.stringify(forCustomer(R[k], PKG[k]))} : { case: { title: ${JSON.stringify(T[k])} } };</script><script src="/js/results.js"></script><script>CGResults.show(document.getElementById('view'),'C','F',new URLSearchParams(location.search).get('tab'))</script></body></html>`;
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), m = u.match(/^\/h-(\w)\.html$/); if (m) { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(html(m[1])); } const f = path.join(DIST, u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`;
const br = await require('puppeteer-core').launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] }), out = {};
const SEL = { ring: '.rs-ring', tiles: '.rs-tiles', find0: '.rs-find li', exp: '.rs-exp', run0: '.rs-run li', bar0: '.rs-bars .rs-row', row0: '.rs-table tbody tr', dl: '.rs-dl', stack: '.rs-stack', line: '.rs-line', pick: '#rs-fc', c1: '.rs-body .rs-card', c2: '.rs-body .rs-card + .rs-card' };
for (const k of ['s', 'm']) for (const t of ['overview', 'stock', 'forecast', 'buy', 'suppliers']) {
  const pg = await br.newPage(); await pg.setViewport({ width: 1920, height: 1080 }); await pg.goto(`${base}/h-${k}.html?tab=${t}`, { waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 300));
  out[`${k}-results-${t}`] = await pg.evaluate(S => { const tb = document.querySelector('.rs-tabs').getBoundingClientRect(), o = { _tabsY: tb.top };
    for (const [n, q] of Object.entries(S)) { const e = document.querySelector(q); if (e) { const r = e.getBoundingClientRect(); o[n] = [Math.round(r.x), Math.round(r.y - tb.top), Math.round(r.width), Math.round(r.height)]; } }
    const rows = document.querySelectorAll('.rs-body .rs-card'); if (rows[1]) { const bars = rows[1].querySelectorAll('.rs-row'); if (bars.length >= 4) { const a = bars[0].getBoundingClientRect(), b = bars[3].getBoundingClientRect(); o.rm4 = [Math.round(a.x), Math.round(a.y - tb.top), Math.round(a.width), Math.round(b.bottom - a.top)]; } }
    return o; }, SEL); await pg.close(); }
fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1)); await br.close(); srv.close(); console.log('ok');
