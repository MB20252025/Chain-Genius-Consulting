// portal-vars: SMTP_HOST=127.0.0.1 SMTP_PORT=8694 SMTP_TLS=off SMTP_USER=owner.mailbox@example.test SMTP_PASS=app-password-test MAIL_REPLY_TO=help@example.test
// Free automatic email through an ordinary mailbox (Gmail with an app password), 13 Dec 2026: the portal speaks SMTP to a
// local stand-in mail server here (plain connection; the real one uses TLS on port 465).
import net from 'node:net';
const BASE = process.env.PORTAL_URL; let pass = 0, fail = 0; const ok = (c, s, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + s + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const got = []; let refuse = false;
const server = net.createServer(sock => { sock.on('error', () => null); let buf = '', data = false, cur = { lines: [] }; const say = l => sock.write(l + '\r\n');
  say('220 stand-in ESMTP');
  sock.on('data', ch => { buf += ch.toString('utf8'); let i;
    while ((i = buf.indexOf('\r\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data) { if (line === '.') { data = false; got.push(cur); cur = { lines: [] }; say('250 queued'); } else cur.lines.push(line); continue; }
      cur.cmds = (cur.cmds || []).concat(line);
      if (/^EHLO/.test(line)) { sock.write('250-stand-in\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n'); }
      else if (/^AUTH PLAIN /.test(line)) { cur.auth = Buffer.from(line.slice(11), 'base64').toString(); say('235 ok'); }
      else if (/^MAIL FROM/.test(line)) { cur.from = line; say('250 ok'); }
      else if (/^RCPT TO/.test(line)) { cur.to = line; refuse ? say('550 no such user') : say('250 ok'); }
      else if (line === 'DATA') { data = true; say('354 go'); } else if (line === 'QUIT') { say('221 bye'); sock.end(); } else say('500 ?'); } }); });
await new Promise(r => server.listen(8694, '127.0.0.1', r));
const post = (p, b) => fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CG-Request': '1' }, body: JSON.stringify(b) });
const wait = async (n, ms = 8000) => { const t = Date.now(); while (got.length < n && Date.now() - t < ms) await new Promise(r => setTimeout(r, 100)); return got.length >= n; };
let r = await post('/api/auth/register', { name: 'Zoë Fictional', business: 'Fictional Mail Test Ltd', email: 'zoe@fictional.test', password: 'a long fictional password 1' });
ok(r.status === 200 && await wait(1), 'SM1 registering sends the confirmation email automatically through the mailbox', r.status);
const m = got[0] || { lines: [] }, raw = m.lines.join('\n'), bodyB64 = raw.split('\n\n').slice(1).join('').replace(/\s/g, ''), body = Buffer.from(bodyB64, 'base64').toString('utf8');
ok(m.auth === '\0owner.mailbox@example.test\0app-password-test' && /<owner\.mailbox@example\.test>/.test(m.from || '') && /<zoe@fictional\.test>/.test(m.to || ''), 'SM2 signs in to the mailbox with its app password; from the mailbox, to the customer', { from: m.from, to: m.to });
ok(/^Subject: /m.test(raw) && /Content-Type: text\/plain; charset=UTF-8/.test(raw) && /Reply-To: <help@example\.test>/.test(raw) && /Zoë/.test(body) && /verify\.html#/.test(body), 'SM3 a proper message: subject, UTF-8 text (names with accents intact), reply-to address, the confirmation link', body.slice(0, 200));
r = await post('/api/auth/forgot', { email: 'zoe@fictional.test' });
ok(r.status === 200 && await wait(2) && /reset\.html#/.test(Buffer.from(got[1].lines.join('\n').split('\n\n').slice(1).join('').replace(/\s/g, ''), 'base64').toString()), 'SM4 password reset emails go out automatically too');
refuse = true; r = await post('/api/auth/register', { name: 'Bad Address', business: 'Fictional Two Ltd', email: 'nobody@fictional.test', password: 'a long fictional password 2' });
ok(r.status === 200, 'SM5 a refused address does not break registration (the email waits in the outbox, marked as refused, for the owner)', r.status);
server.close(); console.log(`smtp: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
