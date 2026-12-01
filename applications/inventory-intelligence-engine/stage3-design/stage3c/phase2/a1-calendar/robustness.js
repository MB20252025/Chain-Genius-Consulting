// a1-calendar-v1 ROBUSTNESS CHECK (round 4, 29 Nov 2026). SYNTHETIC. Not an evaluation of record; it asks whether the Fast & steady
// verdict (approved: non-inferior; calendar: superior) is robust to details that should not matter.
// It runs the protected tool tests/stage3c/inventory-eval-scenarios.js exactly as inventory-eval-calendar.js does (hash-checked; nothing
// changed on disk), with in-memory replacements of:
//   - the month lengths: the approved hand-typed list, or the calendar list;
//   - the seed of the random daily spreading of each month's units (rng(1000 + k) -> rng(S + k)); S = 1000 is the approved value;
//   - the seed of the bootstrap that gives the 95% interval (rng(20261128) -> rng(B)); B = 20261128 is the approved value.
// Each combination is an equally valid replay of the same monthly data. If the verdict flips across them, the verdict label is not robust.
// Usage: node robustness.js --app <engine folder containing js/> --out <file>   (about 3-6 minutes)
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), Module = require('module');
const TOOL = path.resolve(__dirname, '../../../../tests/stage3c/inventory-eval-scenarios.js'), TOOL_SHA = 'f9babf183ebbaf17fd5e5c94b25f799cc680db06cab682de76ef709e091c7005';
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; }, APPD = path.resolve(arg('--app') || ''), OUT = arg('--out');
const src = fs.readFileSync(TOOL, 'utf8'); if (crypto.createHash('sha256').update(src).digest('hex') !== TOOL_SHA) { console.error('tool hash mismatch'); process.exit(3); }
const OLD_DIM = 'const DIM = [30, 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31];', CAL = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2025, 11 + i, 0)).getUTCDate());
const once = (s, a, b) => { if (s.split(a).length !== 2) { console.error('expected one occurrence: ' + a); process.exit(4); } return s.replace(a, b); };
function run(lt, dim, dailySeed, bootSeed) {
  let c = once(src, "APP = path.join(__dirname, '..', '..')", 'APP = ' + JSON.stringify(APPD));
  if (dim === 'calendar') c = once(c, OLD_DIM, 'const DIM = ' + JSON.stringify(CAL) + ';');
  c = once(c, 'const r = rng(1000 + k), d = [];', 'const r = rng(' + dailySeed + ' + k), d = [];');
  c = once(c, 'const rb = rng(20261128)', 'const rb = rng(' + bootSeed + ')');
  let printed = ''; const log = console.log; console.log = s => { printed += s + '\n'; }; const argv = process.argv; process.argv = [argv[0], TOOL, String(lt)];
  try { const m = new Module(TOOL, module); m.filename = TOOL; m.paths = Module._nodeModulePaths(path.dirname(TOOL)); m._compile(c, TOOL); } finally { console.log = log; process.argv = argv; }
  const o = JSON.parse(printed), f = o.segments['Fast & steady'];
  return { leadDays: lt, monthLengths: dim, dailySeed, bootSeed, ratio: f.stockRatioAtEqualAvailability, ci95: f.ci95, verdict: f.verdict,
    otherVerdicts: Object.fromEntries(Object.entries(o.segments).filter(([k]) => k !== 'Fast & steady').map(([k, v]) => [k, v.verdict])) };
}
if (CAL.join() !== '30,31,31,28,31,30,31,30,31,31,30,31') { console.error('calendar check failed: ' + CAL); process.exit(5); }
const rows = [];
for (const lt of [30, 60]) for (const dim of ['approved', 'calendar']) {
  for (const d of [1000, 2000, 3000, 4000, 5000]) rows.push(run(lt, dim, d, 20261128));
  for (const b of [1, 2]) rows.push(run(lt, dim, 1000, b));
}
const sum = {}; rows.forEach(r => { const k = r.leadDays + 'd ' + r.monthLengths, s = sum[k] = sum[k] || { runs: 0, superior: 0, nonInferior: 0, other: 0, upperBounds: [], ratios: [] };
  s.runs++; if (/^superior/.test(r.verdict)) s.superior++; else if (/^non-inferior/.test(r.verdict)) s.nonInferior++; else s.other++; s.upperBounds.push(r.ci95 && r.ci95.hi); s.ratios.push(r.ratio); });
fs.writeFileSync(OUT, JSON.stringify({ what: 'Fast & steady verdict across equally valid replay seeds, old and calendar month lengths (SYNTHETIC; not an evaluation of record)', summary: sum, runs: rows }, null, 1) + '\n');
console.log(JSON.stringify(sum, null, 1));
