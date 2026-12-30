// THE FILM: scenes in order. Edit this file to change what is shown and when.
// Times are seconds from the start of the scene; S('upload', 2) is when the third sentence of that scene's narration starts.
// Screen beats show a real staging screenshot (assets/shots) inside a browser window; the camera {cx, cy, z} looks at the
// screenshot's CSS pixels (1920 x 1080) at zoom z. Highlights use the element positions recorded during capture, or [x, y, w, h].
// Docs beats show pages of SCIE's sample Diagnostic (assets/report); their highlights are PDF points [x0, y0, x1, y1].
(() => {
const LEAD = 0.45, T = DATA.timing, S = (id, i) => LEAD + T[id].sentences[i].start, E = (id, i) => LEAD + T[id].sentences[i].end, V = id => T[id].duration;
const { el, ramp, easeOut, lerp, ease } = H;
const dur = (id, tail = .5) => +(LEAD + V(id) + tail).toFixed(2);
const PW = 595.92;

// ---- 1. Introduction ------------------------------------------------------------------------------------------------------------
const intro = { id: 'intro', lead: LEAD, dur: dur('intro', .4), fadeIn: .01, beats: [{ type: 'html', t0: 0, t1: 99,
  build(L, b) {
    b.logo = el('div', 'logo', `<div class="mark">CG</div><div class="word"><b>Chain Genius</b><small>CONSULTING</small></div>`); b.logo.style.position = 'absolute'; L.appendChild(b.logo);
    b.slogan = el('div', 'title', 'Smarter Decisions.<br><em>A More Resilient Supply Chain.</em>'); b.slogan.style.cssText += 'left:260px;top:520px;font-size:72px;'; L.appendChild(b.slogan);
    b.qs = ['What should we reorder?', 'What is about to run out?', 'Where is our cash tied up?'].map((q, i) => { const d = el('div', 'q', q); d.style.top = (360 + i * 130) + 'px'; L.appendChild(d); return d; });
    b.scie = el('div', 'title', '<span style="font-size:150px;letter-spacing:-.04em">SCIE</span><div style="font-size:52px;font-weight:600;margin-top:18px;color:#fff">Supply Chain <em>Intelligence</em> Engine</div><div style="font-size:24px;font-weight:500;color:rgba(255,255,255,.6);margin-top:26px;letter-spacing:.02em">from Chain Genius Consulting</div>');
    b.scie.style.cssText += 'left:260px;top:330px;'; L.appendChild(b.scie);
  },
  draw(L, t, b) {
    const qa = S('intro', 1) - .3, meet = S('intro', 4) - .2;
    // logo: centre, then up to the corner when the questions begin
    const k = ease(ramp(t, qa - .6, qa + .2)), li = easeOut(ramp(t, .1, 1.1));
    b.logo.style.left = lerp(260, 260, k) + 'px'; b.logo.style.top = lerp(330, 140, k) + 'px'; b.logo.style.opacity = li; b.logo.style.transform = `scale(${lerp(1.25, .8, k) * lerp(.94, 1, li)})`; b.logo.style.transformOrigin = '0 50%';
    const sa = easeOut(ramp(t, .9, 1.9)) * (1 - ramp(t, qa - .7, qa - .1)); b.slogan.style.opacity = sa; b.slogan.style.transform = `translateY(${(1 - easeOut(ramp(t, .9, 1.9))) * 24}px)`;
    b.qs.forEach((d, i) => { const s = S('intro', 1 + i) - .15, a = easeOut(ramp(t, s, s + .55)) * (1 - ramp(t, meet - .5, meet)); d.style.opacity = a; d.style.transform = `translateX(${(1 - easeOut(ramp(t, s, s + .55))) * -30}px)`; });
    const m = easeOut(ramp(t, meet, meet + .8)); b.scie.style.opacity = m; b.scie.style.transform = `translateY(${(1 - m) * 30}px)`;
    b.logo.style.opacity = li * (1 - ramp(t, meet - .5, meet)) + ramp(t, meet + 1.5, meet + 2.3) * 0;
  } }] };

// ---- 2. Discover ----------------------------------------------------------------------------------------------------------------
const d2 = S('discover', 1);
const discover = { id: 'discover', lead: LEAD, dur: dur('discover', .35), chapter: '01', name: 'Discover', tag: true, beats: [
  { type: 'screen', shot: 'home-hero', url: '', t0: 0, t1: 4.4, from: { cx: 960, cy: 540, z: 1 }, to: { cx: 1180, cy: 520, z: 1.16 }, hl: [{ r: 'window', t0: 1.6, pad: 10 }] },
  { type: 'screen', shot: 'home-report', url: '', t0: 4.4, t1: d2 - .3, from: { cx: 960, cy: 560, z: 1.02 }, to: { cx: 960, cy: 600, z: 1.12 }, hl: [{ r: 'pages', t0: 5.0, pad: 12 }] },
  { type: 'screen', shot: 'home-hero', url: '', t0: d2 - .3, t1: 99, from: { cx: 600, cy: 700, z: 1.55 }, to: { cx: 620, cy: 720, z: 1.7 }, hl: [{ r: 'assure', t0: d2 + .3, pad: 10 }] },
] };

// ---- 3. Choose ------------------------------------------------------------------------------------------------------------------
const c2 = S('choose', 1), c3 = S('choose', 2);
const choose = { id: 'choose', lead: LEAD, dur: dur('choose'), chapter: '02', name: 'Choose', tag: true, beats: [
  { type: 'screen', shot: 'pricing-cards', url: '/packages', t0: 0, t1: 99, from: { cx: 960, cy: 330, z: 1.42 }, to: { cx: 960, cy: 320, z: 1.52 },
    hl: [{ r: 'card1', t0: .6, t1: c2 + .1, pad: 8 }, { r: 'card2', t0: c2 + .4, t1: c3 + 2.6, pad: 8 }, { r: 'card3', t0: c2 + .4, pad: 8 }] },
] };

// ---- 4. Register ----------------------------------------------------------------------------------------------------------------
const register = { id: 'register', lead: LEAD, dur: dur('register', 1.3), chapter: '03', name: 'Register', tag: true, notes: [{ t0: .3, text: 'Free Health Check journey' }], beats: [
  { type: 'screen', shot: 'register-business', url: '/signin', t0: 0, t1: 1.7, move: 'none', from: { cx: 960, cy: 560, z: 1.55 }, hl: [{ r: 'business', t0: .3, pad: 6 }] },
  { type: 'screen', shot: 'register-filled', url: '/signin', t0: 1.7, t1: 3.6, move: 'none', from: { cx: 960, cy: 560, z: 1.55 },
    cursor: [[1.9, 1150, 620], [3.0, 'r:button', 'r:button', true]] },
  { type: 'screen', shot: 'dashboard-choose', url: '/dashboard', t0: 3.6, t1: 99, from: { cx: 960, cy: 760, z: 1.4 }, to: { cx: 960, cy: 750, z: 1.5 },
    hl: [{ r: 'select', t0: 4.4, pad: 6 }], cursor: [[4.2, 1300, 700], [5.6, 'r:button', 'r:button', true]] },
] };

// ---- 5. Upload ------------------------------------------------------------------------------------------------------------------
const u2 = S('upload', 1), u3 = S('upload', 2);
const upload = { id: 'upload', lead: LEAD, dur: dur('upload'), chapter: '04', name: 'Upload', tag: true, beats: [
  { type: 'screen', shot: 'case-new', url: '/dashboard', t0: 0, t1: u2 - .2, move: 'none', from: { cx: 960, cy: 680, z: 1.4 }, hl: [{ r: 'pick', t0: .5, pad: 8 }], cursor: [[.4, 1200, 900], [1.8, 'r:pick', 'r:pick', true]] },
  { type: 'screen', shot: 'upload-received', url: '/dashboard', t0: u2 - .2, t1: u3 - .2, from: { cx: 960, cy: 'r:files', z: 1.45 }, to: { cx: 960, cy: 'r:files', z: 1.6 }, hl: [{ r: 'files', t0: u2 + .3, pad: 8 }] },
  { type: 'screen', shot: 'matching-detail', url: '/dashboard', t0: u3 - .2, t1: 99, from: { cx: 960, cy: 640, z: 1.45 }, to: { cx: 1000, cy: 600, z: 1.6 }, hl: [{ r: 'row1', t0: u3 + 1.2, pad: 4 }, { r: 'conf', t0: u3 + 3.2, pad: 6 }] },
] };

// ---- 6. Analyse -----------------------------------------------------------------------------------------------------------------
const a2 = S('analyse', 1);
const AREAS = ['Stock health', 'Demand', 'Reordering', 'Suppliers', 'Cash'], AREA_AT = [0.18, 0.4, 0.55, 0.7, 0.86]; // fractions of the second sentence
const analyse = { id: 'analyse', lead: LEAD, dur: dur('analyse', .6), chapter: '05', name: 'Analyse', tag: true, notes: [{ t0: S('analyse', 1) - .2, text: 'Analysis time shortened in this video' }], beats: [
  { type: 'screen', shot: 'checked', url: '/dashboard', t0: 0, t1: a2 - .3, from: { cx: 960, cy: 'r:ready', z: 1.4 }, to: { cx: 960, cy: 'r:ready', z: 1.5 }, hl: [{ r: 'ready', t0: 1.0, pad: 8 }] },
  { type: 'screen', shot: 'dashboard-sent', url: '/dashboard', t0: a2 - .3, t1: 99, move: 'none', from: { cx: 960, cy: 330, z: 1.55 }, hl: [{ r: 'progress', t0: a2 + .2, pad: 6 }] },
  { type: 'html', t0: a2 - .3, t1: 99, build(L, b) { b.band = el('div', ''); b.band.style.cssText = 'position:absolute;left:224px;top:738px;width:1472px;height:200px;border-radius:0 0 14px 14px;background:linear-gradient(180deg,rgba(16,40,59,0),rgba(16,40,59,.82) 45%)'; L.appendChild(b.band); const row = el('div', ''); row.style.cssText = 'position:absolute;left:224px;width:1472px;top:800px;display:flex;justify-content:center;gap:22px'; L.appendChild(row); b.c = AREAS.map(a => { const d = el('div', 'chip', a); d.style.position = 'relative'; row.appendChild(d); return d; }); },
    draw(L, t, b) { const s0 = S('analyse', 1), s1 = E('analyse', 1); b.band.style.opacity = easeOut(ramp(t, s0 - .2, s0 + .4)); b.c.forEach((d, i) => { const at = lerp(s0, s1, AREA_AT[i]) - .1, k = easeOut(ramp(t, at, at + .45)); d.style.opacity = k; d.style.transform = `translateY(${(1 - k) * 18}px) scale(${lerp(.94, 1, k)})`; }); } },
] };

// ---- 7. Understand (pages of SCIE's sample Diagnostic for Paws & Claws, fictional) ---------------------------------------------------
const n1 = S('understand', 0), n2 = S('understand', 2), n3 = S('understand', 3), n4 = S('understand', 4);
const pageW = 980, page = (img, x = (1920 - pageW) / 2, y = 60) => ({ img, x, y, w: pageW }), s = pageW / PW;
const P = (pt, y0) => y0; // readability
const understand = { id: 'understand', lead: LEAD, dur: dur('understand', .4), chapter: '06', name: 'Understand', tag: true, notes: [{ t0: .2, text: 'Published sample Diagnostic for this fictional business' }], beats: [
  // at a glance: exposures ranked by urgency, each with its amount, basis and products
  { type: 'docs', t0: 0, t1: n2 - .3, pages: [page('dg-02.jpg')], keys: [[0, 960, 640, .62], [1.2, 960, 640, .62], [3.4, 960, 60 + 300 * s, 1.55], [n2, 960, 60 + 300 * s, 1.6]],
    hl: [{ page: 0, pt: [40, 196, 556, 227], t0: 3.2, pad: 6 }, { page: 0, pt: [40, 263, 556, 293], t0: 4.0, pad: 6 }, { page: 0, pt: [40, 297, 556, 350], t0: 4.8, pad: 6 }] },
  // priority finding 1: the evidence
  { type: 'docs', t0: n2 - .3, t1: n3 - .3, pages: [page('dg-06.jpg')], keys: [[n2 - .3, 960, 60 + 700 * s, 1.35], [n3, 960, 60 + 740 * s, 1.5]],
    hl: [{ page: 0, pt: [172, 682, 548, 704], t0: n2 + .5, pad: 6 }, { page: 0, pt: [172, 774, 548, 796], t0: n2 + 2.2, pad: 6 }] },
  // reordering: suggested orders £788
  { type: 'docs', t0: n3 - .3, t1: n4 - .3, pages: [page('dg-09.jpg')], keys: [[n3 - .3, 960, 60 + 300 * s, 1.35], [n4, 960, 60 + 310 * s, 1.5]],
    hl: [{ page: 0, pt: [278, 319, 400, 342], t0: n3 + .9, pad: 6 }, { page: 0, pt: [270, 234, 545, 344], t0: n3 + .2, t1: n3 + .9, pad: 6 }] },
  // supplier dependence: £27,201 of yearly sales
  { type: 'docs', t0: n4 - .3, t1: 99, pages: [page('dg-02.jpg')], keys: [[n4 - .3, 960, 60 + 322 * s, 1.75], [99, 960, 60 + 322 * s, 1.85]],
    hl: [{ page: 0, pt: [40, 297, 556, 350], t0: n4 + .6, pad: 6 }] },
] };

// ---- 8. Report --------------------------------------------------------------------------------------------------------------------
const r2 = S('report', 1);
const report = { id: 'report', lead: LEAD, dur: dur('report', .4), chapter: '07', name: 'Report', tag: true, notes: [{ t0: .3, t1: 4.6, text: 'The released free Health Check' }, { t0: 5.0, text: 'Pages from the published sample Diagnostic' }], beats: [
  { type: 'screen', shot: 'report-ready', url: '/dashboard', t0: 0, t1: 4.8, from: { cx: 960, cy: 380, z: 1.3 }, to: { cx: 960, cy: 420, z: 1.42 }, hl: [{ r: 'readyStep', t0: .6, t1: 2.2, pad: 6 }, { r: 'download', t0: 2.2, pad: 8 }] },
  { type: 'docs', t0: 4.8, t1: 99, pages: [{ img: 'dg-02.jpg', x: 1120, y: 150, w: 560, rot: 4, in: 5.3 }, { img: 'dg-06.jpg', x: 240, y: 150, w: 560, rot: -4, in: 5.5 }, { img: 'dg-01.jpg', x: 660, y: 110, w: 600, rot: 0, in: 5.0 }],
    keys: [[4.8, 960, 560, .92], [99, 960, 540, 1.0]] },
  { type: 'html', t0: r2 - .2, t1: 99, build(L, b) { b.a = el('div', 'badge', 'First report checked personally by your consultant'); b.b = el('div', 'badge', 'Files deleted 30 days after release'); b.a.style.cssText += 'left:150px;top:760px'; b.b.style.cssText += 'right:150px;top:760px'; L.append(b.a, b.b); },
    draw(L, t, b) { const ka = easeOut(ramp(t, r2 + .3, r2 + .9)), kb = easeOut(ramp(t, r2 + 2.4, r2 + 3.0)); b.a.style.opacity = ka; b.a.style.transform = `translateY(${(1 - ka) * 16}px)`; b.b.style.opacity = kb; b.b.style.transform = `translateY(${(1 - kb) * 16}px)`; } },
] };

// ---- 9. Conclusion ------------------------------------------------------------------------------------------------------------------
// the free results Overview and a locked page, captured on staging (assets/shots-hc2, 30 Dec 2026)
const rs1 = S('results', 1), rs2 = S('results', 2);
const results = { id: 'results', lead: LEAD, dur: dur('results', .5), chapter: '08', name: 'Your results', tag: true, notes: [{ t0: .3, t1: 4.2, text: 'Results pages on our test system: Paws & Claws is fictional' }], beats: [
  { type: 'screen', shot: 'results-overview', url: '/dashboard#/results', t0: 0, t1: rs2 - .2, from: { cx: 960, cy: 420, z: 1.45 }, to: { cx: 960, cy: 440, z: 1.6 }, hl: [{ r: 'hero', t0: rs1, pad: 8 }] },
  { type: 'screen', shot: 'results-locked', url: '/dashboard#/results', t0: rs2 - .2, t1: 99, from: { cx: 960, cy: 470, z: 1.4 }, to: { cx: 1100, cy: 500, z: 1.55 }, hl: [{ r: 'tabs', t0: rs2, t1: rs2 + 2.6, pad: 4 }, { r: 'upgrade', t0: rs2 + 2.8, pad: 8 }] },
] };
const outro = { id: 'outro', lead: LEAD, dur: dur('outro', 1.4), fadeOut: 1.2, beats: [{ type: 'html', t0: 0, t1: 99,
  build(L, b) {
    b.logo = el('div', 'logo', `<div class="mark">CG</div><div class="word"><b>Chain Genius</b><small>CONSULTING</small></div>`); b.logo.style.cssText = 'position:absolute;left:260px;top:180px;transform:scale(.8);transform-origin:0 50%'; L.appendChild(b.logo);
    b.l1 = el('div', 'title', 'Smarter Decisions.'); b.l1.style.cssText += 'left:260px;top:380px;font-size:96px'; b.l2 = el('div', 'title', '<em>A More Resilient Supply Chain.</em>'); b.l2.style.cssText += 'left:260px;top:490px;font-size:96px';
    b.cta = el('div', '', '<span class="cta">Start with a free Health Check →</span>'); b.cta.style.cssText = 'position:absolute;left:260px;top:680px';
    b.n = el('div', 'note', 'SCIE · Supply Chain Intelligence Engine. Demonstration shown with fictional data.'); b.n.style.cssText += 'left:262px;top:820px';
    L.append(b.l1, b.l2, b.cta, b.n);
  },
  draw(L, t, b) { const f = (e, a) => { const k = easeOut(ramp(t, a, a + .7)); e.style.opacity = k; e.style.transform = (e === b.logo ? 'scale(.8) ' : '') + `translateY(${(1 - k) * 22}px)`; };
    f(b.logo, .05); f(b.l1, S('outro', 0) - .1); f(b.l2, S('outro', 1) - .1); f(b.cta, S('outro', 2)); f(b.n, S('outro', 2) + .6); } }] };

window.TIMELINE = { scenes: [intro, discover, choose, register, upload, analyse, understand, report, results, outro] };
})();
