// Customer dashboard: assessments, secure upload, shared links, checking and matching, reports, messages, account.
(function () {
  'use strict';
  const { api, esc, date, dateTime, size, STATUS, STEPS, msg, form, busy } = CG, view = document.getElementById('view');
  // "Open your results" appears only for reports that have results pages (reports built before 29 Dec 2026 have none)
  const revealResults = () => view.querySelectorAll('a[data-rs][hidden]').forEach(a => { const m = a.getAttribute('href').match(/^#\/results\/([\w-]+)\/([\w-]+)/);
    if (m) api(`/api/cases/${m[1]}/files/${m[2]}/results`).then(() => { a.hidden = false; }, () => {}); });
  let me = null, cache = {}; // cache: parsed files of the open assessment, kept in memory only
  const ORDER = { pending: 'Awaiting payment', paid: 'Paid', cancelled: 'Not completed', failed: 'Payment failed', refunded: 'Refunded' };
  const money = (p, cur) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: (cur || 'gbp').toUpperCase() }).format(p / 100);
  const TYPES = { support: 'Support', 'follow-up': 'Follow-up work', deletion: 'Delete my data', question: 'Question' };
  let DEMO = { demo: null, vouchers: false };
  // the fictional files a fresh-journey guest uploads (the same invented businesses as the examples)
  const SAMPLES = { pet: ['pet-shop', ['Product list.xlsx', 'Stock count Nov 2026.csv', 'Monthly sales.xlsx', 'Purchase orders.xlsx', 'Suppliers.csv']], mfg: ['manufacturer', ['Item master.xlsx', 'Stock 30-11-2026.xlsx', 'Sales by month.csv', 'Bills of materials.csv', 'Works orders.csv', 'Purchase lines.csv', 'Vendors.csv']] };
  const sampleLinks = pkg => { const [dir, fs] = SAMPLES[/manufacturing/.test(pkg || '') ? 'mfg' : 'pet']; return `<br><span class="cg-demo-files">Sample files: ${fs.map(f => `<a href="/resources/examples/${dir}/${encodeURIComponent(f)}" download>${esc(f)}</a>`).join(' · ')}</span>`; }; // guest demonstrations and demonstration vouchers: staging only (api/demo/me)
  // "Have a voucher code?" (demonstration vouchers, staging only): pays for this package through the normal order code, at £0
  const voucherBox = (key, attrs) => DEMO.vouchers ? `<details class="cg-voucher" ${attrs}><summary>Have a voucher code?</summary><div class="cg-voucher-in"><label>Voucher code <input type="text" autocomplete="off" spellcheck="false" maxlength="40" placeholder="CG-XXXX-XXXX-XXXX-XXXX" data-vcode="${key}"></label><button type="button" class="cg-btn cg-small" data-vgo="${key}">Use voucher</button></div><p class="cg-hint">Demonstration vouchers from Chain Genius only. No payment is taken.</p><p class="cg-msg" data-vmsg="${key}"></p></details>` : '';
  function wireVouchers(body, done) { view.querySelectorAll('[data-vgo]').forEach(bt => bt.onclick = async () => { const k = bt.dataset.vgo, inp = view.querySelector(`[data-vcode="${k}"]`), m = view.querySelector(`[data-vmsg="${k}"]`);
    busy(bt, true); try { const r = await api('/api/vouchers/redeem', { method: 'POST', body: { code: inp.value, ...body(k) } }); msg(m, `Voucher accepted: ${r.productName} is paid for. No payment was taken.`, 'ok'); setTimeout(done, 900); } catch (e) { msg(m, e.message, 'err'); busy(bt, false); } }); }
  let CAT = { payments: 'not open', products: [] }; // what can be bought (api/catalog); prices are shown by the payment provider
  const PKG = () => Object.fromEntries(CAT.products.filter(p => p.kind === 'assessment').map(p => [p.key, p.name]));
  // buying: the provider's hosted checkout (card details never reach this portal)
  async function buy(product, caseId, el, agreed) { const p = (CAT.products || []).find(x => x.key === product);
    // a renewing service is never bought by a single tap: the customer reads and agrees to the renewal first (SCIE Monitor:
    // on its Billing panel, by ticking the agreement; the Quarterly Stock Review: in this dialogue)
    if (p && p.subscription && !agreed && !window.confirm(`${p.name} renews every quarter and is charged each quarter until you cancel. You can cancel at any time under Billing: it then stops at the end of the quarter already paid for. The individual services can still be bought one at a time instead.\n\nDo you agree to the quarterly renewal?`)) return;
    try { const r = await api('/api/billing/checkout', { method: 'POST', body: { product, caseId, agreeRenewal: !!(p && p.subscription) } }); location.href = r.url; }
    catch (e) { if (e.code === 'not_online' || e.code === 'payments_off') { await api('/api/requests', { method: 'POST', body: { type: 'follow-up', caseId, message: `I would like to buy: ${(CAT.products.find(p => p.key === product) || {}).name || product}.` } }); msg(el, 'Thank you: we have your request and will reply with the price and next steps.', 'ok'); } else msg(el, e.message, 'err'); } }

  // after a report: what a customer usually does next (no unsolicited emails: offered here, where they read their report)
  function afterReport(c) {
    const q = c.package === 'diagnostic-manufacturing' || c.package === 'quarterly-manufacturing' ? 'quarterly-manufacturing' : 'quarterly-stock', P = k => CAT.products.find(p => p.key === k);
    const opt = (k, why) => { const p = P(k); if (!p) return ''; const label = p.buy === 'online' ? (p.subscription ? 'Subscribe' : 'Book') : 'Ask us';
      return `<div class="cg-item"><strong>${esc(p.name)}</strong><br><span class="cg-hint">${esc(why)}</span><br><button type="button" class="cg-btn cg-small${p.buy === 'online' ? '' : ' cg-ghost'}" data-next="${esc(k)}">${label}</button></div>`; };
    return `<div class="cg-box"><h4>What next</h4><div class="cg-list">
      ${opt('findings-review', 'Go through this report with your consultant (up to 90 minutes, remote) and agree the actions for your team.')}
      ${/^quarterly-|^monitor$/.test(c.package) || CAT.monitor ? '' : q === 'quarterly-stock' && P('monitor-monthly') ? `<div class="cg-item"><strong>SCIE Monitor</strong><br><span class="cg-hint">Keep watching your stock: one refreshed stock analysis every month from your updated data, monthly or annual billing. See what it includes before subscribing.</span><br><a class="cg-btn cg-small" href="#/billing">See SCIE Monitor</a></div>` : opt(q, 'Track progress every quarter with the same simple export: what improved, what is new, and the actions you agreed.')}
      <div class="cg-item"><strong>A new assessment</strong><br><span class="cg-hint">For another site, a later period, or after you have acted on these findings.</span><br><a class="cg-btn cg-small cg-ghost" href="#/">Start one</a></div>
      </div><p class="cg-msg" id="next-msg"></p></div>`;
  }
  function nav() {
    document.getElementById('topnav').innerHTML = `<a href="#/">Assessments</a><a href="#/reports">Reports</a><a href="#/messages">Messages</a><a href="#/billing">Billing</a><a href="help.html">How it works</a><a href="#/account">Account</a><button type="button" class="cg-link" id="out">Sign out</button>`;
    document.getElementById('out').onclick = async () => { const r = await api('/api/auth/logout', { method: 'POST' }); location.href = r && r.testCentre ? 'admin.html#/test-centre' : 'index.html'; };
    testBanner();
  }
  // Product Test Centre: a clear band while the owner is inside the test business, with the way back to the owner area
  function testBanner() {
    if (!me || !me.testCentre || document.getElementById('tc-band')) return;
    const band = document.createElement('div'); band.id = 'tc-band'; band.className = 'cg-banner cg-card'; band.setAttribute('role', 'status');
    band.innerHTML = '<strong>Test Centre:</strong> you are the owner, using the test business. Paid packages cost £1 here and are refunded from the Test Centre. <button type="button" class="cg-btn cg-small" id="tc-back">Return to owner area</button>';
    view.parentNode.insertBefore(band, view);
    document.getElementById('tc-back').onclick = async () => { const r = await api('/api/test-centre/return', { method: 'POST' }); location.href = r.url; };
  }
  function banners() {
    let h = '';
    if (CAT && CAT.monitor && CAT.monitor.pastDue && CAT.monitor.pastDue.inGrace) h += `<div class="cg-banner cg-err"><strong>Your SCIE Monitor renewal payment was not taken.</strong> Update your card under <a href="#/billing">Billing</a> by ${date(CAT.monitor.pastDue.graceEnds)}. Until then a refresh already issued stays usable; no new refresh is issued until payment succeeds.</div>`;
    if (!me.user.emailVerified) h += `<div class="cg-banner">Please confirm your email address using the link we sent you. <button type="button" class="cg-link" id="resend">Send the link again</button> <span id="resend-msg"></span></div>`;
    if (!me.user.termsAccepted) h += `<form class="cg-banner" id="terms"><label><input type="checkbox" name="accept" required> I have read and accept the <a href="terms.html" target="_blank" rel="noopener">engagement terms and data-handling statement</a> (version ${esc(me.user.termsVersion)}).</label> <button class="cg-btn cg-small">Accept</button></form>`;
    return h;
  }
  function wireBanners() {
    const r = document.getElementById('resend'); if (r) r.onclick = async () => { try { await api('/api/auth/resend-verification', { method: 'POST' }); msg(document.getElementById('resend-msg'), 'Sent.', 'ok'); } catch (e) { msg(document.getElementById('resend-msg'), e.message, 'err'); } };
    const t = document.getElementById('terms'); if (t) t.onsubmit = async e => { e.preventDefault(); await api('/api/auth/terms', { method: 'POST', body: { accept: true, version: me.user.termsVersion } }); me = await api('/api/auth/me'); route(); };
  }
  const badge = s => `<span class="cg-status cg-s-${esc(s)}">${esc(STATUS[s] || s)}</span>`;
  function stepper(s) {
    if (s === 'closed' || s === 'not-proceeding') return `<p>${badge(s)}</p>`;
    const at = s === 'more-data' ? STEPS.indexOf('checking') : STEPS.indexOf(s);
    return `<ol class="cg-steps">${STEPS.map((x, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}">${esc(STATUS[x])}</li>`).join('')}</ol>`;
  }

  // reports over time (28 Dec 2026): shown once there are two released reports to compare
  function historyCard(h) {
    const R = (h && h.reports) || []; if (R.length < 2) return '';
    const dt = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), n = v => v == null ? '–' : v;
    const ch = c => !c ? '–' : c.unchanged ? 'No change' : [c.new ? c.new + ' new' : '', c.back ? c.back + ' back again' : '', c.gone ? c.gone + ' no longer found' : '', c.open ? c.open + ' still open' : ''].filter(Boolean).join(', ');
    return `<section class="cg-card" id="history"><h2>Your stock position over time</h2><p class="cg-hint">Each released report, newest first. Changes are worked out by SCIE Monitor against your previous report.</p>
      <table class="cg-table cg-stack"><thead><tr><th>Report</th><th>Act now</th><th>Act this week</th><th>All findings</th><th>Since the one before</th></tr></thead><tbody>
      ${R.map(r => `<tr><td data-label="Report"><a href="#/case/${esc(r.caseId)}">${esc(dt(r.releasedAt))}</a> · ${esc(r.title || '')}</td><td data-label="Act now">${n(r.actNow)}</td><td data-label="Act this week">${n(r.thisWeek)}</td><td data-label="All findings">${n(r.findings)}</td><td data-label="Since before">${esc(ch(r.change))}</td></tr>`).join('')}</tbody></table></section>`;
  }
  /* Latest results on sign-in (1 Jan 2027): the newest report with results pages, with a direct link to each results area, so a customer
     sees what SCIE found and where to look straight away. Areas the package does not include are muted with the package that adds them. */
  async function latestResults() {
    const box = document.getElementById('latest-results'); if (!box) return;
    try {
      const { reports: rs } = await api('/api/reports'), r = (rs || []).filter(x => x.current && !x.example).sort((a, b) => String(b.releasedAt).localeCompare(String(a.releasedAt)))[0]; if (!r) return;
      const R = await api(`/api/cases/${r.caseId}/files/${r.id}/results`); if (!R || !(R.v >= 3)) return;
      const o = R.overview || {}, locked = new Set([...(R.locked || []), ...((R.locked || []).length ? ['why'] : [])]), why = (o.investigation && (o.investigation.problems || []).length) || (o.sensitivity && o.sensitivity.checked);
      const areas = [['overview', 'Overview'], ...(R.monitor ? [['since', 'Changes over time']] : []), ['why', 'Investigations'], ['stock', 'Stock health & risk'], ['money', 'Money in stock'], ['forecast', 'Forecasts & accuracy'], ['buy', 'What to buy'], ['suppliers', 'Suppliers'], ['make', 'Materials & production'], ['data', 'Your data']]
        .filter(([k]) => k === 'overview' || k === 'since' || (R.areas || []).includes(k) || locked.has(k) || (k === 'why' && why));
      const top = (o.findings || [])[0], base = `#/results/${esc(r.caseId)}/${esc(r.id)}/`;
      box.innerHTML = `<section class="cg-card cg-latest"><div class="cg-latest-head"><div><p class="rs-kicker">Your latest results</p><h2>${esc(r.title)}</h2><p class="cg-hint">${esc(r.packageName)} · released ${date(r.releasedAt)}</p></div>
        <a class="cg-btn" href="${base}overview">Open your results</a></div>
        ${top ? `<p class="cg-latest-top"><span class="rs-tier rs-${/now/i.test(top.tier || '') ? 'now' : /week/i.test(top.tier || '') ? 'week' : 'mon'}">${esc(top.tier || '')}</span> <b>${esc(top.title)}</b></p>` : ''}
        <nav class="cg-latest-areas" aria-label="Results areas">${areas.map(([k, l]) => `<a href="${base}${k}"${locked.has(k) ? ' class="is-more"' : ''}>${esc(l)}${locked.has(k) ? `<small>${k === 'make' ? 'Manufacturing' : 'Diagnostic'}</small>` : ''}</a>`).join('')}</nav></section>`;
    } catch (e) { /* the rest of the dashboard does not depend on this */ }
  }
  async function home() {
    const { cases } = await api('/api/cases'), hist = await api('/api/history').catch(() => null);
    /* the next step, always at the top (20 Dec 2026, customer-journey audit): a new customer is pointed to the Free Health Check;
       otherwise the one thing waiting for the customer: files not sent, more information needed, or a report ready to read */
    const own = cases.filter(c => !c.example), hcUsed = own.some(c => c.package === 'health-check');
    const pick = own.find(c => c.status === 'more-data') || own.find(c => c.status === 'report-ready' && c.package === 'health-check' && !own.some(x => x.upgradedFrom === c.id)) || own.find(c => c.status === 'draft');
    const next = !own.length ? `<section class="cg-card cg-next"><h2>Start here: your Free Health Check</h2><p>Send the stock, sales and purchasing exports your system already produces. SCIE checks them and sends you a short report: your headline stock position, where the business is exposed, and the five things to look at first. Free, one per business, no obligation.</p><p><button type="button" class="cg-btn" id="starthc">Start my Free Health Check</button> <a href="help.html" target="_blank" rel="noopener">What to send</a></p><p class="cg-msg" id="starthc-msg"></p></section>`
      : pick ? `<section class="cg-card cg-next"><h2>Your next step</h2><p>${pick.status === 'more-data' ? `SCIE needs a little more information for <strong>${esc(pick.title)}</strong>.` : pick.status === 'report-ready' ? `Your Free Health Check is ready. Read it, then see what the full Diagnostic adds: nothing to upload again.` : `<strong>${esc(pick.title)}</strong> has not been sent yet. Finish the matching and send it when you are ready.`}</p><p><a class="cg-btn" href="#/case/${esc(pick.id)}">${pick.status === 'report-ready' ? 'Open my Health Check' : pick.status === 'more-data' ? 'See what is needed' : 'Continue'}</a></p></section>` : '';
    view.innerHTML = banners() + next + '<div id="latest-results"></div>' + historyCard(hist) + `<h1>Your assessments</h1>
      ${CAT.monitor && CAT.monitor.refresh && CAT.monitor.refresh.available && !cases.some(c => c.package === 'monitor' && ['draft', 'more-data'].includes(c.status)) ? `<section class="cg-card cg-next"><h2>Your SCIE Monitor refresh is ready</h2><p>This month's refresh is available until ${date(CAT.monitor.refresh.until)}. Upload your updated stock, sales and purchasing exports: your saved matching is reused, so it takes a few minutes. An unused refresh does not carry over.</p><button type="button" class="cg-btn" id="startmon">Start my SCIE Monitor refresh</button> <span class="cg-msg" id="startmon-msg"></span></section>` : ''}
      ${cases.length ? `<div class="cg-list">${cases.map(c => `<a class="cg-item" href="#/case/${esc(c.id)}"><strong>${esc(c.title)}</strong> ${badge(c.status)}<span class="cg-hint">${esc(c.packageName)} · ${esc(c.id)} · started ${date(c.createdAt)}</span></a>`).join('')}</div>` : '<p>You have no assessments yet.</p>'}
      <section class="cg-card"><h2>Start a new assessment</h2><form id="new"><label>Package <select name="package">${Object.entries(PKG()).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <label>Name for this assessment (optional) <input name="title" maxlength="120" placeholder="For example: Stock review, December 2026"></label>
      ${me.orgs.length > 1 ? `<label>Business <select name="orgId">${me.orgs.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label>` : ''}
      <button class="cg-btn">Start</button><p class="cg-msg" id="new-msg"></p></form>
      <p class="cg-hint">${CAT.payments === 'online' ? 'Starting an assessment is free. You pay when you send it (the Free Health Check is free, one per business). See <a href="#/billing">Billing</a> for what you have bought.' : 'Starting an assessment is free and commits you to nothing. Paid Diagnostics are paid for online before you send them. Online payment is not open yet, so the Free Health Check is available now.'}</p></section>`;
    let mf = []; try { mf = await (await fetch('/examples/manifest.json')).json(); } catch (e) { mf = []; }
    if (mf.length) view.insertAdjacentHTML('beforeend', `<section class="cg-card" id="examples"><h2>Explore an example business</h2>
      <p>Six invented businesses of different sizes and types, with realistic data, including one with clean data (Green), several with problems a consultant should look at (Amber) and one with too little data (Red). Choose one to see the whole process: upload, checking, matching, and the report SCIE prepares. <strong>All examples are fictional demonstrations</strong>, not real businesses or results.</p>
      <div class="cg-exgrid">${mf.map(b => `<article class="cg-ex"><h3>${esc(b.name)}</h3><p class="cg-hint">${esc(b.sector)} · ${esc(b.size)}</p><p>${esc(b.description)}</p>
        <details><summary>What it contains and what is missing</summary><p><strong>Contains</strong></p><ul>${b.contains.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p><strong>Missing</strong></p><ul>${b.missing.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>
        <details><summary>What SCIE should find</summary><ul>${b.expect.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>
        ${b.quality ? `<p class="cg-qc cg-qc-${esc(b.quality.expected)}"><strong>Expected quality: ${esc(b.quality.expected.toUpperCase())}</strong> ${esc(b.quality.why)}</p>` : ''}
        <button type="button" class="cg-btn cg-small" data-ex="${esc(b.id)}">Try this example</button> <span class="cg-msg" id="ex-${esc(b.id)}"></span></article>`).join('')}</div></section>`);
    document.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => tryExample(mf.find(x => x.id === b.dataset.ex), b));
    latestResults();
    wireBanners();
    { const sm = document.getElementById('startmon'); if (sm) sm.onclick = async () => { busy(sm, true); try { const r = await api('/api/cases', { method: 'POST', body: { package: 'monitor' } }); location.hash = '#/case/' + r.id; } catch (e) { msg(document.getElementById('startmon-msg'), e.message, 'err'); busy(sm, false); } }; }
    { const sh = document.getElementById('starthc'); if (sh) sh.onclick = async () => { busy(sh, true); try { const r = await api('/api/cases', { method: 'POST', body: { package: 'health-check', title: 'Free Health Check' } }); location.hash = '#/case/' + r.id; } catch (err) { busy(sh, false); msg(document.getElementById('starthc-msg'), err.message, 'err'); } }; }
    document.getElementById('new').onsubmit = async e => { e.preventDefault(); try { const r = await api('/api/cases', { method: 'POST', body: form(e.target) }); location.hash = '#/case/' + r.id; } catch (err) { msg(document.getElementById('new-msg'), err.message, 'err'); } };
  }

  async function tryExample(b, btn) {
    const m = document.getElementById('ex-' + b.id); busy(btn, true);
    try { const r = await api('/api/cases', { method: 'POST', body: { package: b.package, example: b.id } });
      for (const name of b.files) { msg(m, `Loading ${name}…`); const res = await fetch(`/examples/${encodeURIComponent(b.id)}/${encodeURIComponent(name)}`); const buf = await res.arrayBuffer(), file = new File([buf], name);
        const pr = CGIntake.profile(name, buf), up = await upload(r.id, file, null, () => {}); await api(`/api/cases/${encodeURIComponent(r.id)}/files/${up.id}/profile`, { method: 'POST', body: pr }); }
      location.hash = '#/case/' + r.id;
    } catch (e) { msg(m, e.message, 'err'); busy(btn, false); }
  }
  // plain-language guidance for someone who has never used SCIE (13 Dec 2026)
  const MAKES = /manufacturing/;
  function whatToSend(pkg) {
    const m = MAKES.test(pkg || ''), row = (what, need) => `<li><strong>${what}</strong> <span class="cg-hint">${need}</span></li>`;
    return `<details class="cg-box" open><summary>What to send${m ? ' (manufacturer)' : ''}</summary><ul class="cg-send">
      ${row('Stock list', 'needed: each item and the quantity in stock, and on order if you have it')}
      ${row('Sales history', 'needed: units sold by product and month, or invoice lines; 12 months or more is best')}
      ${row('Product list with costs and prices', 'recommended')}${row('Supplier list with lead times', 'recommended')}
      ${row('Purchase orders, open and received', m ? 'recommended: real lead times and supplier reliability' : 'recommended: which products to reorder, overdue orders and how reliably suppliers deliver')}
      ${m ? row('Bills of materials and a materials list', 'needed for material ordering advice') + row('Works orders', 'optional') : ''}</ul>
      <p class="cg-hint">Missing something? Send what you have: SCIE tells you what each missing file would add, and you can add files later. <a href="help.html#exports" target="_blank" rel="noopener">Where to find these in Shopify, Square, Xero, Sage, QuickBooks, Odoo or Business Central</a> · <a href="export-guides.html" target="_blank" rel="noopener">Export guides (Shopify, Square, Xero, Excel)</a> · <a href="resources/data-requirements-guide.html" target="_blank" rel="noopener">Full data guide</a> · <a href="resources/SCIE-data-template.xlsx">Blank template</a></p></details>`;
  }
  function nextSteps(c, pay) {
    const auto = c.reviewMode !== 'consultant', at = { submitted: 0, checking: 0, analysing: 1 }[c.status] || 0;
    const steps = auto ? ['We check your files and the matching', 'SCIE analyses your data and prepares your report', 'Automatic quality checks; your consultant checks your first report and any report that needs it', 'You are emailed when your report is ready to download']
      : ['We check your files and the matching', 'SCIE analyses your data', 'Your consultant reviews the findings and adds commentary', 'You are emailed when your report is ready to download'];
    if (pay) steps.splice(steps.length - 1, 0, `Your report is released once your payment of ${pay.price} has been recorded and any review it needs is complete`);
    return `<section class="cg-card"><h2>What happens next</h2>${c.statusNote ? `<p>${esc(c.statusNote)}</p>` : ''}<ol class="cg-howto">${steps.map((s, i) => `<li${i < at ? ' class="cg-done"' : i === at ? ' class="cg-now"' : ''}>${esc(s)}${i < at ? ' ✓' : ''}</li>`).join('')}</ol>
      <p class="cg-hint">${auto ? 'No report is released until it has passed the quality checks.' : 'Nothing is sent to you until your consultant has approved it.'} You do not need to do anything unless we message you; you can still send us a message below.</p></section>`;
  }
  /* Free Health Check -> paid assessment (19 Dec 2026): what the Diagnostic adds, the price, and one button that starts it with
     the Health Check's files and matching. Payment is taken when the Diagnostic is sent, as for any paid assessment. */
  view.addEventListener('click', async e => { const b = e.target.closest && e.target.closest('[data-upgrade]'); if (!b) return;
    const cid = (location.hash.match(/^#\/case\/([^/?]+)/) || [])[1]; if (!cid) return; busy(b, true);
    try { const r = await api(`/api/cases/${cid}/upgrade`, { method: 'POST', body: { package: b.dataset.upgrade } }); location.hash = '#/case/' + encodeURIComponent(r.id); }
    catch (err) { busy(b, false); msg(document.getElementById('upg-msg'), err.message, 'err'); } });
  /* What each service includes (19 Dec 2026): one definition from the server (lib/catalog.js FEATURES / INCLUDES), shown as a
     comparison wherever a customer chooses between services */
  const cell = v => v === true ? '<span aria-label="Included">✓</span>' : v === 'addon' ? '<span class="cg-hint">Extra</span>' : !v ? '<span aria-label="Not included">–</span>' : esc(v);
  function compareTable(keys, labels) {
    const ps = keys.map(k => CAT.products.find(p => p.key === k)).filter(p => p && p.includes); if (ps.length < 2 || !CAT.features) return '';
    const rows = CAT.features.filter(([f]) => ps.some(p => p.includes[f]));
    return `<div class="cg-scroll"><p class="cg-hint cg-swipe">Swipe the table sideways to see every service.</p><table class="cg-table cg-compare"><thead><tr><th></th>${ps.map((p, i) => `<th scope="col">${esc((labels && labels[i]) || p.name)}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(([f, label]) => `<tr><th scope="row">${esc(label)}</th>${ps.map(p => `<td>${cell(p.includes[f])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  const priceText = p => p.free ? '<strong>Free</strong>' : p.price != null ? `<strong>${money(Math.round(p.price * 100), 'gbp')}</strong>${p.priceNote ? ' <span class="cg-hint">' + esc(p.priceNote) + '</span>' : ''}` : p.quote ? '<span class="cg-hint">Quoted for each job</span>' : '<span class="cg-hint">Price on request</span>';
  // A paid assessment with its report: what it included (unlocked) and what can still be added (available at extra cost)
  function includedPanel(c) {
    const pr = CAT.products.find(p => p.key === c.package); if (c.example || c.package === 'health-check' || c.status !== 'report-ready' || !pr || !pr.includes || !CAT.features) return '';
    const inc = CAT.features.filter(([f]) => pr.includes[f] && pr.includes[f] !== 'addon'), call = CAT.products.find(p => p.key === 'findings-review');
    const reviewed = c.reviewMode === 'consultant';
    return `<section class="cg-card cg-included"><h2>What this assessment includes</h2><ul class="cg-ticks">${inc.map(([f, l]) => `<li>✓ ${esc(l)}${typeof pr.includes[f] === 'string' ? ': ' + esc(pr.includes[f]) : ''}</li>`).join('')}${reviewed ? '<li>✓ Consultant review and written commentary</li>' : ''}</ul>
      ${call ? `<h3>Available to add</h3><p><strong>${esc(call.name)}</strong>: ${priceText(call)}<br><span class="cg-hint">${esc(call.what || '')}</span><br><a class="cg-btn cg-small" href="#/billing">See how to book it</a></p>` : ''}</section>`;
  }
  let PRICES = null;
  function upgradePanel(d) {
    const u = d.upgrade; if (!u) return '';
    if (u.state === 'upgraded') return `<section class="cg-card"><h2>Full Diagnostic</h2><p>You have upgraded this Health Check. <a class="cg-btn cg-small" href="#/case/${encodeURIComponent(u.caseId)}">Open your Diagnostic</a></p></section>`;
    if (u.state === 'not-yet') return `<section class="cg-card cg-upsell"><h2>After your Health Check</h2><p class="cg-hint">When your Health Check is ready you can upgrade it to the full SCIE Diagnostic here, using the same files and matching.</p></section>`;
    if (u.state === 'data-deleted') return `<section class="cg-card cg-upsell"><h2>Want the full picture?</h2><p>This Health Check's data has been deleted (we keep data 30 days after the report). Start a <a href="#/">new Diagnostic</a> and upload your files again.</p></section>`;
    const pr = k => (PRICES || []).find(x => x.key === k) || {}, offers = CAT.products.filter(p => /^diagnostic-/.test(p.key) && pr(p.key).available !== false),
      price = p => pr(p.key).price != null ? `<strong>${money(Math.round(pr(p.key).price * 100), 'gbp')}</strong>${pr(p.key).note ? ' ' + esc(pr(p.key).note) : ''}` : 'Price on request';
    return `<section class="cg-card cg-upsell"><h2>Upgrade to the full SCIE Diagnostic</h2>
      <p>Your Health Check is a short overview. The Diagnostic analyses the same data in full:</p>
      ${compareTable(['health-check', 'diagnostic-stock'], ['Health Check', 'Diagnostic'])}
      <p class="cg-hint">No uploading or matching again: your files and matching are copied. ${u.keepUntil ? `Available until ${date(u.keepUntil)}, when this Health Check's data is deleted.` : ''} ${CAT.payments === 'online' ? 'You pay when you send the Diagnostic.' : 'You pay online before you send the Diagnostic. Online payment is not open yet.'}</p>
      <div class="cg-list">${offers.map(p => `<div class="cg-item"><strong>${esc(p.name)}</strong><br><span class="cg-hint">${esc(p.what || '')}</span><br>${price(p)}<br><button type="button" class="cg-btn" data-upgrade="${esc(p.key)}">Upgrade to ${esc(p.name.replace('SCIE Diagnostic: ', ''))} Diagnostic</button></div>`).join('') || '<p>The Diagnostic is not offered at the moment. <a href="#/messages">Ask us</a>.</p>'}</div>
      <p class="cg-msg" id="upg-msg"></p></section>`;
  }
  async function casePage(id) {
    const d = await api('/api/cases/' + encodeURIComponent(id)), c = d.case;
    if (d.upgrade && d.upgrade.state === 'available' && !PRICES) { try { PRICES = (await api('/api/prices')).prices; } catch (e) { PRICES = []; } }
    if (cache.id !== id) cache = { id, files: {} };
    const data = d.files.filter(f => f.kind !== 'report'), reports = d.files.filter(f => f.kind === 'report');
    const open = ['draft', 'submitted', 'checking', 'more-data'].includes(c.status), editable = ['draft', 'more-data'].includes(c.status);
    const live = data.filter(f => !f.deletedAt); let exm = null;
    if (c.example) { try { exm = (await (await fetch('/examples/manifest.json')).json()).find(x => x.id === c.example); } catch (e) { exm = null; } }
    view.innerHTML = banners() + `<p><a href="#/">‹ All assessments</a></p><h1>${esc(c.title)}</h1><p class="cg-hint">${esc(c.packageName)} · ${esc(c.id)}</p>${stepper(c.status)}
      ${exm ? `<div class="cg-banner"><strong>Fictional demonstration.</strong> ${esc(exm.label)} Go through each step as you would with your own files, then see the report SCIE prepares and its quality decision. Nothing here is sent to the consultant.${exm.quality ? ` <strong>Expected quality: ${esc(exm.quality.expected.toUpperCase())}.</strong> ${esc(exm.quality.why)}` : ''}
        <details><summary>What SCIE should find</summary><ul>${exm.expect.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details></div>` : ''}
      ${d.upgrade && d.upgrade.state === 'available' ? '' : upgradePanel(d)}
      ${d.upgradedFrom ? `<div class="cg-banner"><strong>Started from your Free Health Check.</strong> Your files and matching were copied from <a href="#/case/${encodeURIComponent(d.upgradedFrom.id)}">${esc(d.upgradedFrom.title)}</a>, so nothing needs uploading again.${c.status === 'draft' ? ' Check the matching below, then send it: SCIE prepares the full Diagnostic report.' : ''}</div>` : ''}
      ${c.status === 'more-data' && c.statusNote ? `<div class="cg-banner"><strong>We need a little more:</strong> ${esc(c.statusNote)}</div>` : ''}
      ${!c.example && ['submitted', 'checking', 'analysing'].includes(c.status) ? nextSteps(c, d.payment) : ''}
      ${c.reviewMode === 'consultant' && !c.example ? '<p class="cg-hint">Consultant review is included: your consultant checks the findings and adds commentary before your report is released.</p>' : ''}
      ${includedPanel(c)}
      ${reports.length ? `<section class="cg-card"><h2>Your report</h2>${(() => { const rs = reports.slice().sort((a, b) => (b.version || 0) - (a.version || 0)), cur = rs.find(f => f.reportStatus !== 'superseded') || rs[0], old = rs.filter(f => f !== cur);
          return `<p><a class="cg-btn" data-rs hidden href="#/results/${esc(c.id)}/${esc(cur.id)}">Open your results</a> <a class="cg-btn cg-btn-2" href="/api/cases/${esc(c.id)}/files/${esc(cur.id)}/download">Download ${esc(cur.name)}</a> <span class="cg-hint">${cur.version > 1 ? 'version ' + cur.version + ', ' : ''}released ${date(cur.releasedAt)}</span></p>
          ${cur.quality ? `<div class="cg-qc cg-qc-${esc(cur.quality.level)}"><strong>Quality check: ${esc(cur.quality.level.toUpperCase())}</strong> ${cur.quality.level === 'green' ? 'Every automatic quality rule passed: for a real business this report is released automatically (except its first report, which the consultant always checks).' : 'For a real business this report would be held for a consultant to check first, because:'}${cur.quality.reasons.length ? `<ul>${cur.quality.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}<span class="cg-hint">Example report: fictional data, delivered so you can see the result.</span></div>` : ''}
          ${cur.commentary ? `<div class="cg-box"><h4>Consultant's commentary</h4><p class="cg-pre">${esc(cur.commentary)}</p></div>` : ''}
          ${old.length ? `<details><summary>Earlier versions (${old.length})</summary><ul>${old.map(f => `<li><a href="/api/cases/${esc(c.id)}/files/${esc(f.id)}/download">${esc(f.name)}</a> <span class="cg-hint">version ${f.version}, released ${date(f.releasedAt)}, replaced</span></li>`).join('')}</ul></details>` : ''}`; })()}
        <details class="cg-box"><summary>How to read your report</summary><ul>
          <li>Start with the <strong>executive summary</strong>: what needs doing first, in plain language.</li>
          <li>Each finding says <strong>how urgent</strong> it is (Act now, Act this week, Monitor) and, separately, the <strong>data confidence</strong>: how complete the data behind it is.</li>
          <li><strong>Money figures</strong> are sales at risk, suggested purchasing or potential excess. They are never added together and none of them is a saving.</li>
          <li>SCIE suggests; you decide. It places no orders. <a href="help.html#findings" target="_blank" rel="noopener">More about reading findings</a></li></ul></details>
        ${!c.example && c.status === 'report-ready' ? afterReport(c) : `<p class="cg-hint">Want to go through it together, or book the next review? <a href="#" data-req="follow-up">Ask for follow-up work</a>.</p>`}</section>` : ''}
      ${d.upgrade && d.upgrade.state === 'available' ? upgradePanel(d) : ''}
      ${open ? `<section class="cg-card"><h2>1. Send your files</h2>
        <p>Excel (.xlsx, .xls) or CSV, up to 50 MB each. Send the exports exactly as your system produces them: no need to rearrange anything.</p>
        ${whatToSend(c.package)}
        <label class="cg-drop" id="drop"><input type="file" id="pick" multiple accept=".xlsx,.xls,.xlsm,.csv"><span>Choose files, or drop them here</span></label>
        <div id="up"></div>
        <details class="cg-more"><summary>Share from OneDrive, SharePoint or Google Drive instead</summary>
          <form id="link"><label>Sharing link to one file <input name="url" type="url" required placeholder="https://…"></label><button class="cg-btn cg-small">Add link</button></form>
          <p class="cg-hint">Set the file's sharing to "Anyone with the link can view" so we can collect it, then switch sharing off once the file shows below. Links that need a sign-in are kept, and we will contact you.</p><p class="cg-msg" id="link-msg"></p></details></section>` : ''}
      <section class="cg-card"><h2>${open ? '2. ' : ''}Files</h2>${data.length ? `<table class="cg-table"><thead><tr><th>File</th><th>Status</th><th>Added</th><th></th></tr></thead><tbody>${data.map(f => `<tr class="${f.deletedAt ? 'cg-gone' : ''}"><td>${f.kind === 'link' || f.deletedAt ? esc(f.name) : `<a href="/api/cases/${esc(c.id)}/files/${esc(f.id)}/download">${esc(f.name)}</a>`} <span class="cg-hint">${size(f.size)}${f.source !== 'upload' ? ' · ' + esc(f.source) : ''}</span>${f.profile && f.profile.sheets ? `<br><span class="cg-hint">${f.profile.sheets.map(s => `${esc(s.name)}: ${s.rows} rows${s.guess && s.guess.type ? ' (probably ' + esc(s.guess.type.toLowerCase()) + ')' : ''}`).join('; ')}</span>` : ''}</td>
          <td>${f.deletedAt ? esc(f.deletedReason || 'Deleted') : f.kind === 'link' ? esc(f.linkNote || 'Link') : FSTATUS(f)}</td><td>${date(f.deletedAt || f.uploadedAt)}</td>
          <td>${open && !f.deletedAt ? `<button type="button" class="cg-link" data-rep="${esc(f.id)}">Replace</button>${editable ? ` · <button type="button" class="cg-link" data-del="${esc(f.id)}">Remove</button>` : ''}` : ''}</td></tr>`).join('')}</tbody></table><input type="file" id="rep-pick" accept=".xlsx,.xls,.xlsm,.csv" hidden>` : '<p>No files yet.</p>'}
        ${c.dataDeletedAt ? `<p class="cg-hint">Data files deleted on ${date(c.dataDeletedAt)}, as agreed.</p>` : c.deleteDataBy ? `<p class="cg-hint">Your data files will be deleted on ${date(c.deleteDataBy)}, as agreed.</p>` : ''}</section>
      ${open && !live.some(f => f.kind === 'data') && editable ? `<section class="cg-card cg-later"><h2>3. Check and match your columns</h2><p class="cg-hint">Available once your files are uploaded. SCIE suggests which of your columns hold each item it needs; you confirm the suggestions. <a href="help.html#matching" target="_blank" rel="noopener">How matching works</a></p></section>` : ''}
      ${open && live.some(f => f.kind === 'data') ? `<section class="cg-card"><h2>3. Check and match your columns</h2><p>SCIE reads your files in your browser, works out what each sheet holds and suggests which of your columns hold each item it uses. Certain matches are accepted for you; please accept or change the rest. You can leave anything you are unsure about: we will check it. <a href="help.html#matching" target="_blank" rel="noopener">How matching works</a></p>
        ${d.mapping ? `<p>Matching ${d.mapping.status === 'complete' ? '<strong>complete</strong>' : d.mapping.status === 'needs-confirmation' ? '<strong>waiting for confirmation</strong>' : 'started'} (${dateTime(d.mapping.updatedAt)}).</p>` : ''}
        <button type="button" class="cg-btn" id="check">${d.mapping ? 'Review the matching' : 'Check my files'}</button><div id="match"></div><div id="result"></div></section>` : ''}
      ${c.example && ['draft', 'more-data'].includes(c.status) ? `<section class="cg-card"><h2>4. Prepare the example report</h2><p>SCIE analyses this example and checks the result against its quality rules, exactly as it would for your own data. You then see the report and the quality decision: <strong>Green</strong> (released automatically once a business has had its first report checked by the consultant), <strong>Amber</strong> (held for a consultant, with the reason) or <strong>Red</strong> (not released: the business is told what to add).</p>
        <button type="button" class="cg-btn" id="exrep"${d.mapping && d.mapping.status === 'complete' ? '' : ' disabled'}>Prepare the example report</button> <span class="cg-msg" id="exrep-msg">${d.mapping && d.mapping.status === 'complete' ? '' : 'Complete the matching first (step 3).'}</span></section>` : ''}
      ${/* moved 29 Dec 2026: offered just before sending, after the customer's own steps */ !c.example && c.package !== 'health-check' && c.reviewMode !== 'consultant' && !['report-ready', 'closed', 'not-proceeding'].includes(c.status) && CAT.products.some(p => p.key === 'consultant-review') ? `<section class="cg-card"><h2>Want a consultant to look at it?</h2><p>Your report is prepared and checked automatically. Add <strong>consultant review and commentary</strong> and your consultant checks the findings and writes commentary for you before it is released.</p><p><button type="button" class="cg-btn cg-ghost" id="addreview">Add consultant review</button> <span class="cg-msg" id="addreview-msg"></span></p></section>` : ''}
      ${editable && !c.example ? `<section class="cg-card"><h2>4. Send for assessment</h2><form id="submit"><label>Anything we should know? (optional) <textarea name="message" maxlength="2000" rows="3"></textarea></label>${(() => { const pp = CAT.products.find(p => p.key === c.package); if (!pp || pp.free || c.purchased || pp.kind !== 'assessment' || c.package === 'monitor' || CAT.showcase) return ''; return `<div class="cg-pay"><p>${pp.buy === 'online' ? `<strong>${esc(pp.name)}${pp.price != null ? ': £' + esc(pp.price.toLocaleString('en-GB', { minimumFractionDigits: pp.price % 1 ? 2 : 0 })) : ''}.</strong> You pay online before sending: our payment provider's secure page opens, then you return here and send. Nothing is charged until you pay.` : `<strong>${esc(pp.name)}</strong> is paid for online before it is sent, and online payment is not open yet. The Free Health Check is available now.`}</p>${voucherBox('case')}</div>`; })()}<button class="cg-btn"${live.length ? '' : ' disabled'}>Send for assessment</button><p class="cg-msg" id="submit-msg"></p></form></section>` : ''}
      <section class="cg-card"><h2>Messages about this assessment</h2>${d.requests.map(q => `<div class="cg-req"><strong>${esc(TYPES[q.type])}</strong> <span class="cg-hint">${dateTime(q.createdAt)}</span><p>${esc(q.message)}</p>${q.response ? `<p class="cg-reply"><strong>Reply:</strong> ${esc(q.response)}</p>` : '<p class="cg-hint">Awaiting reply</p>'}</div>`).join('') || '<p class="cg-hint">None yet.</p>'}
        <form id="req"><label>Type <select name="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label><label>Message <textarea name="message" required maxlength="4000" rows="3"></textarea></label><button class="cg-btn cg-small">Send message</button><p class="cg-msg" id="req-msg"></p></form></section>
      <section class="cg-card"><h2>History</h2><ul class="cg-timeline">${d.timeline.map(e => `<li><span class="cg-hint">${dateTime(e.at)}</span> ${esc(EVENT[e.action] || e.action)}${e.action === 'case.status' && e.detail ? ': ' + esc(STATUS[e.detail] || e.detail) : ''}</li>`).join('')}</ul></section>`;
    wireBanners(); wireCase(c, d);
  }
  const FSTATUS = f => f.checkStatus === 'unreadable' ? `<span class="cg-err">Could not be read.</span> <span class="cg-hint">${esc(f.checkNote || '')} Use Replace with a re-saved copy.</span>` : f.checkStatus === 'problem' ? `Received · <span class="cg-hint">worth a look: ${esc(f.checkNote || '')}</span>` : f.checkStatus === 'checked' ? 'Received and checked' : 'Received';
  const EVENT = { 'case.created': 'Assessment started', 'case.submitted': 'Data sent for assessment', 'file.uploaded': 'File uploaded', 'link.added': 'Shared link added',
    'link.fetched': 'File collected from a shared link', 'file.removed': 'File removed', 'mapping.saved': 'Column matching saved', 'case.status': 'Status changed',
    'report.released': 'Report released', 'case.files.deleted': 'Data files deleted', 'file.replaced': 'File replaced', 'request.created': 'Message sent', 'request.answered': 'Reply received' };

  function upload(caseId, file, replaces, onProgress) {
    return new Promise((res, rej) => { const x = new XMLHttpRequest();
      x.open('POST', `/api/cases/${encodeURIComponent(caseId)}/files?name=${encodeURIComponent(file.name)}${replaces ? '&replaces=' + encodeURIComponent(replaces) : ''}`); x.setRequestHeader('X-CG-Request', '1');
      x.upload.onprogress = e => e.lengthComputable && onProgress(Math.round(100 * e.loaded / e.total));
      x.onload = () => { let d = null; try { d = JSON.parse(x.responseText); } catch (e) { /* */ } x.status < 300 ? res(d) : rej(new Error((d && d.error) || 'Upload failed.')); };
      x.onerror = () => rej(new Error('The connection was interrupted. Please try again.')); x.send(file); });
  }
  async function sendFiles(c, list, replaces) {
    const box = document.getElementById('up');
    for (const file of list) {
      const row = document.createElement('p'); row.className = 'cg-msg'; box.appendChild(row); row.textContent = `${file.name}: checking…`;
      try {
        if (file.size > 50 * 1048576) throw new Error('larger than 50 MB. Split it into smaller files, or send a sharing link.');
        const buf = await file.arrayBuffer(), pr = CGIntake.profile(file.name, buf);
        const r = await upload(c.id, file, replaces, p => { row.textContent = `${file.name}: uploading ${p}%`; });
        await api(`/api/cases/${encodeURIComponent(c.id)}/files/${r.id}/profile`, { method: 'POST', body: pr });
        if (pr.status !== 'unreadable') cache.files[r.id] = { name: r.name, buf };
        if (replaces) delete cache.files[replaces];
        const what = pr.status === 'unreadable' ? `received, but it could not be read. ${pr.note}` : `received (${pr.profile.sheets.map(s => `${s.name}: ${s.rows} rows${s.guess && s.guess.type ? ', probably ' + s.guess.type.toLowerCase() : ''}`).join('; ')})`;
        msg(row, `${file.name}: ${what}${r.replaced ? `. It replaces ${r.replaced}, which has been deleted.` : ''}${r.duplicateOf ? `. This is the same as ${r.duplicateOf}, already sent.` : ''}`, pr.status === 'unreadable' ? 'err' : 'ok');
      } catch (e) { msg(row, `${file.name}: ${e.message}`, 'err'); }
    }
    setTimeout(() => casePage(c.id), 1200);
  }
  async function loadFiles(c, d) {
    const out = [];
    for (const f of d.files.filter(f => f.kind === 'data' && !f.deletedAt && f.checkStatus !== 'unreadable')) {
      if (!cache.files[f.id]) { const r = await fetch(`/api/cases/${encodeURIComponent(c.id)}/files/${f.id}/download`, { credentials: 'same-origin' }); if (!r.ok) throw new Error(`${f.name} could not be read.`); cache.files[f.id] = { name: f.name, buf: await r.arrayBuffer() }; }
      out.push(cache.files[f.id]);
    }
    return out;
  }
  function showResult(el, v) {
    el.innerHTML = `${v.ok ? '<p class="cg-msg cg-ok">Everything SCIE needs is matched.</p>' : '<p class="cg-msg cg-err">Some items need your attention:</p>'}
      ${v.errors.length ? `<ul class="cg-err-list">${v.errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${v.warnings.length ? `<details open><summary>Points to check (${v.warnings.length})</summary><ul>${v.warnings.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      ${v.info && v.info.length ? `<details><summary>Notes (${v.info.length})</summary><ul>${v.info.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}`;
  }
  function wireCase(c, d) {
    document.querySelectorAll('[data-req]').forEach(a => a.onclick = e => { e.preventDefault(); const f = document.getElementById('req'); f.type.value = a.dataset.req; f.message.focus(); });
    const pick = document.getElementById('pick'), drop = document.getElementById('drop');
    if (pick) { pick.onchange = () => { sendFiles(c, [...pick.files]); pick.value = ''; };
      drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); }); drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); sendFiles(c, [...e.dataTransfer.files]); }); }
    const lf = document.getElementById('link'); if (lf) lf.onsubmit = async e => { e.preventDefault(); const b = e.submitter; busy(b, true);
      try { const r = await api(`/api/cases/${encodeURIComponent(c.id)}/links`, { method: 'POST', body: form(e.target) });
        msg(document.getElementById('link-msg'), r.fetched ? `Collected ${r.name} (${size(r.size)}). You can switch sharing off now.` : r.note, r.fetched ? 'ok' : 'err'); setTimeout(() => casePage(c.id), 1500);
      } catch (err) { msg(document.getElementById('link-msg'), err.message, 'err'); } finally { busy(b, false); } };
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('Remove this file? It is deleted from our storage.')) return; await api(`/api/cases/${encodeURIComponent(c.id)}/files/${b.dataset.del}`, { method: 'DELETE' }); delete cache.files[b.dataset.del]; casePage(c.id); });
    const rp = document.getElementById('rep-pick'); let repFor = null;
    document.querySelectorAll('[data-rep]').forEach(b => b.onclick = () => { repFor = b.dataset.rep; rp.click(); });
    if (rp) rp.onchange = () => { if (rp.files[0]) { document.getElementById('up') || view.insertAdjacentHTML('beforeend', '<div id="up"></div>'); sendFiles(c, [rp.files[0]], repFor); } rp.value = ''; };
    const ck = document.getElementById('check'); if (ck) ck.onclick = async () => {
      busy(ck, true); const res = document.getElementById('result');
      try { const files = await loadFiles(c, d); if (!files.length) throw new Error('None of the files could be read. Replace them with re-saved copies.');
        const { wb, sources } = CGIntake.combine(files);
        const rem = d.mapping ? null : (await api(`/api/cases/${encodeURIComponent(c.id)}/remembered`)).remembered;
        await CGIntake.loadRules(); const st = CGIntake.plan(wb, d.mapping, rem, c.package), saved = d.mapping && d.mapping.result && d.mapping.result.opts;
        const m = CGIntake.matcher(document.getElementById('match'), wb, st.plan, saved || (rem && rem.opts) || CGIntake.defaultOpts(c.package), { changes: st.changes,
          help: h => api('/api/requests', { method: 'POST', body: { type: 'question', caseId: c.id, message: `Help with a heading: "${h.heading}" in my sheet "${h.sheet}" (SCIE ${h.scie}). I could not tell which SCIE field it is.` } }).catch(() => null) });
        res.innerHTML = `<p class="cg-hint">Read ${sources.length} file${sources.length > 1 ? 's' : ''}: ${sources.map(s => esc(s.file)).join(', ')}.</p><button type="button" class="cg-btn" id="save">Check and save</button><div id="vres"></div>`;
        document.getElementById('save').onclick = async ev => { busy(ev.target, true);
          try { const r = m.result(); CGIntake.showResult(document.getElementById('vres'), r);
            const sv = await api(`/api/cases/${encodeURIComponent(c.id)}/mapping`, { method: 'PUT', body: { plan: CGIntake.forSave(m.plan), result: r, signatures: CGIntake.signatures(wb, m.plan) } });
            document.getElementById('vres').insertAdjacentHTML('beforeend', `<p class="cg-hint">Saved (${sv.status === 'complete' ? 'complete; it will be offered again for your next assessment' : sv.status === 'needs-confirmation' ? 'some matches still wait for confirmation' : 'some items need attention'}). You can change it until you send the assessment.</p>`);
          } catch (e) { document.getElementById('vres').innerHTML = `<p class="cg-msg cg-err">${esc(e.message)}</p>`; } finally { busy(ev.target, false); } };
        if (d.mapping && d.mapping.result && d.mapping.result.readiness) CGIntake.showResult(document.getElementById('vres'), d.mapping.result);
      } catch (e) { res.innerHTML = `<p class="cg-msg cg-err">${esc(e.message)}</p>`; } finally { busy(ck, false); } };
    const xr = document.getElementById('exrep'); if (xr) xr.onclick = async () => { busy(xr, true);
      try { await api(`/api/cases/${encodeURIComponent(c.id)}/submit`, { method: 'POST', body: {} }); casePage(c.id); }
      catch (e) { msg(document.getElementById('exrep-msg'), e.message, 'err'); busy(xr, false); } };
    if (c.example && c.status === 'analysing') setTimeout(() => { if (location.hash === '#/case/' + c.id) casePage(c.id); }, 5000); // the example report usually takes under a minute
    wireVouchers(() => ({ caseId: c.id }), () => casePage(c.id));
    const sf = document.getElementById('submit'); if (sf) sf.onsubmit = async e => { e.preventDefault(); const b = e.submitter; busy(b, true);
      try { const fb = form(e.target); await api(`/api/cases/${encodeURIComponent(c.id)}/submit`, { method: 'POST', body: fb }); casePage(c.id); }
      catch (err) { const el = document.getElementById('submit-msg'); msg(el, err.message, 'err'); busy(b, false);
        if (err.code === 'payment_required' && err.buy) { el.insertAdjacentHTML('afterend', `<p><button type="button" class="cg-btn" id="buynow">Buy ${esc((CAT.products.find(p => p.key === err.buy) || {}).name || 'this package')}</button> <span class="cg-hint">You return here after paying, and can then send.</span></p>`);
          document.getElementById('buynow').onclick = ev => buy(err.buy, c.id, el); } } };
    view.querySelectorAll('[data-next]').forEach(x => x.onclick = () => buy(x.dataset.next, x.dataset.next === 'findings-review' ? c.id : null, document.getElementById('next-msg')));
    const addOn = document.getElementById('addreview'); if (addOn) addOn.onclick = () => buy('consultant-review', c.id, document.getElementById('addreview-msg'));
    document.getElementById('req').onsubmit = async e => { e.preventDefault(); const f = form(e.target); f.caseId = c.id;
      try { await api('/api/requests', { method: 'POST', body: f }); casePage(c.id); } catch (err) { msg(document.getElementById('req-msg'), err.message, 'err'); } };
  }

  async function messages() {
    const { requests } = await api('/api/requests');
    view.innerHTML = `<h1>Messages</h1>${requests.map(q => `<div class="cg-req"><strong>${esc(TYPES[q.type])}</strong> ${q.caseId ? `<a href="#/case/${esc(q.caseId)}">${esc(q.caseId)}</a>` : ''} <span class="cg-hint">${dateTime(q.createdAt)}</span><p>${esc(q.message)}</p>${q.response ? `<p class="cg-reply"><strong>Reply:</strong> ${esc(q.response)}</p>` : '<p class="cg-hint">Awaiting reply</p>'}</div>`).join('') || '<p>No messages yet.</p>'}
      <section class="cg-card"><h2>New message</h2><form id="req"><label>Type <select name="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label><label>Message <textarea name="message" required maxlength="4000" rows="4"></textarea></label><button class="cg-btn">Send</button><p class="cg-msg" id="req-msg"></p></form></section>`;
    document.getElementById('req').onsubmit = async e => { e.preventDefault(); try { await api('/api/requests', { method: 'POST', body: form(e.target) }); messages(); } catch (err) { msg(document.getElementById('req-msg'), err.message, 'err'); } };
  }

  async function account() {
    const u = me.user;
    view.innerHTML = banners() + `<h1>Account</h1><section class="cg-card"><p><strong>${esc(u.name)}</strong><br>${esc(u.email)}${u.emailVerified ? '' : ' (not yet confirmed)'}</p><p>Business: ${me.orgs.map(o => esc(o.name)).join(', ')}</p></section>
      <section class="cg-card"><h2>Change password</h2><form id="pw"><label>Current password <input type="password" name="current" autocomplete="current-password" required></label><label>New password <input type="password" name="password" autocomplete="new-password" minlength="12" required></label><button class="cg-btn">Change password</button><p class="cg-msg" id="pw-msg"></p></form></section>
      <section class="cg-card"><h2>Two-step sign-in</h2>${u.mfaEnabled ? `<p>On. You enter a code from your authenticator app when you sign in.</p><form id="mfa-off"><label>Password <input type="password" name="password" required></label><button class="cg-btn cg-ghost">Turn off</button><p class="cg-msg" id="mfa-msg"></p></form>`
        : `<p>Recommended. Adds a code from an authenticator app (Google Authenticator, Microsoft Authenticator or similar) when you sign in.</p><button type="button" class="cg-btn" id="mfa-on">Set up</button><div id="mfa-set"></div>`}</section>`;
    view.insertAdjacentHTML('beforeend', `<section class="cg-card"><h2>Your team</h2><div id="team"><p class="cg-hint">Loading…</p></div>
      <form id="tinv" class="cg-inline"><input name="email" type="email" required placeholder="colleague@business.co.uk" aria-label="Colleague's email"> <button class="cg-btn cg-small">Invite a colleague</button> <span class="cg-msg" id="tinv-msg"></span></form>
      <p class="cg-hint">Everyone in your team sees your business's assessments and reports.</p></section>
      <section class="cg-card"><h2>Your data</h2><p>Data files are deleted 30 days after your report is released. Reports stay in your account. To have everything deleted sooner, or your account closed, <a href="#/messages">send us a message</a> and choose "Delete my data".</p></section>`);
    const team = async () => { const t = await api('/api/team'); document.getElementById('team').innerHTML = `<ul>${t.members.map(m => `<li>${esc(m.name)} <span class="cg-hint">${esc(m.email)}${m.confirmed ? '' : ' (invitation not yet accepted)'}</span>${m.you ? ' <span class="cg-tag">You</span>' : ` <button type="button" class="cg-link" data-rm="${esc(m.id)}">Remove</button>`}</li>`).join('')}</ul>`;
      document.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { if (!confirm('Remove this person from your team? They will no longer see your assessments.')) return; await api('/api/team/remove', { method: 'POST', body: { userId: b.dataset.rm } }); team(); }); };
    team(); document.getElementById('tinv').onsubmit = async e => { e.preventDefault(); try { await api('/api/team/invite', { method: 'POST', body: form(e.target) }); msg(document.getElementById('tinv-msg'), 'Invitation sent.', 'ok'); e.target.reset(); } catch (err) { msg(document.getElementById('tinv-msg'), err.message, 'err'); } };
    wireBanners();
    document.getElementById('pw').onsubmit = async e => { e.preventDefault(); try { await api('/api/auth/password', { method: 'POST', body: form(e.target) }); e.target.reset(); msg(document.getElementById('pw-msg'), 'Password changed. Other devices have been signed out.', 'ok'); } catch (err) { msg(document.getElementById('pw-msg'), err.message, 'err'); } };
    const on = document.getElementById('mfa-on'); if (on) on.onclick = () => mfaSetup(document.getElementById('mfa-set'), async () => { me = await api('/api/auth/me'); account(); });
    const off = document.getElementById('mfa-off'); if (off) off.onsubmit = async e => { e.preventDefault(); try { await api('/api/auth/mfa/disable', { method: 'POST', body: form(e.target) }); me = await api('/api/auth/me'); account(); } catch (err) { msg(document.getElementById('mfa-msg'), err.message, 'err'); } };
  }
  async function mfaSetup(el, done) {
    const s = await api('/api/auth/mfa/setup', { method: 'POST' });
    el.innerHTML = `<ol><li>In your authenticator app, add an account by entering this key: <code class="cg-key">${esc(s.secret.replace(/(.{4})/g, '$1 ').trim())}</code> (time-based).</li><li>Enter the 6-digit code it shows:</li></ol><form id="mfa-en"><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required aria-label="Code"> <button class="cg-btn cg-small">Turn on</button><p class="cg-msg" id="mfa-en-msg"></p></form>`;
    document.getElementById('mfa-en').onsubmit = async e => { e.preventDefault(); try { await api('/api/auth/mfa/enable', { method: 'POST', body: form(e.target) }); done(); } catch (err) { msg(document.getElementById('mfa-en-msg'), err.message, 'err'); } };
  }
  window.CGMfaSetup = mfaSetup;

  // Reports (13 Dec 2026): every report you have received, across all assessments
  async function reports() {
    const { reports: rs } = await api('/api/reports');
    view.innerHTML = banners() + `<h1>Your reports</h1>${rs.length ? `<div class="cg-list">${rs.map(r => `<div class="cg-item"><strong>${esc(r.title)}</strong>${r.example ? ' <span class="cg-tag">Example</span>' : ''}${r.current ? '' : ' <span class="cg-tag">Replaced by a later version</span>'}<br>
      <span class="cg-hint">${esc(r.packageName)} · ${r.version > 1 ? 'version ' + r.version + ' · ' : ''}released ${date(r.releasedAt)} · ${size(r.size)}</span><br>
      <a class="cg-btn cg-small" data-rs hidden href="#/results/${esc(r.caseId)}/${esc(r.id)}">Open your results</a> <a class="cg-btn cg-small cg-btn-2" href="/api/cases/${esc(r.caseId)}/files/${esc(r.id)}/download">Download PDF</a> <a href="#/case/${esc(r.caseId)}">Open the assessment</a></div>`).join('')}</div>` : '<p>No reports yet. When a report is ready you are emailed, and it appears here and in its assessment.</p>'}
      <p class="cg-hint">Reports stay available in your account after your data files are deleted. <a href="help.html#findings">How to read your report</a></p>`;
  }
  // SCIE Monitor on the Billing page (20 Dec 2026): what it includes before buying; for a subscriber, its state and controls
  function monitorSection(b) {
    const M = b.monitor, P = k => CAT.products.find(p => p.key === k), mmo = P('monitor-monthly'), man = P('monitor-annual');
    const pr = p => p && p.price != null ? money(Math.round(p.price * 100), 'gbp') : 'price shown at checkout';
    if (M && M.active) { const other = M.plan === 'monitor-annual' ? 'monitor-monthly' : 'monitor-annual', op = P(other), demoSub = !!(DEMO && DEMO.demo); // a demonstration account's subscription comes from a voucher: no payments to renew, switch or cancel
      return `<section class="cg-card" id="monitor"><h2>Your SCIE Monitor</h2>
        ${M.pastDue && M.pastDue.inGrace ? `<p class="cg-banner cg-err"><strong>Renewal payment not taken.</strong> Update your card with "Manage subscription, cards and invoices" below. Until ${date(M.pastDue.graceEnds)} you can still use a refresh already issued; no new refresh is issued until payment succeeds. If payment has not succeeded by then, the subscription ends.</p>` : ''}
        <p><strong>${esc(M.name)}</strong> · ${demoSub ? `demonstration subscription, ends on ${date(M.endsAt || M.paidUntil)}; no payments` : M.endsAt ? `ends on ${date(M.endsAt)}: cancelled, no further payments` : `renews on ${date(M.paidUntil)}`}</p>
        <p>${M.refresh ? (M.refresh.available ? `This month's refresh is <strong>available</strong> until ${date(M.refresh.until)}. <a href="#/" id="mon-start">Start a SCIE Monitor refresh</a>` : 'This month\'s refresh has been used.') : 'No refresh is available right now.'}${M.nextRefreshAt ? ` Next refresh: ${date(M.nextRefreshAt)}.` : ''}</p>
        <p class="cg-hint">${M.plan === 'monitor-annual' ? 'Annual: 12 monthly refreshes over the subscription year, each available at the start of its monthly period (based on your start date); they are not all available at once.' : 'Monthly: one refresh per monthly period.'} An unused refresh does not carry over. Stock only: manufacturing analysis is in the separate Manufacturing Diagnostic.</p>
        ${b.testCentre ? '<p class="cg-hint"><strong>Test Centre:</strong> set not to renew. Refund and end it from the Test Centre in the owner area.</p>' : ''}
        ${b.testCentre || demoSub ? '' : M.pending ? `<p class="cg-msg cg-ok">Switch to <strong>${esc(M.pending.name)}</strong> scheduled for ${date(M.pending.from)}, your next renewal. Your current plan continues until then.</p><p><button type="button" class="cg-btn cg-ghost cg-small" id="mon-unswitch">Cancel the scheduled switch</button></p>`
          : !M.endsAt && M.status === 'active' && op ? `<p><button type="button" class="cg-btn cg-ghost cg-small" id="mon-switch" data-to="${other}">Switch to ${esc(op.name)}, ${pr(op)} ${other === 'monitor-annual' ? 'a year' : 'a month'}</button><br><span class="cg-hint">Takes effect at your next renewal, ${date(M.paidUntil)}. Nothing is charged or refunded now, and your refreshes are not affected.</span></p>` : ''}
        <p>${b.testCentre || demoSub ? '' : M.endsAt ? '<button type="button" class="cg-btn cg-small" id="mon-resume">Keep my subscription</button>' : `<button type="button" class="cg-btn cg-ghost cg-small" id="mon-cancel">Cancel subscription</button><br><span class="cg-hint">It ends on ${date(M.paidUntil)}, the end of the period already paid for.</span>`}</p>
        <p class="cg-msg" id="mon-msg"></p></section>`; }
    if (b.showcase || !(b.monitorPlans || []).length || !mmo || !man) return '';
    return `<section class="cg-card" id="monitor"><h2>SCIE Monitor</h2><p>An optional subscription that follows your SCIE Diagnostic: <strong>one refreshed SCIE stock analysis per monthly period</strong>, from updated data you upload, with what changed since your last report.</p>
      <ul><li><strong>Monthly:</strong> ${pr(mmo)} a month. One refresh per monthly period.</li><li><strong>Annual:</strong> ${pr(man)} a year. 12 monthly refreshes over the subscription year; each becomes available at the start of its monthly period, based on your start date. They are not all available at once.</li></ul>
      <p class="cg-hint">Stock only: manufacturing analysis (materials, bills of materials and production) is in the separate Manufacturing Diagnostic. No consultant time is included. An unused refresh does not carry over. No free trial. Paid by card through our payment provider, Stripe. It renews until you cancel; you can cancel at any time under Billing and it ends at the end of the period already paid for. You can switch between monthly and annual, from your next renewal. No refund is given for the unused part of a paid period, except where the law requires one. Prices include no VAT: we are not VAT-registered.</p>
      ${b.monitorEligible === false ? `<p class="cg-banner"><strong>SCIE Monitor follows a SCIE Diagnostic.</strong> The Diagnostic is the full first analysis of your stock; SCIE Monitor then keeps it up to date each month. Start with the Stock or Manufacturing Diagnostic, then subscribe here.</p>` : `<label><input type="checkbox" id="mon-agree"> I understand what SCIE Monitor includes and agree that it renews automatically until I cancel.</label>
      <p><button type="button" class="cg-btn cg-small" data-mon="monitor-monthly">Subscribe monthly, ${pr(mmo)}</button> <button type="button" class="cg-btn cg-small" data-mon="monitor-annual">Subscribe annually, ${pr(man)}</button></p><p class="cg-msg" id="mon-msg"></p>${voucherBox('monitor')}`}</section>`;
  }
  // Billing (13 Dec 2026): what has been bought, what is left to use, subscriptions; buying online through the payment provider
  async function billing() {
    const b = await api('/api/billing'), q = new URLSearchParams((location.hash.split('?')[1]) || ''), online = CAT.payments === 'online';
    const QS = (await api('/api/quotes').catch(() => ({ quotes: [] }))).quotes || [], QST = { offered: 'Open', paid: 'Paid', expired: 'Expired' };
    const price = p => p.free ? '<strong>Free</strong>' : p.price != null ? `<strong>${money(Math.round(p.price * 100), 'gbp')}</strong>${p.priceNote ? ' <span class="cg-hint">' + esc(p.priceNote) + '</span>' : ''}` : '<span class="cg-hint">Price on request</span>';
    const card = p => `<div class="cg-item"><strong>${esc(p.name)}</strong> <span class="cg-tag">${p.offer === 'premium' ? 'Premium: consultant' : 'Standard: automated'}</span><br><span class="cg-hint">${esc(p.what || '')}</span><br>${price(p)}<br>
      ${b.showcase && !p.free && p.kind !== 'addon' ? '<span class="cg-hint">Included in the showcase account.</span>' : p.buy === 'free' ? '<span class="cg-hint">Free, one per business: start it from Your assessments.</span>' : p.kind === 'addon' ? '<span class="cg-hint">Added to an assessment from its page.</span>' : p.buy === 'online' ? `<button type="button" class="cg-btn cg-small" data-buy="${esc(p.key)}">${p.subscription ? 'Subscribe' : 'Buy'}</button>` : `<button type="button" class="cg-btn cg-small cg-ghost" data-ask="${esc(p.key)}">Ask us</button>`}</div>`;
    view.innerHTML = banners() + `<h1>Billing</h1>${b.showcase ? '<p class="cg-banner"><strong>Showcase account.</strong> Every service is included without payment, for demonstrating and testing with fictional data. Nothing here is charged or counted as a sale.</p>' : ''}
      ${q.get('paid') ? (b.orders.some(o => o.id === q.get('paid') && o.status === 'paid') ? '<p class="cg-msg cg-ok">Thank you: your payment is confirmed. Your receipt is under Billing.</p>' : '<p class="cg-msg cg-ok">Thank you. Your payment is being confirmed; this page updates by itself.</p>') : q.get('cancelled') ? '<p class="cg-msg">Payment cancelled: nothing was charged.</p>' : ''}
      <section class="cg-card"><h2>Ready to use</h2>${b.entitlements.filter(e => e.status === 'active' && e.product !== 'monitor' && (!e.valid_until || e.valid_until > new Date().toISOString())).length ? `<ul>${b.entitlements.filter(e => e.status === 'active' && e.product !== 'monitor' && (!e.valid_until || e.valid_until > new Date().toISOString())).map(e => `<li><strong>${esc(e.name)}</strong>: ${e.uses_left} of ${e.uses_total} left${e.valid_until ? ' · until ' + date(e.valid_until) : ''}</li>`).join('')}</ul>` : '<p class="cg-hint">Nothing bought and unused.</p>'}
        ${b.subscriptions.some(s => s.status === 'past_due' || s.status === 'unpaid') ? `<p class="cg-banner cg-err"><strong>A renewal payment was not taken.</strong> Your payment provider will retry. Check your payment details with "Manage subscription, cards and invoices" below, or cancel the renewal there.</p>` : ''}${b.subscriptions.length ? `<h3>Subscriptions</h3><ul>${b.subscriptions.map(s => `<li>${esc(s.name)}: ${esc({ active: 'active', past_due: 'payment overdue', unpaid: 'unpaid', canceled: 'cancelled', cancelled: 'cancelled', trialing: 'active' }[s.status] || s.status)}${s.current_period_end ? ' · current period to ' + date(s.current_period_end) : ''}${s.cancel_at_period_end ? ' · ends then' : ''}</li>`).join('')}</ul>` : ''}
        ${b.manage ? '<p><button type="button" class="cg-btn cg-ghost cg-small" id="manage">Manage subscription, cards and invoices</button> <span class="cg-hint">Opens our payment provider\'s secure pages.</span></p>' : ''}</section>
      ${monitorSection(b)}
      <section class="cg-card" id="compare"><h2>Compare services</h2><p class="cg-hint">What each automated service gives you. You buy a service when you need it; ${CAT.products.some(p => p.subscription && p.key !== 'monitor') ? `only ${CAT.products.filter(p => p.subscription && p.key !== 'monitor').map(p => `${esc(p.name)} (renews ${p.interval === 'year' ? 'each year' : p.interval === 'month' ? 'each month' : 'each quarter'})`).join(', ')} ${CAT.products.filter(p => p.subscription && p.key !== 'monitor').length > 1 ? 'renew' : 'renews'} automatically, until you cancel.` : 'nothing renews automatically.'}</p>
        ${compareTable(['health-check', 'diagnostic-stock', CAT.products.some(p => p.key === 'quarterly-stock') ? 'quarterly-stock' : null].filter(Boolean), ['Free Health Check', 'Diagnostic', 'Quarterly Review'])}
        <p class="cg-hint">Manufacturers choose the Manufacturing version, which adds materials, bills of materials and production.</p>
        <h3>Extra support from your consultant</h3><p class="cg-hint">Optional. Added to any service when you want a person involved.</p>
        <ul class="cg-costs">${CAT.products.filter(p => p.offer === 'premium').map(p => `<li><strong>${esc(p.name)}</strong>: ${priceText(p)}<br><span class="cg-hint">${esc(p.what || '')}</span></li>`).join('') || '<li>Ask us.</li>'}</ul></section>
      <section class="cg-card"><h2>Standard: automated SCIE service</h2><p class="cg-hint">Your data is analysed and your report prepared automatically, checked against quality rules before release.</p><div class="cg-list">${CAT.products.filter(p => p.offer === 'standard' && p.kind !== 'plan' && p.key !== 'monitor').map(card).join('')}</div></section>
      <section class="cg-card"><h2>Premium: consultant services</h2><p class="cg-hint">Your consultant's time: review and commentary, a findings call, investigations and bespoke work.</p><div class="cg-list">${CAT.products.filter(p => p.offer === 'premium').map(card).join('')}</div></section>
      ${!online ? '<p class="cg-hint">Online payment is not open yet. Paid packages are bought online here once it opens; the Free Health Check is available now. For quoted services, use "Ask us": we reply with a quote, which you agree and pay online.</p>' : ''}
      <p class="cg-msg" id="bill-msg"></p>
      ${QS.length ? `<section class="cg-card" id="quotes"><h2>Your quotes</h2><p class="cg-hint">Quoted work is agreed here and paid online through our payment provider, Stripe. Nothing is charged until you pay; the work is arranged once payment is received.</p>${QS.map(x => `<div class="cg-item"><strong>${esc(x.title)}</strong> <span class="cg-tag">${esc(QST[x.status] || x.status)}</span><br><span class="cg-hint">${esc(x.productName)} · valid until ${date(x.validUntil)}</span>${x.description ? `<p>${esc(x.description)}</p>` : ''}<p><strong>${esc(x.price)}</strong> <span class="cg-hint">no VAT</span></p>${x.status === 'offered' ? (online ? `<label class="cg-check"><input type="checkbox" data-qagree="${esc(x.id)}"> I agree to this quote: ${esc(x.title)}, ${esc(x.price)}.</label><button type="button" class="cg-btn cg-small" data-quote="${esc(x.id)}">Agree and pay</button>` : '<span class="cg-hint">Online payment is not open yet: we will tell you when you can pay this quote.</span>') : ''}</div>`).join('')}<p class="cg-msg" id="quote-msg" role="status"></p></section>` : ''}
      <section class="cg-card"><h2>Payments</h2>${b.orders.length ? `<table class="cg-table"><thead><tr><th>What</th><th>Status</th><th>Amount</th><th>Date</th><th></th></tr></thead><tbody>${b.orders.map(o => `<tr><td>${esc(o.name)}</td><td>${esc(ORDER[o.status] || o.status)}${o.refunded_pence && o.status !== 'refunded' ? ' · ' + money(o.refunded_pence, o.currency) + ' refunded' : ''}</td><td>${o.amount_pence === 0 && o.mode === 'manual' ? 'Free of charge' : o.amount_pence != null ? money(o.amount_pence, o.currency) : ''}</td><td>${date(o.paid_at || o.created_at)}</td><td>${o.status === 'paid' || o.status === 'refunded' ? `<button type="button" class="cg-link" data-doc="${esc(o.id)}">Receipt and invoice</button>` : ''}</td></tr>`).join('')}</tbody></table><p class="cg-hint">Receipts (and invoices, where one was issued) come from our payment provider, Stripe.</p>` : '<p class="cg-hint">No payments yet.</p>'}</section>`;
    const el = document.getElementById('bill-msg');
    view.querySelectorAll('[data-buy]').forEach(x => x.onclick = () => buy(x.dataset.buy, null, el));
    view.querySelectorAll('[data-ask]').forEach(x => x.onclick = () => buy(x.dataset.ask, null, el));
    view.querySelectorAll('[data-quote]').forEach(x => x.onclick = async () => { const qm = document.getElementById('quote-msg'), ag = view.querySelector(`[data-qagree="${x.dataset.quote}"]`); busy(x, true);
      try { const r = await api(`/api/quotes/${encodeURIComponent(x.dataset.quote)}/checkout`, { method: 'POST', body: { agree: !!(ag && ag.checked) } }); location.href = r.url; } catch (err) { msg(qm, err.message, 'err'); busy(x, false); } });
    view.querySelectorAll('[data-doc]').forEach(x => x.onclick = async () => { try { const d = await api(`/api/billing/orders/${x.dataset.doc}/documents`);
      x.outerHTML = [d.receipt ? `<a href="${esc(d.receipt)}" target="_blank" rel="noopener">Receipt</a>` : '', d.invoice ? `<a href="${esc(d.invoice)}" target="_blank" rel="noopener">Invoice</a>` : ''].filter(Boolean).join(' · ') || `<span class="cg-hint">${esc(d.note)}</span>`; } catch (e) { msg(el, e.message, 'err'); } });
    // back from paying: refresh until the provider has confirmed the payment (usually seconds)
    const waiting = q.get('paid') && b.orders.some(o => o.id === q.get('paid') && o.status === 'pending');
    if (waiting && (billing.tries = (billing.tries || 0) + 1) < 15) setTimeout(() => { if (location.hash.startsWith('#/billing')) billing(); }, 4000);
    // SCIE Monitor: subscribe after agreeing; switch, cancel a switch, cancel, keep
    const mm = document.getElementById('mon-msg'), monCall = async (path, body, okText) => { try { const r = await api('/api/billing/monitor/' + path, { method: 'POST', body: body || {} }); msg(mm, okText(r), 'ok'); CAT = await api('/api/catalog'); setTimeout(billing, 1500); } catch (e) { msg(mm, e.message, 'err'); } };
    wireVouchers(() => ({ product: 'monitor' }), () => billing());
    view.querySelectorAll('[data-mon]').forEach(x => x.onclick = () => { const ag = document.getElementById('mon-agree'); if (!ag || !ag.checked) return msg(mm, 'Please tick the box to confirm you understand what SCIE Monitor includes and that it renews until you cancel.', 'err'); buy(x.dataset.mon, null, mm, true); });
    const sw = document.getElementById('mon-switch'); if (sw) sw.onclick = () => monCall('switch', { to: sw.dataset.to }, r => `Switch to ${r.pending.name} scheduled for ${date(r.pending.from)}. We have emailed you a confirmation.`);
    const us = document.getElementById('mon-unswitch'); if (us) us.onclick = () => monCall('switch/cancel', {}, () => 'The scheduled switch is cancelled. Your plan continues unchanged.');
    const mc = document.getElementById('mon-cancel'); if (mc) mc.onclick = () => { if (!window.confirm('Cancel SCIE Monitor? It ends at the end of the period you have already paid for, and no further payments are taken. Refreshes already issued stay usable until their monthly period ends. No refund is given for the unused part of a paid period, except where the law requires one.')) return; monCall('cancel', {}, r => `Cancelled: your subscription ends on ${date(r.endsAt)}.`); };
    const mr = document.getElementById('mon-resume'); if (mr) mr.onclick = () => monCall('resume', {}, () => 'Your subscription will continue.');
    const ms = document.getElementById('mon-start'); if (ms) ms.onclick = async e => { e.preventDefault(); try { const r = await api('/api/cases', { method: 'POST', body: { package: 'monitor' } }); location.hash = '#/case/' + r.id; } catch (err) { msg(mm, err.message, 'err'); } };
    const mg = document.getElementById('manage'); if (mg) mg.onclick = async () => { try { location.href = (await api('/api/billing/portal', { method: 'POST' })).url; } catch (e) { msg(el, e.message, 'err'); } };
  }
  async function route() {
    const h = location.hash || '#/'; let m;
    try {
      if ((m = h.match(/^#\/case\/([\w-]+)$/))) await casePage(m[1]);
      else if ((m = h.match(/^#\/results\/([\w-]+)\/([\w-]+)(?:\/([a-z]+))?$/))) await CGResults.show(view, m[1], m[2], m[3]); // the customer's results pages (js/results.js)
      else if (h === '#/messages') await messages(); else if (h === '#/account') await account(); else if (h.startsWith('#/billing')) await billing(); else if (h === '#/reports') await reports(); else await home();
      revealResults();
    } catch (e) { if (e.status === 401) location.href = 'index.html'; else view.innerHTML = `<p class="cg-msg cg-err">${esc(e.message)}</p><p><a href="#/">Back</a></p>`; }
  }
  (async () => {
    try { me = await api('/api/auth/me'); } catch (e) { me = { user: null }; }
    if (!me.user || me.mfaPending) { location.href = 'index.html'; return; }
    if (me.user.role === 'admin') { location.href = 'admin.html'; return; }
    if (me.user.mustChangePassword) { CG.forcePassword(view, () => location.reload()); return; }
    try { CAT = await api('/api/catalog'); } catch (e) { /* the catalogue is optional: assessments still work */ }
    try { DEMO = await api('/api/demo/me'); } catch (e) { /* demonstrations exist on staging only */ }
    if (DEMO.demo) { const d = DEMO.demo, b = document.createElement('div'); b.className = 'cg-demo-banner'; b.setAttribute('role', 'note');
      b.innerHTML = `<strong>Demonstration account</strong> · ${esc(d.packageName || 'SCIE')} · ${d.kind === 'ready' ? 'Ready-made demonstration: a fictional business with its SCIE results already in place. Explore freely.' : 'Fresh customer journey: start an assessment, upload the fictional sample files below and use your voucher at checkout.'}${d.kind === 'fresh' ? sampleLinks(d.package) : ''}${d.expiresAt ? ` Access until ${esc(date(d.expiresAt))}.` : ''}`;
      view.parentNode.insertBefore(b, view); }
    nav(); addEventListener('hashchange', route); route();
  })();
})();
