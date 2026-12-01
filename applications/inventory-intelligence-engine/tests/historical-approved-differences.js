// Approved differences between the v0.7 engine and the protected v0.6 candidates (owner authorisation, 30 Nov 2026,
// "Round 8 – Final Historical Test Recovery and Registry Corrections", item 2).
//
// The historical comparison tests (test-phase1 1e, test-uom U11, test-fglt-note, test-forecast-conf) were written in v0.6 to
// prove "this phase changed X and NOTHING else" against the previous candidate. Since then, approved v0.7 changes (Tags 5 and 6)
// have changed some screens, export columns and Willow values. This file lists exactly those changes, so the tests can:
//   1. keep comparing EVERYTHING else exactly (any other difference still fails), and
//   2. check that each approved difference is precisely the approved one (no more, no less).
// Nothing here is a general tolerance. Each entry names its approval. Evidence: stage3-design/stage3c/phase2/
// ROUND8-FINAL-HISTORICAL-RECOVERY.md and fading-stage1/round8/historical/.
'use strict';

// The fixtures the tests were written and accepted against (the v0.6 set: unchanged from v0.6 to Tag-4, when all four tests
// passed in full). Later fixtures were added for other purposes, e.g. import-v1/faults/F19-corrupt-xlsx (deliberately corrupt;
// covered by test-import-mapping.js, which expects FILE_UNREADABLE) and forecast-gaps (missing months; covered by
// test-x1-wp5/wp6 and the Stage 3B gap tests). They are therefore named, not discovered by walking the folder.
const V06_FIXTURES = [
  'edge/scenario-combined.xlsx', 'edge/scenario-dupexact.xlsx', 'edge/scenario-dupkey.xlsx', 'edge/scenario-multiline.xlsx',
  'edge/scenario-overrec.xlsx', 'edge/scenario-overshort.xlsx', 'edge/scenario-partial.xlsx', 'edge/scenario-posupconflict.xlsx',
  'edge/scenario-splitline.xlsx', 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx', 'structure/scenario-willow.xlsx',
  'suppliers/scenario-allfuture.xlsx', 'suppliers/scenario-nohist.xlsx', 'suppliers/scenario-nopo.xlsx', 'suppliers/scenario-s0.xlsx',
  'suppliers/scenario-three.xlsx', 'suppliers/scenario-unknown.xlsx'];

// New result fields per item (X1 numeric integrity, accepted 21 Nov 2026 (a4e05e8); Tag-6 B1 'uncomm'). Fields that existed in the
// old version are still compared exactly; these are additions only. The tests require the set of added fields to be EXACTLY this.
const NEW_RESULT_FIELDS = {
  fg: ['assess', 'costZero', 'gap', 'hc', 'na', 'naD', 'naP', 'naR', 'naSS', 'naWhy', 'uncomm'],
  rm: ['assess', 'bomInc', 'costZero', 'hc', 'mPart', 'na', 'naD', 'naP', 'naR', 'naSS', 'naWhy', 'uncomm', 'useNA']};

// New export columns (Tag-6 B1: Usable, Uncommitted; X1 owner option (a): Assessment, AssessmentReason). The old columns keep
// their order and values; the tests require the added columns to be exactly these.
const EXPORT_ADDED_COLUMNS = {
  ENG_FG: ['Usable', 'Uncommitted', 'Assessment', 'AssessmentReason'],
  ENG_RM: ['Usable', 'Uncommitted', 'Assessment', 'AssessmentReason']};

// Screen changes, reversed exactly: each function turns today's screen back into the old layout. The test then requires the
// result to be byte-identical to the old screen. A function returns null when today's screen does not have the approved form, or
// breaks the rule it documents, so the comparison fails.
const fmtInt = s => +String(s).replace(/,/g, '');
const LEGACY_SCREEN = {
  // N1 (Stage 3, accepted at Tag-6 as registry item R-09 with test-shortage-delay.js): a non-positive delay used to read
  // "Likely: ~-N d"; it now reads "No delay if ordered today (arrives ~N d before start)". Same N.
  'Production feasibility': h => h.replace(/No delay if ordered today \(arrives ~(\d+)d before start\)/g, (m, n) => 'Likely: ~-' + n + 'd'),
  // Tag-6 B1 (Option C view: four stock quantities; A1/A3). The old summary line and the Qty column are rebuilt from the new KPI
  // boxes and the "Physical" figure; every row must obey Uncommitted = max(Physical, Usable) - Allocated.
  'Excess & dead stock': h => {
    const k = h.match(/^<div class="card"><div class="k"><div><b>([\d,]+)<\/b><span>Items listed as excess, slow, obsolete, no-demand or Not Assessed<\/span><\/div><div><b>([^<]+)<\/b><span>Uncommitted stock value: stock not promised to orders, at unit cost<\/span><\/div><div><b>([^<]+)<\/b><span>Physical stock value<\/span><\/div><div><b>([^<]+)<\/b><span>Potential excess value<\/span><\/div><\/div>(<p class="note">Only stock not committed to orders can be dead stock\.[^]*?<\/p>)(<p class="note">[^]*?<\/p>)/);
    if (!k) return null;
    let out = '<div class="card">' + k[6] + '<p>' + k[1] + ' items, on-hand ' + k[3] + ', potential excess ' + k[4] + '.</p>' + h.slice(k[0].length);
    out = out.replace('<th>Uncommitted</th><th>Stock detail</th>', '<th>Qty</th>');
    let bad = 0;
    out = out.replace(/<td>([^<]*)<\/td><td class="l">Physical ([\d,.-]+) · Allocated ([\d,.-]+) · Usable ([\d,.-]+)<\/td>/g, (m, unc, ph, al, us) => {
      if (fmtInt(unc) !== Math.max(fmtInt(ph), fmtInt(us)) - fmtInt(al)) bad++;
      return '<td>' + ph + '</td>'});
    return bad ? null : out},
  // X1 (a4e05e8): an empty notice slot adds one blank line before the "Workbook data" note; the visible text is unchanged.
  'MRP': h => { const a = '</div></div>\n \n <p class="note"><b>Workbook data:</b>', b = '</div></div>\n <p class="note"><b>Workbook data:</b>';
    return h.split(a).length === 2 ? h.replace(a, b) : null}};

// Willow (structure/scenario-willow.xlsx) only. X1 (accepted 21 Nov 2026), Appendix C issue 20: raw-material usage used to sum
// the parent products by row position, not by month, so a parent with a missing month shifted the months. Fixed in WP6
// (calendar-aligned). Predicted in X1-TASK3-REPORT.md ("12 Willow raw materials changed usage"), accepted at Tag-6 (A5).
// The 12 are exactly the multi-parent materials of the 6 products with internal gaps; ing 021 (single parent) cannot be shifted.
const WILLOW = {
  file: 'structure/scenario-willow.xlsx',
  gapProducts: ['WF-B330', 'WF-E110', 'WF-F355', 'WF-I957', 'WF-K343', 'WF-N525'],
  issue20Materials: ['ing 001', 'ing 002', 'ing 004', 'ing 005', 'ing 006', 'ing 009', 'ing 011', 'ing 013', 'ing 015', 'ing 017', 'ing 018', 'ing 020'],
  // Fields allowed to differ OUTSIDE the 12: the ABC cumulative share is a running share of total annual value, so it moves on every
  // material when any annual value moves; WF-I957's trend follows its calendar-aligned history (X1 WP6, a gap product).
  rmAnyItemFields: ['cum'], fgFields: {'WF-I957': ['tr']},
  exportRmAnyItemColumns: ['ABC cum%'],
  // Data quality: exactly these five findings leave and these five arrive (identical against Phase 1 final and Phase 2).
  //  - Notes reclassification: Phase 3 item 2 (already allowed by the original tests);
  //  - Received_Qty / Received_Date rows, "Inconsistent PO dates" gone, short receipts 19 -> 11: DR-4, empty text is missing
  //    (owner decision A4, Tag-6, load-bearing; IMPORT-V1-DIFFERENCE-REGISTER.md);
  //  - over-production warning: F-A2 KEEP (STAGE3-CHANGE-REGISTER.md; Tag-6 B3).
  dqRemoved: [
    {sev: 'Medium', kind: 'Data quality', sheet: 'Inventory', msg: 'Missing values in Notes', ex: '2, 3, 4, 5, 6, 7'},
    {sev: 'Medium', kind: 'Data quality', sheet: 'Purchase Orders', msg: 'Missing values in Received_Qty', ex: '2, 3, 4, 5, 6, 7'},
    {sev: 'Medium', kind: 'Data quality', sheet: 'Purchase Orders', msg: 'Missing values in Received_Date', ex: '2, 3, 4, 5, 6, 7'},
    {sev: 'High', kind: 'Data quality', sheet: 'Purchase Orders', msg: 'Inconsistent PO dates', ex: 'wf-po-1000, wf-po-1013, wf-po-1022, wf-po-1024, wf-po-1036, wf-po-1050'},
    {sev: 'Low', kind: 'Operational', sheet: 'Purchase Orders', msg: '19 POs received short', ex: 'wf-po-1000, wf-po-1001, wf-po-1002, wf-po-1013, wf-po-1015, wf-po-1019'}],
  dqAdded: [
    {sev: 'Medium', kind: 'Data quality', sheet: 'Inventory', msg: 'Column Notes contains no values (every cell in the column is empty)', ex: ''},
    {sev: 'Medium', kind: 'Data quality', sheet: 'Purchase Orders', msg: 'Missing values in Received_Qty', ex: '2, 15, 24, 26, 38, 52'},
    {sev: 'Medium', kind: 'Data quality', sheet: 'Purchase Orders', msg: 'Missing values in Received_Date', ex: '2, 15, 24, 26, 38, 52'},
    {sev: 'Low', kind: 'Operational', sheet: 'Purchase Orders', msg: '11 POs received short', ex: 'wf-po-1001, wf-po-1002, wf-po-1015, wf-po-1019, wf-po-1023, wf-po-1037'},
    {sev: 'Medium', kind: 'Data quality', sheet: 'Production Orders', msg: 'Completed quantity exceeds planned quantity (over-production, or a keying error): please check', ex: 'WO501 (1802 of 1787), WO507 (1564 of 1556), WO508 (1317 of 1303), WO511 (1143 of 1138), WO521 (1879 of 1848), WO523 (1157 of 1152)'}],
  // Screens that show the 12 materials' values or the gap products' forecasts, and so cannot be identical for Willow. Every other
  // screen must still be identical; the values behind these screens are checked item by item above.
  valueScreens: ['Health', 'Materials', 'MRP', 'Excess & dead stock', 'Reorder policy', 'Demand forecast']};

const J = v => JSON.stringify(v, (k, x) => typeof x === 'number' && !isFinite(x) ? String(x) : x);

// Compare two analyse() results. Returns a list of unexpected differences (empty = only approved differences).
// isWillow: apply the Willow entries. requireWillowChange: also fail if the approved Willow change is absent (stale list).
function compareResults(a, b, isWillow) {
  const bad = [], A = JSON.parse(J(a)), B = JSON.parse(J(b)), I12 = new Set(WILLOW.issue20Materials);
  let willowUsageChanged = 0;
  for (const part of ['fg', 'rm']) {
    if (A[part].length !== B[part].length) { bad.push(part + ': item count ' + B[part].length + ' -> ' + A[part].length); continue }
    const want = J([...NEW_RESULT_FIELDS[part]].sort()), wrongAdded = [];
    A[part].forEach((x, i) => {
      const y = B[part][i];
      if (x.id !== y.id) { bad.push(part + ' row ' + i + ': ' + y.id + ' -> ' + x.id); return }
      const added = Object.keys(x).filter(k => !(k in y)).sort();   // checked per item: every item has exactly the approved new fields
      if (J(added) !== want) wrongAdded.push(x.id + ' [' + added.join(',') + ']');
      for (const k of Object.keys(y)) {
        if (!(k in x)) { bad.push(part + '.' + k + ' removed (' + x.id + ')'); continue }
        if (J(x[k]) === J(y[k])) continue;
        const ok = isWillow && (part === 'rm' ? (I12.has(x.id) || WILLOW.rmAnyItemFields.includes(k)) : (WILLOW.fgFields[x.id] || []).includes(k));
        if (!ok) bad.push(part + ' ' + x.id + ' ' + k + ': ' + J(y[k]).slice(0, 40) + ' -> ' + J(x[k]).slice(0, 40));
        else if (part === 'rm' && k === 'm' && I12.has(x.id)) willowUsageChanged++;
      }
    });
    if (wrongAdded.length) bad.push(part + ' added fields differ from the approved ' + NEW_RESULT_FIELDS[part].join(',') + ' on ' + wrongAdded.length + ' item(s): ' + wrongAdded.slice(0, 3).join('; '));
  }
  for (const k of new Set([...Object.keys(A.tot), ...Object.keys(B.tot)])) if (k in B.tot && J(A.tot[k]) !== J(B.tot[k])) bad.push('tot.' + k + ' ' + J(B.tot[k]) + ' -> ' + J(A.tot[k]));
  if (isWillow && willowUsageChanged !== WILLOW.issue20Materials.length) bad.push('Willow: ' + willowUsageChanged + ' of the 12 issue-20 materials changed usage (approved change missing or different)');
  return bad;
}
// Data-quality findings: identical, or (Willow only) exactly the approved five out / five in.
function compareDq(a, b, isWillow) {
  const ja = a.map(d => J(d)), jb = b.map(d => J(d));
  if (J(ja) === J(jb)) return [];
  const added = a.filter((d, i) => !jb.includes(ja[i])).map(d => J(d)).sort(), removed = b.filter((d, i) => !ja.includes(jb[i])).map(d => J(d)).sort();
  if (isWillow && J(added) === J(WILLOW.dqAdded.map(d => J(d)).sort()) && J(removed) === J(WILLOW.dqRemoved.map(d => J(d)).sort())) return [];
  return ['data quality: +' + added.length + ' / -' + removed.length + ': ' + added.concat(removed).join(' | ').slice(0, 300)];
}
// Turn today's screen into the old layout (unchanged if the screen has no approved change).
const legacyScreen = (tab, html) => LEGACY_SCREEN[tab] ? LEGACY_SCREEN[tab](html) : html;

module.exports = {V06_FIXTURES, NEW_RESULT_FIELDS, EXPORT_ADDED_COLUMNS, LEGACY_SCREEN, WILLOW, compareResults, compareDq, legacyScreen};
