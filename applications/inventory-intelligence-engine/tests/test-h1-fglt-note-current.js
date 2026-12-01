// H1 current-behaviour subset (Stage 3B readiness, 22 Nov 2026). See stage3-design/stage3b-readiness/HISTORICAL-TESTS-DISPOSITION.md.
// Runs checks N1-N3 of the protected test-fglt-note.js: the finished-goods fixed-production-time caveat is shown on the
// Reorder policy, Finished goods and Settings screens. Before this subset, no running test checked that caveat.
// Removed: the Phase 2 engine load (line 6, OLD only) and the comparison loop C0-C3 (lines 9-19), which need the
// unavailable v0.6 Phase 2 tree. C0-C3 remain unverified historical evidence. Expected: 3 checks.
// Round 8 final recovery (30 Nov 2026, owner authorisation item 2): test-fglt-note.js was updated (fixtures named, approved differences checked exactly) with its original line layout kept. Re-pinned to the new hash (previous 9d4742876316032c); the expected start text was updated only for lines 14-16, whose comparison code changed. The same lines (9-19) and the same 4 comparison checks are removed; N1-N3 run unchanged.
require('./historical-subset.js')({
  file:'test-fglt-note.js',
  sha256:'d32ace9f01285f54ee2b3e7bd6b1a210d305dcb6885a09721c7522c2d9ef3cdc',
  remove:[[9, 19, ["const strip=h=>SENT.reduce((s,t)=>s.spli", "const vals=R=>JSON.stringify({fg:R.fg,rm", "let shown=0;", "for(const fx of FX){const wb=XLSX.readFi", " for(const pol of [0,1]){try{a=NEW.go(wb", "  {const d=HAD.compareResults(a,b,willow", "  {const d=HAD.compareDq(a.dq,b.dq,willo", "   ok(!d.length,'C3 '+nm+' policy '+pol+", "  const tabs=NEW.tabs();let same=0,diff=", "  ok(!diff.length,'C2 '+nm+' policy '+po", " if(err)ok(true,'C0 '+nm+': does not ana"]]],
  removedOk:4,
  replace:[["const NEW=load(path.join(__dirname,'..')),OLD=load(process.env.PHASE2||'/mnt/user-data/outputs/inventory-intelligence-engine-c4-phase2');","const NEW=load(path.join(__dirname,'..'));"]],
  label:'test-h1-fglt-note-current'
});
