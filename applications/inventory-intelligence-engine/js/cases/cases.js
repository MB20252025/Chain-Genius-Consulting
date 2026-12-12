/* SCIE customer cases, Stage 2 (owner approval 12 Dec 2026).
 *
 * A consultant workspace in the browser: one case per customer, each with its own files, analyses, decisions, backups, log and
 * deletion record. Everything is stored on this device in the browser's database (IndexedDB "scie-workspace"); nothing is sent
 * to any server or AI service. The workspace switches on only at the consultant's own addresses (WORKSPACE_HOSTS) and on this
 * machine for testing; on the public github.io site it stays off, because every github.io page of the account shares one
 * origin and could read browser storage.
 *
 * Separation. One case is open at a time, chosen by ?case=<id> in the address, so opening a case reloads SCIE and nothing stays
 * in memory from another case. While a case is open, every SCIE browser-storage key ("scie.*": matching, duplicate and blank
 * decisions, record files, report name) is kept under that case (js/ui/shell.js scopeStorage), and deleted with it.
 *
 * Retention (owner approval 12 Dec 2026): data files are due for deletion 30 days after the report is sent, or 30 days after the
 * customer stops (no report and no activity: reminder at 45 days, due at 60); the whole case 12 months after the last service.
 * Deletion is recorded as complete only when every backup that holds the deleted files is accounted for (destroyed, or recorded
 * as impossible to destroy, with a reason). A permanent deletion register (case number, file fingerprints, dates: no customer
 * data) stops a restore bringing back deleted files.
 *
 * Backups: one file per case, always encrypted with the browser's built-in Web Crypto API (AES-256-GCM; key from the passphrase by
 * PBKDF2-SHA-256, 600,000 iterations, random salt and IV). No cryptography is implemented here; the browser does it. GCM refuses a
 * wrong passphrase or an altered file. Each backup is checked by decrypting it again as soon as it is made.
 *
 * Exposes CGCases (for the page and the tests). No calculation, ordering rule or baseline is touched.
 */
(function (G) {
  'use strict';
  const d = G.document;
  const WORKSPACE_HOSTS = [/^chain-genius-consulting\.pages\.dev$/, /\.chain-genius-consulting\.pages\.dev$/, /^localhost$/, /^127\.0\.0\.1$/];
  const DAY = 864e5, DATA_DAYS = 30, CASE_DAYS = 365, INACTIVE_WARN = 45, INACTIVE_DUE = 60, BIN_DAYS = 14, ITER = 600000;
  const ID_RE = /^CG-[0-9]{8}-[A-Z0-9]{4}$/;
  const STAGES = ['Waiting for data', 'Data received', 'Needs your attention', 'Ready for review', 'Approved', 'Sent', 'Data deletion due', 'Closed'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const day = t => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const now = () => Date.now();
  const allowed = host => WORKSPACE_HOSTS.some(r => r.test(String(host || '')));
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return G.btoa(s); };
  const unb64 = s => { const b = G.atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  const sha256 = async buf => Array.from(new Uint8Array(await G.crypto.subtle.digest('SHA-256', buf))).map(x => x.toString(16).padStart(2, '0')).join('');
  const newId = () => { const t = new Date(), p = n => String(n).padStart(2, '0'), r = Array.from(G.crypto.getRandomValues(new Uint8Array(4))).map(x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join(''); return `CG-${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}-${r}`; };

  /* ---------- database ---------- */
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const q = G.indexedDB.open('scie-workspace', 1);
      q.onupgradeneeded = () => {
        const x = q.result;
        x.createObjectStore('cases', { keyPath: 'id' });
        x.createObjectStore('files', { keyPath: 'key' }).createIndex('caseId', 'caseId');
        x.createObjectStore('log', { keyPath: 'key', autoIncrement: true }).createIndex('caseId', 'caseId');
        x.createObjectStore('backups', { keyPath: 'id' }).createIndex('caseId', 'caseId');
        x.createObjectStore('register', { keyPath: 'key', autoIncrement: true }).createIndex('caseId', 'caseId');
      };
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
    return dbp;
  }
  const tx = async (stores, mode, fn) => { const x = await db(); return new Promise((res, rej) => { const t = x.transaction(stores, mode); let out; Promise.resolve(fn(t)).then(v => { out = v; }); t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const all = (store, caseId) => tx([store], 'readonly', t => req(caseId === undefined ? t.objectStore(store).getAll() : t.objectStore(store).index('caseId').getAll(caseId)));
  const get = (store, key) => tx([store], 'readonly', t => req(t.objectStore(store).get(key)));
  const put = (store, v) => tx([store], 'readwrite', t => req(t.objectStore(store).put(v)));
  const log = (caseId, what, detail) => put('log', { caseId, at: now(), what, detail: detail || '' });

  /* ---------- cases ---------- */
  async function createCase(o) {
    const name = String(o && o.name || '').trim();
    if (!name) throw new Error('Enter the customer name.');
    const c = { id: newId(), name, sector: String(o.sector || ''), contact: String(o.contact || ''), createdAt: now(), lastActivity: now(), stage: 'Waiting for data',
      sentAt: null, lastServiceAt: null, notProceedingAt: null, emailDeletedAt: null, dataDeletedAt: null, binnedAt: null, deletions: [] };
    await put('cases', c); await log(c.id, 'Case created', name);
    persist();
    return c;
  }
  const listCases = async () => (await all('cases')).sort((p, q) => q.lastActivity - p.lastActivity);
  const getCase = id => get('cases', id);
  async function touch(c, stage) { c.lastActivity = now(); if (stage) c.stage = stage; await put('cases', c); return c; }

  /* What is due, worked out from the dates (the reminders on the case board). */
  function due(c, files, backups, t) {
    const T = t || now(), out = [];
    if (c.binnedAt) { out.push({ kind: 'bin', when: c.binnedAt + BIN_DAYS * DAY, text: 'In recently deleted: removed for good on this date' }); return out; }
    const hasFiles = files.length > 0;
    const dataDue = c.sentAt ? c.sentAt + DATA_DAYS * DAY : c.notProceedingAt ? c.notProceedingAt + DATA_DAYS * DAY : c.lastActivity + INACTIVE_DUE * DAY;
    if (hasFiles) out.push({ kind: 'data', when: dataDue, overdue: T >= dataDue, text: c.sentAt ? 'Data files due for deletion (30 days after the report was sent)' : c.notProceedingAt ? 'Data files due for deletion (customer not proceeding)' : 'Data files due for deletion (no report and no activity for 60 days)' });
    if (!c.sentAt && !c.notProceedingAt && hasFiles && T >= c.lastActivity + INACTIVE_WARN * DAY && T < dataDue) out.push({ kind: 'inactive', when: dataDue, text: 'No activity for 45 days: confirm with the customer or mark as not proceeding' });
    if (c.lastServiceAt) { const w = c.lastServiceAt + CASE_DAYS * DAY; out.push({ kind: 'case', when: w, overdue: T >= w, text: 'Whole case due for deletion (12 months after the last service)' }); }
    if (hasFiles && !c.emailDeletedAt) out.push({ kind: 'email', overdue: true, text: 'Confirm the email with the data is deleted and the Gmail Bin emptied' });
    (c.deletions || []).filter(x => !x.complete).forEach(x => out.push({ kind: 'backups', overdue: true, text: `Deletion of ${day(x.at)} is not complete: ${x.open} backup(s) not yet accounted for` }));
    return out;
  }

  /* ---------- files ---------- */
  const isProtected = (name, u8) => /\.xls[xm]$/i.test(name) && u8.length > 8 && u8[0] === 0xD0 && u8[1] === 0xCF && u8[2] === 0x11 && u8[3] === 0xE0;
  async function addFiles(caseId, fileList) {
    const c = await getCase(caseId); if (!c) throw new Error('Case not found.');
    const added = [], refused = [];
    for (const f of Array.from(fileList || [])) {
      if (!/\.(xlsx|xlsm|xls|csv)$/i.test(f.name)) { refused.push({ name: f.name, why: 'Only Excel (.xlsx, .xls) and CSV files can be added.' }); continue; }
      const buf = await f.arrayBuffer(), u8 = new Uint8Array(buf);
      if (isProtected(f.name, u8)) { refused.push({ name: f.name, why: 'This workbook is password-protected. Open it in Excel on the laptop, use Save a Copy without the password, add that copy, then delete it and empty the Recycle Bin.' }); continue; }
      const h = await sha256(buf);
      const rec = { key: `${caseId}|${h}`, caseId, name: f.name, size: f.size, addedAt: now(), sha256: h, bytes: buf };
      await put('files', rec); added.push(rec.name); await log(caseId, 'File added', `${f.name} (fingerprint ${h.slice(0, 12)})`);
    }
    if (added.length && c.stage === 'Waiting for data') await touch(c, 'Data received'); else await touch(c);
    return { added, refused };
  }
  const listFiles = caseId => all('files', caseId);

  /* ---------- deletion ---------- */
  async function deleteDataFiles(caseId, reason) {
    const c = await getCase(caseId), files = await listFiles(caseId);
    if (!files.length) return null;
    const holding = (await all('backups', caseId)).filter(b => b.status === 'held' && b.files.some(h => files.some(f => f.sha256 === h)));
    await tx(['files', 'register'], 'readwrite', t => { files.forEach(f => { t.objectStore('files').delete(f.key); t.objectStore('register').put({ caseId, type: 'file', sha256: f.sha256, at: now(), reason }); }); });
    const rec = { at: now(), reason, files: files.map(f => ({ name: f.name, sha256: f.sha256 })), backups: holding.map(b => ({ id: b.id, location: b.location, status: 'to destroy' })), open: holding.length, complete: holding.length === 0 };
    c.deletions = (c.deletions || []).concat([rec]); c.dataDeletedAt = rec.complete ? rec.at : null;
    await touch(c, rec.complete ? c.stage : 'Data deletion due');
    await log(caseId, 'Data files deleted', `${files.length} file(s); reason: ${reason}; ${holding.length} backup(s) to account for`);
    return rec;
  }
  async function accountBackup(caseId, backupId, status, note) {
    if (!['destroyed', 'cannot destroy'].includes(status)) throw new Error('Status must be "destroyed" or "cannot destroy".');
    if (status === 'cannot destroy' && !String(note || '').trim()) throw new Error('Give the reason the backup cannot be destroyed.');
    const c = await getCase(caseId), b = await get('backups', backupId);
    if (!b || b.caseId !== caseId) throw new Error('Backup not found in this case.');
    b.status = status; b.accountedAt = now(); b.note = String(note || ''); await put('backups', b);
    (c.deletions || []).forEach(x => { x.backups.forEach(y => { if (y.id === backupId) { y.status = status; y.note = b.note; y.at = b.accountedAt; } }); x.open = x.backups.filter(y => y.status === 'to destroy').length; if (!x.open && !x.complete) { x.complete = true; c.dataDeletedAt = now(); } });
    await touch(c); await log(caseId, `Backup ${backupId} ${status}`, b.note);
    return c;
  }
  async function binCase(caseId, typedName) {
    const c = await getCase(caseId); if (!c) throw new Error('Case not found.');
    if (String(typedName || '').trim() !== c.name) throw new Error('Type the customer name exactly to confirm.');
    c.binnedAt = now(); await put('cases', c); await log(caseId, 'Moved to recently deleted', `removed for good after ${BIN_DAYS} days`);
    return c;
  }
  async function purgeCase(caseId, reason) {
    const c = await getCase(caseId); if (!c) return false;
    const files = await listFiles(caseId), logs = await all('log', caseId), bks = await all('backups', caseId);
    if (bks.some(b => b.status === 'held')) throw new Error('Account for every backup of this case (destroyed, or why not) before deleting it for good.');
    await tx(['cases', 'files', 'log', 'register'], 'readwrite', t => {
      files.forEach(f => { t.objectStore('files').delete(f.key); t.objectStore('register').put({ caseId, type: 'file', sha256: f.sha256, at: now(), reason }); });
      logs.forEach(l => t.objectStore('log').delete(l.key));
      t.objectStore('cases').delete(caseId);
      t.objectStore('register').put({ caseId, type: 'case', at: now(), reason, backups: bks.map(b => ({ id: b.id, status: b.status, note: b.note || '' })) });
    });
    try { const ls = G.localStorage, ks = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.indexOf(`scie.case.${caseId}.`) === 0) ks.push(k); } ks.forEach(k => ls.removeItem(k)); } catch (e) { /* storage unavailable */ }
    return true;
  }
  async function sweepBin() { const cs = await all('cases'); for (const c of cs) if (c.binnedAt && now() >= c.binnedAt + BIN_DAYS * DAY) { try { await purgeCase(c.id, 'recently deleted period ended'); } catch (e) { /* backups not yet accounted: stays listed */ } } }

  /* ---------- backups ---------- */
  async function keyFrom(pass, salt) {
    const base = await G.crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return G.crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function makeBackup(caseId, pass, location) {
    if (String(pass || '').length < 12) throw new Error('Use a passphrase of at least 12 characters, and keep it in a password manager.');
    const c = await getCase(caseId); if (!c) throw new Error('Case not found.');
    const files = await listFiles(caseId), logs = await all('log', caseId), reg = await all('register', caseId), prev = await all('backups', caseId);
    const bid = `${caseId}-B${prev.length + 1}`;
    const dataDue = c.sentAt ? c.sentAt + DATA_DAYS * DAY : null;
    const scoped = {}; try { const ls = G.localStorage; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.indexOf(`scie.case.${caseId}.`) === 0) scoped[k] = ls.getItem(k); } } catch (e) { /* none */ }
    const body = enc.encode(JSON.stringify({ format: 'scie-case', v: 1, backupId: bid, madeAt: now(), case: c, register: reg, log: logs, storage: scoped,
      files: files.map(f => ({ name: f.name, size: f.size, addedAt: f.addedAt, sha256: f.sha256, deleteBy: dataDue, bytes: b64(f.bytes) })) }));
    const salt = G.crypto.getRandomValues(new Uint8Array(16)), iv = G.crypto.getRandomValues(new Uint8Array(12));
    const ct = await G.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt), body);
    const head = enc.encode(JSON.stringify({ format: 'scie-case-backup', v: 1, backupId: bid, caseId, salt: b64(salt), iv: b64(iv), iter: ITER, kdf: 'PBKDF2-SHA-256', cipher: 'AES-256-GCM' }));
    const out = new Uint8Array(4 + head.length + ct.byteLength); new DataView(out.buffer).setUint32(0, head.length); out.set(head, 4); out.set(new Uint8Array(ct), 4 + head.length);
    const check = await openBackup(out.buffer, pass); /* checked as soon as it is made */
    if (check.backupId !== bid || check.files.length !== files.length) throw new Error('The backup did not check out and was not kept. Please try again.');
    const fp = await sha256(out.buffer);
    await put('backups', { id: bid, caseId, madeAt: now(), sha256: fp, files: files.map(f => f.sha256), location: String(location || 'not stated'), status: 'held' });
    await log(caseId, `Backup ${bid} made`, `saved to: ${location || 'not stated'}; fingerprint ${fp.slice(0, 12)}`);
    return { id: bid, bytes: out, name: `${bid}.scie` };
  }
  async function openBackup(buf, pass) {
    const u8 = new Uint8Array(buf); if (u8.length < 8) throw new Error('This is not an SCIE case backup.');
    const n = new DataView(u8.buffer, u8.byteOffset).getUint32(0); let head;
    try { head = JSON.parse(dec.decode(u8.subarray(4, 4 + n))); } catch (e) { throw new Error('This is not an SCIE case backup.'); }
    if (head.format !== 'scie-case-backup') throw new Error('This is not an SCIE case backup.');
    let body;
    try { body = await G.crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(unb64(head.iv)) }, await keyFrom(pass, new Uint8Array(unb64(head.salt))), u8.subarray(4 + n)); }
    catch (e) { throw new Error('Wrong passphrase, or the backup file has been changed or damaged. Nothing was restored.'); }
    return JSON.parse(dec.decode(body));
  }
  /* Restore: nothing is shown until deleted or overdue files are dropped; never silently overwrites a case. */
  async function restoreBackup(buf, pass, t) {
    const T = t || now(), b = await openBackup(buf, pass), caseId = b.case && b.case.id;
    if (!ID_RE.test(String(caseId || ''))) throw new Error('This backup does not hold a valid case.');
    const reg = (await all('register', caseId)).concat(b.register || []);
    if (reg.some(r => r.type === 'case')) throw new Error('This case has been deleted for good. Its backup cannot be restored.');
    if (await getCase(caseId)) throw new Error('A case with this number already exists on this device. Restoring would overwrite it, so nothing was restored.');
    const gone = new Set(reg.filter(r => r.type === 'file').map(r => r.sha256));
    const keep = [], dropped = [];
    b.files.forEach(f => { if (gone.has(f.sha256)) dropped.push({ name: f.name, why: 'deleted earlier (deletion register)' }); else if (f.deleteBy && T >= f.deleteBy) dropped.push({ name: f.name, why: 'past its deletion date' }); else keep.push(f); });
    await tx(['cases', 'files', 'log', 'register'], 'readwrite', t2 => {
      t2.objectStore('cases').put(Object.assign({}, b.case, { lastActivity: now() }));
      keep.forEach(f => t2.objectStore('files').put({ key: `${caseId}|${f.sha256}`, caseId, name: f.name, size: f.size, addedAt: f.addedAt, sha256: f.sha256, bytes: unb64(f.bytes) }));
      (b.log || []).forEach(l => t2.objectStore('log').put({ caseId, at: l.at, what: l.what, detail: l.detail }));
      (b.register || []).forEach(r => t2.objectStore('register').put({ caseId, type: r.type, sha256: r.sha256, at: r.at, reason: r.reason }));
      dropped.forEach(f => t2.objectStore('register').put({ caseId, type: 'file', sha256: (b.files.find(x => x.name === f.name) || {}).sha256, at: now(), reason: `dropped on restore: ${f.why}` }));
    });
    try { Object.keys(b.storage || {}).forEach(k => { if (k.indexOf(`scie.case.${caseId}.`) === 0) G.localStorage.setItem(k, b.storage[k]); }); } catch (e) { /* none */ }
    await log(caseId, `Restored from backup ${b.backupId}`, dropped.length ? `dropped before showing: ${dropped.map(x => `${x.name} (${x.why})`).join('; ')}` : 'nothing dropped');
    return { caseId, kept: keep.map(f => f.name), dropped };
  }

  let persisted = null;
  function persist() { try { if (G.navigator.storage && G.navigator.storage.persist) G.navigator.storage.persist().then(v => { persisted = v; }); } catch (e) { /* not supported */ } }

  /* ---------- page ---------- */
  const save = (bytes, name) => { const a = d.createElement('a'); a.href = G.URL.createObjectURL(new G.Blob([bytes], { type: 'application/octet-stream' })); a.download = name; d.body.appendChild(a); a.click(); setTimeout(() => { G.URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  const openCase = id => { G.location.search = `?case=${encodeURIComponent(id)}`; };
  const closeCase = () => { G.location.search = ''; };
  const say = (el, t, bad) => { if (el) { el.textContent = t; el.className = bad ? 'scie-case-msg bad' : 'scie-case-msg'; } };

  async function boardHTML() {
    const cs = await listCases(), rows = [];
    for (const c of cs) {
      const files = await listFiles(c.id), bks = await all('backups', c.id), dd = due(c, files, bks).filter(x => x.overdue || x.kind === 'inactive' || x.kind === 'bin');
      const last = bks.length ? day(Math.max.apply(null, bks.map(b => b.madeAt))) : 'never';
      rows.push(`<tr${dd.length ? ' class="due"' : ''}><td><button type="button" class="scie-link" data-case-open="${esc(c.id)}">${esc(c.name)}</button><div class="note">${esc(c.id)}${c.sector ? ` · ${esc(c.sector)}` : ''}</div></td><td>${esc(c.binnedAt ? 'Recently deleted' : c.stage)}</td><td>${files.length}</td><td>${esc(last)}</td><td>${dd.length ? `<ul>${dd.map(x => `<li>${esc(x.text)}${x.when ? `: ${esc(day(x.when))}` : ''}</li>`).join('')}</ul>` : '—'}</td></tr>`);
    }
    return `<h2>Customer cases</h2><p class="note">Consultant workspace. Cases are kept in this browser on this device only, separate from each other. Back up each case; backups are encrypted.</p>
<form class="scie-case-new" data-case-new><input name="name" placeholder="Customer name" required aria-label="Customer name"><input name="sector" placeholder="Sector" aria-label="Sector"><input name="contact" placeholder="Contact" aria-label="Contact"><button class="scie-btn" type="submit">New case</button></form>
${cs.length ? `<div class="scie-req-tbl"><table class="scie-cases"><thead><tr><th scope="col">Customer</th><th scope="col">Stage</th><th scope="col">Files</th><th scope="col">Last backup</th><th scope="col">Due</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<p>No cases yet.</p>'}
<details class="scie-guide"><summary>Restore a case from a backup</summary><p><input type="file" accept=".scie" data-restore-file aria-label="Backup file"> <input type="password" data-restore-pass placeholder="Passphrase" aria-label="Passphrase"> <button type="button" class="scie-btn scie-ghost" data-restore>Restore</button></p></details>
<p class="scie-case-msg" data-case-msg></p>`;
  }
  async function caseHTML(id) {
    const c = await getCase(id); if (!c) return '<p>This case was not found on this device. <button type="button" class="scie-btn scie-ghost" data-case-close>Back to cases</button></p>';
    const files = await listFiles(id), bks = await all('backups', id), lg = (await all('log', id)).sort((p, q) => q.at - p.at), dd = due(c, files, bks);
    const stageSel = `<select data-case-stage aria-label="Stage">${STAGES.map(s => `<option${s === c.stage ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>`;
    return `<div class="scie-case-bar"><b>Case: ${esc(c.name)}</b> <span class="note">${esc(c.id)}</span> ${stageSel} <button type="button" class="scie-btn scie-ghost" data-case-close>All cases</button></div>
<div class="scie-case-body"><h2>${esc(c.name)}</h2><p class="note">${esc([c.sector, c.contact].filter(Boolean).join(' · '))} · created ${esc(day(c.createdAt))}</p>
${dd.length ? `<div class="scie-safeguard-note"><b>Due:</b><ul>${dd.map(x => `<li>${esc(x.text)}${x.when ? `: ${esc(day(x.when))}` : ''}</li>`).join('')}</ul></div>` : ''}
<h3>Files</h3><p><input type="file" multiple accept=".xlsx,.xlsm,.xls,.csv" data-case-files aria-label="Add files"></p>
${files.length ? `<table class="scie-cases"><thead><tr><th scope="col">File</th><th scope="col">Added</th><th scope="col"></th></tr></thead><tbody>${files.map(f => `<tr><td>${esc(f.name)}<div class="note">fingerprint ${esc(f.sha256.slice(0, 12))}</div></td><td>${esc(day(f.addedAt))}</td><td>${/\.csv$/i.test(f.name) ? '<span class="note">CSV: analysed with the matching screen in the next release</span>' : `<button type="button" class="scie-btn" data-case-analyse="${esc(f.key)}">Analyse</button>`}</td></tr>`).join('')}</tbody></table>` : '<p>No files in this case.</p>'}
<h3>Steps</h3><p><label><input type="checkbox" data-case-email${c.emailDeletedAt ? ' checked disabled' : ''}> The email that carried the data is deleted and the Gmail Bin emptied${c.emailDeletedAt ? ` (${esc(day(c.emailDeletedAt))})` : ''}</label></p>
<p><button type="button" class="scie-btn scie-ghost" data-case-sent>Report sent today</button> <button type="button" class="scie-btn scie-ghost" data-case-notproceeding>Customer not proceeding</button> <button type="button" class="scie-btn scie-ghost" data-case-deletefiles>Delete data files now</button></p>
<h3>Backups</h3><p><input type="password" data-backup-pass placeholder="Passphrase (12+ characters)" aria-label="Backup passphrase"> <select data-backup-loc aria-label="Where it will be saved"><option>This device</option><option>USB stick</option><option>Cloud drive (encrypted file)</option><option>Other</option></select> <button type="button" class="scie-btn" data-backup>Make encrypted backup</button></p>
${bks.length ? `<table class="scie-cases"><thead><tr><th scope="col">Backup</th><th scope="col">Made</th><th scope="col">Saved to</th><th scope="col">Status</th></tr></thead><tbody>${bks.map(b => `<tr><td>${esc(b.id)}</td><td>${esc(day(b.madeAt))}</td><td>${esc(b.location)}</td><td>${b.status === 'held' ? `held <button type="button" class="scie-link" data-backup-destroyed="${esc(b.id)}">mark destroyed</button> · <button type="button" class="scie-link" data-backup-cannot="${esc(b.id)}">cannot destroy</button>` : esc(`${b.status} ${day(b.accountedAt)}${b.note ? `: ${b.note}` : ''}`)}</td></tr>`).join('')}</tbody></table>` : '<p class="note">No backups yet.</p>'}
<h3>Deletion record</h3>${(c.deletions || []).length ? `<ul>${c.deletions.map(x => `<li>${esc(day(x.at))}: ${x.files.length} file(s) deleted (${esc(x.reason)}). ${x.backups.length ? `Backups: ${x.backups.map(y => esc(`${y.id} ${y.status}${y.note ? ` (${y.note})` : ''}`)).join('; ')}.` : 'No backups held them.'} ${x.complete ? '<b>Complete.</b>' : '<b>Not complete: backups to account for.</b>'}</li>`).join('')}</ul><p class="note">Email and backups kept off this device are recorded as confirmed by the consultant.</p>` : '<p class="note">Nothing deleted yet.</p>'}
<p>${c.binnedAt ? `<b>In recently deleted</b> (removed for good on ${esc(day(c.binnedAt + BIN_DAYS * DAY))}). <button type="button" class="scie-btn scie-ghost" data-case-purge>Delete for good now</button>` : '<button type="button" class="scie-btn scie-ghost" data-case-bin>Delete this case…</button>'}</p>
<details class="scie-guide"><summary>Case log</summary><ul>${lg.map(l => `<li>${esc(day(l.at))}: ${esc(l.what)}${l.detail ? ` (${esc(l.detail)})` : ''}</li>`).join('')}</ul></details>
<p class="scie-case-msg" data-case-msg></p></div>`;
  }

  async function mount() {
    if (!d || !allowed(G.location.hostname)) return;
    const id = G.CGCaseScope && G.CGCaseScope.id;
    let box = d.getElementById('scie-cases');
    if (!box) { box = d.createElement('section'); box.id = 'scie-cases'; box.className = 'scie-cases-box'; const up = d.getElementById('up'); (up && up.parentNode ? up.parentNode : d.body).insertBefore(box, up ? up.nextSibling : null); }
    await sweepBin();
    box.innerHTML = id ? await caseHTML(id) : await boardHTML();
    if (id) { d.body.classList.add('scie-in-case'); const c = await getCase(id); try { if (c && !G.localStorage.getItem('scie.reportFor.v1')) G.localStorage.setItem('scie.reportFor.v1', c.name); } catch (e) { /* none */ } }
    wire(box, id);
  }
  function wire(box, id) {
    const msg = () => box.querySelector('[data-case-msg]');
    const run = f => async e => { try { await f(e); } catch (err) { say(msg(), err && err.message ? err.message : String(err), true); } };
    const q = s => box.querySelector(s);
    const nf = q('[data-case-new]'); if (nf) nf.addEventListener('submit', run(async e => { e.preventDefault(); const f = new G.FormData(nf); const c = await createCase({ name: f.get('name'), sector: f.get('sector'), contact: f.get('contact') }); openCase(c.id); }));
    box.querySelectorAll('[data-case-open]').forEach(b => b.addEventListener('click', () => openCase(b.dataset.caseOpen)));
    box.querySelectorAll('[data-case-close]').forEach(b => b.addEventListener('click', closeCase));
    const rs = q('[data-restore]'); if (rs) rs.addEventListener('click', run(async () => { const f = q('[data-restore-file]').files[0]; if (!f) throw new Error('Choose a backup file.'); const r = await restoreBackup(await f.arrayBuffer(), q('[data-restore-pass]').value); say(msg(), `Restored ${r.caseId}: ${r.kept.length} file(s) kept${r.dropped.length ? `, ${r.dropped.length} dropped because they were deleted or past their deletion date` : ''}.`); await mount(); }));
    if (!id) return;
    const reload = async t => { await mount(); if (t) say(box.querySelector('[data-case-msg]'), t); };
    const fi = q('[data-case-files]'); if (fi) fi.addEventListener('change', run(async () => { const r = await addFiles(id, fi.files); await reload(`${r.added.length} file(s) added.${r.refused.map(x => ` ${x.name}: ${x.why}`).join('')}`); }));
    box.querySelectorAll('[data-case-analyse]').forEach(b => b.addEventListener('click', run(async () => { const f = await get('files', b.dataset.caseAnalyse), inp = d.getElementById('f'); const dt = new G.DataTransfer(); dt.items.add(new G.File([f.bytes], f.name)); inp.files = dt.files; inp.dispatchEvent(new G.Event('change', { bubbles: true })); const c = await getCase(id); await touch(c, ['Waiting for data', 'Data received'].includes(c.stage) ? 'Ready for review' : c.stage); await log(id, 'Analysed', f.name); })));
    const st = q('[data-case-stage]'); if (st) st.addEventListener('change', run(async () => { const c = await getCase(id); await touch(c, st.value); await log(id, 'Stage set', st.value); }));
    const em = q('[data-case-email]'); if (em) em.addEventListener('change', run(async () => { if (!em.checked) return; const c = await getCase(id); c.emailDeletedAt = now(); await touch(c); await log(id, 'Email deleted and Gmail Bin emptied', 'confirmed by the consultant'); await reload('Recorded.'); }));
    const se = q('[data-case-sent]'); if (se) se.addEventListener('click', run(async () => { const c = await getCase(id); c.sentAt = now(); c.lastServiceAt = now(); await touch(c, 'Sent'); await log(id, 'Report sent', 'data files due for deletion in 30 days'); await reload('Recorded: data files are due for deletion in 30 days.'); }));
    const np = q('[data-case-notproceeding]'); if (np) np.addEventListener('click', run(async () => { const c = await getCase(id); c.notProceedingAt = now(); await touch(c); await log(id, 'Customer not proceeding', 'data files due for deletion in 30 days'); await reload('Recorded: data files are due for deletion in 30 days.'); }));
    const df = q('[data-case-deletefiles]'); if (df) df.addEventListener('click', run(async () => { if (!G.confirm('Delete every data file in this case now? This cannot be undone.')) return; const r = await deleteDataFiles(id, 'deleted by the consultant'); await reload(r ? (r.complete ? 'Data files deleted. Deletion complete.' : `Data files deleted. Account for ${r.open} backup(s) to complete the deletion.`) : 'There were no data files.'); }));
    const bk = q('[data-backup]'); if (bk) bk.addEventListener('click', run(async () => { const r = await makeBackup(id, q('[data-backup-pass]').value, q('[data-backup-loc]').value); save(r.bytes, r.name); await reload(`Backup ${r.id} made and checked. Keep the passphrase in your password manager: it cannot be recovered.`); }));
    box.querySelectorAll('[data-backup-destroyed]').forEach(b => b.addEventListener('click', run(async () => { await accountBackup(id, b.dataset.backupDestroyed, 'destroyed', 'confirmed by the consultant'); await reload('Recorded as destroyed.'); })));
    box.querySelectorAll('[data-backup-cannot]').forEach(b => b.addEventListener('click', run(async () => { const why = G.prompt('Why can this backup not be destroyed?'); if (why === null) return; await accountBackup(id, b.dataset.backupCannot, 'cannot destroy', why); await reload('Recorded.'); })));
    const pg = q('[data-case-purge]'); if (pg) pg.addEventListener('click', run(async () => { if (!G.confirm('Delete this case and everything in it for good now? This cannot be undone.')) return; await purgeCase(id, 'deleted for good by the consultant'); closeCase(); }));
    const bn = q('[data-case-bin]'); if (bn) bn.addEventListener('click', run(async () => { const c = await getCase(id); const t = G.prompt(`Type the customer name (${c.name}) to move this case to recently deleted. It is removed for good after ${BIN_DAYS} days.`); if (t === null) return; await binCase(id, t); closeCase(); }));
  }

  G.CGCases = Object.freeze({ allowed, createCase, listCases, getCase, addFiles, listFiles, due, deleteDataFiles, accountBackup, binCase, purgeCase, makeBackup, openBackup, restoreBackup, mount,
    _all: all, CONST: Object.freeze({ DATA_DAYS, CASE_DAYS, INACTIVE_WARN, INACTIVE_DUE, BIN_DAYS, ITER }) });
  if (d) { if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', () => { mount(); }); else mount(); }
})(typeof window !== 'undefined' ? window : globalThis);
