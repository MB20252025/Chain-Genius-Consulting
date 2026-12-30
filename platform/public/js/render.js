// The report renderer's first step (see src/lib/report-render.js): fetch the case's files and matching with the render token,
// and build the workbook SCIE analyses, exactly as the consultant's "Open in SCIE" does (CGIntake). Nothing is stored.
(function (G) {
  'use strict';
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  async function get(path, token, as) {
    const r = await fetch(path, { headers: { 'X-CG-Render': token }, credentials: 'omit' });
    if (!r.ok) { let m = 'HTTP ' + r.status; try { m = (await r.json()).error || m; } catch (e) { /* not JSON */ } throw new Error(m); }
    return as === 'buf' ? r.arrayBuffer() : r.json();
  }
  async function prepare(token) {
    const job = await get('/api/render/job', token), files = [];
    for (const f of job.files) files.push({ name: f.name, buf: await get('/api/render/file/' + encodeURIComponent(f.id), token, 'buf') });
    if (!files.length) throw new Error('This assessment has no data files.');
    const I = G.CGIntake, { wb } = I.combine(files), m = job.mapping, stock = (I.STOCK_PACKAGES || []).includes(job.case.package);
    // a Stock package is analysed as products only, whatever was ticked (30 Dec 2026): see CGIntake.stockScope
    const opts = Object.assign({}, (m && m.result && m.result.opts) || {}, stock ? { productOnly: true } : {});
    I.applyWide(wb, opts); let bytes, cost = { filled: 0 };
    if (m && m.status === 'complete' && m.plan && m.plan.length) { const d = I.buildDetailed(wb, m.plan, opts); bytes = new Uint8Array(d.bytes); cost = d.cost; }
    else if (files.length === 1 && I.exact(wb)) bytes = new Uint8Array(files[0].buf);
    else throw new Error(m && m.status === 'needs-confirmation' ? 'Some matches or answers still wait for confirmation.' : 'The matching is not complete.');
    const scoped = {}; if (stock) bytes = I.stockScope(bytes, scoped);
    return { b64: b64(bytes), cost, scoped: stock ? scoped : null, name: `${job.case.title} - ${job.case.id}.xlsx`.replace(/[\\/:*?"<>|]/g, ' '), job };
  }
  G.CGRender = { prepare };
})(window);
