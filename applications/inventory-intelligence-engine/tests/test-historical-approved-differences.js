// Round 8 recovery (owner authorisation 30 Nov 2026, item 2): tests the approved-difference rules used by the historical comparison
// tests (historical-approved-differences.js) WITHOUT the historical trees, so the rules are checked in every environment, including CI.
// Each rule must accept exactly the approved difference and reject anything else.
const fs = require('fs'), path = require('path'), H = require('./historical-approved-differences.js');
let pass = 0, fail = 0; const ok = (c, m) => { c ? (pass++, process.env.VERBOSE && console.log('PASS:', m)) : (fail++, console.log('FAIL:', m)) };
const clone = o => JSON.parse(JSON.stringify(o));

// ---- F: fixture selection
ok(H.V06_FIXTURES.length === 17, 'F1 the v0.6 fixture set names 17 workbooks (' + H.V06_FIXTURES.length + ')');
ok(H.V06_FIXTURES.every(f => fs.existsSync(path.join(__dirname, 'fixtures', f))), 'F2 every named fixture exists');
ok(!H.V06_FIXTURES.some(f => /F19|corrupt|import-v1|forecast-gaps/.test(f)), 'F3 the corrupt import fault and the forecast-gaps fixture are not in the historical set');
ok(/F19-corrupt-xlsx[^\n]*FILE_UNREADABLE/.test(fs.readFileSync(path.join(__dirname, 'test-import-mapping.js'), 'utf8')), 'F4 the deliberately corrupt workbook F19 stays covered by test-import-mapping.js (FILE_UNREADABLE)');
ok(fs.existsSync(path.join(__dirname, 'fixtures/import-v1/faults/F19-corrupt-xlsx/items.xlsx')), 'F5 the F19 fixture itself is still present');

// ---- R: result comparison (synthetic old/new results)
const item = (id, extra) => Object.assign({id, m: 10, ss: 5, rop: 9, cover: 30, cum: 50, tr: 'Stable'}, extra || {});
const add = (o, part) => { for (const k of H.NEW_RESULT_FIELDS[part]) o[k] = null; return o };
const OLD = {fg: [item('F1'), item('WF-I957')], rm: [...H.WILLOW.issue20Materials.map(id => item(id)), item('ing 021'), item('R9')], tot: {value: 100}};
const nowOf = o => ({fg: o.fg.map(x => add(clone(x), 'fg')), rm: o.rm.map(x => add(clone(x), 'rm')), tot: clone(o.tot)});
let N = nowOf(OLD);
ok(H.compareResults(N, OLD, false).length === 0, 'R1 identical values with exactly the approved added fields: no difference');
{const n = clone(N); n.fg[0].ss = 6; ok(H.compareResults(n, OLD, false).length === 1, 'R2 a changed value on an old field is reported')}
{const n = clone(N); n.fg[0].newThing = 1; ok(H.compareResults(n, OLD, false).some(d => /added fields/.test(d)), 'R3 an unapproved new field is reported')}
{const n = clone(N); delete n.rm[0].uncomm; ok(H.compareResults(n, OLD, false).some(d => /added fields/.test(d)), 'R4 a missing approved field is reported')}
{const n = clone(N); delete n.fg[0].tr; ok(H.compareResults(n, OLD, false).some(d => /removed/.test(d)), 'R5 a removed old field is reported')}
{const n = clone(N); n.tot.value = 101; ok(H.compareResults(n, OLD, false).some(d => /^tot\./.test(d)), 'R6 a changed total is reported')}
{const n = clone(N); n.rm.pop(); ok(H.compareResults(n, OLD, false).some(d => /item count/.test(d)), 'R7 a missing item is reported')}
// Willow
const W = clone(N); W.rm.forEach(x => { if (H.WILLOW.issue20Materials.includes(x.id)) { x.m = 11; x.cover = 31 } x.cum = 49 }); W.fg[1].tr = 'Rising';
ok(H.compareResults(W, OLD, true).length === 0, 'R8 Willow: the 12 issue-20 materials, the ABC cumulative share and WF-I957 trend may differ');
ok(H.compareResults(W, OLD, false).length > 0, 'R9 the same differences on a non-Willow file are reported');
{const n = clone(W); n.rm.find(x => x.id === 'ing 021').m = 99; ok(H.compareResults(n, OLD, true).some(d => /ing 021/.test(d)), 'R10 Willow: a change on ing 021 (not an issue-20 material) is reported')}
{const n = clone(W); n.fg[1].ss = 1; ok(H.compareResults(n, OLD, true).some(d => /WF-I957 ss/.test(d)), 'R11 Willow: a gap product changes only its trend; any other field is reported')}
{const n = clone(W); n.fg[0].tr = 'X'; ok(H.compareResults(n, OLD, true).some(d => /F1 tr/.test(d)), 'R12 Willow: another product\'s trend change is reported')}
{const n = clone(W); n.tot.value = 1; ok(H.compareResults(n, OLD, true).some(d => /^tot\./.test(d)), 'R13 Willow: totals must still be identical')}
{const n = clone(W); n.rm[0].m = 10; ok(H.compareResults(n, OLD, true).some(d => /of the 12 issue-20/.test(d)), 'R14 Willow: if the approved change is absent (list stale), it is reported')}

// ---- D: data-quality findings
const dqOld = [{sev: 'Low', msg: 'a'}, ...H.WILLOW.dqRemoved], dqNew = [{sev: 'Low', msg: 'a'}, ...H.WILLOW.dqAdded];
ok(H.compareDq(clone(dqOld), clone(dqOld), false).length === 0, 'D1 identical findings: no difference');
ok(H.compareDq(dqNew, dqOld, true).length === 0, 'D2 Willow: exactly the five approved findings out and in');
ok(H.compareDq(dqNew, dqOld, false).length === 1, 'D3 the same change on a non-Willow file is reported');
ok(H.compareDq(dqNew.slice(0, -1), dqOld, true).length === 1, 'D4 Willow: one approved finding missing is reported');
ok(H.compareDq([...dqNew, {sev: 'High', msg: 'extra'}], dqOld, true).length === 1, 'D5 Willow: an extra finding is reported');
{const d = clone(dqNew); d[2].ex = '2, 15'; ok(H.compareDq(d, dqOld, true).length === 1, 'D6 Willow: a different example list is reported')}

// ---- S: screen reversals
const pfNew = '<td class="l">No delay if ordered today (arrives ~6d before start)</td><td class="l">No delay if ordered today (arrives ~12d before start)</td>';
ok(H.legacyScreen('Production feasibility', pfNew) === '<td class="l">Likely: ~-6d</td><td class="l">Likely: ~-12d</td>', 'S1 N1: "No delay if ordered today (arrives ~N d before start)" reverses to "Likely: ~-N d" with the same N');
ok(H.legacyScreen('Production feasibility', '<td>Likely: ~3d</td>') === '<td>Likely: ~3d</td>', 'S2 N1: a positive delay is left as it is');
const exNew = '<div class="card"><div class="k"><div><b>2</b><span>Items listed as excess, slow, obsolete, no-demand or Not Assessed</span></div><div><b>£90</b><span>Uncommitted stock value: stock not promised to orders, at unit cost</span></div><div><b>£100</b><span>Physical stock value</span></div><div><b>£7</b><span>Potential excess value</span></div></div><p class="note">Only stock not committed to orders can be dead stock. Detail.</p><p class="note">Months note.</p><div class="w"><table><tr><th>Item</th><th>Uncommitted</th><th>Stock detail</th><th>Value</th></tr><tr><td>A</td><td>1,872</td><td class="l">Physical 1,882 · Allocated 10 · Usable 1,882</td><td>£1</td></tr><tr><td>B</td><td>5</td><td class="l">Physical 3 · Allocated 1 · Usable 6</td><td>£2</td></tr></table></div></div>';
const exOld = '<div class="card"><p class="note">Months note.</p><p>2 items, on-hand £100, potential excess £7.</p><div class="w"><table><tr><th>Item</th><th>Qty</th><th>Value</th></tr><tr><td>A</td><td>1,882</td><td>£1</td></tr><tr><td>B</td><td>3</td><td>£2</td></tr></table></div></div>';
ok(H.legacyScreen('Excess & dead stock', exNew) === exOld, 'S3 B1: the Excess screen reverses exactly to the old summary line and Qty column (physical stock)');
ok(H.legacyScreen('Excess & dead stock', exNew.replace('<td>1,872</td>', '<td>1,873</td>')) === null, 'S4 B1: a row breaking Uncommitted = max(Physical, Usable) - Allocated is rejected');
ok(H.legacyScreen('Excess & dead stock', exNew.replace('Physical stock value', 'Stock value')) === null, 'S5 B1: a screen without the approved summary boxes is rejected');
const mrpNew = 'x</div></div>\n \n <p class="note"><b>Workbook data:</b> y';
ok(H.legacyScreen('MRP', mrpNew) === 'x</div></div>\n <p class="note"><b>Workbook data:</b> y', 'S6 X1: the one blank line in MRP is removed exactly');
ok(H.legacyScreen('MRP', mrpNew + mrpNew) === null && H.legacyScreen('MRP', 'x</div></div>\n <p class="note"><b>Workbook data:</b> y') === null, 'S7 X1: MRP without exactly one approved blank line is rejected');
ok(H.legacyScreen('Materials', '<b>same</b>') === '<b>same</b>', 'S8 a screen with no approved change is compared unchanged');

// ---- U: the four historical tests use these rules (a test that walks the fixtures folder again would reach F19)
for (const t of ['test-fglt-note.js', 'test-forecast-conf.js', 'test-phase1.js', 'test-uom.js']) {
  const s = fs.readFileSync(path.join(__dirname, t), 'utf8');
  ok(/historical-approved-differences\.js/.test(s) && !/readdirSync\(d\)\)\{const p=path\.join\(d,f\)/.test(s), 'U ' + t + ' uses the named fixtures and approved-difference rules (no folder walk)');
}
console.log(`test-historical-approved-differences: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
