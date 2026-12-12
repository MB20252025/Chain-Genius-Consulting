// Builds dist/ for the Worker's static assets: the portal pages, SCIE's own matching code and SheetJS (vendor/), and a copy
// of the SCIE app (scie/) so the consultant can analyse a case from the admin area. Nothing in the SCIE app is changed.
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), app = join(here, '..', 'applications', 'inventory-intelligence-engine'), dist = join(here, 'dist');
rmSync(dist, { recursive: true, force: true }); mkdirSync(join(dist, 'vendor'), { recursive: true });
cpSync(join(here, 'public'), dist, { recursive: true });
cpSync(join(app, 'assets', 'xlsx.mini.min.js'), join(dist, 'vendor', 'xlsx.mini.min.js'));
cpSync(join(app, 'js', 'import', 'customer-matching.js'), join(dist, 'vendor', 'customer-matching.js'));
for (const p of ['index.html', 'assets', 'css', 'js']) cpSync(join(app, p), join(dist, 'scie', p), { recursive: true });
if (!existsSync(join(dist, 'scie', 'index.html'))) throw new Error('SCIE app copy missing');
console.log('built', dist);
