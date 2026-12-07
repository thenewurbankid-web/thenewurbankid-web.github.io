// Small local test of Bigger's one door: respond(line) runs taught lines, with a REAL 4B and the REAL web (Wikipedia).
// Node 18+, no installs. Files beside this one: bigger-respond.js (bundle), responding.lines.txt, names.txt, pronouns.txt.
// node runner.mjs --model http://127.0.0.1:8080/v1/completions [--name qwen3.5-4b-q4f16] [--say "hi, what is wutang."] [--then "yes." --then "who are the members?"]
// It prints the plain-English trace of every statement and the checks. The 4B gets three kinds of request, all printed:
// a broken word or question (answer in short plain lines), and a web page (rewrite it as short plain lines).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2); const arg = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const all = (k) => args.flatMap((a, i) => (a === `--${k}` ? [args[i + 1]] : []));
const MODEL = arg('model'); if (!MODEL) { console.error('--model <OpenAI-style /v1/completions url> is required'); process.exit(2); }
const NAME = arg('name', 'model'); const turns = [arg('say', 'hi, what is wutang.'), ...(all('then').length ? all('then') : ['yes.', 'who is in wutang?', 'who are the members?'])];
new Function(fs.readFileSync(path.join(here, 'bigger-respond.js'), 'utf8'))(); const B = globalThis.Bigger;
const L = (f) => fs.readFileSync(path.join(here, f), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
const core = B.world(); for (const l of [...L('responding.lines.txt'), ...L('names.txt'), ...L('pronouns.txt')]) { const r = B.hear(core, l); if (r.verdict !== 'keep') console.log('NOT KEPT (base lesson):', l, r.questions?.[0] ?? ''); }
const log = [];
const complete = async (prompt, n = 60) => { const t0 = Date.now(); let r;
  for (let t = 1; ; t++) { try { r = await (await fetch(MODEL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: NAME, prompt, max_tokens: n, temperature: 0, stop: ['Question:', 'Text:'] }) })).json(); break; } catch (e) { if (t >= 3) throw e; await new Promise((ok) => setTimeout(ok, 500 * t)); } }
  const text = String(r.choices?.[0]?.text ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/<\/?think>/g, '').trim().split(/\n\s*\n/)[0].trim(); /* leading blank lines dropped, then the first paragraph */ log.push({ prompt: prompt.slice(-200), text, ms: Date.now() - t0 }); return text; };
const SHOTS = `Answer with one or two very short, simple English sentences. Use the forms of the examples.
Question: Is "Rex" a word? Answer: The word "Rex" is a name.
Question: What kind of word is "happy"? Answer: The word "happy" is an adjective.
Question: What is a puppy? Answer: A puppy is a young dog.
Question: What is Paris? Answer: Paris is a city.
`;
const helpers = {
  model: async (q, _notes, page) => { if (page) { const t = await complete(`Rewrite the text as 3 to 6 very short, simple English sentences, one fact each, only in these forms: "X is a Y.", "X is in Y.", "X is from Y.". Use the plain name without "The". For each member of a group write "NAME is in GROUP."\nText: ${page.slice(0, 1500)}\nSentences:`, 120); return t && !/i don't know/i.test(t) ? t.replace(/\n/g, ' ') : null; }
    const t = await complete(`${SHOTS}Question: ${q} Answer:`, 40); return t && !/i don't know|not sure|unknown/i.test(t) ? t.split('\n')[0] : null; },
  page: async (q) => { const term = q.replace(/^(what|who|where) (is|are|was|were) /i, '').replace(/[?.!]+$/, '').trim(); try {
      const s = await (await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(term)}&format=json&srlimit=1`)).json(); const title = s.query?.search?.[0]?.title; if (!title) return null;
      const p = await (await fetch(`https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exintro=1&format=json&titles=${encodeURIComponent(title)}`)).json(); const pg = Object.values(p.query?.pages ?? {})[0];
      log.push({ web: title, text: String(pg?.extract ?? '').slice(0, 300) }); return pg?.extract ? `${title}. ${pg.extract}` : null; } catch (e) { log.push({ web: 'failed', text: String(e.message) }); return null; } },
};
const runAll = async () => { const b = B.restore(B.snapshot(core)); const outs = []; for (const t of turns) outs.push(...(await B.run(b, t, helpers))); return { b, outs }; };
const t0 = Date.now(); const A = await runAll();
console.log(`Bigger ${B.VERSION} (${B.commit}), model ${NAME}, ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
for (const o of A.outs) { console.log(`> ${o.line.trim()}`); for (const s of o.steps) console.log(`    ${s.lesson}\n        -> ${s.got ?? 'nothing'}`); console.log(`  OUTPUT: ${o.say}\n`); }
const say = (re) => A.outs.find((o) => re.test(o.line))?.say ?? '';
const checks = [
  ['"hi" gives "Hi."', A.outs[0]?.say === 'Hi.'],
  ['"what is wutang" is answered (from the 4B, with the web offer)', /look it up on the web\?$/.test(say(/what is wutang/i)) && !/don't know/i.test(say(/what is wutang/i))],
  ['"yes" fetches the page, the 4B writes lines, Bigger learns them', /I learned [1-9]/.test(say(/^yes/i))],
  ['"who is in wutang?" names a member', /RZA|GZA|Method|Raekwon|Ghostface|Inspectah|Masta|Cappadonna|Ol/i.test(say(/who is in/i))],
  ['no output is only the root "thing"', A.outs.every((o) => !/\bthings?\.?$/i.test(o.say))],
  ['the core Bigger is untouched', !/group|collective|clan/i.test(B.ask(core, 'What is Wutang?').said?.[0] ?? '')],
];
for (const [n, p] of checks) console.log(`${p ? 'PASS' : 'FAIL'}  ${n}`);
fs.writeFileSync(path.join(here, `result-${NAME}.json`), JSON.stringify({ model: NAME, bigger: B.VERSION, commit: B.commit, turns, outs: A.outs.map((o) => ({ line: o.line, say: o.say, steps: o.steps })), checks, calls: log }, null, 1));
console.log(`\n4B and web calls: ${log.length}; written result-${NAME}.json`);
