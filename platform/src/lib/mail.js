// Every email goes to the outbox first, so nothing depends on an email provider being set up. With RESEND_API_KEY set
// (an owner decision: a third-party email processor) the platform sends it too; otherwise the consultant sends it by hand
// from the admin area's outbox.
import { id, now } from './util.js';
export async function sendMail(env, to, subject, body) {
  const mid = id('m_'); await env.DB.prepare('INSERT INTO outbox (id,to_email,subject,body,created_at) VALUES (?,?,?,?,?)').bind(mid, to, subject, body, now()).run();
  if (env.RESEND_API_KEY && env.MAIL_FROM) {
    try {
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text: body }) });
      await env.DB.prepare('UPDATE outbox SET sent_at=?, provider=?, error=? WHERE id=?').bind(r.ok ? now() : null, 'resend', r.ok ? null : 'HTTP ' + r.status, mid).run();
    } catch (e) { await env.DB.prepare('UPDATE outbox SET error=? WHERE id=?').bind(String(e.message || e).slice(0, 300), mid).run(); }
  }
  return mid;
}
