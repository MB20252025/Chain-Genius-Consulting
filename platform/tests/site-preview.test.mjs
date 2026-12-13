// portal-vars: ENVIRONMENT=staging
// The company website as a private preview for the two reviewers (staging only, 13 Dec 2026), in headless Chrome on a
// phone-sized screen: every page served under /site/ with the preview banner, no script or security-policy errors, every
// link inside the website resolves, not indexed by search engines. (Production refusing /site/ is checked in api tests'
// environment: see SV7 below, which reads the worker's rule.)
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url), NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules';
const req = n => { try { return require(n); } catch { return require(NP + '/' + n); } }, m = req('@sparticuz/chromium'), chromium = m.default || m, puppeteer = req('puppeteer-core');
const BASE = process.env.PORTAL_URL; let pass = 0, fail = 0; const ok = (c, s, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + s + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const pages = fs.readdirSync(new URL('../../', import.meta.url)).filter(f => f.endsWith('.html'));
const br = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
const p = await br.newPage(), errors = [], bad = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', c => c.type() === 'error' && errors.push(c.text()));
p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(BASE)) bad.push(r.status() + ' ' + r.url().replace(BASE, '')); });
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
const head = await fetch(BASE + '/site/index.html');
ok(head.status === 200 && /unsafe-inline/.test(head.headers.get('content-security-policy')) && !/script-src[^;]*unsafe-inline/.test(head.headers.get('content-security-policy')) && /noindex/.test(head.headers.get('x-robots-tag') || ''), 'SV1 /site/ is served on staging; inline styles allowed there only, scripts still only from files; not indexed', Object.fromEntries(head.headers));
const portalCsp = (await fetch(BASE + '/')).headers.get('content-security-policy');
ok(!/unsafe-inline/.test(portalCsp), 'SV2 the portal itself keeps its strict policy (no inline styles or scripts)', portalCsp);
const links = new Set(), narrow = [];
for (const f of pages) { await p.goto(BASE + '/site/' + f, { waitUntil: 'networkidle0' });
  const info = await p.evaluate(() => ({ banner: /PRIVATE PREVIEW for reviewers/.test(document.body.innerText), wide: document.documentElement.scrollWidth <= window.innerWidth + 1,
    links: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => !/^(https?:|mailto:|tel:|#)/.test(h)) }));
  if (!info.banner) narrow.push('no banner: ' + f); if (!info.wide) narrow.push('wider than phone: ' + f); info.links.forEach(h => links.add(new URL(h, BASE + '/site/' + f).href.split('#')[0])); }
ok(!narrow.filter(x => x.startsWith('no banner')).length, `SV3 all ${pages.length} pages show the "private preview" banner`, narrow);
ok(!narrow.filter(x => x.startsWith('wider')).length, 'SV4 every page fits a phone screen', narrow);
ok(!errors.length, 'SV5 no script errors and no security-policy refusals on any page (the home page\'s inline script runs from a file)', errors.slice(0, 5));
const broken = []; for (const u of links) { const r = await fetch(u); if (r.status >= 400) broken.push(r.status + ' ' + u.replace(BASE, '')); }
ok(!broken.length && !bad.length, `SV6 all ${links.size} links inside the website resolve, and every page's files load`, [...broken, ...bad].slice(0, 8));
const w = fs.readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');
ok(/env\.ENVIRONMENT !== 'staging'\) return withSecurity\(new Response\('Not found', \{ status: 404 \}\)\)/.test(w), 'SV7 outside staging /site/ answers "not found" (the live website stays where it is)');
const tech = fs.readFileSync(new URL('../../technology.html', import.meta.url), 'utf8');
ok(!/applications\/inventory-intelligence-engine/.test(tech), 'SV8 the website no longer offers "Open current application" (SCIE is for the consultant only); it links to the example reports');
await br.close(); console.log(`site-preview: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
