// portal-vars: FILES_IN_D1=1 PBKDF2_ITERATIONS=20000 PASSWORD_PEPPER=test-pepper-not-secret
// On demand (not in the default run): processing time per request type on the local Workers runtime, for the Workers Free
// plan's 10 ms limit. Measures the runtime process's CPU (from /proc) over many repetitions; local development adds overhead,
// so these are upper bounds. The real figures appear in Cloudflare's Workers Logs once staging runs.
import { readFileSync, readdirSync } from 'node:fs'; import crypto from 'node:crypto';
const BASE = process.env.PORTAL_URL, port = new URL(BASE).port;
const pid = readdirSync('/proc').filter(d => /^\d+$/.test(d)).find(d => { try { const c = readFileSync(`/proc/${d}/cmdline`, 'utf8'); return /workerd/.test(c) && c.includes('entry=127.0.0.1:' + port); } catch { return false; } });
const ticks = () => { const f = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return +f[11] + +f[12]; }; // utime + stime, 1/100 s
let cookie = ''; const req = async (m, p, body, raw) => { const h = { 'X-CG-Request': '1', 'CF-Connecting-IP': '10.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250) }; if (cookie) h.Cookie = cookie; if (body !== undefined && !raw) h['Content-Type'] = 'application/json';
  const r = await fetch(BASE + p, { method: m, headers: h, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return r; };
const measure = async (name, n, fn) => { await fn(0); const t0 = ticks(); for (let i = 1; i <= n; i++) await fn(i); const ms = (ticks() - t0) * 10 / n; console.log(`${name.padEnd(46)} ${ms.toFixed(1).padStart(6)} ms per request (${n} runs)`); return ms; };
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
console.log('runtime process ' + pid);
const out = {};
out.health = await measure('health check (database read)', 200, () => req('GET', '/api/health'));
out.asset = await measure('a page (static file through the Worker)', 200, () => req('GET', '/dashboard.html'));
out.register = await measure('register (password hashed)', 40, i => req('POST', '/api/auth/register', { name: 'P', business: 'B (fictional)', email: `p${i}-${Date.now()}@cpu.test`, password: 'correct horse battery staple' }));
await req('POST', '/api/auth/register', { name: 'Q', business: 'Q (fictional)', email: 'q@cpu.test', password: 'correct horse battery staple' });
out.login = await measure('sign in (password checked)', 40, () => { cookie = ''; return req('POST', '/api/auth/login', { email: 'q@cpu.test', password: 'correct horse battery staple' }); });
out.me = await measure('signed-in page data (/api/auth/me)', 100, () => req('GET', '/api/auth/me'));
{ const save = cookie; cookie = '';
  await req('POST', '/api/setup', { token: 'test-setup-token-123456', email: 'c@chain.test', password: 'river lantern orchard 2026', name: 'Benn' });
  await req('POST', '/api/auth/login', { email: 'c@chain.test', password: 'river lantern orchard 2026' });
  const sec = (await (await req('POST', '/api/auth/mfa/setup', {})).json()).secret; let bits = 0, val = 0; const ob = [];
  for (const c of sec) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { ob.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), mm = Buffer.alloc(8); mm.writeUInt32BE(Math.floor(st / 2 ** 32), 0); mm.writeUInt32BE(st >>> 0, 4); const hh = crypto.createHmac('sha1', Buffer.from(ob)).update(mm).digest(), o = hh[19] & 15;
  await req('POST', '/api/auth/mfa/enable', { code: String(((hh[o] & 127) << 24 | hh[o + 1] << 16 | hh[o + 2] << 8 | hh[o + 3]) % 1e6).padStart(6, '0') });
  const m = (await (await req('GET', '/api/admin/outbox')).json()).outbox.find(x => x.to_email === 'q@cpu.test' && /verify\.html#/.test(x.body));
  cookie = ''; await req('POST', '/api/auth/verify', { token: m.body.match(/verify\.html#([\w-]+)/)[1] }); cookie = save; }
await req('POST', '/api/auth/terms', { accept: true, version: (await (await req('GET', '/api/auth/me')).json()).user.termsVersion });
const cid = (await (await req('POST', '/api/cases', { package: 'diagnostic-stock', title: 'CPU' })).json()).id;
{ const t = await req('POST', `/api/cases/${cid}/files?name=probe.csv`, Buffer.from('SKU,Units\nA,1\n'), true); console.log('probe upload: ' + t.status + ' ' + (await t.text()).slice(0, 200)); }
for (const mb of [1, 5]) { const buf = Buffer.from(('SKU,Month,Units\n' + 'ABC-001,2026-01-01,12\n'.repeat(Math.ceil(mb * 1048576 / 22))).slice(0, mb * 1048576));
  out['upload' + mb] = await measure(`upload a ${mb} MB file (stored in D1, fingerprinted)`, mb === 1 ? 10 : 4, async i => { const r = await req('POST', `/api/cases/${cid}/files?name=f${mb}-${i}.csv`, buf, true); if (r.status >= 300) throw new Error('upload refused: ' + r.status + ' ' + (await r.text()).slice(0, 200)); }); }
const files = (await (await req('GET', `/api/cases/${cid}`)).json()).files; const f1 = files.find(f => /^f1-/.test(f.name)), f5 = files.find(f => /^f5-/.test(f.name));
out.download1 = await measure('download a 1 MB file (from D1)', 10, () => req('GET', `/api/cases/${cid}/files/${f1.id}/download`).then(r => r.arrayBuffer()));
out.download5 = await measure('download a 5 MB file (from D1)', 4, () => req('GET', `/api/cases/${cid}/files/${f5.id}/download`).then(r => r.arrayBuffer()));
out.case = await measure('an assessment page (/api/cases/:id)', 50, () => req('GET', `/api/cases/${cid}`));
console.log('cpu-measure: ' + JSON.stringify(out)); process.exit(0);
