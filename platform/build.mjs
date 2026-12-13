// Builds dist/ for the Worker's static assets: the portal pages, SCIE's own matching code and SheetJS (vendor/), and a copy
// of the SCIE app (scie/) so the consultant can analyse a case from the admin area. Nothing in the SCIE app is changed.
import { cpSync, rmSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), app = join(here, '..', 'applications', 'inventory-intelligence-engine'), dist = join(here, 'dist');
rmSync(dist, { recursive: true, force: true }); mkdirSync(join(dist, 'vendor'), { recursive: true });
cpSync(join(here, 'public'), dist, { recursive: true });
cpSync(join(app, 'assets', 'xlsx.mini.min.js'), join(dist, 'vendor', 'xlsx.mini.min.js'));
cpSync(join(app, 'js', 'import', 'customer-matching.js'), join(dist, 'vendor', 'customer-matching.js'));
cpSync(join(app, 'js', 'import', 'data-intel.js'), join(dist, 'vendor', 'data-intel.js'));
cpSync(join(app, 'js', 'resale', 'resale-ordering.js'), join(dist, 'vendor', 'resale-ordering.js'));
// the customer data guide and blank template from the website, so the portal's own help links work; links to website pages
// are pointed at the portal's equivalents (terms and data handling, How it works)
mkdirSync(join(dist, 'resources'), { recursive: true });
cpSync(join(here, '..', 'resources', 'SCIE-data-template.xlsx'), join(dist, 'resources', 'SCIE-data-template.xlsx'));
{ // the portal's security policy allows no inline styles: the guide's stylesheet becomes a file
  let g = readFileSync(join(here, '..', 'resources', 'data-requirements-guide.html'), 'utf8'), css = '';
  g = g.replace(/<style[^>]*>([\s\S]*?)<\/style>/g, (m, c) => { css += c; return ''; }).replace('</head>', '<link rel="stylesheet" href="guide.css"></head>').replace(/ style="[^"]*"/g, '')
    .replace(/href="\.\.\/data-protection\.html"/g, 'href="../terms.html"').replace(/href="\.\.\/resources\.html"/g, 'href="../help.html"');
  writeFileSync(join(dist, 'resources', 'data-requirements-guide.html'), g); writeFileSync(join(dist, 'resources', 'guide.css'), css); }
for (const p of ['index.html', 'assets', 'css', 'js']) cpSync(join(app, p), join(dist, 'scie', p), { recursive: true });
if (!existsSync(join(dist, 'scie', 'index.html'))) throw new Error('SCIE app copy missing');
// the four fictional example businesses, generated from their definitions and seeds (applications/.../examples/generate.js)
execFileSync(process.execPath, [join(app, 'examples', 'generate.js'), join(dist, 'examples')], { stdio: 'ignore' });
if (!existsSync(join(dist, 'examples', 'manifest.json'))) throw new Error('examples missing');
// The company website, as a private preview for reviewers on STAGING only (the worker serves /site/ only when ENVIRONMENT is
// "staging"). The website files are not changed: the home page's one inline script is moved into a file here, because the
// portal's security policy allows no inline scripts; inline styles are allowed under /site/ only.
{ const root = join(here, '..'), site = join(dist, 'site'), { readdirSync } = await import('node:fs'); mkdirSync(site, { recursive: true });
  const banner = '<div role="note" style="background:#b00020;color:#fff;text-align:center;padding:6px 10px;font:600 14px/1.3 system-ui,sans-serif">PRIVATE PREVIEW for reviewers: not the live website. Please do not share the address.</div>';
  for (const f of readdirSync(root).filter(f => f.endsWith('.html'))) {
    let h = readFileSync(join(root, f), 'utf8'), n = 0;
    h = h.replace(/<script>([\s\S]*?)<\/script>/g, (m, code) => { const name = `inline-${f.replace(/\.html$/, '')}-${++n}.js`; writeFileSync(join(site, name), code); return `<script src="${name}" defer></script>`; });
    if (/<script>/.test(h)) throw new Error('inline script left in ' + f);
    h = h.replace(/<body([^>]*)>/, `<body$1>${banner}`).replace('</head>', '<meta name="robots" content="noindex, nofollow"></head>');
    writeFileSync(join(site, f), h); }
  for (const f of ['script.js', 'styles.css']) cpSync(join(root, f), join(site, f));
  cpSync(join(root, 'resources'), join(site, 'resources'), { recursive: true }); }
console.log('built', dist);
