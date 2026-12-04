// The page: paragraphs (RAG searches them, Bigger reads them into read-only facts), a chat that asks both sides or tells Bigger a fact, and a running score.
(() => {
  const D = window.RagDemo, $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let S = window.SAMPLES.farm; let ix = null, kb = null, chunks = [], score = null;

  let chatLines = [], readMs = 0;
  function apply() {
    chunks = D.chunksOf($('docs').value); ix = D.index(chunks); const t0 = performance.now(); kb = D.teach($('docs').value, chatLines); readMs = performance.now() - t0;
    $('doccount').textContent = `${chunks.length} passages`;
    const kept = kb.report.filter((r) => r.kept).length; $('factcount').textContent = `${kept} of ${kb.report.length} lines learned · reading took ${ms(readMs).time}`;
    const ul = $('reportlist'); ul.replaceChildren();
    for (const r of kb.report) {
      const kind = r.kept ? 'ok' : r.replacedBy ? 'gone' : r.clash ? 'clash' : r.already ? 'had' : 'no';
      const li = el('li', kind); li.append(el('span', 'i', { ok: '✓', gone: '↺', clash: '⚠', had: '·', no: '✗' }[kind]));
      const body = el('div'); const l = el('span', 'l', r.line); body.append(l); if (r.from === 'chat') body.append(el('span', 'src', 'from chat'));
      const why = kind === 'ok' ? `says back: ${r.saysBack.join(' ')}${r.replaced.length ? ` · replaced: ${r.replaced.map((c) => `"${c.was}"`).join(', ')}` : ''}`
        : kind === 'gone' ? `replaced from chat by "${r.replacedBy}"` : kind === 'clash' ? r.clash.map((c) => `already holds "${c.was}"; this says "${c.now}"`).join('; ')
        : kind === 'had' ? 'already knew this' : `could not read it${r.newWords.length ? `; words it doesn't hold: ${r.newWords.join(', ')}` : ''}`;
      body.append(el('div', 'says', why)); li.append(body);
      if (r.from === 'chat') { const x = el('button', 'del', '×'); x.title = 'Delete this fact'; x.setAttribute('aria-label', `Delete "${r.line}"`); x.onclick = () => { chatLines = chatLines.filter((c) => c !== r.line); relearn(`Deleted "${r.line}". Bigger re-read the paragraphs without it.`); }; li.append(x); } else li.append(el('span'));
      ul.append(li); }
  }
  function reset() { apply(); score = { rag: blank(), big: blank(), ret: blank() }; renderScore(); intro(); }
  function relearn(note) { apply(); if (note) { const t = el('div', 'told'); t.append(el('div', 'who', 'Bigger'), el('div', null, note)); $('chat').append(t); t.scrollIntoView({ behavior: 'smooth', block: 'end' }); } }
  /* a line without a question mark is a fact for Bigger: it reads it, and says back what it learned or why it could not */
  function tell(line) {
    line = line.trim().replace(/([^.!])$/, '$1.'); $('chat').append(el('div', 'q', line));
    chatLines = [...chatLines.filter((c) => c !== line), line]; apply();
    const r = kb.report.filter((x) => x.from === 'chat' && x.line === line).at(-1); const t = el('div', 'told'); t.append(el('div', 'who', 'Bigger'));
    if (r?.kept) { t.append(el('div', null, `Got it: ${r.saysBack.join(' ')}`)); if (r.replaced.length) t.append(el('div', 'says', `This replaces ${r.replaced.map((c) => `"${c.was}"`).join(', ')}. You can delete it in the facts list.`)); }
    else { chatLines = chatLines.filter((c) => c !== line); apply(); t.append(el('div', null, r?.already ? 'Nothing changed. I already hold that, or I can\'t change what I hold this way (a name keeps the first kind it was given).' : `I couldn't read that${r?.newWords.length ? `. Words I don't hold yet: ${r.newWords.join(', ')}` : ''}. Try simpler words.`)); }
    $('chat').append(t); t.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }
  const blank = () => ({ ms: 0, asked: 0, right: 0, wrong: 0, missed: 0, tokens: 0, clashes: 0, graded: 0 });
  const isSample = () => !chatLines.length && [S.docs.trim(), S.docsWrongFirst.trim()].includes($('docs').value.trim());
  const wrongFirst = () => $('docs').value.trim() === S.docsWrongFirst.trim();

  function intro() {
    const chat = $('chat'); chat.replaceChildren(); const box = el('div', 'intro'); box.id = 'about';
    box.append(el('h2', null, 'Ask once, see both answers'));
    box.append(el('p', null, 'Plain RAG searches the documents and reads the best sentence. RAG + Bigger runs the same search and reader, with Bigger in front:'));
    const ol = el('ol'); for (const s of ['Bigger reads the paragraphs into facts. When its facts hold the answer, it answers straight away and no LLM tokens are spent.', 'Otherwise it widens the search with the groups it holds (a pig is an animal).', 'It reads each passage on top of its facts and drops the ones that clash (5 pigs when it read 3 first).', 'If the question has a word nothing mentions, it says it doesn\'t know instead of guessing.']) ol.append(el('li', null, s));
    box.append(ol);
    box.append(el('p', null, !isSample() ? 'Your own text is loaded. Ask a question about it below.' : S.blurb && !wrongFirst() ? S.blurb : wrongFirst() ? 'This is the same sample with the old, wrong and look-alike paragraphs moved to the top. Bigger keeps whatever it reads first, so watch it get these wrong:' : 'The sample has old, wrong and look-alike passages on purpose, and it puts the true lines first, which favours Bigger. Try a question, or run them all:'));
    const chips = el('div', 'chips');
    if (isSample()) { const all = el('button', 'btn', `Run all ${S.questions.length} sample questions`); all.onclick = () => { for (const x of S.questions) ask(x.q); }; chips.append(all); const wf = el('button', 'btn ghost', wrongFirst() ? 'Back to the sample' : 'Try it with the wrong ones first'); wf.onclick = () => { $('docs').value = wrongFirst() ? S.docs : S.docsWrongFirst; chatLines = []; reset(); }; chips.append(wf);
      for (const x of S.questions) { const c = el('button', 'chip', x.q); c.onclick = () => ask(x.q); chips.append(c); } }
    box.append(chips);
    const fine = el('div', null); fine.append(el('p', null, 'Read this before trusting the score:'));
    const caveats = el('ul'); caveats.style.textAlign = 'left'; caveats.style.display = 'inline-block';
    for (const s of ['With "No LLM" both sides use a simple sentence picker, which is much weaker than real RAG. It can\'t add 4 + 2 or weigh two passages. For a fair baseline, pick an LLM on the left.',
      'Bigger keeps whatever it reads first. With the true lines first (the sample) it wins; with the wrong lines first it confidently gives the wrong answer. Plain RAG doesn\'t depend on order.',
      'Bigger answers "no" to a yes/no question about something it was never told (Is a cat an animal? → no). That "no" means "not told", not "false".',
      'Bigger starts with about 65 school lessons (for example "rex is a dog") and can answer from those too. The "How it got this" panel shows where each fact came from.',
      'Bigger only reads simple English and a small school vocabulary. Lines it can\'t read are skipped and shown in the facts list.']) caveats.append(el('li', null, s));
    fine.append(caveats); fine.style.fontSize = '12.5px'; box.append(fine);
    const ag = el('div', 'agent'); ag.append(el('p', null, 'Try it with Claude in Chrome (or any browser agent). Every box has a label, and the page offers tools (window.BRAG, and WebMCP where the browser has it). Ask Claude, for example:'));
    const ex = el('ul'); for (const s of ['"Load the pets sample, run all its questions, and tell me which column got the most right."', '"Add a record for a dog named Pip in the park to the JSON, turn it into English, then ask: Where is Pip?"', '"Tell Bigger that Rover is in the park, ask Where is Rover?, then delete that fact again."', '"Turn on the transform so each answer comes back as one line with its sources."']) ex.append(el('li', null, s));
    ex.style.textAlign = 'left'; ex.style.display = 'inline-block'; ag.append(ex); ag.style.fontSize = '12.5px'; box.append(ag);
    chat.append(box);
  }

  /* right / wrong / missed against the sample's answer key; own text has no key */
  function grade(q, answer) {
    const key = isSample() ? S.questions.find((x) => x.q.toLowerCase() === q.trim().toLowerCase()) : null; if (!key) return null;
    const t = ` ${String(answer ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ')} `, has = (w) => t.includes(` ${w} `);
    if (answer == null) return key.unknownOk ? 'right' : 'missed';
    if (key.wrong.some(has)) return 'wrong';
    return key.right.some(has) ? 'right' : 'missed';
  }
  const LABEL = { right: 'Right', wrong: 'Wrong', missed: 'Missed' };

  /* one turn at a time: a local model can only answer one question at once */
  let queue = Promise.resolve();
  const ask = (q) => { queue = queue.then(() => turn(q)).catch((e) => console.error(e)); return queue; };
  async function side(cfg, passages, q) { // the answer step for one side: an LLM call, or the sentence picker when no LLM is chosen
    if (!cfg) return null; if (!passages.length) return { text: null, inTok: 0, outTok: 0, ms: 0, skipped: true };
    const r = await window.LLM.answer(cfg, passages, q); return { ...r, text: window.LLM.saysUnknown(r.text) ? null : r.text, raw: r.text };
  }
  async function turn(q) {
    q = q.trim(); if (!q || !kb) return; const chat = $('chat'); const cfg = llmCfg();
    chat.append(el('div', 'q', q));
    const pair = el('div', 'pair'); const pc = card('Plain RAG', false), bc = card('RAG + Bigger', true), rc = card('BRAG', true, 'Proof'); pair.append(pc.el, bc.el, rc.el); chat.append(pair); pair.scrollIntoView({ behavior: 'smooth', block: 'end' });
    /* plain RAG: search, then the answer step */
    let t = performance.now(); const p = D.plainRag(ix, q); let pLLM = null;
    try { pLLM = await side(cfg, p.found.map((r) => r.chunk.text), q); } catch (e) { pLLM = { error: e.message }; }
    const pMs = performance.now() - t; const pClash = p.found.filter((r) => D.check(kb, r.chunk).clash).length;
    const pAns = pLLM ? (pLLM.error ? null : pLLM.text) : p.answer; const pTok = pLLM ? (pLLM.inTok ?? 0) + (pLLM.outTok ?? 0) : p.tokens;
    pc.set(pLLM?.error ? `LLM error: ${pLLM.error}` : pAns ?? (pLLM ? 'I don\'t know.' : null), pLLM?.error ? null : grade(q, pAns), [ms(pMs), tokLine(pLLM, p.tokens), `${p.found.length} passages`, pClash ? { warn: `${pClash} disagree with Bigger's facts` } : null], () => howRag(p, pLLM), pAns == null);
    /* RAG + Bigger: Bigger first; the LLM only sees what Bigger could not answer, minus the passages that clash */
    t = performance.now(); const b = D.biggerRag(ix, kb, q); let bLLM = null;
    if (b.by === 'rag' && !b.missing.length) { try { bLLM = await side(cfg, b.found.map((r) => r.chunk.text), q); } catch (e) { bLLM = { error: e.message }; } }
    const bMs = performance.now() - t;
    const bAns = b.by === 'bigger' ? b.answer : bLLM ? (bLLM.error ? null : bLLM.text) : b.answer; const bTok = b.by === 'bigger' || b.missing.length ? 0 : bLLM ? (bLLM.inTok ?? 0) + (bLLM.outTok ?? 0) : b.tokens;
    const status = b.by === 'bigger' ? 'answered from facts' : b.missing.length ? 'does not know' : 'found in documents';
    const shown = b.by === 'bigger' ? cap(b.answer) : bLLM?.error ? `LLM error: ${bLLM.error}` : bAns ?? (b.missing.length ? `I don't know. No passage I kept mentions ${b.missing.map((w) => `"${w}"`).join(', ')}.` : 'I don\'t know.');
    bc.set(shown, bLLM?.error ? null : grade(q, bAns), [ms(bMs), status, b.by === 'bigger' || b.missing.length ? '0 LLM tokens' : tokLine(bLLM, b.tokens), b.dropped?.length ? `${b.dropped.length} passages dropped` : null], () => howBig(b, bLLM), bAns == null);
    /* BRAG (Bigger RAG): Bigger is the retriever; it pulls facts (and what follows from them) and composes the answer, or hands those facts to the LLM */
    t = performance.now(); const r = D.biggerRetrieve(kb, q); let rLLM = null;
    if (r.by === 'facts' && !r.missing.length && r.facts.length) { try { rLLM = await side(cfg, r.lines, q); } catch (e) { rLLM = { error: e.message }; } }
    const rMs = performance.now() - t;
    const rAns = r.by === 'bigger' ? r.answer : rLLM ? (rLLM.error ? null : rLLM.text) : r.answer; const rTok = r.by === 'bigger' || r.missing.length ? 0 : rLLM ? (rLLM.inTok ?? 0) + (rLLM.outTok ?? 0) : r.tokens;
    const rShown = r.by === 'bigger' ? cap(r.answer) : rLLM?.error ? `LLM error: ${rLLM.error}` : rAns ?? (r.missing.length ? `I don't know. No fact I hold mentions ${r.missing.map((w) => `"${w}"`).join(', ')}.` : 'I don\'t know.');
    rc.set(rShown, rLLM?.error ? null : grade(q, rAns), [ms(rMs), r.by === 'bigger' ? 'composed from facts' : r.missing.length ? 'does not know' : `${r.facts.length} facts retrieved`, r.by === 'bigger' || r.missing.length ? '0 LLM tokens' : tokLine(rLLM, r.tokens)], () => proof(r, rLLM), rAns == null);
    lastTx = { question: q, answer: rAns ?? null, by: r.by, facts: r.facts.map((f) => ({ fact: f.s, source: f.source.kind === 'paragraph' ? `paragraph ${f.source.para}` : f.source.kind, because: f.source.because ?? f.because ?? null })) }; if ($('txon').checked) transformInto(rc.el, lastTx);
    last = { q, plain: { answer: pAns }, guard: { answer: bAns, by: b.by }, brag: { answer: rAns, by: r.by, because: r.because ?? null, facts: r.facts.map((f) => ({ fact: f.s, source: f.source })), keptOut: r.keptOut.map((x) => ({ line: x.line, clash: x.clash, replacedBy: x.replacedBy ?? null })), missing: r.missing ?? [] } };
    tally(score.rag, pLLM?.error ? null : grade(q, pAns), pTok, pClash, pMs); tally(score.big, bLLM?.error ? null : grade(q, bAns), bTok, 0, bMs); tally(score.ret, rLLM?.error ? null : grade(q, rAns), rTok, 0, rMs); renderScore();
  }
  const tokLine = (r, est) => r && !r.error ? (r.skipped ? '0 LLM tokens' : `${r.inTok ?? '?'} in + ${r.outTok ?? '?'} out tokens`) : `~${est} tokens an LLM would read`;
  const ms = (v) => ({ time: v < 1 ? `${v.toFixed(2)} ms` : v < 1000 ? `${v.toFixed(1)} ms` : `${(v / 1000).toFixed(2)} s` });
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  function tally(s, g, tokens, clashes, took) { s.ms += took; s.asked++; s.tokens += tokens; s.clashes += clashes; if (g) { s.graded++; s[g]++; } }

  function card(name, big, label = 'How it got this') {
    const c = el('div', `card${big ? ' bg' : ''}`); const who = el('div', 'who'); who.append(el('span', 'name', name)); c.append(who);
    const ans = el('div', 'ans none', 'Thinking…'); const m = el('div', 'meta'); c.append(ans, m);
    const d = el('details', `how${label === 'Proof' ? ' proof' : ''}`); d.append(el('summary', null, label)); c.append(d); let how = () => [];
    d.addEventListener('toggle', () => { if (d.open && d.children.length === 1) how().forEach((n) => d.append(n)); });
    return { el: c, set(answer, g, meta, h, none = false) { how = h; if (label === 'Proof') d.open = true; if (g) who.append(el('span', `badge ${g}`, LABEL[g]));
      ans.className = `ans${answer == null || none ? ' none' : ''}`; ans.textContent = answer ?? 'No sentence found.';
      for (const x of meta) if (x) m.append(typeof x === 'string' ? el('span', null, x) : x.time ? el('span', 'time', `⏱ ${x.time}`) : el('span', 'warn', x.warn)); } };
  }
  const pass = (r, drop, extra) => { const p = el('div', `pass${drop ? ' drop' : ''}`); p.append(el('div', 'tag', `passage ${r.chunk.id} · score ${r.score.toFixed(2)}${extra ? ' · ' + extra : ''}`)); p.append(el('div', 't', r.chunk.text)); return p; };
  function howRag(p, llm) {
    const out = []; if (llm && !llm.error && !llm.skipped) out.push(el('div', null, `The LLM read these passages and wrote: "${llm.raw}" (${ms(llm.ms).time})`));
    out.push(el('div', null, p.found.length ? `Top ${p.found.length} passages (BM25). The reader picked the best sentence from passage ${p.from}.` : 'No passage shares a word with the question.'));
    for (const r of p.found) { const c = D.check(kb, r.chunk); out.push(pass(r, c.clash, c.clash ? `clashes: ${c.why.map((w) => `"${w.was}" vs "${w.now}"`).join('; ')}` : '')); }
    return out;
  }
  function howBig(b, llm) {
    const out = []; if (llm && !llm.error && !llm.skipped) out.push(el('div', null, `The LLM read only the kept passages and wrote: "${llm.raw}" (${ms(llm.ms).time})`));
    if (b.by === 'bigger') { out.push(el('div', null, 'Bigger answered from its facts. No search, no LLM.'));
      const ch = el('div'); ch.append(el('span', null, 'Because: ')); ch.append(el('code', null, b.because)); out.push(ch);
      for (const s of b.sources) out.push(el('div', 'tag', `${s.from === 'paragraphs' ? 'from your text' : s.from === 'chat' ? 'from the chat' : `from ${s.from}`}: ${s.line}`)); return out; }
    out.push(el('div', null, `Bigger could not answer from its facts (${b.asked.because || b.asked.said}).`));
    if (b.asked.failedWords?.length) out.push(el('div', null, `Words it could not place: ${b.asked.failedWords.join(', ')}`));
    if (b.extra.length) out.push(el('div', null, `Widened the search with: ${b.extra.map((e) => `${e.term} (${e.why})`).join(', ')}`));
    if (b.missing.length) out.push(el('div', null, `Nothing it found mentions ${b.missing.join(', ')}, so it does not answer.`));
    for (const r of b.found) out.push(pass(r, false, 'kept'));
    for (const r of b.dropped) out.push(pass(r, true, `dropped: ${r.clash.why.map((w) => `told "${w.was}", passage says "${w.now}"`).join('; ')}`));
    return out;
  }

  /* the proof: every step a visitor can check by eye, top to bottom */
  function proof(r, llm) {
    const out = [];
    /* the turn as a sequence: who asked whom, and what came back */
    const seq = el('div', 'seq'); const msg = (a, b, text, cls = '') => { const row = el('div', `sq ${cls}`); row.append(el('span', 'sa', a), el('span', 'arrow', '→'), el('span', 'sa', b), el('span', 'sm', text)); seq.append(row); };
    msg('User', 'Bigger', `"${r.asked.question}"`);
    msg('Bigger', 'Facts', `look up ${D.terms(r.asked.question).length} words${r.extra.length ? ` + ${r.extra.length} group words` : ''}`);
    msg('Facts', 'Bigger', `${r.facts.length} facts${r.keptOut.length ? `, ${r.keptOut.length} kept out` : ''}`, 'back');
    if (r.by === 'bigger') msg('Bigger', 'Answer', `composes "${r.answer}" (no LLM)`, 'end');
    else if (r.missing.length) msg('Bigger', 'Answer', `"I don't know" (no fact mentions ${r.missing.join(', ')})`, 'end');
    else if (llm && !llm.error) { msg('Bigger', 'LLM', `${r.facts.length} facts + question`); msg('LLM', 'Answer', `"${llm.raw}"`, 'end'); }
    else msg('Bigger', 'Answer', `best matching fact (no LLM chosen)`, 'end');
    out.push(seq);
    const step = (n, title, body) => { const s = el('div', 'step'); const h = el('div', 'sh'); h.append(el('span', 'sn', String(n)), el('span', null, title)); s.append(h); for (const b of body) s.append(b); out.push(s); };
    const words = D.terms(r.asked.question).join(', ');
    step(1, 'Question words', [el('div', 'pl', words || '(none)'), ...(r.extra.length ? [el('div', 'pl', `+ Bigger's groups: ${r.extra.map((e) => `${e.term} (${e.why})`).join(', ')}`)] : [])]);
    step(2, `Facts retrieved (${r.facts.length})`, r.facts.length ? r.facts.map((f) => { const row = el('div', 'fact'); row.append(el('span', 'ft', f.s));
      const src = f.source; row.append(el('span', `chip ${src.kind.replace(' ', '-')}`, src.kind === 'paragraph' ? `¶${src.para}` : src.kind === 'chat' ? 'chat' : src.kind === 'worked out' ? 'worked out' : src.kind === 'school' ? 'school lesson' : 'read'));
      if (src.line) row.append(el('div', 'fs', `said in: "${src.line}"`)); if (src.because) row.append(el('div', 'fs', `because ${src.because}`)); return row; }) : [el('div', 'pl', 'Bigger holds no fact with these words.')]);
    if (r.keptOut.length) step(3, 'Kept out (not learned)', r.keptOut.map((x) => { const row = el('div', 'fact out'); row.append(el('span', 'ft', x.line), el('span', 'chip clash', x.from === 'chat' ? 'chat' : `¶${x.para}`));
      row.append(el('div', 'fs', x.replacedBy ? `replaced from chat by "${x.replacedBy}"` : x.clash.map((c) => `Bigger already read "${c.was}"`).join('; '))); return row; }));
    const n = r.keptOut.length ? 4 : 3;
    if (r.by === 'bigger') step(n, 'Answer, composed by Bigger', [el('div', 'pl', `${cap(r.answer)}`), (() => { const c = el('div', 'fs'); c.append('because: '); c.append(el('code', null, r.because)); return c; })(), el('div', 'fs', 'No LLM was called. Check it against the facts above.')]);
    else if (r.missing.length) step(n, 'No answer', [el('div', 'pl', `No fact mentions ${r.missing.join(', ')}, so Bigger does not guess.`)]);
    else step(n, llm && !llm.error ? 'Answer, written by the LLM from these facts only' : 'Answer, the best matching fact', [el('div', 'pl', llm && !llm.error ? `"${llm.raw}" (${ms(llm.ms).time})` : r.answer ?? '(none)'), el('div', 'fs', 'Bigger could not compose this one itself; the facts above are everything the answer step saw.')]);
    return out;
  }
  function renderScore() {
    const box = $('score'); box.replaceChildren();
    for (const [k, name] of [['rag', 'Plain RAG'], ['big', 'RAG + Bigger'], ['ret', 'BRAG']]) { const s = score[k]; const side = el('div', 'side'); const h = el('h3', null, name); if (k !== 'rag') h.style.color = 'var(--bigger)'; side.append(h);
      if (!s.asked) { side.append(el('div', 'empty', 'Ask a question to start the score.')); box.append(side); continue; }
      const nums = el('div', 'nums'); const n = (cls, v, l) => { const d = el('div', cls); d.append(el('b', null, String(v))); d.append(document.createTextNode(l)); nums.append(d); };
      if (s.graded) { n('g', s.right, 'right'); n('w', s.wrong, 'wrong'); n('m', s.missed, 'missed'); } else n('', s.asked, 'asked');
      n('', s.tokens, llmCfg() ? 'LLM tokens' : 'LLM tokens (est.)'); n('', ms(s.ms / s.asked).time, 'avg per turn'); if (k === 'rag') n('m', s.clashes, 'passages Bigger disagrees with'); side.append(nums); box.append(side); }
  }

  /* ---------- the answer step settings ---------- */
  const store = (() => { try { return JSON.parse(localStorage.getItem('bigger-rag-llm') ?? 'null'); } catch { return null; } })();
  function llmCfg() { const k = $('llmkind').value; if (k === 'none') return null;
    if (k === 'webllm') return { kind: k, model: $('wlmodel').value, onProgress };
    return { kind: k, base: $('apibase').value.trim(), model: $('apimodel').value.trim(), key: $('apikey').value.trim() }; }
  function onProgress(f, text) { $('wlbar').style.width = `${Math.round(f * 100)}%`; $('wltext').textContent = text; }
  function showLLM() { const k = $('llmkind').value; $('wlbox').hidden = k !== 'webllm'; $('apibox').hidden = !(k === 'openai' || k === 'anthropic');
    if (k === 'openai' && (!$('apimodel').value || $('apimodel').value.startsWith('claude'))) { $('apibase').value ||= 'https://api.openai.com/v1'; $('apimodel').value = 'gpt-4o-mini'; }
    if (k === 'anthropic' && (!$('apimodel').value || !$('apimodel').value.startsWith('claude'))) $('apimodel').value = 'claude-haiku-4-5';
    $('apibaserow').hidden = k !== 'openai'; save(); }
  function save() { const v = { kind: $('llmkind').value, wl: $('wlmodel').value, base: $('apibase').value, model: $('apimodel').value, remember: $('remember').checked, key: $('remember').checked ? $('apikey').value : '' };
    try { localStorage.setItem('bigger-rag-llm', JSON.stringify(v)); } catch {} }
  for (const id of ['llmkind', 'wlmodel', 'apibase', 'apimodel', 'apikey', 'remember']) $(id).addEventListener('change', id === 'llmkind' ? showLLM : save);
  $('wlload').onclick = async () => { $('wlload').disabled = true; try { await window.LLM.loadWebLLM($('wlmodel').value, onProgress); $('wltext').textContent = 'Model ready. Ask away.'; } catch (e) { $('wltext').textContent = e.message; } $('wlload').disabled = false; };
  if (store) { $('llmkind').value = store.kind ?? 'none'; $('wlmodel').value = store.wl ?? $('wlmodel').value; $('apibase').value = store.base ?? ''; $('apimodel').value = store.model ?? ''; $('remember').checked = !!store.remember; $('apikey').value = store.key ?? ''; }
  showLLM();

  /* ---------- JSON data, To English, Transform (sandboxed user JS) ---------- */
  let last = null, lastTx = null;
  async function transformInto(cardEl, payload) {
    const box = el('div'); box.append(el('div', 'txhead', 'Transformed'));
    const out = el('div', 'txout', 'running…'); box.append(out); cardEl.append(box);
    const r = await window.Sandbox.run($('txcode').value, payload);
    out.className = `txout${r.ok ? '' : ' err'}`; out.textContent = r.ok ? (typeof r.r === 'string' ? r.r : JSON.stringify(r.r, null, 2)) : `Error: ${r.e}`;
    return r;
  }
  function renderData() {
    if (!$('datajson').value.trim()) { $('datatable').replaceChildren(el('p', 'help', 'No table yet. Upload an Excel or CSV file, paste JSON in the JSON view, or pick the pets sample.')); return; }
    let rows; try { rows = JSON.parse($('datajson').value); } catch (e) { $('datatable').textContent = `JSON error: ${e.message}`; return; }
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))]; const t = el('table'); const h = el('tr'); for (const c of cols) h.append(el('th', null, c)); t.append(h);
    for (const r of rows) { const tr = el('tr'); for (const c of cols) tr.append(el('td', null, r[c] == null ? '' : String(r[c]))); t.append(tr); }
    $('datatable').replaceChildren(t);
  }
  const tab = (json) => { $('tabjson').classList.toggle('on', json); $('tabtable').classList.toggle('on', !json); $('datajson').hidden = !json; $('datatable').hidden = json; if (!json) renderData(); };
  $('tabtable').onclick = () => tab(false); $('tabjson').onclick = () => tab(true); $('datajson').addEventListener('change', renderData);
  async function toEnglish() {
    let rows; try { rows = JSON.parse($('datajson').value); } catch (e) { $('tomsg').textContent = `JSON error: ${e.message}`; return { ok: false, e: e.message }; }
    $('tomsg').textContent = 'running…'; const r = await window.Sandbox.run($('tocode').value, rows);
    if (!r.ok || typeof r.r !== 'string') { $('tomsg').textContent = `Error: ${r.ok ? 'the function must return text' : r.e}`; return r; }
    $('tomsg').textContent = `${rows.length} records → ${r.r.split(/\n\s*\n/).length} paragraphs in ${ms(r.ms).time}`; $('docs').value = r.r; chatLines = []; reset(); return r;
  }
  $('torun').onclick = toEnglish;
  const records = () => { try { const r = JSON.parse($('datajson').value); return Array.isArray(r) && r.length ? r : null; } catch { return null; } };
  async function uploadTable(name, bytes) {
    $('upmsg').textContent = `reading ${name}…`;
    try { const r = await window.Table.read(name, bytes); if (!r.records.length) throw new Error('no rows found');
      $('datajson').value = JSON.stringify(r.records, null, 2); renderData(); if (!$('tocode').value.trim()) $('tocode').value = window.Table.starter(r.records);
      $('upmsg').textContent = `${name}${r.sheet ? ` (sheet "${r.sheet}")` : ''}: ${r.records.length} row${r.records.length === 1 ? '' : 's'}${r.cut ? `, ${r.cut} more left out (limit ${window.Table.MAX_ROWS})` : ''}. Now write the To English code.`;
      return { ok: true, rows: r.records.length, cut: r.cut, sheet: r.sheet, columns: [...new Set(r.records.flatMap((x) => Object.keys(x)))] };
    } catch (e) { $('upmsg').textContent = `Couldn't read ${name}: ${e.message}`; return { ok: false, error: e.message }; }
  }
  $('upload').onchange = async () => { const f = $('upload').files[0]; if (f) await uploadTable(f.name, await f.arrayBuffer()); $('upload').value = ''; };
  async function writeCode(how) {
    const rows = records(); if (!rows) { $('tomsg').textContent = 'Load a table first.'; return { ok: false, error: 'no table' }; }
    if (how === 'starter') { $('tocode').value = window.Table.starter(rows); $('tomsg').textContent = 'Starter code written by code. Edit it, then Run.'; return { ok: true, code: $('tocode').value, by: 'starter' }; }
    const cfg = llmCfg(); if (!cfg) { $('tomsg').textContent = 'Pick an LLM under "Answer with" first, or use Starter code.'; return { ok: false, error: 'no LLM chosen' }; }
    $('towrite').disabled = true; $('tomsg').textContent = 'the LLM is writing the code…';
    try { const r = await window.LLM.writeToEnglish(cfg, rows); $('tocode').value = r.code;
      $('tomsg').textContent = `Written by ${cfg.model} in ${ms(r.ms).time}${r.outTok != null ? `, ${r.inTok} + ${r.outTok} tokens` : ''}. Read it, then Run.`; return { ok: true, code: r.code, by: cfg.model };
    } catch (e) { $('tomsg').textContent = `Error: ${e.message}`; return { ok: false, error: e.message }; } finally { $('towrite').disabled = false; }
  }
  $('towrite').onclick = () => writeCode('llm'); $('tostart').onclick = () => writeCode('starter');
  function pickSample(id) { S = window.SAMPLES[id] ?? window.SAMPLES.farm; $('samplepick').value = id;
    $('datajson').value = S.data ? JSON.stringify(S.data, null, 2) : ''; $('tocode').value = S.data ? S.toEnglish : ''; $('tomsg').textContent = ''; $('upmsg').textContent = 'Read in your browser. Nothing is uploaded.';
    renderData(); $('docs').value = S.docs; chatLines = []; reset(); }
  for (const [id, smp] of Object.entries(window.SAMPLES)) { const o = el('option', null, smp.title); o.value = id; $('samplepick').append(o); }
  $('samplepick').onchange = () => pickSample($('samplepick').value);
  $('txcode').value = window.Sandbox.TRANSFORM;

  $('ask').addEventListener('submit', (e) => { e.preventDefault(); const q = $('q').value.trim(); $('q').value = ''; if (!q) return; if (/\?\s*$/.test(q)) ask(q); else queue = queue.then(() => tell(q)); });
  $('use').onclick = reset;
  $('sample').onclick = () => pickSample($('samplepick').value);
  $('toggle').onclick = () => { const a = $('app'); if (matchMedia('(max-width: 860px)').matches) a.classList.toggle('open'); else a.classList.toggle('closed'); };
  pickSample('farm');

  /* hooks for tools.js (browser agents such as Claude in Chrome): every section's action, with plain JSON results */
  const facts = () => kb.report.map((r) => ({ line: r.line, from: r.from, paragraph: r.para ?? null, learned: !!r.kept, clash: r.clash ?? null, saysBack: r.saysBack ?? [], newWords: r.newWords ?? [], replacedBy: r.replacedBy ?? null }));
  window.BRAGApp = {
    samples: () => Object.entries(window.SAMPLES).map(([id, x]) => ({ id, title: x.title, hasData: !!x.data, questions: x.questions.map((y) => y.q) })),
    pickSample: (id) => { pickSample(id); return { sample: $('samplepick').value, paragraphs: $('docs').value }; },
    getParagraphs: () => $('docs').value,
    setParagraphs: (text) => { $('docs').value = text; chatLines = []; reset(); return { passages: chunks.length, facts: facts().filter((f) => f.learned).length }; },
    reread: () => { reset(); return { passages: chunks.length, facts: facts().filter((f) => f.learned).length }; },
    facts,
    ask: async (q) => { const before = last; await ask(q); return last === before ? null : last; },
    tell: async (line) => { await (queue = queue.then(() => tell(line))); const t = line.trim().replace(/([^.!])$/, '$1.'); const r = facts().filter((f) => f.from === 'chat' && f.line === t).at(-1); const said = [...([...$('chat').querySelectorAll('.told')].at(-1)?.children ?? [])].slice(1).map((x) => x.textContent).join(' '); return { ...(r ?? { line: t, learned: false }), bigger: said }; },
    chatFacts: () => [...chatLines],
    deleteChatFact: (line) => { const n = chatLines.length; chatLines = chatLines.filter((c) => c !== line && c !== line.trim().replace(/([^.!])$/, '$1.')); if (chatLines.length === n) return { deleted: false }; relearn(`Deleted "${line}". Bigger re-read the paragraphs without it.`); return { deleted: true }; },
    getData: () => { try { return JSON.parse($('datajson').value); } catch { return null; } },
    uploadTable: (name, bytes) => uploadTable(name, bytes),
    writeToEnglishCode: (how) => writeCode(how),
    setData: (rows) => { $('datajson').value = JSON.stringify(rows, null, 2); renderData(); return { records: rows.length }; },
    showData: (as) => { tab(as === 'json'); return { showing: as === 'json' ? 'json' : 'table' }; },
    getToEnglishCode: () => $('tocode').value,
    setToEnglishCode: (code) => { $('tocode').value = code; return { ok: true }; },
    runToEnglish: async () => { const r = await toEnglish(); return r.ok ? { ok: true, paragraphs: $('docs').value, message: $('tomsg').textContent } : { ok: false, error: r.e ?? $('tomsg').textContent }; },
    getTransformCode: () => $('txcode').value,
    setTransformCode: (code) => { $('txcode').value = code; return { ok: true }; },
    setTransformOn: (on) => { $('txon').checked = !!on; return { on: $('txon').checked }; },
    runTransform: async (payload) => (payload ?? lastTx) ? window.Sandbox.run($('txcode').value, payload ?? lastTx) : { ok: false, e: 'Ask a question first.' },
    getLast: () => last,
    getScore: () => score,
    setAnswerWith: (o) => { if (o.kind) $('llmkind').value = o.kind; if (o.webllmModel) $('wlmodel').value = o.webllmModel; if (o.base != null) $('apibase').value = o.base; if (o.key != null) $('apikey').value = o.key; showLLM(); if (o.model) { $('apimodel').value = o.model; save(); } return { kind: $('llmkind').value, model: $('llmkind').value === 'webllm' ? $('wlmodel').value : $('apimodel').value }; },
    loadWebLLM: async () => { await window.LLM.loadWebLLM($('wlmodel').value, onProgress); $('wltext').textContent = 'Model ready. Ask away.'; return { ready: true, model: $('wlmodel').value }; },
  };
  window.dispatchEvent(new Event('brag-ready'));
})();
