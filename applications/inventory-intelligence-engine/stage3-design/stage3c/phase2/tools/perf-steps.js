const { chromium } = require('playwright');
(async () => {
  const port = process.argv[2], b = await chromium.launch({ args: ['--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'] });
  const p = await (await b.newContext()).newPage(); await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(300);
  const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.evaluate(() => { run.steps = run.steps.map((f, i) => () => { const a = performance.now(); f(); (window.__st = window.__st || []).push(Math.round(performance.now() - a)); }); });
  await p.setInputFiles('#f', '/tmp/scie-stage3c-5000x36.xlsx');
  await p.waitForFunction(() => /Analysed|Error/i.test(document.querySelector('#st').textContent), null, { timeout: 900000, polling: 200 });
  console.log(port, JSON.stringify(await p.evaluate(() => window.__st)), await p.evaluate(() => document.body.dataset.readPath)); await b.close();
})();
