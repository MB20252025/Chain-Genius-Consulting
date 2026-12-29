// Contrast of every button-like link and button on every website page (desktop), against the colour actually behind it.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), DIST = '/home/claude/scie/platform/dist';
const srv = http.createServer((q, r) => { let f = path.join(DIST, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html'; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' }; r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`;
const br = await require('puppeteer-core').launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const pages = fs.readdirSync(DIST).filter(f => f.endsWith('.html') && !/^(dashboard|admin|signin|verify|render|reset|setup|help|service-terms|404)/.test(f));
let bad = 0;
for (const w of [1440, 390]) for (const p of pages) {
  const pg = await br.newPage(); await pg.setViewport({ width: w, height: 900 }); await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await pg.goto(base + '/' + p, { waitUntil: 'networkidle0' }).catch(() => {});
  const res = await pg.evaluate(() => {
    const rgb = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(',').map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
    const lum = c => { const f = x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none' && !/url\(/.test(cs.backgroundImage)) { const m = cs.backgroundImage.match(/rgba?\([^)]+\)/g); if (m) { const c = rgb(m[m.length - 1]); if (c && c.a > .5) return c; } } const c = rgb(cs.backgroundColor); if (c && c.a > .5) return c; } return { r: 255, g: 255, b: 255, a: 1 }; };
    return [...document.querySelectorAll('body *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 2) && !e.closest('svg,video,.sr-only,[hidden]')).filter(e => e.offsetParent && e.getBoundingClientRect().width > 0).map(e => { const cs = getComputedStyle(e), fg = rgb(cs.color), bg = bgOf(e), L1 = lum(fg), L2 = lum(bg), ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
      return { text: e.textContent.trim().slice(0, 40), cls: e.className, ratio: Math.round(ratio * 100) / 100, size: cs.fontSize, weight: cs.fontWeight }; });
  });
  for (const x of res) if (x.ratio < ((parseFloat(x.size) >= 24 || (parseFloat(x.size) >= 18.6 && +x.weight >= 700)) ? 3 : 4.5)) { bad++; console.log(`LOW ${w}px ${p}: "${x.text}" ${x.ratio}:1 (${x.cls}; ${x.size} ${x.weight})`); }
  await pg.close();
}
console.log('pages', pages.length, 'low-contrast controls', bad); await br.close(); srv.close();
