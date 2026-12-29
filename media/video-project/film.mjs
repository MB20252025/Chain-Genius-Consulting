// Films player.html frame by frame (30 fps, 1920x1080) into one MP4 per scene, then joins them and adds the sound (build.sh).
//   node film.mjs                     all scenes            node film.mjs 3 5     scenes 3 and 5 only
//   node film.mjs --stills 2:4.5,6:12 still frames to out/still-<scene>-<t>.jpg, for checking
// Needs: Chrome (CHROME=/path, default /usr/bin/google-chrome), puppeteer-core (NODE_PATH), ffmpeg.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), ROOT = path.dirname(new URL(import.meta.url).pathname), FPS = 30;
const FILM = process.argv[2], FD = path.join(ROOT, 'films', FILM || ''); if (!FILM || !fs.existsSync(path.join(FD, 'film.json'))) { console.log('usage: node film.mjs <film> [scenes...] | --stills s:t,...'); process.exit(1); }
const CFG = JSON.parse(fs.readFileSync(path.join(FD, 'film.json'), 'utf8'));
const pptr = require('puppeteer-core'), CHROME = process.env.CHROME || '/usr/bin/google-chrome';
// data.js: voice timings, capture positions and the extra positions measured by hand (assets/shots/extra.json)
const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const dirs = [].concat(CFG.shots), merged = { shots: [] }; for (const d of dirs) { const m = rd(d + '/manifest.json'); merged.shots.push(...m.shots.map(s => ({ ...s, file: path.relative(dirs[0], path.join(d, s.file)) }))); }
const extra = {}; for (const d of dirs) if (fs.existsSync(path.join(ROOT, d, 'extra.json'))) Object.assign(extra, rd(d + '/extra.json'));
fs.writeFileSync(path.join(FD, 'data.js'), 'window.DATA = ' + JSON.stringify({ timing: rd(`films/${FILM}/audio/timing.json`), manifest: merged, extra, shotsDir: dirs[0], demo: CFG.demo ? Object.fromEntries(CFG.demo.map(d => [d, rd(d)])) : {} }) + ';\n');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const URL0 = `http://127.0.0.1:${srv.address().port}/player.html?film=${FILM}`;
const br = await pptr.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--font-render-hinting=none', '--force-color-profile=srgb', '--hide-scrollbars'] });
const pg = await br.newPage(); await pg.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto(URL0, { waitUntil: 'networkidle0' }); await pg.evaluate(() => document.fonts.ready);
if (process.env.NOCAPTIONS) await pg.evaluate(() => { TIMELINE.captions = false; }); // posters: no caption
const count = await pg.evaluate(() => TIMELINE.scenes.map(s => [s.id, s.dur, s.lead || 0]));
fs.mkdirSync(path.join(FD, 'scenes'), { recursive: true }); fs.writeFileSync(path.join(FD, 'scenes/scenes.json'), JSON.stringify(count.map(([id, dur, lead], i) => ({ i, id, frames: Math.round(dur * FPS), lead }))));
const frame = async (si, t) => { await pg.evaluate((a, b) => render(a, b), si, t); return pg.screenshot({ type: 'jpeg', quality: 92 }); };
const settle = async si => { await pg.evaluate(a => render(a, 0), si); await pg.evaluate(() => Promise.all([...document.images].map(i => i.complete && i.naturalWidth ? 1 : i.decode().catch(() => 0)))); };
const args = process.argv.slice(3);
if (args[0] === '--stills') {
  fs.mkdirSync(path.join(FD, 'out'), { recursive: true });
  for (const p of (args[1] || '').split(',')) { const [si, t] = p.split(':').map(Number); await settle(si); fs.writeFileSync(path.join(FD, `out/still-${si}-${t}.jpg`), await frame(si, t)); console.log('still', si, t); }
} else {
  const which = args.length ? args.map(Number) : count.map((_, i) => i);
  for (const si of which) {
    const [id, dur] = count[si], n = Math.round(dur * FPS), name = `${String(si).padStart(2, '0')}-${id}`, tmp = path.join(FD, `scenes/${name}.part.mp4`), fin = path.join(FD, `scenes/${name}.mp4`);
    await settle(si); const t0 = Date.now();
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-movflags', '+faststart', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < n; i++) { const buf = await frame(si, i / FPS); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); }
    ff.stdin.end(); const code = await new Promise(r => ff.on('close', r));
    if (code === 0) { fs.renameSync(tmp, fin); console.log(`scene ${name}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`); } else { console.log(`scene ${name}: ffmpeg failed (${code})`); process.exitCode = 1; }
  }
}
if (errs.length) console.log('page errors:', [...new Set(errs)].slice(0, 8).join(' | '));
await br.close(); srv.close();
