/* Step by step (owner Dec 6): small live demos that build up to the full research demo.
   Steps 1 to 4 share one small Bigger ("play"): what you teach in step 1 is what it knows in steps 2 to 4. */
(() => {
  const $ = (id) => document.getElementById(id); const R = window.RagDemo, B = window.Bigger;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const play = { lines: [], kb: R.teach('', []), asked: 0, back: 0 };

  /* teach: each line goes through Bigger's say-back gate; kept or not, with the reason */
  function teach(text) { const out = []; for (const raw of text.split('\n').map((x) => x.trim()).filter(Boolean)) { const line = raw.replace(/([^.!?])$/, '$1.');
      if (/^when /i.test(line)) { out.push({ line, kept: true, lesson: true }); continue; }
      if (play.lines.includes(line)) { out.push({ line, kept: true, already: true }); continue; }
      const t = R.teach('', [...play.lines, line]); const r = t.report.filter((x) => x.line === line).at(-1); const kept = !!r?.kept && !(r.replaced ?? []).length;
      const other = kept ? anotherName(t, line) : null;
      if (kept && !other) { play.lines.push(line); play.kb = t; } out.push({ line, kept: kept && !other, why: other ?? (kept ? null : (r?.replaced?.length ? 'it clashes with a line I hold' : r?.asks?.join(' ') || 'what I read back did not match')) }); }
    return out; }
  /* a name Bigger already holds as someone else: "Tom is a cat." reads back, but "Is Tom a cat?" still says no. Ask which one, keep nothing. */
  function anotherName(t, line) { const m = /^([A-Z][a-z]+) is an? ([a-z]+)\.$/.exec(line); if (!m) return null; const r = R.biggerRetrieve(t, `Is ${m[1]} ${/^[aeiou]/.test(m[2]) ? 'an' : 'a'} ${m[2]}?`);
    if (r.by === 'bigger' && /^yes/i.test(String(r.answer))) return null; const was = R.biggerRetrieve(t, `What is ${m[1]}?`);
    return `I already know a ${m[1]}${was.by === 'bigger' && was.answer && !/^i don'?t know/i.test(was.answer) ? `: ${m[1]} is ${was.answer}` : ''}. Is this another ${m[1]}? Give this one another name.`; }
  /* ask: Bigger's answer and the chain it rests on, each link marked taught by you or known before */
  const nameIn = (q) => q.split(/\s+/).slice(1).map((w) => w.replace(/[^A-Za-z]/g, '')).find((w) => /^[A-Z][a-z]+$/.test(w)) ?? null;
  const toldName = (n) => play.lines.some((l) => new RegExp(`\\b${n}\\b`).test(l));
  function ask(q0) { play.asked++; const q = q0.replace(/([^?])$/, '$1?'); let r = R.biggerRetrieve(play.kb, q); const ok = r.by === 'bigger' && !(r.missing ?? []).length && r.answer && !/^i don'?t know/i.test(String(r.answer)); const knew = false;
    const n = nameIn(q);
    if (!ok) play.back++; return { ok, answer: ok ? r.answer : null, because: ok ? r.because ?? '' : '', missing: r.missing ?? [], knew, other: n && toldName(n) ? R.alsoKnew(n) : [] }; }
  const mine = (a, b) => play.lines.some((l) => new RegExp(`^(a |an )?${a}s? (is|are) (a |an )?${b}s?\\.$`, 'i').test(l));
  function chain(because, q = '') { if (!because.includes('->')) return null; const [path] = because.split(':'); const ks = path.split('->').map((x) => x.trim()); const r0 = ks.indexOf('something'); if (r0 > 0) ks.length = r0 + 1; /* the chain ends at its root */
    const named = (w) => new RegExp(`\\b${cap(w)}\\b`).test(q); const an = (w) => (/^[aeiou]/.test(w) ? 'an' : 'a');
    const links = []; for (let i = 0; i + 1 < ks.length; i++) links.push({ text: ks[i + 1] === 'something' ? `${cap(i === 0 && named(ks[i]) ? cap(ks[i]) : `${an(ks[i])} ${ks[i]}`)} is something.` : i === 0 && named(ks[i]) ? `${cap(ks[i])} is ${an(ks[i + 1])} ${ks[i + 1]}.` : `${cap(an(ks[i]))} ${ks[i]} is a kind of ${ks[i + 1]}.`, taught: mine(ks[i], ks[i + 1]) }); return links; }
  function why(q, r) { const words = new Set([...B.allowedWords(play.kb.world, B.engineSource)]); const unread = r.missing.filter((w) => !words.has(w.toLowerCase()) && !words.has(w.toLowerCase().replace(/e?s$/, '')));
    if (unread.length) return `Why: I can not read "${unread.join('", "')}". What does it mean, in words I know? For example: "A ${unread[0]} is a KIND."`;
    const name = q.split(/\s+/).slice(1).find((w) => /^[A-Z]/.test(w))?.replace(/[^A-Za-z]/g, '') ?? 'NAME'; const m = /how many (\w+)/i.exec(q);
    return `Why: I have no note for this. Tell me the line I need, like "${m ? `${name} has NUMBER ${m[1]}.` : /^\s*where/i.test(q) ? `${name} is in PLACE.` : `${name} is a KIND.`}"`; }

  /* a "do" lesson: "When asked to describe X, I answer: Q1? Q2?" runs each question for X. The lesson is the program. */
  function run(lesson, input) { for (const l of lesson.split('\n')) { const m = /^when asked to (\w+) x, i answer: (.+)$/i.exec(l.trim()); if (!m) continue;
      const hit = new RegExp(`^\\s*${m[1]}\\s+(.+?)[.?!]?\\s*$`, 'i').exec(input); if (!hit) continue; const x = hit[1].replace(/^(the|a|an) /i, '');
      return { line: l.trim(), x, qs: m[2].split('?').map((q) => q.trim()).filter(Boolean).map((q) => `${q.replace(/\bX\b/g, cap(x))}?`) }; }
    return null; }

  /* check a lesson before it runs: the shape of each line, and every word Bigger can not read (with known words that look close) */
  function known() { return new Set([...B.allowedWords(play.kb.world, B.engineSource)].map((w) => w.toLowerCase())); }
  function close(w, ws) { const d = (a, b) => { const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) m[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return m[a.length][b.length]; };
    return [...ws].filter((x) => Math.abs(x.length - w.length) <= 2).map((x) => [x, d(w, x)]).filter(([, k]) => k <= 2).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([x]) => x); }
  function check(lesson) { const ws = known(); const out = [];
    for (const l of lesson.split('\n').map((x) => x.trim()).filter(Boolean)) { const m = /^when asked to (\w+) x, i answer: (.+)$/i.exec(l);
      if (!m) { out.push({ line: l, ok: false, why: /^when /i.test(l) ? 'Wrong shape. This step runs lines like: When asked to WORD X, I answer: QUESTION? QUESTION?' : 'Not a lesson line. A lesson line starts with "When".' }); continue; }
      const bad = []; for (const w of m[2].replace(/\bX\b/g, '').match(/[A-Za-z']+/g) ?? []) { const lw = w.toLowerCase(); if (ws.has(lw) || ws.has(lw.replace(/e?s$/, '')) || /^[A-Z]/.test(w) && w !== m[2].trim().split(/\s+/)[0]) continue; bad.push(w); }
      out.push({ line: l, ok: !bad.length, why: bad.length ? bad.map((w) => { const c = close(w.toLowerCase(), ws); return `I don't know "${w}"${c.length ? `. Words I know that look close: ${c.join(', ')}` : ''}`; }).join('. ') : null }); }
    return out; }
  /* ---------- step 1 as a form: one word per box; every word Bigger can not read gets a "define it" box, in words it knows ---------- */
  const F = { facts: [{ name: 'Tom', rel: 'is a', num: '', word: 'cat' }, { name: 'Tom', rel: 'has', num: '4', word: 'paws' }, { name: 'Tom', rel: 'is in the', num: '', word: 'garden' }, { name: 'Tom', rel: 'can', num: '', word: 'jump' }],
    verb: 'show', qs: { what: true, many: 'paws', where: true, can: 'jump' }, defs: {} };
  const sing = (w) => w.toLowerCase().replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1');
  function knows(w) { if (!w) return true; const ws = known(); const lw = w.toLowerCase(); return ws.has(lw) || ws.has(sing(lw)) || !!F.defs[sing(lw)]?.ok; }
  /* a noun Bigger can not read is defined as "A WORD is a KNOWN." and the known word may itself need defining: the chain goes down until every word is known */
  function defChain(w, seen = new Set()) { const k = sing(w); if (!w || knows(w) && !F.defs[k] || seen.has(k)) return []; seen.add(k); const d = (F.defs[k] ??= { to: '', ok: false });
    d.ok = !!d.to && /^[a-z]+$/i.test(d.to) && (knows(d.to) || defChain(d.to, seen).every((x) => x.ok)) && d.to.toLowerCase() !== k; return [{ word: k, ...d }, ...(d.to ? defChain(d.to, seen) : [])]; }
  const factLine = (f) => f.rel === 'has' ? `${f.name} has ${f.num || 'NUMBER'} ${f.word || 'WORD'}.` : `${f.name} ${f.rel} ${f.word || 'WORD'}.`;
  const lessonLine = () => `When asked to ${F.verb || 'WORD'} X, I answer: ${[F.qs.what && 'What is X?', F.qs.many && `How many ${F.qs.many} does X have?`, F.qs.where && 'Where is X?', F.qs.can && `Can X ${F.qs.can}?`].filter(Boolean).join(' ')}`;
  function problems() { const out = []; const verb = (w, where) => { if (w && !knows(w)) { const c = close(w.toLowerCase(), known()); out.push(`"${w}" (${where}): Bigger can not keep what a new action means yet. Use an action it knows${c.length ? `, like ${c.join(', ')}` : ''}.`); } };
    for (const f of F.facts) { if (!/^[A-Z][a-z]+$/.test(f.name)) out.push(`"${f.name}": a name is one word with a capital letter.`); if (f.rel === 'has' && !/^([1-9]|10)$/.test(f.num)) out.push(`"${f.num}": Bigger reads numbers 1 to 10 for now.`);
      if (!/^[a-z]+$/i.test(f.word)) out.push(`"${f.word}": one word only.`); else if (f.rel === 'can') verb(f.word, 'an action'); }
    verb(F.verb, 'the lesson'); if (F.qs.can) verb(F.qs.can, 'a question');
    for (const w of [...F.facts.filter((f) => f.rel !== 'can').map((f) => f.word), F.qs.many].filter(Boolean)) for (const d of defChain(w)) if (!d.ok) out.push(`"${d.word}": Bigger does not know this word. Define it below with a word it knows.`);
    return [...new Set(out)]; }
  function renderForm() { const box = $('s1-form'); if (!box) return; box.replaceChildren(); const inp = (val, set, ph, w = 9) => { const i = el('input', `w1${val && !knows(val) && !/^[A-Z0-9]/.test(val) ? ' unk' : ''}`); i.value = val; i.placeholder = ph; i.size = w; i.onchange = () => { set(i.value.trim()); renderForm(); }; return i; };
    box.append(el('div', 'lbl', 'Subject: what Bigger knows'));
    F.facts.forEach((f, i) => { const r = el('div', 'frow'); const sel = el('select'); for (const o of ['is a', 'has', 'is in the', 'can']) { const op = el('option', null, o); op.selected = o === f.rel; sel.append(op); } sel.onchange = () => { f.rel = sel.value; renderForm(); };
      r.append(inp(f.name, (v) => { f.name = v; }, 'Name', 7), sel); if (f.rel === 'has') r.append(inp(f.num, (v) => { f.num = v; }, 'number', 3)); r.append(inp(f.word, (v) => { f.word = v; }, 'word'));
      const x = el('button', 'btn sm', '✕'); x.type = 'button'; x.title = 'Remove'; x.onclick = () => { F.facts.splice(i, 1); renderForm(); }; r.append(x); box.append(r); });
    const add = el('button', 'btn sm', '+ a line'); add.type = 'button'; add.onclick = () => { F.facts.push({ name: F.facts[0]?.name ?? 'Tom', rel: 'is a', num: '', word: '' }); renderForm(); }; box.append(add);
    box.append(el('div', 'lbl', 'Lesson: what Bigger does with it')); const l = el('div', 'frow'); l.append(el('span', null, 'When asked to'), inp(F.verb, (v) => { F.verb = v; }, 'word', 8), el('span', null, 'X, I answer:')); box.append(l);
    const q = el('div', 'frow qs'); const cb = (k, label, word) => { const s = el('label'); const c = el('input'); c.type = 'checkbox'; c.checked = !!F.qs[k]; c.onchange = () => { F.qs[k] = c.checked ? (word ?? true) : false; renderForm(); }; s.append(c, el('span', null, ` ${label}`)); if (word !== undefined && F.qs[k]) s.append(inp(F.qs[k], (v) => { F.qs[k] = v; }, 'word', 7)); return s; };
    q.append(cb('what', 'What is X?'), cb('many', 'How many … does X have?', F.qs.many || 'paws'), cb('where', 'Where is X?'), cb('can', 'Can X …?', F.qs.can || 'jump')); box.append(q);
    /* define-it boxes: one per unknown word, chained down */
    const chains = [...F.facts.filter((f) => f.rel !== 'can').map((f) => f.word), F.qs.many].filter(Boolean).flatMap((w) => defChain(w)); const seen = new Set();
    for (const d of chains) { if (seen.has(d.word)) continue; seen.add(d.word); const r = el('div', `frow def${d.ok ? ' ok' : ''}`); r.append(el('span', null, `Define it: A ${d.word} is a`), inp(d.to, (v) => { F.defs[d.word].to = v.toLowerCase(); }, 'known word', 8), el('span', 'dim', d.ok ? '✓' : '(use one word Bigger knows, or define that too)')); box.append(r); }
    const lines = [...[...seen].filter((w) => F.defs[w]?.ok).map((w) => `A ${w} is a ${F.defs[w].to}.`), ...F.facts.map(factLine), lessonLine()];
    box.append(el('div', 'lbl', 'The same, as plain English lines'), Object.assign(el('pre', 'subj'), { textContent: lines.join('\n') }));
    const pr = problems(); const pe = el('ul', 'kept'); for (const p of pr) pe.append(el('li', 'bad', `✗ ${p}`)); if (pr.length) box.append(pe);
    $('s1-go').disabled = pr.length > 0; $('s1-go').title = pr.length ? 'Fix the marked words first' : ''; $('s1-ask').value = `${cap(F.verb)} ${F.facts[0]?.name ?? 'Tom'}.`;
    /* steps 2 to 4 ask about the name you teach here */ const nm = F.facts[0]?.name ?? 'Tom'; if (nm !== shownName) { const sw = (id) => { const e = $(id); if (e) e.value = e.value.split(shownName).join(nm); }; sw('s2-q'); sw('s3-line'); sw('s4-q'); document.querySelectorAll('.s-name').forEach((x) => { x.textContent = nm; }); shownName = nm; } }
  let shownName = 'Tom';
  const formLines = () => { const defs = Object.entries(F.defs).filter(([, d]) => d.ok).map(([w, d]) => `A ${w} is a ${d.to}.`); return { subject: [...defs.reverse(), ...F.facts.map(factLine)].join('\n'), lesson: lessonLine() }; };
  const bubble = (box, who, text, cls = '') => { const d = el('div', `sb ${who === 'You' ? 'q' : 'a'} ${cls}`); d.append(el('span', 'who', who === 'Bigger' ? "This example's Bigger" : who), el('div', null, text)); box.append(d); return d; };
  function answerBubble(box, q, r) { if (!r.ok) { bubble(box, 'Bigger', `I don't know yet. ${why(q, r)}`, 'unknown'); return; }
    /* a bare number reads as its line: "Felix has 1 tail." */ const said = /^\d+$/.test(String(r.answer)) && /\bhas\b/.test(r.because) ? r.because.replace(/^[a-z]+/, (n) => (new RegExp(`\\b${cap(n)}\\b`).test(q) ? cap(n) : n)) : String(r.answer);
    const d = bubble(box, 'Bigger', cap(said).replace(/([^.!?])$/, '$1.')); const c = chain(r.because, q);
    if (c && c.length > 1) { d.append(el('div', 'meta', 'Understood, not taught. It rests on:')); const ol = el('ol', 'links'); for (const k of c) ol.append(el('li', k.taught ? 'you' : 'knew', `${k.text} ${k.taught ? '(you taught it)' : '(Bigger already knew)'}`)); d.append(ol); }
    else if (r.because && r.because.toLowerCase() !== said.toLowerCase().replace(/\.$/, '')) d.append(el('div', 'meta', `because: ${r.because}`));
    if (r.other?.length) d.append(el('div', 'meta', `This is the ${nameIn(q)} you told this example's Bigger. The chat Bigger knows another ${nameIn(q)}: ${r.other.join(' ')}`)); }
  function tally() { const t = $('s-tally'); if (t) t.textContent = `${play.lines.length} lines taught · asked ${play.asked} times · asked back ${play.back} times`; }

  function setup() { if (!$('steps')) return;
    renderForm(); $('s1-go').onclick = () => { const box = $('s1-out'); box.replaceChildren(); const FL = formLines(); const res = teach(FL.subject);
      const ul = el('ul', 'kept'); for (const r of res.filter((x) => !x.lesson)) ul.append(el('li', r.kept ? 'ok' : 'bad', `${r.kept ? '✓' : '✗'} ${r.line}${r.already ? ' (already known)' : r.kept ? '' : ` (not kept: ${r.why})`}`)); box.append(el('div', 'dim', 'Bigger read each line back:'), ul);
      const chk = check(FL.lesson); const ul2 = el('ul', 'kept'); for (const c of chk) ul2.append(el('li', c.ok ? 'ok' : 'bad', `${c.ok ? '✓' : '✗'} ${c.line}${c.ok ? '' : ` (${c.why})`}`)); box.append(el('div', 'dim', 'Bigger checked the lesson:'), ul2);
      const job = run(FL.lesson, $('s1-ask').value); bubble(box, 'You', $('s1-ask').value);
      if (!job) { bubble(box, 'Bigger', 'My lesson has no line for this. A line reads: When asked to WORD X, I answer: QUESTION? QUESTION?', 'unknown'); tally(); return; }
      const d = bubble(box, 'Bigger', `Lesson: "${job.line}"`, 'route'); for (const q of job.qs) { const r = ask(q); d.append(el('div', r.ok ? 'line' : 'line unknown', `${q} ${r.ok ? cap(String(r.answer)) : `I don't know yet. ${why(q, r)}`}`)); } tally(); };
    const asker = (inId, outId) => () => { const q = $(inId).value.trim(); if (!q) return; const box = $(outId); bubble(box, 'You', q); answerBubble(box, q, ask(q)); tally(); };
    $('s2-go').onclick = asker('s2-q', 's2-out');
    $('s3-go').onclick = () => { const box = $('s3-out'); const res = teach($('s3-line').value); for (const r of res) bubble(box, 'You', `Teach: ${r.line}`), bubble(box, 'Bigger', r.kept ? 'Kept.' : `Not kept: ${r.why}`, r.kept ? '' : 'unknown');
      const q = $('s2-q').value.trim(); bubble(box, 'You', q); answerBubble(box, q, ask(q)); tally(); };
    $('s4-go').onclick = asker('s4-q', 's4-out');
    $('s5-go').onclick = () => { const q = $('s5-q').value.trim(); if (q && window.BiggerSearch?.runIn) window.BiggerSearch.runIn(q, 's5-out'); };
    tally(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
