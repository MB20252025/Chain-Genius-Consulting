// Creates the first consultant account on a freshly deployed portal (once; the API refuses a second time).
// Usage: PORTAL_URL=https://... SETUP_TOKEN=... node scripts/first-admin.mjs "Your Name" you@company.co.uk
// It asks for the password without showing it. Then sign in at the portal and set up two-step sign-in (compulsory).
import readline from 'node:readline';
const [name, email] = process.argv.slice(2), base = (process.env.PORTAL_URL || '').replace(/\/$/, ''), token = process.env.SETUP_TOKEN;
if (!name || !email || !/^https?:\/\//.test(base) || !token) { console.error('Usage: PORTAL_URL=... SETUP_TOKEN=... node scripts/first-admin.mjs "Name" email'); process.exit(2); }
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true }); rl._writeToOutput = s => { if (/Password/.test(s)) rl.output.write(s); };
const password = await new Promise(r => rl.question('Password (12+ characters, not shown): ', a => { rl.close(); console.log(''); r(a); }));
const res = await fetch(base + '/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CG-Request': '1' }, body: JSON.stringify({ token, name, email, password }) });
const body = await res.json().catch(() => ({})); console.log(res.ok ? `Created. Sign in at ${base}/ and set up two-step sign-in. Then delete the SETUP_TOKEN secret.` : `Refused (${res.status}): ${body.error || ''}`); process.exit(res.ok ? 0 : 1);
