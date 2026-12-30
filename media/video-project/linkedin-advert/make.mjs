// Renders the LinkedIn advert (1080x1350, 30 fps): node make.mjs [--stills t1,t2]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn, execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire('/home/claude/pindeps/node_modules/'), pptr = require('puppeteer-core'), ROOT = path.dirname(new URL(import.meta.url).pathname), FPS = 30;
const timing = JSON.parse(fs.readFileSync(ROOT + '/audio/timing.json')), CROP = JSON.parse(fs.readFileSync(ROOT + '/crops.json'));
fs.writeFileSync(ROOT + '/data.js', `window.DATA = ${JSON.stringify({ timing })}; window.CROP = ${JSON.stringify(CROP)};`);
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TY[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const br = await pptr.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--font-render-hinting=none', '--force-color-profile=srgb', '--hide-scrollbars'] });
const pg = await br.newPage(); await pg.setViewport({ width: 1080, height: 1350, deviceScaleFactor: 1 }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(`http://127.0.0.1:${srv.address().port}/ad.html`, { waitUntil: 'networkidle0' }); await pg.evaluate(() => document.fonts.ready);
await pg.evaluate(() => Promise.all([...document.images].map(i => i.decode().catch(() => 0))));
const total = await pg.evaluate(() => TOTAL), scenes = await pg.evaluate(() => SCENES), frame = async t => { await pg.evaluate(x => render(x), t); return pg.screenshot({ type: 'jpeg', quality: 92 }); };
const a = process.argv.slice(2);
if (a[0] === '--stills') { for (const t of a[1].split(',').map(Number)) { fs.writeFileSync(`${ROOT}/out/still-${t}.jpg`, await frame(t)); } console.log('total', total.toFixed(2), scenes.map(s => s.id + '@' + s.at.toFixed(1)).join(' ')); }
else {
  const n = Math.round(total * FPS), tmp = ROOT + '/out/video.part.mp4';
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < n; i++) { const b = await frame(i / FPS); if (!ff.stdin.write(b)) await new Promise(r => ff.stdin.once('drain', r)); } ff.stdin.end();
  if (await new Promise(r => ff.on('close', r)) !== 0) throw new Error('ffmpeg'); fs.renameSync(tmp, ROOT + '/out/video.mp4');
  // narration at each scene's start + lead, music underneath (ducked), loudness for social (-14 LUFS)
  const vin = scenes.flatMap(s => ['-i', `${ROOT}/audio/${s.id}.wav`]), ms = scenes.map(s => Math.round((s.at + .35) * 1000));
  const vf = scenes.map((s, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=mono,adelay=${ms[i]}|${ms[i]}[v${i}]`).join(';');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...vin, '-filter_complex', `${vf};${scenes.map((_, i) => `[v${i}]`).join('')}amix=inputs=${scenes.length}:normalize=0,apad,atrim=0:${total.toFixed(3)}[v]`, '-map', '[v]', ROOT + '/audio/voice.wav']);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', ROOT + '/audio/voice.wav', '-i', ROOT + '/audio/music.wav', '-filter_complex',
    `[0:a]aformat=channel_layouts=stereo,asplit=2[v][sc];[1:a]atrim=0:${total.toFixed(3)},afade=t=out:st=${(total - 2).toFixed(2)}:d=2,volume=-11dB[m];[m][sc]sidechaincompress=threshold=0.03:ratio=4:attack=40:release=600[md];[v][md]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]`, '-map', '[a]', '-ar', '48000', ROOT + '/audio/mix.wav']);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', ROOT + '/out/video.mp4', '-i', ROOT + '/audio/mix.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', ROOT + '/out/chain-genius-linkedin-advert.mp4']);
  const ts = x => new Date(x * 1000).toISOString().slice(11, 23).replace('.', ',');
  const cues = scenes.flatMap(s => timing[s.id].sentences.map(c => [s.at + .35 + c.start, s.at + .35 + c.end + .3, c.text]));
  fs.writeFileSync(ROOT + '/out/chain-genius-linkedin-advert.srt', cues.map((c, i) => `${i + 1}\n${ts(c[0])} --> ${ts(Math.min(c[1], (cues[i + 1] || [1e9])[0] - .02))}\n${c[2]}\n`).join('\n'));
  console.log('done', total.toFixed(2) + 's');
}
if (errs.length) console.log('page errors:', errs.join(' | ')); await br.close(); srv.close();
