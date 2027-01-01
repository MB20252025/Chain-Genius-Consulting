// THE STOCK DIAGNOSTIC FILM: the paid Stock Diagnostic journey on staging (fictional Paws & Claws), Stripe TEST checkout,
// the analysis behind the report (the website's demonstration charts) and the staging-built report pages (assets/report/s-*.jpg).
(() => {
const LEAD = 0.4, T = DATA.timing, S = (id, i) => LEAD + T[id].sentences[i].start, E = (id, i) => LEAD + T[id].sentences[i].end;
const { el, ramp, easeOut, lerp } = H, dur = (id, tail = .45) => +(LEAD + T[id].duration + tail).toFixed(2), PW = 595.92, pageW = 980, s = pageW / PW;
const fadeUp = (e, t, a, d = 22) => { const k = easeOut(ramp(t, a, a + .6)); e.style.opacity = k; e.style.transform = `translateY(${(1 - k) * d}px)`; return k; };
const page = img => ({ img, x: (1920 - pageW) / 2, y: 60, w: pageW });
const card = (kicker, title, sub, note) => ({ type: 'html', t0: 0, t1: 99, build(L, b) {
    b.k = el('div', 'title', `<div style="font-size:22px;letter-spacing:.14em;text-transform:uppercase;color:#9CC3A0;font-weight:700">${kicker}</div><div style="font-size:84px;margin-top:22px">${title}</div><div style="font-size:34px;font-weight:500;color:#C3D1D7;margin-top:24px;letter-spacing:0">${sub}</div>`); b.k.style.cssText += 'left:260px;top:300px'; L.appendChild(b.k);
    b.n = el('div', 'note', note); b.n.style.cssText += 'left:262px;top:760px;font-size:20px'; L.appendChild(b.n); },
  draw(L, t, b) { fadeUp(b.k, t, .15); fadeUp(b.n, t, 1.2, 10); } });
const intro = { id: 'intro', lead: LEAD, dur: dur('intro'), fadeIn: .01, beats: [card('SCIE Diagnostic: Stock', 'For businesses that buy<br>and sell stock.', 'Retailers · wholesalers · online shops', 'Shown with a fictional business, Paws &amp; Claws Pet Supplies, on our test system.')] };
const understand = { id: 'understand', lead: LEAD, dur: dur('understand'), chapter: '01', name: 'Understand', tag: true, beats: [
  { type: 'screen', shot: 'w-stock-top', url: '/stock-diagnostic', t0: 0, t1: 4.2, from: { cx: 760, cy: 330, z: 1.35 }, to: { cx: 760, cy: 330, z: 1.45 }, hl: [{ r: 'h1', t0: .6, pad: 10 }] },
  { type: 'screen', shot: 'w-stock-business', url: '/stock-diagnostic', t0: 4.2, t1: 99, from: { cx: 1100, cy: 470, z: 1.45 }, to: { cx: 1120, cy: 480, z: 1.6 }, hl: [{ r: 'files', t0: 4.8, pad: 8 }] },
] };
const register = { id: 'register', lead: LEAD, dur: dur('register', .6), chapter: '02', name: 'Choose and register', tag: true, beats: [
  { type: 'screen', shot: 's-register-filled', url: '/signin', t0: 0, t1: 2.9, move: 'none', from: { cx: 960, cy: 560, z: 1.55 }, cursor: [[.5, 1150, 640], [2.2, 'r:button', 'r:button', true]] },
  { type: 'screen', shot: 's-choose', url: '/dashboard', t0: 2.9, t1: 99, move: 'none', from: { cx: 960, cy: 220, z: 1.5 }, hl: [{ r: 'select', t0: 3.3, pad: 6 }], cursor: [[3.4, 1300, 420], [5.4, 'r:button', 'r:button', true]] },
] };
const u2 = S('upload', 1);
const upload = { id: 'upload', lead: LEAD, dur: dur('upload'), chapter: '03', name: 'Upload and match', tag: true, beats: [
  { type: 'screen', shot: 's-case-new', url: '/dashboard', t0: 0, t1: u2 - .3, move: 'none', from: { cx: 960, cy: 220, z: 1.45 }, hl: [{ r: 'pick', t0: .4, pad: 8 }], cursor: [[.3, 1250, 460], [1.8, 'r:pick', 'r:pick', true]] },
  { type: 'screen', shot: 's-matching-detail', url: '/dashboard', t0: u2 - .3, t1: 99, from: { cx: 960, cy: 560, z: 1.4 }, to: { cx: 990, cy: 600, z: 1.55 }, hl: [{ r: 'row1', t0: u2 + 1.0, pad: 4 }, { r: 'conf', t0: u2 + 2.6, pad: 6 }] },
] };
const validate = { id: 'validate', lead: LEAD, dur: dur('validate'), chapter: '04', name: 'Check', tag: true, beats: [
  { type: 'screen', shot: 's-checked', url: '/dashboard', t0: 0, t1: 99, from: { cx: 960, cy: 420, z: 1.35 }, to: { cx: 960, cy: 600, z: 1.35 }, moveAt: S('validate', 1) - .6, moveTo: S('validate', 1) + .6, hl: [{ r: 'ready', t0: 1.0, pad: 6 }, { r: 'notsup', t0: S('validate', 1) + 1.6, pad: 6 }] },
] };
const p2 = S('pay', 1);
const pay = { id: 'pay', lead: LEAD, dur: dur('pay'), chapter: '05', name: 'Pay', tag: true, notes: [{ t0: p2 - .2, text: "Stripe test mode on our test system: no real payment" }], beats: [
  { type: 'screen', shot: 's-buy', url: '/dashboard', t0: 0, t1: p2 - .4, move: 'none', from: { cx: 960, cy: 300, z: 1.5 }, hl: [{ r: 'buy', t0: .8, pad: 6 }], cursor: [[.6, 1150, 560], [2.4, 'r:buy', 'r:buy', true]] },
  { type: 'screen', shot: 's-stripe-checkout', url: '', t0: p2 - .4, t1: 99, from: { cx: 820, cy: 330, z: 1.5 }, to: { cx: 820, cy: 330, z: 1.62 }, hl: [{ r: 'amount', t0: p2 + .3, pad: 8 }] },
] };
const AREAS = ['Stock cover', 'Demand and forecasts', 'Reordering', 'Excess stock', 'Suppliers'];
const analyse = { id: 'analyse', lead: LEAD, dur: dur('analyse'), chapter: '06', name: 'Analyse', tag: true, notes: [{ t0: S('analyse', 1) - .2, text: 'Analysis time shortened in this video' }], beats: [
  { type: 'screen', shot: 's-dashboard-sent', url: '/dashboard', t0: 0, t1: 99, move: 'none', from: { cx: 960, cy: 330, z: 1.55 }, hl: [{ r: 'progress', t0: .4, pad: 6 }] },
  { type: 'html', t0: 0, t1: 99, build(L, b) { b.band = el('div', ''); b.band.style.cssText = 'position:absolute;left:224px;top:738px;width:1472px;height:200px;border-radius:0 0 14px 14px;background:linear-gradient(180deg,rgba(16,40,59,0),rgba(16,40,59,.82) 45%)'; L.appendChild(b.band); const row = el('div', ''); row.style.cssText = 'position:absolute;left:224px;width:1472px;top:800px;display:flex;justify-content:center;gap:22px'; L.appendChild(row); b.c = AREAS.map(a => { const d = el('div', 'chip', a); d.style.position = 'relative'; row.appendChild(d); return d; }); },
    draw(L, t, b) { const s0 = S('analyse', 0), s1 = E('analyse', 0); b.band.style.opacity = easeOut(ramp(t, s0, s0 + .5)); b.c.forEach((d, i) => { const k = easeOut(ramp(t, lerp(s0 + .8, s1 - .6, i / 4), lerp(s0 + .8, s1 - .6, i / 4) + .45)); d.style.opacity = k; d.style.transform = `translateY(${(1 - k) * 18}px)`; }); } },
] };
// the customer's results pages and portal, captured on staging (assets/shots-diag2): what Jo sees after release
const sc = (id, name, ch, beats, extra = {}) => ({ id, lead: LEAD, dur: dur(id), chapter: ch, name, tag: true, beats, ...extra });
const RS = 'Results pages on our test system: Paws & Claws is fictional';
const rd2 = S('ready', 1);
// version 3 results (nine areas), filmed from the staging commit with the same fictional business (assets/shots-v3)
const U = '/dashboard#/results', X = (shot, t0, t1, from, to, hl, more = {}) => ({ type: 'screen', shot, url: U, t0, t1, from, to, hl, ...more });
const ready = sc('ready', 'Your report and results', '07', [
  { type: 'screen', shot: 'v3s-results-button', url: '/dashboard', t0: 0, t1: 99, from: { cx: 960, cy: 600, z: 1.3 }, to: { cx: 900, cy: 700, z: 1.5 }, hl: [{ r: 'download', t0: rd2, t1: rd2 + 1.8, pad: 8 }, { r: 'results', t0: rd2 + 1.9, pad: 8 }],
    cursor: [[rd2 + 1.4, 1200, 760], [rd2 + 2.9, 'r:results', 'r:results', true]] }]);
const ov1 = S('overview', 1);
const overview = sc('overview', 'Results: Overview', '08', [
  X('v3s-overview', 0, ov1 - .2, { cx: 960, cy: 560, z: 1.25 }, { cx: 960, cy: 600, z: 1.4 }, [{ r: 'tabs', t0: .3, t1: 2.0, pad: 4 }, { r: 'ring', t0: 2.0, pad: 8 }]),
  X('v3s-overview-find', ov1 - .2, 99, { cx: 960, cy: 420, z: 1.45 }, { cx: 960, cy: 460, z: 1.55 }, [{ r: 'find0', t0: ov1 + .3, pad: 6 }]),
], { notes: [{ t0: .2, text: RS }] });
const wy1 = S('why', 1);
const why = sc('why', 'Results: Investigations', '09', [
  X('v3s-why', 0, wy1 - .2, { cx: 960, cy: 560, z: 1.5 }, { cx: 880, cy: 600, z: 1.65 }, [{ r: 'card1', t0: .5, pad: 6 }]),
  X('v3s-why-1', wy1 - .2, 99, { cx: 1120, cy: 420, z: 1.7 }, { cx: 1120, cy: 440, z: 1.8 }, [{ r: 'card', t0: wy1 + .3, pad: 6 }]),
]);
const st1 = S('stock', 0) + 2.4, st2 = S('stock', 1);
const stock = sc('stock', 'Results: Stock health & risk', '10', [
  X('v3s-stock', 0, st1 - .2, { cx: 960, cy: 620, z: 1.3 }, { cx: 960, cy: 660, z: 1.4 }, [{ r: 'card1', t0: .5, pad: 6 }]),
  X('v3s-stock-table', st1 - .2, st2 - .2, { cx: 960, cy: 460, z: 1.35 }, { cx: 960, cy: 440, z: 1.45 }, [{ r: 'ftq', t0: st1 + .3, pad: 6 }]),
  X('v3s-stock-search', st2 - .2, 99, { cx: 860, cy: 330, z: 1.65 }, { cx: 860, cy: 330, z: 1.75 }, [{ r: 'ftrow', t0: st2 + .3, pad: 4 }]),
]);
const mn1 = S('money', 1);
const money = sc('money', 'Results: Money in stock', '11', [
  X('v3s-money', 0, 99, { cx: 960, cy: 560, z: 1.3 }, { cx: 960, cy: 520, z: 1.55 }, [{ r: 'tiles', t0: .4, pad: 6 }]),
]);
const fc1 = S('forecast', 0) + 2.2;
const forecast = sc('forecast', 'Results: Forecasts & accuracy', '12', [
  X('v3s-forecast', 0, fc1 + 1.2, { cx: 960, cy: 640, z: 1.3 }, { cx: 960, cy: 720, z: 1.45 }, [{ r: 'line', t0: .6, pad: 6 }]),
  X('v3s-forecast-1', fc1 + 1.2, 99, { cx: 960, cy: 500, z: 1.35 }, { cx: 960, cy: 520, z: 1.45 }, []),
]);
const by1 = S('buy', 1);
const buy = sc('buy', 'Results: What to buy', '13', [
  X('v3s-buy', 0, by1 + 1.0, { cx: 960, cy: 520, z: 1.4 }, { cx: 960, cy: 500, z: 1.6 }, [{ r: 'card1', t0: .4, pad: 6 }]),
  X('v3s-buy-table', by1 + 1.0, 99, { cx: 960, cy: 420, z: 1.4 }, { cx: 960, cy: 440, z: 1.5 }, [{ r: 'ft', t0: by1 + 1.3, pad: 6 }]),
]);
const suppliers = sc('suppliers', 'Results: Suppliers', '14', [
  X('v3s-suppliers', 0, 99, { cx: 960, cy: 560, z: 1.4 }, { cx: 760, cy: 560, z: 1.7 }, [{ r: 'card1', t0: .4, pad: 6 }]),
]);
const data = sc('data', 'Results: Your data', '15', [
  X('v3s-data', 0, 99, { cx: 960, cy: 600, z: 1.35 }, { cx: 960, cy: 640, z: 1.5 }, [{ r: 'card1', t0: .4, pad: 6 }]),
]);
const excel = sc('excel', 'Download to Excel', '16', [
  X('v3s-xl-top', 0, 99, { cx: 960, cy: 300, z: 1.5 }, { cx: 960, cy: 300, z: 1.6 }, [{ r: 'xl', t0: .5, pad: 8 }], { cursor: [[.3, 1500, 520], [1.6, 'r:xl', 'r:xl', true]] }),
]);
const findings = sc('findings', 'The written report', '17', [
  { type: 'docs', t0: 0, t1: 3.2, pages: [page('s-02.jpg')], keys: [[0, 960, 640, .62], [1.2, 960, 640, .62], [3.2, 960, 60 + 300 * s, 1.3]], hl: [{ page: 0, pt: [40, 196, 556, 227], t0: 1.6, pad: 6 }] },
  { type: 'docs', t0: 3.2, t1: 99, pages: [page('s-06.jpg')], keys: [[3.2, 960, 60 + 700 * s, 1.3], [99, 960, 60 + 740 * s, 1.45]], hl: [{ page: 0, pt: [172, 682, 548, 704], t0: 3.8, pad: 6 }] },
], { notes: [{ t0: .2, text: 'The Stock Diagnostic SCIE built on our test system' }] });
const pe = S('portal', 1) - .3, pq = pe / 4;
const portal = sc('portal', 'Your portal', '18', [
  { type: 'screen', shot: 'v3s-portal-reports', url: '/dashboard#/reports', t0: 0, t1: pq, move: 'none', from: { cx: 960, cy: 300, z: 1.45 } },
  { type: 'screen', shot: 's-portal-messages', url: '/dashboard#/messages', t0: pq, t1: 2 * pq, move: 'none', from: { cx: 960, cy: 380, z: 1.4 } },
  { type: 'screen', shot: 'v-mon-offer2', url: '/dashboard#/billing', t0: 2 * pq, t1: 3 * pq, move: 'none', from: { cx: 960, cy: 420, z: 1.3 } },
  { type: 'screen', shot: 's-portal-account', url: '/dashboard#/account', t0: 3 * pq, t1: pe, move: 'none', from: { cx: 960, cy: 440, z: 1.3 } },
  // end card (owner brief 30 Dec 2026, section 9): the paid Diagnostic first, a clear OR, then the free Health Check, with room between price and buttons
  { type: 'html', t0: pe, t1: 99, build(L, b) { b.l = el('div', 'title', 'SCIE Diagnostic: Stock'); b.l.style.cssText += 'left:260px;top:220px;font-size:80px'; b.p = el('div', 'title', '<em>£39.99</em> <span style="font-size:32px;font-weight:500;color:#C3D1D7">fixed price, shown before you buy</span>'); b.p.style.cssText += 'left:260px;top:335px;font-size:60px';
      b.c = el('div', '', '<span class="cta">Buy the Diagnostic →</span>'); b.c.style.cssText = 'position:absolute;left:260px;top:500px';
      b.o = el('div', '', '<span style="display:inline-flex;align-items:center;gap:22px;font-size:26px;font-weight:700;letter-spacing:.16em;color:#9CC3A0"><span style="width:90px;height:2px;background:#4A6B5A"></span>OR<span style="width:90px;height:2px;background:#4A6B5A"></span></span>'); b.o.style.cssText = 'position:absolute;left:262px;top:622px';
      b.f = el('div', '', '<span class="cta" style="background:transparent;border:2px solid #8DAE90;box-shadow:none;color:#E7F0E8">Start with a free Health Check</span>'); b.f.style.cssText = 'position:absolute;left:260px;top:690px';
      b.n = el('div', 'note', 'Paws &amp; Claws Pet Supplies is a fictional business. Payment shown in Stripe test mode on our test system.'); b.n.style.cssText += 'left:262px;top:860px;font-size:19px'; L.append(b.l, b.p, b.c, b.o, b.f, b.n); },
    draw(L, t, b) { const a = pe, q = S('portal', 2); fadeUp(b.l, t, a + .1); fadeUp(b.p, t, a + .5); fadeUp(b.c, t, a + 1.0); fadeUp(b.o, t, q - .2); fadeUp(b.f, t, q + .1); fadeUp(b.n, t, q + 1.0, 10); } },
], { dur: dur('portal', 1.6), fadeOut: 1.0 });
window.TIMELINE = { scenes: [intro, understand, register, upload, validate, pay, analyse, ready, overview, why, stock, money, forecast, buy, suppliers, data, excel, findings, portal] };
})();
