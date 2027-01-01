// The build summary is stored as JSON (files.summary_json) and read back for SCIE Monitor history, the owner case page and the quality
// score. It used to be cut at 60,000 characters with String.slice, which would store invalid JSON (and silently lose the report from
// Monitor history) once a summary grew past that. Instead, when it is too long, the bulky owner-only lists are shortened first, then the
// product lists inside findings, and the summary records what was trimmed. The result is always valid JSON within the limit.
export function fitSummary(summary, limit = 60000) {
  let s = JSON.stringify(summary); if (s.length <= limit) return s;
  const o = JSON.parse(s), trimmed = [];
  const steps = [
    () => { if (o.demandTrends && Array.isArray(o.demandTrends.items) && o.demandTrends.items.length > 20) { o.demandTrends.items = o.demandTrends.items.slice(0, 20); return 'demand trends to 20'; } },
    () => { if (o.arrivalRisk && Array.isArray(o.arrivalRisk.items) && o.arrivalRisk.items.length > 20) { o.arrivalRisk.items = o.arrivalRisk.items.slice(0, 20); return 'arrival risk to 20'; } },
    () => { if (o.materialArrival && Array.isArray(o.materialArrival.items) && o.materialArrival.items.length > 20) { o.materialArrival.items = o.materialArrival.items.slice(0, 20); return 'material arrival to 20'; } },
    () => { if (o.supplierBehaviour && Array.isArray(o.supplierBehaviour.behaviours) && o.supplierBehaviour.behaviours.length > 20) { o.supplierBehaviour.behaviours = o.supplierBehaviour.behaviours.slice(0, 20); return 'supplier behaviours to 20'; } },
    () => { if (Array.isArray(o.alternatives) && o.alternatives.length > 30) { o.alternatives = o.alternatives.slice(0, 30); return 'alternative suppliers to 30'; } },
    () => { if (Array.isArray(o.findingsDetail) && o.findingsDetail.some(f => (f.products || []).length > 50)) { o.findingsDetail.forEach(f => { if ((f.products || []).length > 50) f.products = f.products.slice(0, 50); }); return 'products per finding to 50'; } },
    () => { if (o.changeSnap && Array.isArray(o.changeSnap.items) && o.changeSnap.items.length > 40) { o.changeSnap.items = o.changeSnap.items.slice(0, 40); o.changeSnap.kept = 40; return 'change snapshot to 40 products'; } },
    () => { let n = 0; for (const k of ['demandTrends', 'arrivalRisk', 'materialArrival', 'supplierBehaviour', 'shadowInsights', 'alternatives']) if (o[k] != null) { o[k] = null; n++; } return n ? 'owner-only checks left out' : undefined; },
    () => { if (Array.isArray(o.findings) && o.findings.length > 40) { o.findings = o.findings.slice(0, 40); return 'findings list to 40'; } },
  ];
  for (const step of steps) { const t = step(); if (t) trimmed.push(t); o.trimmed = trimmed; s = JSON.stringify(o); if (s.length <= limit) return s; }
  // last resort: the fields every reader needs, never a cut string
  const keep = { trimmed: trimmed.concat('only the essential fields kept'), reportKind: o.reportKind || null, findingsDetail: Array.isArray(o.findingsDetail) ? o.findingsDetail.slice(0, 20).map(f => ({ id: f.id, tier: f.tier, title: f.title, stake: f.stake, kind: f.kind, products: (f.products || []).slice(0, 10) })) : null, metrics: o.metrics || null, qc: o.qc || null };
  return JSON.stringify(keep);
}
