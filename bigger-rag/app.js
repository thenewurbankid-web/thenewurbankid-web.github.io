// The page: two text boxes (facts Bigger trusts, documents to search), a chat that asks both sides, and a running score.
(() => {
  const D = window.RagDemo, S = window.SAMPLE, $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let ix = null, kb = null, chunks = [], score = null;

  function apply() {
    chunks = D.chunksOf($('docs').value); ix = D.index(chunks); kb = D.teach($('facts').value);
    $('doccount').textContent = `${chunks.length} passages`;
    const kept = kb.report.filter((r) => r.kept).length; $('factcount').textContent = `${kept} of ${kb.report.length} read`;
    $('reportsum').textContent = `What Bigger read: ${kept} of ${kb.report.length} lines`;
    const ul = $('reportlist'); ul.replaceChildren();
    for (const r of kb.report) { const li = el('li'); const head = el('div', null, `${r.kept ? '✓' : '✗'} ${r.line}`); head.style.color = r.kept ? 'var(--text)' : 'var(--warn)'; li.append(head);
      li.append(el('div', 'says', r.kept ? `says back: ${r.saysBack.join(' ')}` : `could not read it${r.newWords.length ? `; words it doesn't hold yet: ${r.newWords.join(', ')}` : ''}. Say it with simpler words.`)); ul.append(li); }
    score = { rag: blank(), big: blank() }; renderScore(); intro();
  }
  const blank = () => ({ ms: 0, asked: 0, right: 0, wrong: 0, missed: 0, tokens: 0, clashes: 0, graded: 0 });
  const isSample = () => $('facts').value.trim() === S.facts.trim() && $('docs').value.trim() === S.docs.trim();

  function intro() {
    const chat = $('chat'); chat.replaceChildren(); const box = el('div', 'intro'); box.id = 'about';
    box.append(el('h2', null, 'Ask once, see both answers'));
    box.append(el('p', null, 'Plain RAG searches the documents and reads the best sentence. RAG + Bigger runs the same search and reader, with Bigger in front:'));
    const ol = el('ol'); for (const s of ['Bigger answers straight away when the facts it was told hold the answer, so no LLM tokens are spent.', 'Otherwise it widens the search with the groups it holds (a pig is an animal).', 'It reads each passage on top of its facts and drops the ones that clash (5 pigs when it was told 3).', 'If the question has a word nothing mentions, it says it doesn\'t know instead of guessing.']) ol.append(el('li', null, s));
    box.append(ol);
    box.append(el('p', null, isSample() ? 'The sample has old, wrong and look-alike passages on purpose. Try a question, or run them all:' : 'Your own text is loaded. Ask a question about it below.'));
    const chips = el('div', 'chips');
    if (isSample()) { const all = el('button', 'btn', `Run all ${S.questions.length} sample questions`); all.onclick = () => { for (const x of S.questions) ask(x.q); }; chips.append(all); for (const x of S.questions) { const c = el('button', 'chip', x.q); c.onclick = () => ask(x.q); chips.append(c); } }
    box.append(chips);
    const fine = el('p', null, 'Bigger only knows what it is told, in plain English, and a small school vocabulary. That is the point: it never makes an answer up, and it tells you which words it could not read.'); fine.style.fontSize = '12.5px'; box.append(fine);
    chat.append(box);
  }

  /* right / wrong / missed against the sample's answer key; own text has no key */
  function grade(q, answer) {
    const key = isSample() ? S.questions.find((x) => x.q.toLowerCase() === q.trim().toLowerCase()) : null; if (!key) return null;
    const t = ` ${String(answer ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ')} `, has = (w) => t.includes(` ${w} `);
    if (answer == null) return key.right.length ? 'missed' : 'right';
    if (key.wrong.some(has)) return 'wrong';
    if (!key.right.length) return 'wrong';
    return key.right.some(has) ? 'right' : 'missed';
  }
  const LABEL = { right: 'Right', wrong: 'Wrong', missed: 'Missed' };

  function ask(q) {
    q = q.trim(); if (!q || !kb) return; const chat = $('chat');
    chat.append(el('div', 'q', q));
    let t = performance.now(); const p = D.plainRag(ix, q); const pMs = performance.now() - t; t = performance.now(); const b = D.biggerRag(ix, kb, q); const bMs = performance.now() - t;
    const pClash = p.found.filter((r) => D.check(kb, r.chunk).clash).length;
    const pair = el('div', 'pair');
    pair.append(card('Plain RAG', false, p.answer, grade(q, p.answer), [ms(pMs), `${p.tokens} tokens to an LLM`, `${p.found.length} passages`, pClash ? { warn: `${pClash} clash with the facts` } : null], () => howRag(p)));
    const status = b.by === 'bigger' ? 'answered from facts' : b.answer ? 'found in documents' : 'does not know';
    pair.append(card('RAG + Bigger', true, b.by === 'bigger' ? cap(b.answer) : b.answer ?? (b.missing?.length ? `I don't know. No passage I kept mentions ${b.missing.map((w) => `"${w}"`).join(', ')}.` : 'I don\'t know.'), grade(q, b.answer), [ms(bMs), status, `${b.tokens} tokens to an LLM`, b.dropped?.length ? `${b.dropped.length} passages dropped` : null], () => howBig(b), b.answer == null));
    chat.append(pair); pair.scrollIntoView({ behavior: 'smooth', block: 'end' });
    tally(score.rag, grade(q, p.answer), p.tokens, pClash, pMs); tally(score.big, grade(q, b.answer), b.tokens, 0, bMs); renderScore();
  }
  const ms = (v) => ({ time: v < 1 ? `${v.toFixed(2)} ms` : v < 1000 ? `${v.toFixed(1)} ms` : `${(v / 1000).toFixed(2)} s` });
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  function tally(s, g, tokens, clashes, took) { s.ms += took; s.asked++; s.tokens += tokens; s.clashes += clashes; if (g) { s.graded++; s[g]++; } }

  function card(name, big, answer, g, meta, how, none = false) {
    const c = el('div', `card${big ? ' bg' : ''}`); const who = el('div', 'who'); who.append(el('span', 'name', name));
    if (g) who.append(el('span', `badge ${g}`, LABEL[g]));
    c.append(who); c.append(el('div', `ans${answer == null || none ? ' none' : ''}`, answer ?? 'No sentence found.'));
    const m = el('div', 'meta'); for (const x of meta) if (x) m.append(typeof x === 'string' ? el('span', null, x) : x.time ? el('span', 'time', `⏱ ${x.time}`) : el('span', 'warn', x.warn)); c.append(m);
    const d = el('details', 'how'); d.append(el('summary', null, 'How it got this')); d.addEventListener('toggle', () => { if (d.open && d.children.length === 1) how().forEach((n) => d.append(n)); }, { once: false }); c.append(d);
    return c;
  }
  const pass = (r, drop, extra) => { const p = el('div', `pass${drop ? ' drop' : ''}`); p.append(el('div', 'tag', `passage ${r.chunk.id} · score ${r.score.toFixed(2)}${extra ? ' · ' + extra : ''}`)); p.append(el('div', 't', r.chunk.text)); return p; };
  function howRag(p) {
    const out = [];
    out.push(el('div', null, p.found.length ? `Top ${p.found.length} passages (BM25). The reader picked the best sentence from passage ${p.from}.` : 'No passage shares a word with the question.'));
    for (const r of p.found) { const c = D.check(kb, r.chunk); out.push(pass(r, c.clash, c.clash ? `clashes: ${c.why.map((w) => `"${w.was}" vs "${w.now}"`).join('; ')}` : '')); }
    return out;
  }
  function howBig(b) {
    const out = [];
    if (b.by === 'bigger') { out.push(el('div', null, 'Bigger answered from the facts it was told. No search, no LLM.'));
      const ch = el('div'); ch.append(el('span', null, 'Because: ')); ch.append(el('code', null, b.because)); out.push(ch);
      for (const s of [...new Set(b.sources)]) out.push(el('div', 'tag', `fact: ${s}`)); return out; }
    out.push(el('div', null, `Bigger could not answer from its facts (${b.asked.because || b.asked.said}).`));
    if (b.asked.failedWords?.length) out.push(el('div', null, `Words it could not place: ${b.asked.failedWords.join(', ')}`));
    if (b.extra.length) out.push(el('div', null, `Widened the search with: ${b.extra.map((e) => `${e.term} (${e.why})`).join(', ')}`));
    if (b.missing.length) out.push(el('div', null, `Nothing it found mentions ${b.missing.join(', ')}, so it does not answer.`));
    for (const r of b.found) out.push(pass(r, false, 'kept'));
    for (const r of b.dropped) out.push(pass(r, true, `dropped: ${r.clash.why.map((w) => `told "${w.was}", passage says "${w.now}"`).join('; ')}`));
    return out;
  }

  function renderScore() {
    const box = $('score'); box.replaceChildren();
    for (const [k, name] of [['rag', 'Plain RAG'], ['big', 'RAG + Bigger']]) { const s = score[k]; const side = el('div', 'side'); const h = el('h3', null, name); if (k === 'big') h.style.color = 'var(--bigger)'; side.append(h);
      if (!s.asked) { side.append(el('div', 'empty', 'Ask a question to start the score.')); box.append(side); continue; }
      const nums = el('div', 'nums'); const n = (cls, v, l) => { const d = el('div', cls); d.append(el('b', null, String(v))); d.append(document.createTextNode(l)); nums.append(d); };
      if (s.graded) { n('g', s.right, 'right'); n('w', s.wrong, 'wrong'); n('m', s.missed, 'missed'); } else n('', s.asked, 'asked');
      n('', s.tokens, 'LLM tokens'); n('', ms(s.ms / s.asked).time, 'avg per turn'); if (k === 'rag') n('m', s.clashes, 'clashing passages read'); side.append(nums); box.append(side); }
  }

  $('ask').addEventListener('submit', (e) => { e.preventDefault(); const q = $('q').value; $('q').value = ''; ask(q); });
  $('use').onclick = apply;
  $('sample').onclick = () => { $('facts').value = S.facts; $('docs').value = S.docs; apply(); };
  $('copyfacts').onclick = () => { $('facts').value = ($('facts').value.trim() + '\n' + $('docs').value.trim()).trim(); apply(); };
  $('toggle').onclick = () => { const a = $('app'); if (matchMedia('(max-width: 860px)').matches) a.classList.toggle('open'); else a.classList.toggle('closed'); };
  $('aboutlink').onclick = (e) => { e.preventDefault(); $('about')?.scrollIntoView({ behavior: 'smooth' }); };
  $('facts').value = S.facts; $('docs').value = S.docs; apply();
})();
