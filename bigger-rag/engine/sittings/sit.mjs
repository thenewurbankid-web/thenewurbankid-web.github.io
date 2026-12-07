// Sit the K passage kit on three arms against any OpenAI-style /v1/completions endpoint (logprobs on). Node 18+, no installs.
// node sit.mjs --model http://127.0.0.1:8080/v1/completions [--name qwen3.5-4b-q4] [--subjects 01-was-were] [--tests 01-was-were]
//   [--only] [--label baseline] [--kit URL] [--bigger URL] [--cache file] [--out file]
// --stories Molly,Lisa: only those stories. --subjects: grammar subjects taught first (teachSubject; a refused subject stops the sitting). --tests: also sit that subject's
// locked tests (--only: just those). Every model reply is cached by its exact request, so a re-sit only pays for new prompts.
import fs from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true; };
const PAGES = 'https://thenewurbankid-web.github.io/bigger-rag/engine';
const MODEL = arg('model'); if (!MODEL) { console.error('--model <completions url> is required'); process.exit(2); }
const label = arg('label', 'sitting'); const name = arg('name', 'model'); const cacheFile = arg('cache', `sit-cache-${name}.json`);
const load = async (u) => (/^https?:/.test(u) ? (await fetch(u)).text() : fs.readFileSync(u, 'utf8'));
new Function(await load(arg('bigger', `${PAGES}/bigger.js`)))(); const B = globalThis.Bigger;
const K = JSON.parse(await load(arg('kit', `${PAGES}/sittings/k-passages.json`)));
// stories + published questions come from the dataset (the kit holds references only), checked against the locked hashes
{ const rows = []; for (const sp of ['train', 'validation', 'test']) for (const l of (await (await fetch(K.dataset.replace('{split}', sp))).text()).split('\n')) if (l.trim()) rows.push({ split: sp, ...JSON.parse(l) });
  const { createHash } = await import('node:crypto'); const row = (sp, i) => rows.find((x) => x.split === sp && x.IDX === String(i));
  for (const s of K.stories) { s.text = row(s.ref[0], s.ref[1]).Story.replace(/\\newline/g, ' '); if (createHash('sha256').update(s.text).digest('hex').slice(0, 16) !== s.sha) throw new Error(`story ${s.name} changed in the dataset`); }
  K.items = K.items.map((it) => { if (it.ours) return it; const r = row(it.ref[0], it.ref[1]); return { ...it, q: r.Question, options: r.Options.split('\n').map((o) => o.split(': ').slice(1).join(': ')), answer: 'ABCD'.indexOf(r['Actual Answer']) }; }); }
const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};
const complete = async (body) => { const k = JSON.stringify(body); if (cache[k]) return cache[k];
  const call = async () => (await fetch(MODEL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: name, temperature: 0, ...body }) })).json();
  let r; for (let t = 1; ; t++) { try { r = await call(); break; } catch (e) { if (t >= 4) throw e; await new Promise((ok) => setTimeout(ok, 500 * t)); } } // a closed keep-alive socket: try again
  cache[k] = r; fs.writeFileSync(cacheFile, JSON.stringify(cache)); return r; };
const clean = (t) => String(t ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/<\/?think>/g, '').trim().split('\n')[0].trim();
const fill = (p, v) => p.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const gen = async (prompt, n = 16) => clean((await complete({ prompt, max_tokens: n, stop: ['\n'] })).choices?.[0]?.text);
const pick = async (prompt) => { const r = await complete({ prompt, max_tokens: 1, logprobs: 10 }); const c = r.choices?.[0]; const top = c?.logprobs?.top_logprobs?.[0] ?? {};
  let best = null, lp = -Infinity; for (const [t, v] of Object.entries(top)) { const L = t.trim().toUpperCase(); if (['A', 'B', 'C', 'D'].includes(L) && v > lp) { best = L; lp = v; } }
  return best ?? (clean(c?.text).toUpperCase().match(/[ABCD]/)?.[0] ?? null); };

// grading (kit.grading)
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').replace(/\b(a|an|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
const dkOf = (s) => !s.trim() || /^i don't know/i.test(s.trim()) || /\?\s*$/.test(s.trim());
const gradeMC = (it, said) => { if (dkOf(said)) return 'dk'; const n = ` ${norm(said)} `; const hits = it.options.map((o, i) => (n.includes(` ${norm(o)} `) ? i : -1)).filter((i) => i >= 0);
  const best = hits.length > 1 ? hits.filter((i) => !hits.some((j) => j !== i && norm(it.options[j]).includes(norm(it.options[i])))) : hits; if (best.length !== 1) return 'wrong'; return best[0] === it.answer ? 'right' : 'wrong'; };
const gradeOurs = (it, said) => { if (dkOf(said)) return 'dk'; const n = norm(said); const ok = it.ok.map(norm); if (ok.includes(n)) return 'right'; const f = n.split(' ')[0]; if (['yes', 'no'].includes(f) && ok.includes(f)) return 'right'; return 'wrong'; };
const grade = (it, said) => (it.options ? gradeMC(it, said) : gradeOurs(it, said));

// items: the paper, plus/only a subject's locked tests
let items = K.items; const tests = arg('tests'); if (tests) { const sj = K.subjects.find((s) => s.name === tests); if (!sj) throw new Error(`no subject ${tests}`);
  const extra = sj.tests.map((t) => ({ ...t, id: `ours-${t.id}`, story: t.story.split(' ')[0] })); items = arg('only') ? extra : [...items, ...extra]; }
const only = String(arg('stories', '')).split(',').filter(Boolean); const stories = K.stories.filter((s) => items.some((i) => i.story === s.name) && (!only.length || only.includes(s.name)));
const sentences = (t) => (t.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+"?/g) ?? []).map((x) => x.trim());

const world = B.world(); for (const sn of String(arg('subjects', '')).split(',').filter(Boolean)) { const sj = K.subjects.find((s) => s.name === sn); const r = B.teachSubject(world, sj);
  if (r.refused) throw new Error(`subject ${sn} refused: ${r.missing.join('; ')}`); console.log(`taught ${sn}: ${r.said.filter((x) => x.verdict === 'keep').length}/${r.said.length} lines kept`); }
const sayOf = (b, q) => { try { const r = B.ask(b, q); if (r.verdict === 'squiggle' || r.verdict === 'reject') return ''; return (r.said[0] ?? r.questions[0] ?? '').trim(); } catch (e) { return `(crashed: ${String(e.message).slice(0, 60)})`; } };
const out = { label, model: name, bigger: B.VERSION, commit: B.commit, kit: K.version, subjects: arg('subjects', ''), reading: {}, items: [] }; const t0 = Date.now();
for (const s of stories) { const lines = sentences(s.text);
  const alone = B.restore(B.snapshot(world)); let r1 = 0; for (const l of lines) { try { if (B.hear(alone, l).verdict === 'keep') r1++; } catch {} }
  const combo = B.restore(B.snapshot(world)); let r3 = 0; const taught = [];
  for (const l of lines) { let r; for (let round = 0; round < 4; round++) { try { r = B.hear(combo, l); } catch { r = { verdict: 'crash', questions: [] }; }
      if (r.verdict === 'keep' || round === 3) break; const q = r.questions?.[0]; if (!q) break; const a = await gen(fill(K.prompts.teach4B, { story: s.text, q }), 24); let h; try { h = B.hear(combo, a); } catch { h = { verdict: 'crash' }; }
      taught.push({ q, a, verdict: h.verdict }); if (h.verdict !== 'keep') break; }
    if (r?.verdict === 'keep') r3++; }
  out.reading[s.name] = { lines: lines.length, bigger: r1, combo: r3, taught };
  for (const it of items.filter((i) => i.story === s.name)) {
    const b1 = sayOf(alone, it.q);
    const m = it.options ? (async () => { const L = await pick(fill(K.prompts.choice4B, { story: s.text, q: it.q, options: it.options.map((o, i) => `${'ABCD'[i]}: ${o}`).join('\n') })); return L ? it.options['ABCD'.indexOf(L)] : ''; })() : gen(fill(K.prompts.answer4B, { story: s.text, q: it.q }), 16);
    const m4 = await m; const b3 = sayOf(combo, it.q); const own = !dkOf(b3);
    out.items.push({ id: it.id, story: it.story, q: it.q, tags: it.tags, bigger: { said: b1, v: grade(it, b1) }, '4b': { said: m4, v: grade(it, m4) }, combo: { said: own ? b3 : m4, from: own ? 'bigger' : '4b-guess', v: grade(it, own ? b3 : m4) } }); }
  console.log(`${s.name}: Bigger read ${r1}/${lines.length}, combo ${r3}, ${((Date.now() - t0) / 1000).toFixed(0)}s`); }
const count = (k, f = () => true) => { const l = out.items.filter(f); return { right: l.filter((x) => x[k].v === 'right').length, dk: l.filter((x) => x[k].v === 'dk').length, wrong: l.filter((x) => x[k].v === 'wrong').length, of: l.length }; };
out.arms = Object.fromEntries(['bigger', '4b', 'combo'].map((k) => [k, { ...count(k), published: count(k, (x) => !x.id.startsWith('ours')), ours: count(k, (x) => x.id.startsWith('ours')),
  byTag: out.items.reduce((o, x) => { for (const t of x.tags) o[t] = (o[t] ?? '') + (x[k].v === 'right' ? '✓' : x[k].v === 'dk' ? '?' : '✗'); return o; }, {}) }]));
out.seconds = Math.round((Date.now() - t0) / 1000); fs.writeFileSync(arg('out', `result-${label}-${name}.json`), JSON.stringify(out, null, 1));
for (const [k, a] of Object.entries(out.arms)) console.log(`${k.padEnd(7)} ${a.wrong} wrong, ${a.right}/${a.of} right, ${a.dk} dk (published ${a.published.right}/${a.published.of}, ours ${a.ours.right}/${a.ours.of})`);
