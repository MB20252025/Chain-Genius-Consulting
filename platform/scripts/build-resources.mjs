// Regenerates the website's customer resources from SCIE's own source (20 Dec 2026), so the downloadable template and the guide
// cannot drift from the matching screen: resources/SCIE-data-template.xlsx, and the generated part of
// resources/data-requirements-guide.html (from "The minimum for any analysis" to the matching-screen note). No customer data.
// Run: node platform/scripts/build-resources.mjs
import fs from 'node:fs'; import vm from 'node:vm';
const ROOT = new URL('../../', import.meta.url).pathname, APP = ROOT + 'applications/inventory-intelligence-engine/', read = f => fs.readFileSync(APP + f, 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx); ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
vm.runInContext(read('js/import/customer-matching.js'), ctx); vm.runInContext(read('js/resources/customer-resources.js'), ctx);
const X = ctx.XLSX, SPEC = ctx.CGMap.SPEC, CR = ctx.CGResources;
fs.writeFileSync(ROOT + 'resources/SCIE-data-template.xlsx', X.write(CR.buildTemplate(X, SPEC), { type: 'buffer', bookType: 'xlsx' }));
const gp = ROOT + 'resources/data-requirements-guide.html', g = fs.readFileSync(gp, 'utf8'), start = g.indexOf('<p>The minimum for any analysis'), endMark = 'Retailers and wholesalers do not need Materials, BOM or Production Orders.</p>', end = g.indexOf(endMark);
if (start < 0 || end < 0) throw new Error('The guide\'s generated part was not found');
fs.writeFileSync(gp, g.slice(0, start) + CR.guideHTML(SPEC) + g.slice(end + endMark.length));
console.log('resources rebuilt: template and guide');
