// Rebuilds a sample Diagnostic with the platform's own report builder (src/lib/report-render.js renderPrepared) against the
// local build (platform/dist served statically), exactly as the hosted service does it, minus the portal's storage.
// Usage: node render-sample.mjs <workbook.xlsx> <package> "<prepared for>" <out.pdf>
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), DIST = '/home/claude/scie/platform/dist';
const { renderPrepared } = await import('/home/claude/scie/platform/src/lib/report-render.js');
const [wb, pkg, who, out] = process.argv.slice(2);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { let f = path.join(DIST, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(DIST) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`;
const br = await require('puppeteer-core').launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const prep = { b64: fs.readFileSync(wb).toString('base64'), name: path.basename(wb), job: { case: { id: 'SAMPLE', package: pkg } }, cost: { filled: 0 } };
const res = await renderPrepared(br, { base, prep, customerName: who, timeoutMs: 240000 });
fs.writeFileSync(out, Buffer.from(res.pdf)); console.log('pdf', out, res.pdf.length, 'bytes; notes:', JSON.stringify((res.summary || {}).notes || []).slice(0, 300));
await br.close(); srv.close();
