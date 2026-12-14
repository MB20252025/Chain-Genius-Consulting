// Sending email through an ordinary mailbox's SMTP server (13 Dec 2026, owner decision: no paid email service and no domain
// yet). Works with a Gmail address and a Google "app password" (Google requires two-step verification for app passwords).
// Uses Cloudflare's TCP sockets (available on Workers Free). Port 465 with TLS from the start. Only the platform's own
// messages are sent; nothing else uses the mailbox. Gmail allows about 500 messages a day from a normal account.
import { connect } from 'cloudflare:sockets';
const te = new TextEncoder(), td = new TextDecoder();
const b64 = s => { const b = te.encode(s); let out = ''; for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(out); };
const header = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`; // non-ASCII subjects and names (£, –) encoded
export const smtpOn = env => !!(env.SMTP_USER && env.SMTP_PASS);

// Pasted secrets often carry stray spaces (Google shows app passwords in four groups): remove what Gmail would refuse.
export function smtpCredentials(env) {
  const gmail = (env.SMTP_HOST || 'smtp.gmail.com') === 'smtp.gmail.com';
  return { user: String(env.SMTP_USER || '').trim(), pass: gmail ? String(env.SMTP_PASS || '').replace(/\s+/g, '') : String(env.SMTP_PASS || '') };
}

export async function smtpSend(env, { id, to, subject, text, replyTo }) {
  const host = env.SMTP_HOST || 'smtp.gmail.com', port = +(env.SMTP_PORT || 465), cred = smtpCredentials(env), from = env.MAIL_FROM || cred.user;
  const addr = (from.match(/<([^>]+)>/) || [, from])[1];
  const sock = connect({ hostname: host, port }, { secureTransport: env.SMTP_TLS === 'off' ? 'off' : 'on', allowHalfOpen: false });
  const w = sock.writable.getWriter(), rd = sock.readable.getReader(); let buf = '';
  const reply = async () => { // one complete reply (multi-line replies end with "NNN " on the last line)
    for (;;) { const m = buf.match(/(?:^|\r\n)(\d{3}) [^\r\n]*\r\n/); if (m) { const end = buf.indexOf(m[0]) + m[0].length, r = buf.slice(0, end); buf = buf.slice(end); return { code: +m[1], text: r.trim() }; }
      const { value, done } = await rd.read(); if (done) throw new Error('SMTP connection closed'); buf += td.decode(value, { stream: true }); } };
  const send = async (line, ok) => { if (line != null) await w.write(te.encode(line + '\r\n')); const r = await reply();
    if (!ok.includes(r.code)) { const e = new Error(`SMTP ${r.code}: ${r.text.slice(0, 200)}`); e.permanent = r.code >= 500 && r.code !== 535; throw e; } return r; };
  try {
    await send(null, [220]); await send('EHLO chain-genius.workers.dev', [250]);
    await send('AUTH PLAIN ' + b64('\0' + cred.user + '\0' + cred.pass), [235]);
    await send(`MAIL FROM:<${addr}>`, [250]); await send(`RCPT TO:<${to}>`, [250, 251]); await send('DATA', [354]);
    const body = b64(text).replace(/(.{76})/g, '$1\r\n');
    const msg = [`From: ${header('Chain Genius Consulting')} <${addr}>`, `To: <${to}>`, `Subject: ${header(subject)}`, `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${id}@chain-genius.platform>`, ...(replyTo ? [`Reply-To: <${replyTo}>`] : []), 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body].join('\r\n');
    await send(msg + '\r\n.', [250]); // base64 lines never start with ".", so no dot-stuffing is needed
    await send('QUIT', [221]).catch(() => null); // the message is already accepted; a missing goodbye does not matter
  } finally { try { await sock.close(); } catch { /* already closed */ } }
}
