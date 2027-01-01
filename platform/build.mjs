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
cpSync(join(app, 'js', 'analysis', 'demand-signals.js'), join(dist, 'vendor', 'demand-signals.js'));
cpSync(join(app, 'js', 'analysis', 'exposure.js'), join(dist, 'vendor', 'exposure.js'));
cpSync(join(app, 'js', 'analysis', 'investigate.js'), join(dist, 'vendor', 'investigate.js')); // root cause and consequence investigator (31 Dec 2026)
cpSync(join(app, 'js', 'analysis', 'sensitivity.js'), join(dist, 'vendor', 'sensitivity.js')); // decision-sensitivity checker (31 Dec 2026)
cpSync(join(app, 'js', 'analysis', 'change-explain.js'), join(dist, 'vendor', 'change-explain.js')); // why figures changed between reports (31 Dec 2026)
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
// ONE site (owner brief 13 Dec 2026, "the actual commercial website"): the company website is served at the root and the
// customer portal beside it. Two portal pages share a name with website pages, so in this build the portal's sign-in page is
// signin.html and its terms page service-terms.html (links rewritten here; the source files are unchanged).
// The website keeps its look under the portal's strict security policy (no inline styles or scripts): each style="..." becomes
// a generated class (with !important, so it still wins as an inline style did), <style> blocks and inline scripts become files.
{ const { readdirSync, renameSync } = await import('node:fs'), root = join(here, '..');
  renameSync(join(dist, 'index.html'), join(dist, 'signin.html')); renameSync(join(dist, 'terms.html'), join(dist, 'service-terms.html'));
  const portalRef = t => t.replace(/(^|[^\w-])index\.html/g, '$1signin.html').replace(/(^|[^\w-])terms\.html/g, '$1service-terms.html');
  for (const f of readdirSync(dist).filter(f => f.endsWith('.html'))) writeFileSync(join(dist, f), portalRef(readFileSync(join(dist, f), 'utf8')));
  for (const f of readdirSync(join(dist, 'js'))) writeFileSync(join(dist, 'js', f), portalRef(readFileSync(join(dist, 'js', f), 'utf8')));
  const classes = new Map(); let css = '', n = 0; // css: the generated classes only
  const cls = st => { if (!classes.has(st)) classes.set(st, 'cgs' + classes.size); return classes.get(st); };
  for (const f of readdirSync(root).filter(f => f.endsWith('.html'))) {
    let h = readFileSync(join(root, f), 'utf8');
    let own = ''; h = h.replace(/<style[^>]*>([\s\S]*?)<\/style>/g, (m, c) => { own += c + '\n'; return ''; }); // a page's own <style> applies to that page only
    const ownName = `site-${f.replace(/\.html$/, '')}.css`; if (own) writeFileSync(join(dist, ownName), own);
    h = h.replace(/<script>([\s\S]*?)<\/script>/g, (m, code) => { const name = `site-${f.replace(/\.html$/, '')}-${++n}.js`; writeFileSync(join(dist, name), code); return `<script src="${name}" defer></script>`; });
    h = h.replace(/<([a-z][a-z0-9]*)(\s[^>]*?)\sstyle="([^"]*)"([^>]*)>/gi, (m, tag, a, st, b) => { const c = cls(st.trim()), all = a + b;
      return /\sclass="/.test(all) ? `<${tag}${a.replace(/\sclass="([^"]*)"/, ` class="$1 ${c}"`)}${b.replace(/\sclass="([^"]*)"/, ` class="$1 ${c}"`)}>` : `<${tag}${a} class="${c}"${b}>`; });
    h = h.replace(/<([a-z][a-z0-9]*)\sstyle="([^"]*)"([^>]*)>/gi, (m, tag, st, b) => { const c = cls(st.trim()); return /\sclass="/.test(b) ? `<${tag}${b.replace(/\sclass="([^"]*)"/, ` class="$1 ${c}"`)}>` : `<${tag} class="${c}"${b}>`; });
    h = h.replace(/href="portal\.html"([^>]*class="nav-login")/g, 'href="signin.html"$1');
    if (/<script>|\sstyle="|<style/.test(h)) throw new Error('inline style or script left in website page ' + f);
    h = h.replace(/(<link rel="stylesheet" href="styles\.css">)/, `$1${own ? `<link rel="stylesheet" href="${ownName}">` : ''}<link rel="stylesheet" href="site-inline.css">`);
    if (existsSync(join(dist, f))) throw new Error('website page name clashes with a portal page: ' + f);
    writeFileSync(join(dist, f), h); }
  for (const [st, c] of classes) css += `.${c}{${st.split(';').map(x => x.trim()).filter(Boolean).map(x => x + ' !important').join(';')}}\n`;
  writeFileSync(join(dist, 'site-inline.css'), css);
  for (const f of ['script.js', 'styles.css', 'prices.js', 'robots.txt', 'sitemap.xml']) cpSync(join(root, f), join(dist, f));
  cpSync(join(root, 'resources'), join(dist, 'resources'), { recursive: true, force: false, errorOnExist: false }); }
console.log('built', dist);
