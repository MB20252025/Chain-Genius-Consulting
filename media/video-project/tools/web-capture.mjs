// Films the new website pages (the build in platform/dist, the release going to staging) at 1920x1080, 1.5x, for the videos:
// viewport screenshots at chosen sections, with element positions. Prices come from a stand-in /api/prices holding the approved prices.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), DIST = '/home/claude/scie/platform/dist', OUT = '/home/claude/video/project/assets/shots-web';
fs.mkdirSync(OUT, { recursive: true });
const PRICES = JSON.stringify({ prices: [{ key: 'health-check', free: true, available: true, price: 0 }, { key: 'diagnostic-stock', price: 39.99, available: true }, { key: 'diagnostic-manufacturing', price: 59.99, available: true }, { key: 'monitor-monthly', price: 29.99, available: true, subscription: true, interval: 'month' }, { key: 'monitor-annual', price: 299.99, available: true, subscription: true, interval: 'year' }, { key: 'quarterly-stock', price: null, available: true }] });
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/api/prices') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(PRICES); }
  let f = path.join(DIST, u); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' }; r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`;
const br = await require('puppeteer-core').launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--font-render-hinting=none'] });
const pg = await br.newPage(); await pg.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1.5 }); await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
const manifest = { capturedAt: new Date().toISOString(), environment: 'website build (release for staging)', viewport: [1920, 1080], scale: 1.5, shots: [] }; let n = 0;
async function shot(name, sel) { await new Promise(r => setTimeout(r, 500));
  const rects = await pg.evaluate(s => { const o = {}; for (const [k, q] of Object.entries(s)) { const e = document.querySelector(q); if (e) { const r = e.getBoundingClientRect(); if (r.width) o[k] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; } } return o; }, sel);
  const file = `w-${String(++n).padStart(2, '0')}-${name}.jpg`; await pg.screenshot({ path: `${OUT}/${file}`, type: 'jpeg', quality: 92 }); manifest.shots.push({ file, name: 'w-' + name, url: pg.url().replace(base, ''), rects }); console.log(file, Object.keys(rects).join(' ')); }
async function go(p) { await pg.goto(base + p, { waitUntil: 'networkidle0' }); await pg.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); } scrollTo(0, 0); }); await new Promise(r => setTimeout(r, 900)); }
const at = async q => { await pg.evaluate(s => { const e = document.querySelector(s); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 90); }, q); await new Promise(r => setTimeout(r, 700)); };
await go('/'); await shot('home-hero', { h1: 'h1', window: '.pw', cta: '.hp-actions a' });
await at('#demos'); await shot('home-demos', { cards: '.demo-cards', stock: '.demo-card[href^="stock"]', mfg: '.demo-card[href^="manu"]' });
await at('#start'); await shot('home-prices', { prices: '.hp-prices' });
await at('.hp-cta-box'); await shot('home-cta', { cta: '.hp-cta-btn', box: '.hp-cta-box' });
for (const [k, p] of [['stock', '/stock-diagnostic.html'], ['mfg', '/manufacturing-diagnostic.html']]) {
  await go(p); await shot(k + '-top', { h1: 'h1', fict: '.demo-fict' });
  await at('#business'); await shot(k + '-business', { facts: '.demo-facts', files: '.demo-files' });
  await at('#charts .dc-grid'); await shot(k + '-charts1', { f1: '.dc-fig:nth-child(1)', f2: '.dc-fig:nth-child(2)' });
  await at('#charts .dc-fig:nth-child(3)'); await shot(k + '-charts2', { f3: '.dc-fig:nth-child(3)', f4: '.dc-fig:nth-child(4)' });
  await at('#charts .dc-fig:nth-child(5)'); await shot(k + '-charts3', { f5: '.dc-fig:nth-child(5)', f6: '.dc-fig:nth-child(6)' });
  await at('#findings'); await shot(k + '-findings', { list: '.dc-findings' });
  await at('#report .rp-grid'); await shot(k + '-report', { grid: '.rp-grid', open: '.rp-actions a' });
  await at('#buy'); await shot(k + '-buy', { price: '.demo-price', provide: '.demo-pr' });
}
await go('/packages.html'); await at('.service-card'); await shot('pricing', { card1: '.service-card' });
fs.writeFileSync(OUT + '/manifest.json', JSON.stringify(manifest, null, 1)); await br.close(); srv.close();
