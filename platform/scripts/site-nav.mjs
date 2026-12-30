// The website's one main navigation (owner brief 30 Dec 2026, section 10): written into every page at the root, so the menu
// is the same everywhere. Run after adding a page: node platform/scripts/site-nav.mjs
// data-page lists the pages a link stands for: the first is its own page (marked aria-current="page"), the rest are pages
// inside that section (the link is marked as the section you are in). script.js applies both on the visitor's screen.
import fs from 'node:fs';
const root = new URL('../../', import.meta.url).pathname;
export const NAV = `<nav class="nav-links" id="navLinks" aria-label="Main navigation">
      <a href="index.html" data-page="index.html">Home</a>
      <div class="nav-group">
        <a href="scie.html" data-page="scie.html technology.html industries.html">SCIE</a>
        <div class="nav-sub">
          <a href="stock-diagnostic.html" data-page="stock-diagnostic.html">Stock Diagnostic</a>
          <a href="manufacturing-diagnostic.html" data-page="manufacturing-diagnostic.html">Manufacturing Diagnostic</a>
          <a href="demos.html#monitor">SCIE Monitor</a>
          <a href="services.html" data-page="services.html">Consultancy</a>
        </div>
      </div>
      <a href="demos.html" data-page="demos.html examples.html">Demos</a>
      <a href="how-it-works.html" data-page="how-it-works.html get-started.html">How it works</a>
      <a href="packages.html" data-page="packages.html">Pricing</a>
      <div class="nav-group">
        <a href="resources.html" data-page="resources.html insights.html">Resources</a>
        <div class="nav-sub">
          <a href="data-requirements.html" data-page="data-requirements.html">Data requirements</a>
          <a href="export-guides.html" data-page="export-guides.html">Export guides</a>
          <a href="guides.html" data-page="guides.html">Guides</a>
          <a href="faq.html" data-page="faq.html">Questions</a>
        </div>
      </div>
      <a href="contact.html" data-page="contact.html about.html data-protection.html terms.html">Contact</a>
      <a href="portal.html" data-page="portal.html" class="nav-login">Customer login</a>
      <a href="portal.html" class="nav-cta">Start free</a>
    </nav>`;
let n = 0;
for (const f of fs.readdirSync(root).filter(f => f.endsWith('.html'))) {
  const s = fs.readFileSync(root + f, 'utf8'), t = s.replace(/<nav class="nav-links" id="navLinks"[\s\S]*?<\/nav>/, NAV);
  if (t !== s) { fs.writeFileSync(root + f, t); n++; }
}
console.log(`navigation written into ${n} page(s)`);
