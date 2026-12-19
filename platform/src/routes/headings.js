// Heading intelligence (19 Dec 2026): which customer headings SCIE did not use, how often, and where; matchings waiting for
// a person; customers' help requests about headings; and the owner's heading rules (suggestions only, never automatic).
import { now, id, str, bad, notFound, oneOf } from '../lib/util.js';
import { json, readJson } from '../lib/http.js';
import { requireAdmin, requireUser } from '../lib/auth.js';
import { audit } from '../lib/audit.js';

const SHEETS = ['Products', 'Materials', 'BOM', 'Demand History', 'Inventory', 'Suppliers', 'Purchase Orders', 'Production Orders'];
const key = h => String(h).toLowerCase().replace(/[^a-z0-9]/g, '');

export function headingRoutes(r) {
  r.on('GET', '/api/heading-rules', async ctx => { // read by the matching screen (signed-in customers and the owner)
    requireUser(ctx);
    const rules = (await ctx.env.DB.prepare('SELECT heading, sheet, field FROM heading_rules WHERE active=1').all()).results;
    return json({ rules });
  });
  r.on('GET', '/api/admin/headings', async ctx => {
    requireAdmin(ctx); const D = ctx.env.DB;
    const maps = (await D.prepare(`SELECT m.case_id, m.status, m.plan_json, m.signatures_json, substr(m.updated_at,1,10) day, c.title, c.example, o.name org, o.id org_id, o.showcase
      FROM mappings m JOIN cases c ON c.id=m.case_id JOIN orgs o ON o.id=c.org_id ORDER BY m.updated_at DESC LIMIT 500`).all()).results;
    const agg = new Map(), waiting = [];
    for (const m of maps) {
      let plan = [], sig = {}; try { plan = JSON.parse(m.plan_json || '[]'); sig = JSON.parse(m.signatures_json || '{}'); } catch { continue; }
      if (m.status && m.status !== 'complete') waiting.push({ caseId: m.case_id, title: m.title, org: m.org, orgId: m.org_id, status: m.status, day: m.day,
        toConfirm: plan.reduce((n, p) => n + (p.srcAccepted === false ? 1 : 0) + (p.cols || []).filter(c => c.src && !c.accepted).length, 0) });
      if (m.example) continue; // fictional examples are SCIE's own layout
      for (const p of plan) { if (!p.src || p.src === '__skip__') continue; const hs = (sig[p.src] || {}).headers || [], used = new Set((p.cols || []).map(c => c.src).filter(Boolean));
        for (const h of hs) { if (used.has(h)) continue; const k = p.sheet + '|' + key(h);
          const a = agg.get(k) || { heading: h, sheet: p.sheet, times: 0, cases: new Set(), orgs: new Set(), showcaseOnly: true, last: m.day };
          a.times++; a.cases.add(m.case_id); a.orgs.add(m.org_id); if (!m.showcase) a.showcaseOnly = false; if (m.day > a.last) a.last = m.day; agg.set(k, a); } } }
    const helps = (await D.prepare("SELECT q.id, q.case_id, q.message, q.status, substr(q.created_at,1,10) day, o.name org FROM requests q JOIN orgs o ON o.id=q.org_id WHERE q.type='question' AND q.message LIKE 'Help with a heading:%' ORDER BY q.created_at DESC LIMIT 100").all()).results;
    const rules = (await D.prepare('SELECT * FROM heading_rules ORDER BY created_at DESC').all()).results;
    return json({ headings: [...agg.values()].map(a => ({ heading: a.heading, sheet: a.sheet, times: a.times, assessments: a.cases.size, businesses: a.orgs.size, showcaseOnly: a.showcaseOnly, last: a.last }))
      .sort((x, y) => y.businesses - x.businesses || y.times - x.times), waiting, helps, rules });
  });
  r.on('POST', '/api/admin/heading-rules', async ctx => {
    requireAdmin(ctx); const b = await readJson(ctx.req);
    const heading = str(b.heading, 'Heading', { max: 120 }), sheet = oneOf(b.sheet, SHEETS, 'SCIE sheet'), field = str(b.field, 'SCIE field', { max: 60 });
    if (!/^[A-Za-z_]+$/.test(field)) throw bad('Choose a SCIE field from the list.');
    const dup = (await ctx.env.DB.prepare('SELECT id, heading FROM heading_rules WHERE sheet=? AND active=1').bind(sheet).all()).results.find(x => key(x.heading) === key(heading));
    if (dup) throw bad(`There is already an active rule for "${dup.heading}" on ${sheet}. Switch it off first.`);
    const rid = id('hr_'); await ctx.env.DB.prepare('INSERT INTO heading_rules (id,heading,sheet,field,note,active,created_by,created_at) VALUES (?,?,?,?,?,1,?,?)')
      .bind(rid, heading, sheet, field, b.note ? str(b.note, 'Note', { max: 300 }) : null, ctx.user.id, now()).run();
    await audit(ctx.env, ctx, 'heading_rule.added', { detail: `"${heading}" -> ${sheet}.${field}` }); return json({ ok: true, id: rid });
  });
  r.on('POST', '/api/admin/heading-rules/:id/:action', async (ctx, p) => {
    requireAdmin(ctx); const act = oneOf(p.action, ['on', 'off'], 'Action');
    const x = await ctx.env.DB.prepare('SELECT * FROM heading_rules WHERE id=?').bind(p.id).first(); if (!x) throw notFound('Rule not found.');
    await ctx.env.DB.prepare('UPDATE heading_rules SET active=?, changed_at=? WHERE id=?').bind(act === 'on' ? 1 : 0, now(), x.id).run();
    await audit(ctx.env, ctx, 'heading_rule.' + act, { detail: `"${x.heading}" -> ${x.sheet}.${x.field}` }); return json({ ok: true });
  });
}
