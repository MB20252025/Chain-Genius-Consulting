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
const i0 = S('intelligence', 0), i1 = S('intelligence', 1), i1e = E('intelligence', 1), at = f => lerp(i1, i1e, f);
const intelligence = { id: 'intelligence', lead: LEAD, dur: dur('intelligence'), chapter: '07', name: 'Stock intelligence', tag: true, notes: [{ t0: .2, text: "The analysis behind the report: SCIE's own results" }], beats: [
  { type: 'screen', shot: 'w-stock-charts1', url: '/stock-diagnostic', t0: 0, t1: at(.3), from: { cx: 720, cy: 390, z: 1.65 }, to: { cx: 720, cy: 380, z: 1.8 }, hl: [{ r: 'f1', t0: .8, pad: 6 }] },
  { type: 'screen', shot: 'w-stock-charts1', url: '/stock-diagnostic', t0: at(.3), t1: at(.55), move: 'none', from: { cx: 1200, cy: 360, z: 1.7 }, hl: [{ r: 'f2', t0: at(.3) + .3, pad: 6 }] },
  { type: 'screen', shot: 'w-stock-charts2', url: '/stock-diagnostic', t0: at(.55), t1: at(.75), move: 'none', from: { cx: 720, cy: 420, z: 1.6 }, hl: [{ r: 'f3', t0: at(.55) + .3, pad: 6 }] },
  { type: 'screen', shot: 'w-stock-charts3', url: '/stock-diagnostic', t0: at(.75), t1: 99, from: { cx: 720, cy: 430, z: 1.55 }, to: { cx: 720, cy: 450, z: 1.65 }, hl: [{ r: 'f5', t0: at(.75) + .3, pad: 6 }] },
] };
const f1 = S('findings', 1);
const findings = { id: 'findings', lead: LEAD, dur: dur('findings'), chapter: '08', name: 'Findings and evidence', tag: true, notes: [{ t0: .2, text: 'The Stock Diagnostic SCIE built on our test system' }], beats: [
  { type: 'docs', t0: 0, t1: 4.2, pages: [page('s-02.jpg')], keys: [[0, 960, 640, .62], [1.0, 960, 640, .62], [2.8, 960, 60 + 300 * s, 1.5], [4.6, 960, 60 + 300 * s, 1.55]], hl: [{ page: 0, pt: [40, 196, 556, 227], t0: 2.6, pad: 6 }, { page: 0, pt: [40, 263, 556, 293], t0: 3.2, pad: 6 }] },
  { type: 'docs', t0: 4.2, t1: f1 - .2, pages: [page('s-06.jpg')], keys: [[4.2, 960, 60 + 700 * s, 1.35], [f1, 960, 60 + 740 * s, 1.5]], hl: [{ page: 0, pt: [172, 682, 548, 704], t0: 4.8, pad: 6 }, { page: 0, pt: [172, 774, 548, 796], t0: 6.0, pad: 6 }] },
  { type: 'docs', t0: f1 - .2, t1: 99, pages: [page('s-09.jpg')], keys: [[f1 - .2, 960, 60 + 300 * s, 1.35], [99, 960, 60 + 310 * s, 1.5]], hl: [{ page: 0, pt: [270, 234, 545, 344], t0: f1 + .3, pad: 6 }, { page: 0, pt: [278, 319, 400, 342], t0: f1 + 2.6, pad: 6 }] },
] };
const r2 = S('receive', 2);
const receive = { id: 'receive', lead: LEAD, dur: dur('receive', 1.6), chapter: '09', name: 'Your report', tag: true, fadeOut: 1.0, beats: [
  { type: 'screen', shot: 's-report-ready', url: '/dashboard', t0: 0, t1: r2 - .3, from: { cx: 960, cy: 520, z: 1.25 }, to: { cx: 960, cy: 560, z: 1.35 }, hl: [{ r: 'readyStep', t0: .4, t1: 2.4, pad: 6 }, { r: 'incl', t0: 2.4, t1: 4.6, pad: 6 }, { r: 'download', t0: 4.6, pad: 8 }] },
  { type: 'html', t0: r2 - .3, t1: 99, build(L, b) { b.l = el('div', 'title', 'SCIE Diagnostic: Stock'); b.l.style.cssText += 'left:260px;top:300px;font-size:84px'; b.p = el('div', 'title', '<em>£39.99</em> <span style="font-size:34px;font-weight:500;color:#C3D1D7">fixed price, shown before you buy</span>'); b.p.style.cssText += 'left:260px;top:420px;font-size:64px';
      b.c = el('div', '', '<span class="cta">Start with a free Health Check →</span>'); b.c.style.cssText = 'position:absolute;left:260px;top:580px'; b.n = el('div', 'note', 'Paws &amp; Claws Pet Supplies is a fictional business. Payment shown in Stripe test mode on our test system.'); b.n.style.cssText += 'left:262px;top:720px;font-size:19px'; L.append(b.l, b.p, b.c, b.n); },
    draw(L, t, b) { const a = r2 - .3; fadeUp(b.l, t, a + .1); fadeUp(b.p, t, a + .5); fadeUp(b.c, t, a + 1.0); fadeUp(b.n, t, a + 1.6, 10); } },
] };
window.TIMELINE = { scenes: [intro, understand, register, upload, validate, pay, analyse, intelligence, findings, receive] };
})();
