// Customer cases, Stage 2 (owner approval 12 Dec 2026): targeted checks in headless Chrome (real IndexedDB and Web Crypto).
//   C1 the workspace is on only at the consultant's addresses (on here at 127.0.0.1; off for github.io and look-alike hosts)
//   C2 a case is created from the board; files are added; a password-protected workbook is refused with the Excel instruction
//   C3 analysing a case file runs the normal analysis; the case's storage keys are kept under the case
//   C4 separation: case A, then case B, then A again: each sees only its own report name and decisions
//   C5 backups: encrypted, checked when made; a wrong passphrase and an altered file are refused
//   C6 deletion: data files deleted; the deletion stays incomplete until the backup holding them is accounted for
//   C7 restore never overwrites an existing case, never restores a case deleted for good, and drops files past their deletion
//      date before anything is shown (in a fresh browser profile)
//   C8 recently deleted needs the exact customer name; deleting for good needs every backup accounted for; the case's storage
//      keys go with it
// Fictional Northstar data only. Run: NODE_PATH=<node_modules with the pinned test packages> node browser-cases-chrome.js
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), X = require('xlsx');
const ROOT = path.resolve(__dirname, '..'), NS = path.join(__dirname, 'fixtures', 'northstar', 'Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
let ok = 0, bad = 0; const chk = (n, c, d) => { c ? ok++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  >> ' + (d === undefined ? '' : typeof d === 'string' ? d : JSON.stringify(d)))); };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT)) { s.writeHead(403); return s.end(); } fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scie-cases-')), A_FILE = path.join(tmp, 'Acme stock export.xlsx'), B_FILE = path.join(tmp, 'Bramble retail.xlsx'), PROT = path.join(tmp, 'Protected.xlsx');
fs.copyFileSync(NS, A_FILE);
{ const src = X.readFile(NS, { cellDates: true }), rows = n => X.utils.sheet_to_json(src.Sheets[n], { defval: null, raw: true }), out = X.utils.book_new();
  for (const n of src.SheetNames) { const all = rows(n), head = X.utils.sheet_to_json(src.Sheets[n], { header: 1 })[0];
    const keep = /^(Products|Demand History|Suppliers)$/.test(n) ? all : n === 'Inventory' ? all.filter(r => r.Item_Type === 'Finished_Good') : [];
    X.utils.book_append_sheet(out, keep.length ? X.utils.json_to_sheet(keep, { header: head, cellDates: true }) : X.utils.aoa_to_sheet([head]), n); }
  X.writeFile(out, B_FILE); }
// A password-protected Excel file is an OLE container (D0 CF 11 E0) with an .xlsx name: SCIE recognises it by that header.
fs.writeFileSync(PROT, Buffer.concat([Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]), Buffer.alloc(504)]));

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const URL = `http://127.0.0.1:${server.address().port}/index.html`;
  const m = require('@sparticuz/chromium'), chromium = m.default || m, puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
  const errs = [];
  try {
    const page = await browser.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('dialog', dlg => dlg.accept());
    await page.goto(URL, { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.CGCases && document.getElementById('scie-cases'), { timeout: 20000 });
    const allowed = await page.evaluate(() => [location.hostname, 'chain-genius-consulting.pages.dev', 'development-v0-7.chain-genius-consulting.pages.dev', 'mb20252025.github.io', 'chain-genius-consulting.pages.dev.example.com', 'xchain-genius-consulting.pages.dev'].map(h => CGCases.allowed(h)));
    chk('C1 workspace on here and at the Cloudflare addresses; off on github.io and look-alike hosts', JSON.stringify(allowed) === '[true,true,true,false,false,false]', allowed);

    // C2 create from the board, add files
    await page.type('[data-case-new] input[name=name]', 'Acme Components Ltd'); await page.type('[data-case-new] input[name=sector]', 'Manufacturing');
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('[data-case-new] button')]);
    await page.waitForFunction(() => window.CGCaseScope && document.querySelector('.scie-case-bar'), { timeout: 20000 });
    const A = await page.evaluate(() => CGCaseScope.id);
    chk('C2 a new case opens in its own scope', /^CG-\d{8}-[A-Z0-9]{4}$/.test(A), A);
    await (await page.$('[data-case-files]')).uploadFile(A_FILE, PROT); await page.waitForFunction(() => /file\(s\) added/.test((document.querySelector('[data-case-msg]') || {}).textContent || ''), { timeout: 20000 });
    const add = await page.evaluate(() => ({ msg: document.querySelector('[data-case-msg]').textContent, files: [...document.querySelectorAll('[data-case-analyse]')].length }));
    chk('C2 the workbook is added and the password-protected one refused with the Excel instruction', add.files === 1 && /password-protected/.test(add.msg) && /Save a Copy/.test(add.msg) && /1 file\(s\) added/.test(add.msg), add);

    // C3 analyse
    await page.click('[data-case-analyse]');
    await page.waitForFunction(() => document.body.classList.contains('scie-on') && /What needs attention first/.test((document.getElementById('scie-view') || {}).innerText || ''), { timeout: 90000 });
    const keysA = await page.evaluate(id => { const out = []; for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); return { all: out, scoped: localStorage.getItem('scie.reportFor.v1'), raw: localStorage.getItem(`scie.case.${id}.reportFor.v1`) }; }, A);
    chk('C3 analysing a case file runs the normal analysis, and the report name is kept under the case', keysA.scoped === 'Acme Components Ltd' && keysA.raw === 'Acme Components Ltd' && !keysA.all.includes('scie.reportFor.v1'), keysA);

    // C4 second case, then back to the first
    await page.goto(URL, { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.CGCases && document.querySelector('[data-case-new]'));
    await page.type('[data-case-new] input[name=name]', 'Bramble Pet Supplies');
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('[data-case-new] button')]);
    await page.waitForFunction(() => window.CGCaseScope && document.querySelector('.scie-case-bar'));
    const B = await page.evaluate(() => CGCaseScope.id);
    await (await page.$('[data-case-files]')).uploadFile(B_FILE); await page.waitForFunction(() => /file\(s\) added/.test((document.querySelector('[data-case-msg]') || {}).textContent || ''));
    await page.evaluate(() => localStorage.setItem('scie.duplicateDecisions.v2', '{"bramble":"only"}'));
    const inB = await page.evaluate(() => ({ name: localStorage.getItem('scie.reportFor.v1'), dup: localStorage.getItem('scie.duplicateDecisions.v2') }));
    await page.goto(`${URL}?case=${A}`, { waitUntil: 'networkidle0' }); await page.waitForFunction(() => window.CGCaseScope && document.querySelector('.scie-case-bar'));
    const inA = await page.evaluate(() => ({ name: localStorage.getItem('scie.reportFor.v1'), dup: localStorage.getItem('scie.duplicateDecisions.v2'), title: document.querySelector('.scie-case-bar b').textContent }));
    chk('C4 case B sees only its own name and decisions; case A, opened again, sees only its own', A !== B && inB.name === 'Bramble Pet Supplies' && inB.dup === '{"bramble":"only"}' && inA.name === 'Acme Components Ltd' && inA.dup === null && /Acme/.test(inA.title), { inA, inB });
    const board = await page.evaluate(async () => (await CGCases.listCases()).map(c => c.name).sort());
    chk('C4 the case board lists both customers', JSON.stringify(board) === '["Acme Components Ltd","Bramble Pet Supplies"]', board);

    // C5 backups
    const bk = await page.evaluate(async id => { const r = await CGCases.makeBackup(id, 'correct horse battery 42', 'USB stick'); let b64 = ''; const u = r.bytes; for (let i = 0; i < u.length; i += 0x8000) b64 += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      const wrong = await CGCases.openBackup(r.bytes.buffer, 'not the passphrase').then(() => 'opened', e => e.message);
      const t = r.bytes.slice(); t[t.length - 40] ^= 1; const altered = await CGCases.openBackup(t.buffer, 'correct horse battery 42').then(() => 'opened', e => e.message);
      const short = await CGCases.makeBackup(id, 'short', 'USB stick').then(() => 'made', e => e.message);
      const plain = new TextDecoder('latin1').decode(r.bytes);
      return { id: r.id, b64: btoa(b64), wrong, altered, short, leaks: /Acme Components|FG001/.test(plain.slice(200)) }; }, A);
    chk('C5 a backup is made and checked; wrong passphrase, altered file and short passphrase are refused; the file shows no customer data', /^CG-.*-B1$/.test(bk.id) && /Wrong passphrase/.test(bk.wrong) && /Wrong passphrase/.test(bk.altered) && /12 characters/.test(bk.short) && !bk.leaks, Object.assign({}, bk, { b64: undefined }));

    // C6 deletion completes only when the backup is accounted for
    const del = await page.evaluate(async id => { const r = await CGCases.deleteDataFiles(id, 'customer request'); const files = await CGCases.listFiles(id); const c1 = await CGCases.getCase(id);
      const due1 = CGCases.due(c1, files, []).map(x => x.kind); await CGCases.accountBackup(id, `${id}-B1`, 'destroyed', 'confirmed by the consultant'); const c2 = await CGCases.getCase(id);
      return { open: r.open, complete1: r.complete, files: files.length, due1, complete2: c2.deletions[0].complete, stage: c1.stage }; }, A);
    chk('C6 deleting data files leaves the deletion incomplete until the backup holding them is accounted for', del.open === 1 && !del.complete1 && del.files === 0 && del.due1.includes('backups') && del.complete2 === true && del.stage === 'Data deletion due', del);

    // C7 restore rules
    const ow = await page.evaluate(async b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return CGCases.restoreBackup(u.buffer, 'correct horse battery 42').then(() => 'restored', e => e.message); }, bk.b64);
    chk('C7 restoring over an existing case is refused', /already exists/.test(ow), ow);
    const b2 = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', userDataDir: fs.mkdtempSync(path.join(tmp, 'fresh-')) }), p2 = await b2.newPage(); /* a fresh profile = another device */ p2.on('pageerror', e => errs.push(e.message));
    await p2.goto(URL, { waitUntil: 'networkidle0' }); await p2.waitForFunction(() => window.CGCases);
    // a backup of case B made after a report was "sent" 31 days ago: in a fresh profile its files are past their deletion date
    const late = await page.evaluate(async id => { const c = await CGCases.getCase(id); c.sentAt = Date.now() - 31 * 864e5; c.lastServiceAt = c.sentAt; const x = await CGCases._all('cases'); /* direct write through a new case object */
      const tx = (await new Promise(r => { const q = indexedDB.open('scie-workspace', 1); q.onsuccess = () => r(q.result); })).transaction(['cases'], 'readwrite'); tx.objectStore('cases').put(c); await new Promise(r => { tx.oncomplete = r; });
      const r = await CGCases.makeBackup(id, 'another long passphrase', 'This device'); let s = ''; for (let i = 0; i < r.bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, r.bytes.subarray(i, i + 0x8000)); return { b64: btoa(s), n: x.length }; }, B);
    const fresh = await p2.evaluate(async b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const r = await CGCases.restoreBackup(u.buffer, 'another long passphrase'); return { kept: r.kept, dropped: r.dropped.map(x => x.why), files: (await CGCases.listFiles(r.caseId)).length }; }, late.b64);
    chk('C7 in a fresh profile, files past their deletion date are dropped before anything is shown', fresh.kept.length === 0 && fresh.files === 0 && fresh.dropped.length === 1 && /past its deletion date/.test(fresh.dropped[0]), fresh);
    await b2.close();

    // C8 recently deleted, deleting for good
    const bin = await page.evaluate(async (a, b) => {
      const wrongName = await CGCases.binCase(a, 'Acme').then(() => 'binned', e => e.message);
      await CGCases.binCase(a, 'Acme Components Ltd');
      const holdB = await CGCases.binCase(b, 'Bramble Pet Supplies').then(() => CGCases.purgeCase(b, 'test')).then(() => 'purged', e => e.message);
      await CGCases.purgeCase(a, 'customer request');
      const keys = []; for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      return { wrongName, holdB, aGone: !(await CGCases.getCase(a)), aKeys: keys.filter(k => k.indexOf(`scie.case.${a}.`) === 0), bKeys: keys.filter(k => k.indexOf(`scie.case.${b}.`) === 0).length };
    }, A, B);
    chk('C8 recently deleted needs the exact name; a case with a backup not accounted for cannot be deleted for good; a deleted case takes its storage keys with it', /exactly/.test(bin.wrongName) && /Account for every backup/.test(bin.holdB) && bin.aGone && bin.aKeys.length === 0 && bin.bKeys > 0, bin);
    const again = await page.evaluate(async b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return CGCases.restoreBackup(u.buffer, 'correct horse battery 42').then(() => 'restored', e => e.message); }, bk.b64);
    chk('C7 a backup of a case deleted for good cannot be restored', /deleted for good/.test(again), again);
    chk('no page errors', errs.length === 0, errs);
  } catch (e) { chk('the test ran to the end', false, e.stack || String(e)); }
  finally { await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(`browser-cases: ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
