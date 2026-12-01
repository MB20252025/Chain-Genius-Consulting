// A1 CALENDAR-CORRECT EVALUATION, evaluator version "a1-calendar-v1" (29 Nov 2026). SEPARATE from the approved A1 evaluation; NOT APPROVED.
// SYNTHETIC DATA ONLY (the Stage 3C held-out library, seed 20261205), as in the approved evaluation.
//
// What it does. It runs the PROTECTED tool tests/stage3c/inventory-eval-scenarios.js (which wrote the approved A1 outputs
// stage3-design/stage3c/phase2/inventory-eval-v4-30d.json and -60d.json) WITHOUT modifying the file on disk:
//   1. reads the tool's source and refuses to run unless its SHA-256 equals TOOL_SHA (the hash protected in tests/checksums.txt);
//   2. in memory only, replaces exactly one line, the hand-typed month lengths
//        const DIM = [30, 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31];
//      with the calendar lengths of the replayed months, computed from the calendar (Date.UTC), never typed by hand;
//   3. in memory only, points the tool's engine folder (APP) at --app (so the same engine as the approved outputs can be used);
//   4. runs it and writes its JSON with a "provenance" block (evaluator version, hashes of this file, the tool and every engine file,
//      the replacement made, the month lengths and the months they belong to, lead time, node and xlsx versions).
// --asis skips step 2 and writes the tool's output unchanged (no provenance block): it must reproduce the approved outputs byte for
// byte, which proves the wrapper itself changes nothing else.
// Deterministic: fixed seeds inside the tool; no clock in the output.
// The replayed months: the library series are 36 months ending October 2026 (make-library-workbook.js), the policies are set on months
// 1-24 and months 25-36 are replayed, i.e. November 2025 - October 2026. (The tool's comment says "Nov 2026 .. Oct 2027"; both
// periods have the same month lengths, 2026 and 2027 not being leap years, so the correction is the same either way.)
// Usage: node inventory-eval-calendar.js <leadDays> --app <folder containing js/> [--asis] --out <file>
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), Module = require('module');
const VERSION = 'a1-calendar-v1', TOOL = path.resolve(__dirname, '../../../../tests/stage3c/inventory-eval-scenarios.js');
const TOOL_SHA = 'f9babf183ebbaf17fd5e5c94b25f799cc680db06cab682de76ef709e091c7005';
const OLD_DIM = 'const DIM = [30, 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31];', OLD_APP = "APP = path.join(__dirname, '..', '..')";
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const LT = process.argv.slice(2).find(a => /^\d+$/.test(a)) || '30', APPD = path.resolve(arg('--app') || ''), OUT = arg('--out'), ASIS = process.argv.includes('--asis');
if (!arg('--app') || !OUT || !fs.existsSync(path.join(APPD, 'js', 'forecasting.js'))) { console.error('usage: node inventory-eval-calendar.js <leadDays> --app <folder containing js/> [--asis] --out <file>'); process.exit(2); }
const sha = b => crypto.createHash('sha256').update(b).digest('hex'), src = fs.readFileSync(TOOL, 'utf8');
if (sha(src) !== TOOL_SHA) { console.error('refusing to run: ' + TOOL + ' has SHA-256 ' + sha(src) + ', expected ' + TOOL_SHA); process.exit(3); }
const once = (s, a, b) => { const n = s.split(a).length - 1; if (n !== 1) { console.error('expected exactly one occurrence of: ' + a + ' (found ' + n + ')'); process.exit(4); } return s.replace(a, b); };
const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(2025, 10 + i, 1)); return { month: d.toISOString().slice(0, 7), days: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate() }; });
const DIM = months.map(m => m.days), NEW_DIM = 'const DIM = ' + JSON.stringify(DIM).replace(/,/g, ', ') + '; /* a1-calendar-v1: calendar lengths, Nov 2025 - Oct 2026 */';
let code = once(src, OLD_APP, 'APP = ' + JSON.stringify(APPD)); if (!ASIS) code = once(code, OLD_DIM, NEW_DIM);
let printed = ''; const log = console.log; console.log = s => { printed += s + '\n'; };
const argv = process.argv; process.argv = [argv[0], TOOL, LT];
const m = new Module(TOOL, module); m.filename = TOOL; m.paths = Module._nodeModulePaths(path.dirname(TOOL)); m._compile(code, TOOL);
console.log = log; process.argv = argv;
if (ASIS) { fs.writeFileSync(OUT, printed); log('as-is output written: ' + OUT); process.exit(0); }
const o = JSON.parse(printed), eng = ['calculations.js', 'forecasting.js', 'app.js', 'excel-import.js', 'engine/engine-api.js'];
o.provenance = { evaluator: VERSION, status: 'SEPARATE calendar-correct A1 evaluation; NOT APPROVED; the approved A1 evaluation and outputs are unchanged', synthetic: true,
  wrapper: { file: 'stage3-design/stage3c/phase2/a1-calendar/inventory-eval-calendar.js', sha256: sha(fs.readFileSync(__filename)) },
  tool: { file: 'tests/stage3c/inventory-eval-scenarios.js', sha256: TOOL_SHA, modifiedOnDisk: false },
  inMemoryReplacements: [{ from: OLD_DIM, to: NEW_DIM }, { from: OLD_APP, to: 'APP = <engine folder given by --app>' }],
  replayedMonths: months, monthLengthsUsed: DIM, monthLengthsInApprovedTool: [30, 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31],
  engine: Object.fromEntries(eng.map(f => [f, sha(fs.readFileSync(path.join(APPD, 'js', f)))])), leadDays: +LT, node: process.version, xlsx: require('xlsx').version };
fs.writeFileSync(OUT, JSON.stringify(o, null, 1) + '\n'); log('calendar-correct output written: ' + OUT);
