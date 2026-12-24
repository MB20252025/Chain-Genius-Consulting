// Every email goes to the outbox first, so nothing depends on an email provider being set up. With RESEND_API_KEY and
// MAIL_FROM set (an owner decision: a third-party email processor) the platform sends it too; otherwise the consultant sends
// it by hand from the admin area's outbox. A send the provider refuses or cannot be reached for is retried by the scheduled
// task (retryOutbox) up to 5 times over about a day; the outbox id is the provider's idempotency key, so a retry after a lost
// reply can never deliver the same email twice.
import { id, now } from './util.js';
import { smtpOn, smtpSend } from './smtp.js';
const MAX_TRIES = 5, PROVIDER = 'https://api.resend.com/emails';
export const resendOn = env => !!(env.RESEND_API_KEY && env.MAIL_FROM);
export const mailOn = env => smtpOn(env) || resendOn(env); // a mailbox (SMTP, free) or Resend (needs a verified domain)

// .internal addresses (the showcase login) have no mailbox: keep the message in the outbox and never try to send it.
export const noMailbox = to => /\.internal$/i.test(String(to || ''));
export async function deliver(env, m) {
  if (noMailbox(m.to_email)) return false;
  const t = now();
  if (!resendOn(env)) { // the mailbox route
    try { await smtpSend(env, { id: m.id, to: m.to_email, subject: m.subject, text: m.body, replyTo: env.MAIL_REPLY_TO || null });
      await env.DB.prepare('UPDATE outbox SET sent_at=?, provider=?, error=NULL, attempts=attempts+1, last_try_at=? WHERE id=?').bind(t, 'smtp', t, m.id).run(); return true;
    } catch (e) { await env.DB.prepare('UPDATE outbox SET provider=?, error=?, attempts=attempts+1, last_try_at=? WHERE id=?').bind('smtp', (e.permanent ? 'PERMANENT ' : '') + String(e.message || e).slice(0, 300), t, m.id).run(); return false; }
  }
  try {
    const r = await fetch(env.RESEND_API_BASE ? env.RESEND_API_BASE.replace(/\/$/, '') + '/emails' : PROVIDER, { method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': m.id },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [m.to_email], subject: m.subject, text: m.body, ...(env.MAIL_REPLY_TO ? { reply_to: env.MAIL_REPLY_TO } : {}) }) });
    let err = null; if (!r.ok) { const j = await r.json().catch(() => ({})); err = `HTTP ${r.status}${j.message ? ': ' + String(j.message).slice(0, 200) : ''}`; }
    await env.DB.prepare('UPDATE outbox SET sent_at=?, provider=?, error=?, attempts=attempts+1, last_try_at=? WHERE id=?').bind(err ? null : t, 'resend', err, t, m.id).run();
    return !err;
  } catch (e) {
    await env.DB.prepare('UPDATE outbox SET provider=?, error=?, attempts=attempts+1, last_try_at=? WHERE id=?').bind('resend', String(e.message || e).slice(0, 300), t, m.id).run();
    return false;
  }
}

export async function sendMail(env, to, subject, body) {
  if (env.ENVIRONMENT === 'staging') { subject = '[TEST] ' + subject; body = 'This email comes from the Chain Genius TEST environment (fictional data only).\n\n' + body; }
  const mid = id('m_'); await env.DB.prepare('INSERT INTO outbox (id,to_email,subject,body,created_at) VALUES (?,?,?,?,?)').bind(mid, to, subject, body, now()).run();
  if (mailOn(env)) await deliver(env, { id: mid, to_email: to, subject, body });
  return mid;
}

// The scheduled step: retries sends that failed, waiting longer each time (5 min, 20 min, 1 h, 4 h), for up to 3 days.
// A refusal that will never succeed (the address is invalid: HTTP 422) is not retried.
export async function retryOutbox(env, { limit = 20, at = Date.now() } = {}) {
  if (!mailOn(env)) return { retried: 0, sent: 0 };
  const waits = [5, 20, 60, 240].map(m => m * 60000), since = new Date(at - 3 * 864e5).toISOString();
  const rows = (await env.DB.prepare("SELECT * FROM outbox WHERE sent_at IS NULL AND error IS NOT NULL AND error NOT LIKE 'HTTP 422%' AND error NOT LIKE 'PERMANENT%' AND attempts < ? AND created_at > ? ORDER BY created_at LIMIT ?")
    .bind(MAX_TRIES, since, limit * 3).all()).results.filter(m => !m.last_try_at || at - Date.parse(m.last_try_at) >= waits[Math.min(m.attempts - 1, waits.length - 1)]).slice(0, limit);
  let sent = 0; for (const m of rows) if (await deliver(env, m)) sent++;
  return { retried: rows.length, sent };
}

// The status the owner sees for one email (19 Dec 2026): sent, retrying (automatic), failed (gave up), or waiting (no provider: by hand)
// 24 Dec 2026: a fictional .internal address is never sent to (noMailbox), so it is shown as such, not as "sending" for ever.
export const mailState = (m, on) => m.sent_at ? 'sent' : noMailbox(m.to_email) ? 'no-mailbox' : !m.error ? (on ? 'sending' : 'waiting') : (m.attempts >= MAX_TRIES || /^HTTP 422|^PERMANENT/.test(m.error)) ? 'failed' : 'retrying';
// For the admin System page: whether email is connected, and what is stuck.
export async function mailStatus(env) {
  const q = sql => env.DB.prepare(sql).first();
  return { configured: mailOn(env), via: resendOn(env) ? 'resend' : smtpOn(env) ? 'mailbox' : null, from: env.MAIL_FROM || env.SMTP_USER || null,
    unsent: (await q("SELECT COUNT(*) n FROM outbox WHERE sent_at IS NULL AND error IS NOT NULL")).n,
    gaveUp: (await q(`SELECT COUNT(*) n FROM outbox WHERE sent_at IS NULL AND error IS NOT NULL AND (attempts >= ${MAX_TRIES} OR error LIKE 'HTTP 422%' OR error LIKE 'PERMANENT%')`)).n,
    lastSent: (await q('SELECT MAX(sent_at) t FROM outbox')).t };
}
