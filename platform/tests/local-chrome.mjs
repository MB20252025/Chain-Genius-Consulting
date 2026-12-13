// Development only. Browser Rendering's local mode (wrangler dev) downloads a specific Chrome for Testing build on first use.
// Where that download is blocked (as in the build sandbox), this points the local runtime at a Chrome already installed:
// it places a small launcher in wrangler's cache under the build number miniflare asks for. Nothing here is deployed; the
// hosted service uses Cloudflare's own browsers. Usage: node tests/local-chrome.mjs [path to chrome]  (or CHROME_PATH=...)
import { existsSync, mkdirSync, writeFileSync, readFileSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path'; import { homedir } from 'node:os'; import { fileURLToPath } from 'node:url';
const here = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(here, 'node_modules', 'miniflare', 'dist', 'src', 'index.js'), 'utf8'), ver = (src.match(/var BROWSER_VERSION = "([\d.]+)"/) || [])[1];
const chrome = process.argv[2] || process.env.CHROME_PATH || ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!ver || !chrome) { console.error('local-chrome: ' + (!ver ? 'miniflare browser version not found' : 'no Chrome found; pass its path')); process.exit(2); }
const dir = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), '.wrangler', 'chrome', `linux-${ver}`), exe = join(dir, 'chrome-linux64', 'chrome');
if (!existsSync(exe)) { mkdirSync(dirname(exe), { recursive: true }); writeFileSync(exe, `#!/bin/sh\nexec ${JSON.stringify(chrome)} --no-sandbox "$@"\n`); chmodSync(exe, 0o755); writeFileSync(join(dir, '.miniflare-install-complete'), ''); }
console.log(`local-chrome: Chrome ${ver} for wrangler dev -> ${chrome}`);
