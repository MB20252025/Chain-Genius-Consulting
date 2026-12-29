// Screenshots of built website pages (platform/dist, served statically) at desktop and phone width, full page, reduced motion.
// node shots.mjs out_dir page1.html,page2.html [w1,w2]
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), DIST = '/home/claude/scie/platform/dist', [OUT, PAGES, WS] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const PRICES = JSON.stringify({ prices: [{ key: 'health-check', free: true, available: true, price: 0 }, { key: 'diagnostic-stock', price: 39.99, available: true }, { key: 'diagnostic-manufacturing', price: 59.99, available: true }, { key: 'monitor-monthly', price: 29.99, available: true, subscription: true, interval: 'month' }, { key: 'monitor-annual', price: 299.99, available: true, subscription: true, interval: 'year' }, { key: 'quarterly-stock', price: null, available: true }] });
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/api/prices') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(PRICES); }
  let f = path.join(DIST, u); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' }; r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`;
const br = await require('puppeteer-core').launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const errs = [];
for (const w of (WS || '1440,390').split(',').map(Number)) for (const p of PAGES.split(',')) {
  const pg = await br.newPage(); pg.on('pageerror', e => errs.push(p + ': ' + e.message)); pg.on('console', c => { if (c.type() === 'error') errs.push(p + ': ' + c.text()); });
  await pg.setViewport({ width: w, height: w < 500 ? 844 : 900, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: 1 }); await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await pg.goto(base + '/' + p, { waitUntil: 'networkidle0' });
  await pg.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 80)); } scrollTo(0, 0); }); await new Promise(r => setTimeout(r, 800));
  const over = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await pg.screenshot({ path: `${OUT}/${p.replace('.html', '')}-${w}.jpg`, type: 'jpeg', quality: 80, fullPage: true }); console.log(p, w, 'overflow', over); await pg.close();
}
console.log('errors:', [...new Set(errs)].slice(0, 10).join(' | ') || 'none'); await br.close(); srv.close();
