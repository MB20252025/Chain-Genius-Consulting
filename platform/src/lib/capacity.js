// Database capacity warning (owner instruction 21 Dec 2026): warn the owner by email when the database reaches 70% of the Workers
// Free plan's 500 MB per database (DB_LIMIT_MB overrides the limit, e.g. after a plan change). Checked by the daily 03:17 job and
// shown on the System page. Free: it reads the size D1 reports with every query (meta.size_after); nothing else is called.
// Emails: one when 70% is first reached, one when 90% is first reached, and a repeat at most every 7 days while above 70%.
export const WARN_AT = 0.7, URGENT_AT = 0.9, REPEAT_DAYS = 7;
const limitBytes = env => (+env.DB_LIMIT_MB > 0 ? +env.DB_LIMIT_MB : 500) * 1e6;
export async function measure(env) {
  let bytes = null;
  try { const r = await env.DB.prepare('SELECT 1').run(); if (r && r.meta && Number.isFinite(r.meta.size_after)) bytes = r.meta.size_after; } catch { /* size unknown */ }
  if (bytes === null) try { const p = await env.DB.prepare('SELECT page_count * page_size AS b FROM pragma_page_count(), pragma_page_size()').first(); if (p && Number.isFinite(p.b)) bytes = p.b; } catch { /* size unknown */ }
  const limit = limitBytes(env), share = bytes === null ? null : bytes / limit;
  return { bytes, limit, share, level: share === null ? 'unknown' : share >= URGENT_AT ? 'urgent' : share >= WARN_AT ? 'warning' : 'ok' };
}
const mb = b => (b / 1e6).toFixed(1) + ' MB';
export async function checkCapacity(env, { at = Date.now(), send = (...a) => import('./mail.js').then(m => m.sendMail(env, ...a)) } = {}) {
  const m = await measure(env);
  const prev = await env.DB.prepare("SELECT value FROM settings WHERE name='capacity_warned'").first().catch(() => null);
  let st = {}; try { st = prev ? JSON.parse(prev.value) : {}; } catch { st = {}; }
  let emailed = false;
  if (m.level === 'warning' || m.level === 'urgent') {
    const levelUp = m.level === 'urgent' && st.level !== 'urgent' || !st.level || st.level === 'ok';
    const due = !st.at || at - Date.parse(st.at) >= REPEAT_DAYS * 864e5;
    if ((levelUp || due) && env.ADMIN_EMAIL) {
      await send(env.ADMIN_EMAIL, `${m.level === 'urgent' ? 'URGENT: database' : 'Database'} at ${Math.round(m.share * 100)}% of its limit`,
        `The Chain Genius database is using ${mb(m.bytes)} of its ${mb(m.limit)} limit (${Math.round(m.share * 100)}%).\n\n` +
        `When the limit is reached, uploads and new records fail. What usually frees space: deleting data files that are past their retention date (the daily job does this), and asking customers to send smaller files. Raising the limit needs a paid Cloudflare plan, which is your decision.\n\n` +
        `This warning repeats every ${REPEAT_DAYS} days while the database stays above ${Math.round(WARN_AT * 100)}%. The current figure is on the System page of the admin area.`);
      emailed = true; st = { level: m.level, at: new Date(at).toISOString() };
    }
  } else if (m.level === 'ok' && st.level && st.level !== 'ok') st = { level: 'ok', at: new Date(at).toISOString() };
  if (emailed || (m.level === 'ok' && prev && st.level === 'ok'))
    await env.DB.prepare("INSERT INTO settings (name,value,updated_at) VALUES ('capacity_warned',?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(JSON.stringify(st), new Date(at).toISOString()).run();
  return { ...m, emailed };
}
export const capacityText = m => m.bytes === null ? 'size not reported' : `${mb(m.bytes)} of ${mb(m.limit)} (${Math.round(m.share * 100)}%)${m.level === 'ok' ? '' : m.level === 'urgent' ? ': URGENT' : ': above 70%'}`;
