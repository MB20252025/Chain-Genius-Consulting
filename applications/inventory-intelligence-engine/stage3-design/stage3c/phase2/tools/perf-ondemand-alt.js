const { chromium } = require('playwright');
(async () => {
  const [port, mode, runs, thr] = [process.argv[2], process.argv[3], +(process.argv[4] || 3), +(process.argv[5] || 4)], file = '/tmp/scie-stage3c-5000x36.xlsx';
  const b = await chromium.launch({ args: ['--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'] }), out = [];
  for (let i = 0; i < runs; i++) {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 100)));
    await p.goto(`http://127.0.0.1:${port}/index.html`);
    await p.evaluate(m => { try { if (m === 'page') localStorage.setItem('scie.readOnPage', '1'); else localStorage.removeItem('scie.readOnPage'); } catch (e) {} }, mode);
    await p.reload(); await p.waitForTimeout(300);
    if (thr > 1) { const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: thr }); }
    await p.evaluate(() => { window.__gap = 0; let last = performance.now(); setInterval(() => { const n = performance.now(); window.__gap = Math.max(window.__gap, n - last); last = n; }, 50); });
    const t0 = Date.now(); await p.setInputFiles('#f', file);
    await p.waitForFunction(() => /Analysed|Error|could not/i.test(document.querySelector('#st').textContent), null, { timeout: 900000, polling: 200 });
    const imp = Date.now() - t0;
    const r = await p.evaluate(() => { const gap = window.__gap, btn = [...document.querySelectorAll('#nav button')].find(x => x.dataset.t === 'Policy comparison'); let pc = null;
      if (btn) { const a = performance.now(); btn.click(); pc = performance.now() - a; }
      return { gap: Math.round(gap), pc: pc === null ? null : Math.round(pc), path: document.body.dataset.readPath || 'n/a', st: document.querySelector('#st').textContent.slice(0, 40), pcOk: /change class/.test(document.querySelector('#v').textContent) }; });
    out.push(Object.assign({ importMs: imp, errs: errs.length }, r)); await p.context().close();
  }
  console.log(JSON.stringify({ port, mode, thr, runs: out }));
  await b.close();
})();
