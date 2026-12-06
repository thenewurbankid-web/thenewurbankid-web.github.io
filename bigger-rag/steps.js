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
      if (kept) { play.lines.push(line); play.kb = t; } out.push({ line, kept, why: kept ? null : (r?.replaced?.length ? 'it clashes with a line I hold' : r?.asks?.join(' ') || 'what I read back did not match') }); }
    return out; }
  /* ask: Bigger's answer and the chain it rests on, each link marked taught by you or known before */
  function ask(q) { play.asked++; const r = R.biggerRetrieve(play.kb, q.replace(/([^?])$/, '$1?')); const ok = r.by === 'bigger' && !(r.missing ?? []).length && r.answer;
    if (!ok) play.back++; return { ok, answer: ok ? r.answer : null, because: ok ? r.because ?? '' : '', missing: r.missing ?? [] }; }
  const mine = (a, b) => play.lines.some((l) => new RegExp(`^(a |an )?${a}s? (is|are) (a |an )?${b}s?\\.$`, 'i').test(l));
  function chain(because) { if (!because.includes('->')) return null; const [path] = because.split(':'); const ks = path.split('->').map((x) => x.trim());
    const links = []; for (let i = 0; i + 1 < ks.length; i++) links.push({ text: `${cap(ks[i])} is a kind of ${ks[i + 1]}.`, taught: mine(ks[i], ks[i + 1]) }); return links; }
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
  const bubble = (box, who, text, cls = '') => { const d = el('div', `sb ${who === 'You' ? 'q' : 'a'} ${cls}`); d.append(el('span', 'who', who), el('div', null, text)); box.append(d); return d; };
  function answerBubble(box, q, r) { if (!r.ok) { bubble(box, 'Bigger', `I don't know yet. ${why(q, r)}`, 'unknown'); return; }
    const d = bubble(box, 'Bigger', cap(String(r.answer)).replace(/([^.!?])$/, '$1.')); const c = chain(r.because);
    if (c && c.length > 1) { d.append(el('div', 'meta', 'Understood, not taught. It rests on:')); const ol = el('ol', 'links'); for (const k of c) ol.append(el('li', k.taught ? 'you' : 'knew', `${k.text} ${k.taught ? '(you taught it)' : '(Bigger already knew)'}`)); d.append(ol); }
    else d.append(el('div', 'meta', `because: ${r.because}`)); }
  function tally() { const t = $('s-tally'); if (t) t.textContent = `${play.lines.length} lines taught · asked ${play.asked} times · asked back ${play.back} times`; }

  function setup() { if (!$('steps')) return;
    $('s1-go').onclick = () => { const box = $('s1-out'); box.replaceChildren(); const res = teach($('s1-subject').value);
      const ul = el('ul', 'kept'); for (const r of res.filter((x) => !x.lesson)) ul.append(el('li', r.kept ? 'ok' : 'bad', `${r.kept ? '✓' : '✗'} ${r.line}${r.already ? ' (already known)' : r.kept ? '' : ` (not kept: ${r.why})`}`)); box.append(el('div', 'dim', 'Bigger read each line back:'), ul);
      const chk = check($('s1-lesson').value); const ul2 = el('ul', 'kept'); for (const c of chk) ul2.append(el('li', c.ok ? 'ok' : 'bad', `${c.ok ? '✓' : '✗'} ${c.line}${c.ok ? '' : ` (${c.why})`}`)); box.append(el('div', 'dim', 'Bigger checked the lesson:'), ul2);
      const job = run($('s1-lesson').value, $('s1-ask').value); bubble(box, 'You', $('s1-ask').value);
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
