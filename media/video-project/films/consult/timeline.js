// THE CONSULTANCY FILM (owner brief 30 Dec 2026, section 7): an enquiry through Messages, the consultant's reply and a written
// quotation in the portal (local test portal, platform code, fictional business). No price is shown: the quotation's amount is
// blurred in its one frame, and the film says why.
(() => {
const LEAD = 0.4, T = DATA.timing, S = (id, i) => LEAD + T[id].sentences[i].start;
const { el, ramp, easeOut } = H, dur = (id, tail = .45) => +(LEAD + T[id].duration + tail).toFixed(2);
const fadeUp = (e, t, a, d = 22) => { const k = easeOut(ramp(t, a, a + .6)); e.style.opacity = k; e.style.transform = `translateY(${(1 - k) * d}px)`; return k; };
const card = (kicker, title, sub, note) => ({ type: 'html', t0: 0, t1: 99, build(L, b) {
    b.k = el('div', 'title', `<div style="font-size:22px;letter-spacing:.14em;text-transform:uppercase;color:#9CC3A0;font-weight:700">${kicker}</div><div style="font-size:80px;margin-top:22px">${title}</div><div style="font-size:34px;font-weight:500;color:#C3D1D7;margin-top:24px;letter-spacing:0">${sub}</div>`); b.k.style.cssText += 'left:260px;top:280px'; L.appendChild(b.k);
    b.n = el('div', 'note', note); b.n.style.cssText += 'left:262px;top:780px;font-size:20px'; L.appendChild(b.n); },
  draw(L, t, b) { fadeUp(b.k, t, .15); fadeUp(b.n, t, 1.2, 10); } });
const intro = { id: 'intro', lead: LEAD, dur: dur('intro'), fadeIn: .01, beats: [card('Consultancy', 'When you want a person<br>on the problem.', 'Agreed in writing before any work starts', 'Shown with a fictional business, Paws &amp; Claws Pet Supplies, on our test system.')] };
const ask = { id: 'ask', lead: LEAD, dur: dur('ask'), chapter: '01', name: 'Ask', tag: true, beats: [
  { type: 'screen', shot: 'v-c-ask', url: '/dashboard#/messages', t0: 0, t1: 99, from: { cx: 960, cy: 360, z: 1.55 }, to: { cx: 960, cy: 370, z: 1.7 }, hl: [{ r: 'form', t0: S('ask', 1), pad: 8 }], cursor: [[S('ask', 1) + .4, 1100, 700], [S('ask', 1) + 2.2, 'r:button', 'r:button', true]] },
] };
const reply = { id: 'reply', lead: LEAD, dur: dur('reply'), chapter: '02', name: 'Reply', tag: true, beats: [
  { type: 'screen', shot: 'v-c-reply', url: '/dashboard#/messages', t0: 0, t1: 99, from: { cx: 960, cy: 260, z: 1.7 }, to: { cx: 960, cy: 270, z: 1.85 } },
] };
const quote = { id: 'quote', lead: LEAD, dur: dur('quote'), chapter: '03', name: 'Written quotation', tag: true, notes: [{ t0: S('quote', 1), text: 'Price hidden in this video: every quotation is priced for the work' }], beats: [
  { type: 'screen', shot: 'v-c-quote', url: '/dashboard#/billing', t0: 0, t1: 99, from: { cx: 960, cy: 440, z: 1.65 }, to: { cx: 960, cy: 470, z: 1.75 }, hl: [{ r: 'item', t0: .6, pad: 8 }, { r: 'button', t0: S('quote', 2) + .3, pad: 6 }] },
] };
const differ = { id: 'differ', lead: LEAD, dur: dur('differ'), chapter: '04', name: 'How it differs', tag: true, beats: [
  { type: 'html', t0: 0, t1: 99, build(L, b) { const col = (h, items, c) => `<div style="flex:1;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:36px 40px"><div style="font-size:22px;letter-spacing:.12em;text-transform:uppercase;color:${c};font-weight:700">${h}</div><ul style="margin:18px 0 0;padding-left:28px;font-size:30px;line-height:1.6;color:#E7F0E8">${items.map(i => `<li>${i}</li>`).join('')}</ul></div>`;
      b.a = el('div', '', col('Automated report', ['What your data can show', 'Fixed price, shown before you buy', 'Diagnostics and SCIE Monitor'], '#9CC3A0')); b.b = el('div', '', col('Consultancy', ['Your particular problem', 'Scope and price agreed in writing', 'Changes agreed and followed up'], '#E3C27A'));
      for (const [e, x] of [[b.a, 200], [b.b, 990]]) { e.style.cssText = `position:absolute;left:${x}px;top:300px;width:730px;display:flex`; L.appendChild(e); } },
    draw(L, t, b) { fadeUp(b.a, t, .3); fadeUp(b.b, t, S('differ', 1) - .2); } }] };
const outro = { id: 'outro', lead: LEAD, dur: dur('outro', 2.4), fadeOut: 1.0, beats: [
  { type: 'html', t0: 0, t1: 99, build(L, b) { b.l = el('div', 'title', 'Ask about consultancy'); b.l.style.cssText += 'left:260px;top:300px;font-size:80px';
      b.s = el('div', 'title', '<span style="font-size:34px;font-weight:500;color:#C3D1D7">Including the Quarterly Stock Review · quoted for your business</span>'); b.s.style.cssText += 'left:260px;top:415px';
      b.c = el('div', '', '<span class="cta">Send us a message</span>'); b.c.style.cssText = 'position:absolute;left:260px;top:520px';
      b.n = el('div', 'note', 'Paws &amp; Claws Pet Supplies is a fictional business. Filmed on our test system.'); b.n.style.cssText += 'left:262px;top:720px;font-size:19px'; L.append(b.l, b.s, b.c, b.n); },
    draw(L, t, b) { fadeUp(b.l, t, .1); fadeUp(b.s, t, .5); fadeUp(b.c, t, 1.0); fadeUp(b.n, t, 1.6, 10); } }] };
window.TIMELINE = { scenes: [intro, ask, reply, quote, differ, outro] };
})();
