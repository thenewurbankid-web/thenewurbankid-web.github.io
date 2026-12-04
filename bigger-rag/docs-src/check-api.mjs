// Checks the built API reference: every local link, stylesheet and script in api/ points to a file that exists,
// and no file sits in a folder GitHub Pages would hide (a folder starting with "_" needs .nojekyll at the site root).
// Run: node docs-src/check-api.mjs   (exits 1 on any broken link)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)); const site = path.join(here, '..', '..'); const api = path.join(here, '..', 'api');
const bad = []; const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const exists = (p) => [p, path.join(p, 'index.html'), `${p}.html`].some((x) => fs.existsSync(x) && fs.statSync(x).isFile());
if (walk(api).some((f) => /\/_/.test(path.relative(site, f))) && !fs.existsSync(path.join(site, '.nojekyll'))) bad.push('folders starting with "_" but no .nojekyll at the site root: GitHub Pages would hide them');
for (const f of walk(api).filter((x) => x.endsWith('.html'))) for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:href|src)="(\/bigger-rag\/[^"#?]*)/g)) {
  const p = path.join(site, decodeURI(m[1])); if (!exists(p)) bad.push(`${path.relative(api, f)} -> ${m[1]}`); }
console.log(bad.length ? `API reference: ${bad.length} broken\n${[...new Set(bad)].slice(0, 30).join('\n')}` : 'API reference: every local link resolves.'); process.exit(bad.length ? 1 : 0);
