// Writes Part C of spec.html (the examples) from examples.js, so the spec never drifts from the page.
// Run: node docs-src/gen-spec-examples.mjs   Fills between <!--examples:start--> and <!--examples:end-->.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis; window.SAMPLES = {};
await import(path.join(dir, 'bigger.js')); await import(path.join(dir, 'rag.js')); await import(path.join(dir, 'examples.js'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const code = (t) => t.split('\n').filter((l) => l.trim() && !/^\s*(\/\/|\/\*|\*|\*\/)/.test(l)).length;
const subjectBlock = (title, text) => `<h3>${esc(title)}</h3>\n<pre>${esc(text.trim())}</pre>`;
const keyOf = (k) => k.right.length ? esc(k.right.join(k.all ? ', ' : ' or ')) : '<i>no</i>';
const sections = ['<h2 id="c0"><span class="n">C.0</span>The shared subjects</h2>',
  '<p>Every example uses the same two subjects. Only the table and its To English code change.</p>',
  subjectBlock('Everyday basics', window.BASICS_SUBJECT), subjectBlock('The BRAG subject', window.BRAG_SUBJECT)];
let n = 1;
for (const id of ['search', 'handbook', 'assets']) {
  const S = window.SAMPLES[id]; const cols = Object.keys(S.data[0]);
  sections.push(`<h2 id="c-${id}"><span class="n">C.${n++}</span>${esc(S.title)}</h2>`,
    `<p>${esc(S.blurb)}</p>`,
    `<table><tr><th>Table</th><td><code>${esc(S.table)}</code>, ${S.data.length} rows</td></tr>`
    + `<tr><th>Columns</th><td>${cols.map((c) => `<code>${esc(c)}</code>`).join(', ')}</td></tr>`
    + `<tr><th>To English</th><td>${code(S.toEnglish)} lines of code turn the rows into sentences</td></tr></table>`,
    '<h3>Try one</h3>', '<ul>' + S.examples.map((e) => `<li><b>${esc(e.q)}</b> ${esc(e.shows)}</li>`).join('') + '</ul>',
    `<h3>Test questions (${S.questions.length}), key computed from the table</h3>`,
    '<ul class="qs">' + S.questions.map((k) => `<li>${esc(k.q)} <span class="key">${keyOf(k)}</span></li>`).join('') + '</ul>');
}
const f = path.join(dir, 'spec.html'); const html = fs.readFileSync(f, 'utf8');
const out = html.replace(/<!--examples:start-->[\s\S]*?<!--examples:end-->/, `<!--examples:start-->\n${sections.join('\n')}\n<!--examples:end-->`);
if (out === html && !html.includes('<!--examples:start-->')) throw new Error('marker missing');
fs.writeFileSync(f, out); console.log('Part C written:', n - 1, 'examples');
