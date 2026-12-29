// Joins the scene files, lays each scene's narration at its scene (after the scene's lead-in), mixes the music underneath
// (lowered further while the voice speaks), normalises loudness for the web (-16 LUFS) and writes out/chain-genius-scie.mp4,
// plus out/chain-genius-scie.srt (captions as a separate file, for LinkedIn and YouTube).
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const FILM = process.argv[2], ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), 'films', FILM || ''), FPS = 30, R = f => path.join(ROOT, f);
if (!FILM || !fs.existsSync(R('film.json'))) { console.log('usage: node build.mjs <film>'); process.exit(1); }
const OUTNAME = JSON.parse(fs.readFileSync(R('film.json'), 'utf8')).output;
const scenes = JSON.parse(fs.readFileSync(R('scenes/scenes.json'), 'utf8')), timing = JSON.parse(fs.readFileSync(R('audio/timing.json'), 'utf8'));
let at = 0; const list = [], voices = [], cues = [];
for (const s of scenes) { const f = R(`scenes/${String(s.i).padStart(2, '0')}-${s.id}.mp4`); if (!fs.existsSync(f)) throw new Error('missing ' + f); list.push(`file '${f}'`);
  const start = at + s.lead; voices.push({ f: R(`audio/${s.id}.wav`), ms: Math.round(start * 1000) });
  for (const c of timing[s.id].sentences) cues.push([start + c.start, start + c.end + .25, c.text]);
  at += s.frames / FPS; }
const total = at; fs.mkdirSync(R('out'), { recursive: true }); fs.writeFileSync(R('scenes/list.txt'), list.join('\n') + '\n');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', R('scenes/list.txt'), '-c', 'copy', R('scenes/joined.mp4')]);
// narration track
const vin = voices.flatMap(v => ['-i', v.f]), vf = voices.map((v, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=mono,adelay=${v.ms}|${v.ms}[v${i}]`).join(';');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...vin, '-filter_complex', `${vf};${voices.map((_, i) => `[v${i}]`).join('')}amix=inputs=${voices.length}:normalize=0,apad,atrim=0:${total.toFixed(3)},highpass=f=70,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120[out]`, '-map', '[out]', '-ac', '1', '-ar', '48000', R('audio/voice-track.wav')]);
// mix: music low and ducked under the voice, then loudness for the web
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', R('audio/voice-track.wav'), '-i', R('audio/music.wav'), '-filter_complex',
  `[0:a]aformat=channel_layouts=stereo,asplit=2[v][sc];[1:a]atrim=0:${total.toFixed(3)},volume=-14dB[m];[m][sc]sidechaincompress=threshold=0.03:ratio=4:attack=40:release=600[md];[v][md]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[a]`,
  '-map', '[a]', '-ar', '48000', R('audio/mix.wav')]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', R('scenes/joined.mp4'), '-i', R('audio/mix.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', R(`out/${OUTNAME}.mp4`)]);
const ts = x => { const h = Math.floor(x / 3600), m = Math.floor(x / 60) % 60, s = Math.floor(x) % 60, ms = Math.round((x % 1) * 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`; };
fs.writeFileSync(R(`out/${OUTNAME}.srt`), cues.map((c, i) => `${i + 1}\n${ts(c[0])} --> ${ts(Math.min(c[1], (cues[i + 1] || [1e9])[0] - .02))}\n${c[2]}\n`).join('\n'));
console.log(`out/${OUTNAME}.mp4`, total.toFixed(2) + 's');
