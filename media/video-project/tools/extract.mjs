// Builds the SCIE workbook for a fictional example business with the portal's own matching code (as the staging journey does),
// opens SCIE on it in headless Chrome and saves every view model SCIE shows (KPIs, bar and line charts, tables).
// Usage: node extract.mjs pet-shop|northstar  -> /home/claude/video/data/<id>.json (+ <id>.xlsx)
import fs from 'node:fs'; import vm from 'node:vm'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), REPO = '/home/claude/scie', APP = REPO + '/applications/inventory-intelligence-engine', OUT = '/home/claude/video/data', id = process.argv[2] || 'pet-shop';
let wbPath;
if (id === 'northstar') wbPath = APP + '/tests/fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx';
else {
  const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
  for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', REPO + '/platform/public/js/common.js', REPO + '/platform/public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
  const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js'), biz = GEN.build().find(b => b.id === id), files = GEN.toBuffers(X, biz);
  const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
  const P = IN.plan(wb, null, null, biz.package).plan, o = { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] };
  P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const ol = L.oldOpenLines(wb, P, o); if (ol && ol.lines.length) o.oldLines = { decided: true, coming: ol.lines.map(x => x.key), notComing: [], unsure: [], total: ol.lines.length, at: new Date().toISOString().slice(0, 10) };
  const res = IN.check(wb, P, o); console.log('matching:', res.status);
  IN.applyWide(wb, o); const d = IN.buildDetailed(wb, P, o); wbPath = `${OUT}/${id}.xlsx`; fs.writeFileSync(wbPath, Buffer.from(d.bytes));
}
const srv = http.createServer((q, r) => { const f = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' }; r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`;
const pptr = require('puppeteer-core'), br = await pptr.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const pg = await br.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); await pg.setViewport({ width: 1440, height: 900 });
await pg.goto(base + '/applications/inventory-intelligence-engine/index.html', { waitUntil: 'load' });
await pg.waitForFunction(() => { const i = document.getElementById('f'); return i && typeof i.onchange === 'function'; }, { timeout: 30000 });
const b64 = fs.readFileSync(wbPath).toString('base64');
await pg.evaluate((b, name) => { const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const dt = new DataTransfer(); dt.items.add(new File([u], name)); const inp = document.getElementById('f'); inp.files = dt.files; inp.dispatchEvent(new Event('change')); }, b64, path.basename(wbPath));
await pg.waitForFunction(() => document.body.classList.contains('scie-on') && /What needs attention first/.test((document.getElementById('scie-view') || {}).innerText || ''), { timeout: 180000, polling: 500 });
const dump = await pg.evaluate(() => { const V = window.CGVM, S = V.source(), out = { title: String(V.at(S, 'R.title') || ''), snap: String(V.at(S, 'R.snap') || ''), areas: {} };
  const clean = (k, v) => (typeof v === 'function' ? undefined : v instanceof Date ? v.toISOString().slice(0, 10) : v);
  for (const a of V.primary(S)) for (const s of a.subs || []) { const vms = V.forSub(S, a.id, s.id); out.areas[a.id + '/' + s.id] = JSON.parse(JSON.stringify(vms.map(x => Object.assign({}, x, x.rows ? { rows: x.rows.slice(0, 80), rowCount: x.rows.length } : {})), clean)); }
  return out; });
fs.writeFileSync(`${OUT}/${id}.json`, JSON.stringify(dump, null, 1)); console.log(id, dump.title, dump.snap, Object.keys(dump.areas).length, 'views', 'errors:', errs.length, errs.slice(0, 2));
await br.close(); srv.close();
