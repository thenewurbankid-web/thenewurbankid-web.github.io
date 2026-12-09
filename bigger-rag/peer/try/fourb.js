/* The teacher for Try Bigger: the 4B in this browser, or Claude in Chrome through the page's tools. Bigger never sends the user's question: only its own doubt line, with what it already
   knows about the word. Answers pass the same checks as the research runs (two wordings agree, p>=0.6 each, product>=0.6;
   meaning check for "is a"; clash check for "has"), then go in as guesses marked with the teacher's name. */
const FourB = (() => {
  const MODEL = 'Qwen3-4B-q4f16_1-MLC', URL = 'https://esm.run/@mlc-ai/web-llm@0.2.89';
  let engine = null, loading = null; const memo = new Map();
  let backend = '4b'; const pending = new Map(); let pid = 0; let onChange = () => {}; let onTalk = () => {}; const waiters = new Set();
  const label = () => backend === 'chrome' ? 'Claude in Chrome' : 'the 4B';
  function useChrome() { backend = 'chrome'; } function use4B() { backend = '4b'; }
  // Claude in Chrome: each question waits here until Claude answers it through the page's tools
  function wait(q, kind) { return new Promise(res => { const id = ++pid; pending.set(id, { id, question: q, kind, res, since: Date.now() }); onChange(); for (const w of [...waiters]) w(); }); }
  // Claude in Chrome can block on this (bigger_wait) instead of checking once: resolves as soon as a question is waiting, or after the timeout
  function waitFor(ms = 30000) { if (pending.size) return Promise.resolve(list()); return new Promise(res => { const done = () => { waiters.delete(done); clearTimeout(t); res(list()); }; const t = setTimeout(done, ms); waiters.add(done); }); }
  // every message between Bigger and the teacher goes out through onTalk, so the page can show the conversation as it happens
  const talk = (from, text, p) => { try { onTalk({ from, text: String(text ?? ''), p }); } catch {} };
  function list() { return [...pending.values()].map(({ id, question, kind }) => ({ id, question, kind, how: kind === 'lines' ? 'answer with short lines, one per line, each like "A X is a Y." / "A X has Y." / "A X can Y." / "A X can not Y."' : 'answer yes or no, plus how sure you are (0-100)' })); }
  function answer(id, text, sure) { const p = pending.get(+id); if (!p) return { ok: false, why: `No open question ${id}.` };
    pending.delete(+id); onChange();
    if (p.kind === 'lines') p.res(String(text ?? '')); else p.res({ a: String(text ?? ''), p: Math.max(0, Math.min(100, +sure || 0)) / 100 });
    return { ok: true }; }
  const SYS = 'You answer briefly and plainly. /no_think';
  async function load(onProgress) { if (engine) return engine; if (loading) return loading;
    loading = (async () => { const lib = await import(URL); engine = await lib.CreateMLCEngine(MODEL, { initProgressCallback: r => onProgress?.(r.progress ?? 0, r.text ?? '') }); return engine; })();
    try { return await loading; } catch (e) { loading = null; throw e; } }
  async function ask(q, maxTokens = 6) { const key = backend + q; talk('bigger', q); if (memo.has(key)) { const m = memo.get(key); talk('teacher', m.a, m.p); return m; }
    if (backend === 'chrome') { const out = await wait(q, 'yesno'); memo.set(key, out); talk('teacher', out.a, out.p); return out; }
    if (!engine) throw new Error('The 4B is not loaded.');
    const r = await engine.chat.completions.create({ messages: [{ role: 'system', content: SYS }, { role: 'user', content: q }], temperature: 0, max_tokens: maxTokens + 8, logprobs: true, top_logprobs: 1, extra_body: { enable_thinking: false } });
    const raw = r.choices?.[0]?.message?.content ?? ''; const a = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    const toks = (r.choices?.[0]?.logprobs?.content ?? []).filter(t => /[a-z]/i.test(t.token) && !/think/.test(t.token));
    const out = { a, p: toks.length ? Math.exp(toks[0].logprob) : 0 }; memo.set(key, out); talk('teacher', a, out.p); return out; }
  async function free(q, maxTokens = 160, say) { talk('bigger', say ?? q);
    if (backend === 'chrome') { const out = await wait(q, 'lines'); talk('teacher', out); return out; } if (!engine) throw new Error('The 4B is not loaded.');
    const r = await engine.chat.completions.create({ messages: [{ role: 'system', content: SYS }, { role: 'user', content: q }], temperature: 0, max_tokens: maxTokens, extra_body: { enable_thinking: false } });
    const out = (r.choices?.[0]?.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim(); talk('teacher', out); return out; }
  const yn = a => /^\W*(yes|true)\b/i.test(a) ? 'yes' : /^\W*(no|false)\b/i.test(a) ? 'no' : 'dk';
  const art = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
  const pc = p => `${Math.round(p * 100)}%`;
  function shape(line) { let m;
    if ((m = line.match(/^(?:(an?) )?(.+?) is (?:(an?) )?(.+?)\.$/i))) return { kind: 'is', x: m[2], y: m[4], ya: m[3] ?? '' };
    if ((m = line.match(/^(?:(an?) )?(.+?) can (.+?)\.$/i))) return { kind: 'can', x: m[2], y: m[3] };
    if ((m = line.match(/^(?:(an?) )?(.+?) has (.+?)\.$/i))) return { kind: 'has', x: m[2], y: m[3] };
    return null; }
  function negate(line, s) { const lead = line.match(/^(?:an? )?/i)[0];
    if (s.kind === 'is') return `${lead}${s.x} is not ${s.ya ? s.ya + ' ' : ''}${s.y}.`;
    if (s.kind === 'can') return `${lead}${s.x} can not ${s.y}.`;
    return `${lead}${s.x} does not have ${s.y}.`; }
  // what Bigger knows about the word, in its own words (its kind chain): the word's meaning context, never the user's text
  function context(b, x) { const w = x.toLowerCase(); if (!b.store.has(w)) return ''; const ks = b.store.chain(w).filter(k => k !== 'thing' && k !== w);
    const nm = /[A-Z]/.test(x) ? x : art(w); return ks.length ? `I know that ${nm} is ${ks.map(art).join(', which is ')}. ` : ''; }
  // the whole check for one doubt line; returns {ok, line, trail[], evidence}
  async function check(b, doubt, log) { const s = shape(doubt); const trail = [];
    if (!s) return { ok: false, trail: [`My doubt "${doubt}" is not in a shape I can check.`] };
    const ctx = context(b, s.x); const q1 = `${ctx}I am not sure about this line: "${doubt}" Is it true? Answer yes or no.`;
    log?.(`Asking the 4B: ${q1}`); const a1 = await ask(q1); const v = yn(a1.a); trail.push(`I asked: "${q1}" ${label()[0].toUpperCase() + label().slice(1)} said "${a1.a}" (${pc(a1.p)}).`);
    if (v === 'dk') return { ok: false, trail: [...trail, 'The answer was not a yes or no.'] };
    const line = v === 'yes' ? doubt : negate(doubt, s);
    const q2 = `True or false: ${line}`; log?.(`Asking the 4B: ${q2}`); const a2 = await ask(q2); trail.push(`I asked: "${q2}" ${label()[0].toUpperCase() + label().slice(1)} said "${a2.a}" (${pc(a2.p)}).`);
    if (yn(a2.a) !== 'yes' || a1.p < 0.6 || a2.p < 0.6 || a1.p * a2.p < 0.6) return { ok: false, trail: [...trail, `The two answers do not agree, or ${label()} is not sure enough.`] };
    const ev = { by: label(), model: backend === 'chrome' ? 'Claude in Chrome' : MODEL, asked: [q1, q2], said: [a1.a, a2.a], p: [a1.p, a2.p] };
    if (s.kind === 'is') { const q3 = `Context: the word "${s.x}" is being used in the meaning that goes with "${s.y}", if it has such a meaning. In that meaning, is ${art(s.x)} ${s.ya ? s.ya + ' ' : ''}${s.y}? Answer yes or no.`;
      log?.(`Meaning check: ${s.x} | ${s.y}`); const a3 = await ask(q3); trail.push(`Meaning check: "${q3}" ${label()[0].toUpperCase() + label().slice(1)} said "${a3.a}" (${pc(a3.p)}).`);
      if (yn(a3.a) !== v || a3.p < 0.6) return { ok: false, trail: [...trail, 'The meaning check disagrees.'] }; ev.meaning = [a3.a, a3.p]; }
    if (s.kind === 'has' && v === 'yes') { const y = s.y.replace(/^(an?|the) /i, '').toLowerCase(); const x = s.x.toLowerCase();
      const owners = [...new Set(b.store.links.filter(l => l.kind === 'hasMany' && !l.not && !l.retracted && l.to === y).map(l => l.from))].filter(o => o !== x).slice(0, 3);
      const xk = b.store.has(x) ? b.store.chain(x) : [x];
      if (owners.length && !owners.some(o => (b.store.has(o) ? b.store.chain(o) : [o]).some(k => k !== 'thing' && xk.includes(k)))) {
        const q4 = `I am checking a fact. Things that usually have ${s.y}: ${owners.map(art).join(', ')}. ${art(x).replace(/^./, c => c.toUpperCase())} is ${xk[1] && xk[1] !== 'thing' ? art(xk[1]) : 'not one of those'}. Knowing this, does ${art(x)} have ${s.y}? Answer yes or no.`;
        log?.(`Clash check: ${x} | ${s.y}`); const a4 = await ask(q4); trail.push(`Clash check: "${q4}" ${label()[0].toUpperCase() + label().slice(1)} said "${a4.a}" (${pc(a4.p)}).`);
        if (yn(a4.a) !== 'yes' || a4.p < 0.6) return { ok: false, trail: [...trail, `Asked with the clash, ${label()} does not hold its answer.`] }; ev.clash = [q4, a4.a, a4.p]; } }
    return { ok: true, line, trail, evidence: ev }; }
  // a sentence Bigger could not read -> the teacher rewrites it as short lines in Bigger's shapes, using ONLY the sentence's own words (translator only).
  // Each line then passes a local words check (no word from outside the sentence) and must be read by Bigger, or it is dropped.
  const FORM = new Set(['a', 'an', 'is', 'has', 'have', 'can', 'not', 'the', 'of', 'and', 'in', 'to']);
  const stem = w => { w = w.toLowerCase(); if (w.length < 5) return w.replace(/([^s])s$/, '$1'); return w.replace(/ies$/, 'y').replace(/(ments?|ings?|ed|es|s)$/, '').replace(/e$/, ''); };
  const wordsOf = t => (t.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  function outside(line, sentence) { const have = new Set(wordsOf(sentence).map(stem)); return wordsOf(line).filter(w => !FORM.has(w) && !have.has(stem(w))); }
  async function rewrite(sentence) {
    const a = await free(`Break this sentence into at most 5 short facts, one per line, no numbering, no other text.
Rules:
- Use ONLY words that appear in the sentence (you may add: a, an, is, has, can, not).
- Each fact must have exactly one of these forms: "A X is a Y." / "A X has a Y." / "A X can Y." / "A X can not Y."
- X is one thing from the sentence, in the singular. Do not add facts that the sentence does not say.
Sentence: ${sentence}`, 200, `Please break this into short lines, using only its words: "${sentence}"`);
    const lines = a.split('\n').map(s => s.replace(/^[-*\d.)\s]+/, '').trim()).filter(s => /^[A-Z].*\.$/.test(s)).slice(0, 5);
    return lines.map(tidy).map(line => ({ line, outside: outside(line, sentence) })); }
  // the user edited a proposed line and Bigger could not read their words: put ONLY the user's change into one of Bigger's shapes (shown back as "Do you mean")
  async function fold(line, mine) { const a = await free(`A user changed a line. Write the user's version in exactly one of these forms: "A X is a Y." / "A X has a Y." / "A X can Y." / "A X can not Y." Keep every word the user wrote and change nothing else. Answer with the one line only.
Line: ${line}
User's version: ${mine}`, 60, `You changed "${line}" to "${mine}". Please put your words in one of my shapes.`);
    const out = tidy((a.split('\n').map(t => t.trim()).find(t => /^[A-Z].*\.$/.test(t)) ?? '')); return { line: out && !outside(out, mine).length ? out : null }; }
  // the user's open-text reply to "Do you mean: P?": the teacher judges it. CONFIRM only for a plain yes that changes nothing;
  // a yes or no that carries a change is a CORRECT with a new proposal (P's words + only the user's change); the user's text itself is never altered.
  async function judge(p, reply) { const a = await free(`A helper asked the user: "Do you mean: ${p}"
The user replied: "${reply}"
Decide what the reply means. Answer with exactly one of:
CONFIRM  (a plain yes, with no change at all)
REJECT  (a plain no, with nothing to keep)
CORRECT: <the new ${/\?$/.test(p) ? 'question' : 'line'}: the same form, with the user's change swapped in, every other word kept>
Examples: "Do you mean: Is a cactus a plant?" + "yes but a rose" -> CORRECT: Is a rose a plant?
"Do you mean: A seed can grow." + "yep" -> CONFIRM`, 60, `I asked "Do you mean: ${p}" and the user said "${reply}". Is that a yes, a no, or a change?`);
    const t = a.trim(); let m;
    if ((m = t.match(/^CORRECT:\s*(.+)$/im))) { const line = m[1].trim().replace(/^"|"$/g, ''); return { verdict: 'correct', line: /\?$/.test(p) ? line : tidy(line), raw: t }; }
    if (/^CONFIRM/i.test(t)) return { verdict: 'confirm', raw: t }; if (/^REJECT/i.test(t)) return { verdict: 'reject', raw: t }; return { verdict: 'unclear', raw: t }; }
  // a question Bigger can not read: propose one in its question shapes, using only the question's words (shown as "Do you mean"; never asked silently)
  async function reask(q) { const a = await free(`Rewrite this question in exactly one of these forms, using only its words: "Is a X a Y?" / "Does a X have Y?" / "Can a X Y?" Answer with the one question only.
Question: ${q}`, 40, `I can not read "${q}". Please give me a wording with only its words, as "Is a X a Y?", "Does a X have Y?" or "Can a X Y?".`);
    const out = (a.split('\n').map(t => t.trim()).find(t => /^(Is|Does|Can) .*\?$/.test(t)) ?? ''); return out && !/\b[XY]\b/.test(out) && !/^Is .* (have|has|can|does)\b/i.test(out) && !/^(Does|Can) .* (is|are)\b/i.test(out) && !outside(out, q).length ? out : null; }
  // "A Phospholamban ..." -> "A phospholamban ..."; "A PKA ..." / "A TM6 ..." -> "PKA ..." (names take no article)
  function tidy(line) { return line.replace(/^(An?) (\S+)/, (m, a, w) => /[A-Z].*[A-Z0-9]|\d/.test(w.slice(1)) || /^[A-Z0-9]+$/.test(w) ? w : `${/^[aeiou]/i.test(w) ? 'An' : 'A'} ${w.toLowerCase()}`); } // the engine's say-back wants "an" before any vowel letter
  // does the sentence itself say this line? (checks the rewrite against the user's text, not against the teacher's own knowledge)
  async function faithful(line, sentence) { const r = await ask(`Text: "${sentence}"\nDoes the text say this: "${line}"? Answer yes or no.`);
    return { ok: yn(r.a) === 'yes' && r.p >= 0.8, said: r.a, p: r.p }; }
  // the question's missing line in Bigger's statement form, used when the engine's doubt is not a clean sentence
  function statement(q) { let m; const cap = t => t[0].toUpperCase() + t.slice(1);
    if ((m = q.match(/^Is (an? |)(.+?) (an? |)(.+?)\?$/i))) return `${cap(m[1] + m[2])} is ${m[3]}${m[4]}.`;
    if ((m = q.match(/^Can (an? |)(.+?) (\w+(?: .*)?)\?$/i))) return null;
    if ((m = q.match(/^Does (an? |)(.+?) have (.+?)\?$/i))) return `${cap(m[1] + m[2])} has ${m[3]}.`;
    return null; }
  // pick the doubt line: the engine's, unless it is raw or has the question's words in a broken order
  function doubtLine(q, d, b) { const bag = t => (t.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(w => !/^(is|can|does|have|has|a|an)$/.test(w)).sort().join(' ');
    const qWords = (q.toLowerCase().match(/[a-z0-9]+/g) ?? []); let m = q.match(/^Can (an? |)(.+?)\?$/i);
    if (m) { // "Can <subject> <verb...>?": subject = longest leading run of words Bigger knows as one thing
      const ws = m[2].split(/\s+/); let k = 1; for (let i = ws.length - 1; i >= 1; i--) if (b.store.has(ws.slice(0, i).join(' ').toLowerCase())) { k = i; break; }
      const own = `${(m[1] + ws.slice(0, k).join(' ')).replace(/^./, c => c.toUpperCase())} can ${ws.slice(k).join(' ')}.`;
      return d && /^[A-Z].*\.$/.test(d) && d === own ? d : own; }
    if (d && /^[A-Z].*\.$/.test(d)) return d; const st = statement(q); return st && bag(st) === bag(q) ? st : st; }
  return { useEngine(e) { engine = e; }, outside, stem, faithful, fold, reask, judge, load, check, rewrite, doubtLine, useChrome, use4B, label, list, answer, waitFor, set onChange(f) { onChange = f; }, set onTalk(f) { onTalk = f; }, get ready() { return backend === 'chrome' ? true : !!engine; }, get backend() { return backend; }, MODEL };
})();
