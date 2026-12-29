// Renders the customer results pages with results the real report builder produced (no portal server): visual check only.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), DIST = '/home/claude/scie/platform/dist', OUT = process.argv[2];
const { forCustomer } = await import('/home/claude/scie/platform/src/lib/results.js');
const R = { paws: JSON.parse(fs.readFileSync('/home/claude/video/data/r-paws.pdf.results.json')), ns: JSON.parse(fs.readFileSync('/home/claude/video/data/r-ns.pdf.results.json')), hc: JSON.parse(fs.readFileSync('/home/claude/video/data/r-pawshc.pdf.results.json')) };
const PKG = { paws: 'diagnostic-stock', ns: 'diagnostic-manufacturing', hc: 'health-check' }, TITLE = { paws: 'Paws & Claws Pet Supplies (fictional)', ns: 'Northstar Industrial Components (fictional)', hc: 'Free Health Check' };
const harness = k => `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/css/portal.css"></head><body><main class="cg-wrap"><div id="view"></div></main>
<script src="/js/common.js"></script><script>CG.api = async p => p.includes('/results') ? ${JSON.stringify(forCustomer(R[k], PKG[k]))} : { case: { title: ${JSON.stringify(TITLE[k])} } };</script><script src="/js/results.js"></script>
<script>CGResults.show(document.getElementById('view'), 'C1', 'F1', new URLSearchParams(location.search).get('tab') || 'overview');</script></body></html>`;
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const m = u.match(/^\/h-(\w+)\.html$/); if (m) { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(harness(m[1])); }
  let f = path.join(DIST, u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } const T = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' }; r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`;
const br = await require('puppeteer-core').launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] }); fs.mkdirSync(OUT, { recursive: true }); const errs = [];
for (const [k, tabs] of [['paws', ['overview', 'stock', 'forecast', 'buy', 'suppliers']], ['ns', ['overview', 'stock', 'forecast', 'buy', 'suppliers']], ['hc', ['overview', 'forecast']]]) for (const w of [1280, 390]) for (const t of tabs) {
  const pg = await br.newPage(); pg.on('pageerror', e => errs.push(`${k}/${t}: ${e.message}`)); await pg.setViewport({ width: w, height: 900, isMobile: w < 500 });
  await pg.goto(`${base}/h-${k}.html?tab=${t}`, { waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 300));
  const over = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); await pg.screenshot({ path: `${OUT}/${k}-${t}-${w}.jpg`, type: 'jpeg', quality: 78, fullPage: true }); if (over > 0) errs.push(`${k}/${t}@${w}: overflow ${over}px`); await pg.close(); }
console.log('errors:', errs.length ? errs.join(' | ') : 'none'); await br.close(); srv.close();
