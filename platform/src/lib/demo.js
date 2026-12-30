// Guest demonstrations and demonstration vouchers (owner brief 30 Dec 2026). STAGING ONLY.
//   demoOn: true only where the deployment says DEMO_MODE=on (written into staging's configuration by scripts/staging-config.mjs,
//   never present in the live wrangler.toml) AND no live Stripe key is set. Everything below refuses otherwise, so this code can
//   never give anything away on the live service, even if it is deployed there.
//   Guests are ordinary customer accounts in their own demonstration business: every customer check (their own business only,
//   release rules, entitlements) applies unchanged. A voucher pays for exactly one package through the same order and
//   entitlement code as a Stripe payment (routes/billing.js paidOrder), recorded at £0 and never counted as revenue.
import { now, id, randomBytes, sha256Hex, caseId as newCaseId } from './util.js';
import { keyFor } from './files.js';
import { resultsKeys } from './results.js';

export const demoOn = env => !!env && env.DEMO_MODE === 'on' && !/^(sk|rk)_live_/.test(String(env.STRIPE_SECRET_KEY || ''));

// what a guest can demonstrate, and what a voucher can pay for
export const DEMO_PACKAGES = {
  'health-check': { label: 'Free Health Check', short: 'HC', voucher: false },
  'diagnostic-stock': { label: 'Stock Diagnostic', short: 'STOCK', voucher: true },
  'diagnostic-manufacturing': { label: 'Manufacturing Diagnostic', short: 'MFG', voucher: true },
  'monitor-monthly': { label: 'SCIE Monitor (monthly)', short: 'MON', voucher: true },
  'monitor-annual': { label: 'SCIE Monitor (annual)', short: 'MONY', voucher: true },
  'quarterly-stock': { label: 'Quarterly Stock Review', short: 'QSR', voucher: true },
};
export const GUEST_DOMAIN = 'demo.chain-genius.internal'; // .internal: mail.js keeps these in the outbox, never sends them

// strong random secrets from an alphabet without look-alike characters
const UP = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32: an unbiased byte & 31... use rejection sampling
function pick(alpha, n) { const out = []; let b = randomBytes(64), i = 0; const lim = 256 - (256 % alpha.length);
  while (out.length < n) { if (i >= b.length) { b = randomBytes(64); i = 0; } const v = b[i++]; if (v < lim) out.push(alpha[v % alpha.length]); } return out.join(''); }
export const voucherCode = product => `CG-${(DEMO_PACKAGES[product] || {}).short || 'X'}-${pick(UP, 4)}-${pick(UP, 4)}-${pick(UP, 4)}`; // 12 random characters: 60 bits
export const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/-+/g, '-').slice(0, 40);
export const codeHash = c => sha256Hex(new TextEncoder().encode('cg-voucher:' + normCode(c)));
export const codeHint = c => { const n = normCode(c); return n.replace(/^(CG-[A-Z]+-).*(.{4})$/, '$1…$2'); };

// state of a voucher or a guest account, as the owner sees it
export function voucherState(v, at = now()) { return v.revoked_at ? 'revoked' : v.expires_at && v.expires_at <= at ? 'expired' : v.uses >= v.max_uses ? 'used up' : 'active'; }
export function guestState(u, at = now()) { return u.disabled_at ? 'revoked' : u.expires_at && u.expires_at <= at ? 'expired' : 'active'; }
export const expiresSoon = (iso, days = 7, at = Date.now()) => !!iso && Date.parse(iso) > at && Date.parse(iso) - at < days * 864e5;

// ---- the content of a demonstration business: copied whole (with fresh ids) to save or restore a ready-made demonstration ----
const CASE_TABLES = ['mappings', 'requests'];                     // rows keyed by case_id and org_id (notes: by case_id only)
// Everything a business holds, removed (files from storage too). Never used on a business that is not a demonstration.
export async function wipeOrg(env, orgId) {
  const D = env.DB, org = await D.prepare('SELECT demo FROM orgs WHERE id=?').bind(orgId).first();
  if (!org || !org.demo) throw new Error('not a demonstration business');
  const files = (await D.prepare('SELECT r2_key, kind FROM files WHERE org_id=? AND r2_key IS NOT NULL').bind(orgId).all()).results;
  for (const f of files) { await env.FILES.delete(f.r2_key).catch(() => {}); if (f.kind === 'report') for (const k of resultsKeys(f.r2_key)) await env.FILES.delete(k).catch(() => {}); }
  const cases = (await D.prepare('SELECT id FROM cases WHERE org_id=?').bind(orgId).all()).results.map(c => c.id);
  const st = [];
  for (const t of CASE_TABLES) st.push(D.prepare(`DELETE FROM ${t} WHERE org_id=?`).bind(orgId));
  st.push(D.prepare('DELETE FROM notes WHERE case_id IN (SELECT id FROM cases WHERE org_id=?)').bind(orgId));
  for (const t of ['files', 'render_jobs', 'mapping_profiles', 'entitlements', 'quotes', 'voucher_redemptions']) st.push(D.prepare(`DELETE FROM ${t} WHERE org_id=?`).bind(orgId));
  st.push(D.prepare("DELETE FROM subscriptions WHERE org_id=? AND id LIKE 'demo_%'").bind(orgId));
  st.push(D.prepare("DELETE FROM orders WHERE org_id=? AND provider IN ('demo-voucher','demo-template','manual')").bind(orgId));
  if (cases.length) st.push(D.prepare(`DELETE FROM cases WHERE org_id=?`).bind(orgId));
  await D.batch(st);
  return { cases: cases.length, files: files.length };
}
async function cols(D, table) { return (await D.prepare(`PRAGMA table_info(${table})`).all()).results.map(c => c.name); }
async function insertRow(D, table, names, row) { const k = names.filter(n => n in row); await D.prepare(`INSERT INTO ${table} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`).bind(...k.map(n => row[n] === undefined ? null : row[n])).run(); }
// Copy every case (its files in storage, matching, messages, notes), the orders and what they bought, and quotes, from one
// demonstration business to another. Times are kept as they were, except what a restore needs to be current: retention deadlines
// start again from now, and a demonstration Monitor subscription starts a fresh paid period.
export async function copyOrg(env, from, to, { forTemplate = false } = {}) {
  const D = env.DB, t = now(), caseMap = new Map(), orderMap = new Map(), map = (m, v) => (v && m.has(v) ? m.get(v) : v);
  const C = {}; for (const tb of ['cases', 'files', 'orders', 'entitlements', 'subscriptions', 'quotes', 'notes', 'mapping_profiles', ...CASE_TABLES]) C[tb] = await cols(D, tb);
  const cases = (await D.prepare('SELECT * FROM cases WHERE org_id=? ORDER BY created_at').bind(from).all()).results;
  for (const c of cases) caseMap.set(c.id, newCaseId());
  const orders = (await D.prepare('SELECT * FROM orders WHERE org_id=? ORDER BY created_at').bind(from).all()).results;
  for (const o of orders) orderMap.set(o.id, id('ord_'));
  for (const c of cases) await insertRow(D, 'cases', C.cases, { ...c, id: caseMap.get(c.id), org_id: to, upgraded_from: map(caseMap, c.upgraded_from), entitlement_id: null,
    delete_data_by: forTemplate ? null : c.delete_data_by ? new Date(Date.now() + 30 * 864e5).toISOString() : null, data_deleted_at: null,
    hold_reason: forTemplate ? 'Demonstration template: kept so guest demonstrations can be reset' : null });
  const files = (await D.prepare('SELECT * FROM files WHERE org_id=? AND deleted_at IS NULL').bind(from).all()).results;
  for (const f of files) {
    const fid = id('f_'), cid = map(caseMap, f.case_id); let key = null;
    if (f.r2_key) { key = keyFor(to, cid, f.kind, fid); const o = await env.FILES.get(f.r2_key); if (!o) continue;
      await env.FILES.put(key, await o.arrayBuffer(), { httpMetadata: { contentType: f.content_type || 'application/octet-stream' } });
      if (f.kind === 'report') { const from = resultsKeys(f.r2_key), to = resultsKeys(key); for (let i = 0; i < from.length; i++) { const r = await env.FILES.get(from[i]); if (r) await env.FILES.put(to[i], await r.arrayBuffer(), { httpMetadata: { contentType: 'application/json' } }); } } }
    await insertRow(D, 'files', C.files, { ...f, id: fid, org_id: to, case_id: cid, r2_key: key });
  }
  for (const tb of CASE_TABLES) { const rows = (await D.prepare(`SELECT * FROM ${tb} WHERE org_id=?`).bind(from).all()).results;
    for (const r of rows) await insertRow(D, tb, C[tb], { ...r, ...(C[tb].includes('id') && tb !== 'mappings' ? { id: id(tb.slice(0, 1) + '_') } : {}), org_id: to, case_id: map(caseMap, r.case_id) }); }
  const notes = (await D.prepare('SELECT n.* FROM notes n JOIN cases c ON c.id=n.case_id WHERE c.org_id=?').bind(from).all()).results;
  for (const n of notes) await insertRow(D, 'notes', C.notes, { ...n, id: id('n_'), case_id: map(caseMap, n.case_id) });
  const prof = await D.prepare('SELECT * FROM mapping_profiles WHERE org_id=?').bind(from).first();
  if (prof) { await D.prepare('DELETE FROM mapping_profiles WHERE org_id=?').bind(to).run(); await insertRow(D, 'mapping_profiles', C.mapping_profiles, { ...prof, org_id: to, case_id: map(caseMap, prof.case_id) }); }
  for (const o of orders) await insertRow(D, 'orders', C.orders, { ...o, id: orderMap.get(o.id), org_id: to, case_id: map(caseMap, o.case_id), provider_session: null, checkout_url: null, provider: o.provider === 'demo-voucher' ? 'demo-template' : o.provider, test: 1, quote_id: null });
  const ents = (await D.prepare('SELECT * FROM entitlements WHERE org_id=?').bind(from).all()).results;
  const entMap = new Map(); for (const e of ents) { const eid = id('e_'); entMap.set(e.id, eid); await insertRow(D, 'entitlements', C.entitlements, { ...e, id: eid, org_id: to, order_id: map(orderMap, e.order_id) }); }
  for (const c of cases) if (c.entitlement_id && entMap.has(c.entitlement_id)) await D.prepare('UPDATE cases SET entitlement_id=? WHERE id=?').bind(entMap.get(c.entitlement_id), caseMap.get(c.id)).run();
  const subs = (await D.prepare("SELECT * FROM subscriptions WHERE org_id=? AND id LIKE 'demo_%'").bind(from).all()).results;
  for (const s of subs) { const len = s.product === 'monitor-annual' ? 365 : 30, start = t, end = new Date(Date.now() + len * 864e5).toISOString();
    await insertRow(D, 'subscriptions', C.subscriptions, { ...s, id: 'demo_sub_' + pick(UP, 12).toLowerCase(), org_id: to, status: 'active', cancel_at_period_end: 1, provider_customer: null,
      ...(forTemplate ? {} : { paid_from: start, paid_until: end, anchor: start, current_period_end: end, past_due_since: null, pending_plan: null, pending_from: null, schedule_id: null }), updated_at: t }); }
  const quotes = (await D.prepare('SELECT * FROM quotes WHERE org_id=?').bind(from).all()).results;
  for (const q of quotes) await insertRow(D, 'quotes', C.quotes, { ...q, id: id('q_'), org_id: to, case_id: map(caseMap, q.case_id), order_id: map(orderMap, q.order_id), valid_until: forTemplate ? q.valid_until : (q.status === 'offered' ? new Date(Date.now() + 30 * 864e5).toISOString() : q.valid_until) });
  return { cases: cases.length, files: files.length, orders: orders.length };
}
