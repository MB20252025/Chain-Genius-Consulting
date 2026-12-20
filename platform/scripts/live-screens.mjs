// Read-only look at the LIVE public site (20 Dec 2026): opens each public page in Chrome at desktop (1280) and phone (390) width,
// records broken links on the page, sideways scrolling, script errors, and saves screenshots to OUT. Public pages only: it does
// not sign in, register or submit anything. Usage: CHROME_PATH=... OUT=dir node scripts/live-screens.mjs <base url>
import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), pptr = require('puppeteer-core'), BASE = process.argv[2], OUT = process.env.OUT || '/tmp/live-screens';
const PAGES = ['index', 'services', 'packages', 'how-it-works', 'get-started', 'data-requirements', 'resources', 'faq', 'examples', 'industries', 'about', 'contact', 'signin', 'resources/data-requirements-guide'];
fs.mkdirSync(OUT, { recursive: true });
const b = await pptr.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
let problems = 0; const links = new Set();
for (const [w, h, tag] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) for (const p of PAGES) {
  const pg = await b.newPage(); await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: tag === 'phone', hasTouch: tag === 'phone' });
  const errs = []; pg.on('pageerror', e => errs.push(String(e.message).slice(0, 150))); pg.on('console', m => { if (m.type() === 'error' && !/Content-Security-Policy/.test(m.text())) errs.push(m.text().slice(0, 150)); });
  const r = await pg.goto(`${BASE}/${p}.html`, { waitUntil: 'networkidle0', timeout: 30000 }).catch(e => null);
  const st = r ? r.status() : 'no response', side = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth).catch(() => -1);
  (await pg.$$eval('a[href]', as => as.map(a => a.href)).catch(() => [])).forEach(u => { if (u.startsWith('http')) links.add(u.split('#')[0]); });
  const prices = (await pg.evaluate(() => (document.body.innerText.match(/£\s?[\d,]+(\.\d\d)?/g) || []).join(' ')).catch(() => '')).slice(0, 200);
  await pg.screenshot({ path: `${OUT}/${tag}-${p.replace(/\//g, '_')}.png`, fullPage: true });
  if (process.env.PRINT_SMALL) { const hgt = await pg.evaluate(() => document.documentElement.scrollHeight).catch(() => h), sc = tag === 'phone' ? 0.8 : 0.3;
    const jpg = await pg.screenshot({ type: 'jpeg', quality: 40, clip: { x: 0, y: 0, width: w, height: Math.min(hgt, tag === 'phone' ? 4000 : 3000), scale: sc } });
    console.log(`IMG ${tag}-${p.replace(/\//g, '_')} ${Buffer.from(jpg).toString('base64')}`); }
  const bad = !(st === 200 || st === 304) || side > 2 || errs.length; // 304: served from the browser's cache if (bad) problems++;
  console.log(`${bad ? 'PROBLEM' : 'OK'} ${tag} ${p}: status ${st}, sideways ${side}px, errors ${errs.length}${errs.length ? ' ' + JSON.stringify(errs.slice(0, 2)) : ''}${prices ? ' | prices: ' + prices : ''}`);
  await pg.close(); }
const origin = new URL(BASE).origin;
for (const u of [...links].filter(u => u.startsWith(origin)).sort()) { const r = await fetch(u, { redirect: 'manual' }).catch(() => null); const s = r ? r.status : 'none'; if (!(s === 200 || s === 302 || s === 303 || s === 307 || s === 308)) /* 307/308: the site's .html to clean-address redirect */ { problems++; console.log(`BROKEN LINK ${u.replace(origin, '')}: ${s}`); } }
console.log(`live-screens: ${PAGES.length * 2} page views, ${[...links].filter(u => u.startsWith(origin)).length} internal links, ${problems} problems`);
await b.close();
