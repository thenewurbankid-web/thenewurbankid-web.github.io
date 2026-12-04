// The page: paragraphs (RAG searches them, Bigger reads them into read-only facts), a chat that asks both sides or tells Bigger a fact, and a running score.
(() => {
  const D = window.RagDemo, S = window.SAMPLE, $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let ix = null, kb = null, chunks = [], score = null;

  let chatLines = [];
  function apply() {
    chunks = D.chunksOf($('docs').value); ix = D.index(chunks); kb = D.teach($('docs').value, chatLines);
    $('doccount').textContent = `${chunks.length} passages`;
    const kept = kb.report.filter((r) => r.kept).length; $('factcount').textContent = `${kept} of ${kb.report.length} lines learned`;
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
  function reset() { apply(); score = { rag: blank(), big: blank() }; renderScore(); intro(); }
  function relearn(note) { apply(); if (note) { const t = el('div', 'told'); t.append(el('div', 'who', 'Bigger'), el('div', null, note)); $('chat').append(t); t.scrollIntoView({ behavior: 'smooth', block: 'end' }); } }
  /* a line without a question mark is a fact for Bigger: it reads it, and says back what it learned or why it could not */
  function tell(line) {
    line = line.trim().replace(/([^.!])$/, '$1.'); $('chat').append(el('div', 'q', line));
    chatLines = [...chatLines.filter((c) => c !== line), line]; apply();
    const r = kb.report.filter((x) => x.from === 'chat' && x.line === line).at(-1); const t = el('div', 'told'); t.append(el('div', 'who', 'Bigger'));
    if (r?.kept) { t.append(el('div', null, `Got it: ${r.saysBack.join(' ')}`)); if (r.replaced.length) t.append(el('div', 'says', `This replaces ${r.replaced.map((c) => `"${c.was}"`).join(', ')}. You can delete it in the facts list.`)); }
    else { chatLines = chatLines.filter((c) => c !== line); apply(); t.append(el('div', null, r?.already ? 'I already knew that.' : `I couldn't read that${r?.newWords.length ? `. Words I don't hold yet: ${r.newWords.join(', ')}` : ''}. Try simpler words.`)); }
    $('chat').append(t); t.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }
  const blank = () => ({ ms: 0, asked: 0, right: 0, wrong: 0, missed: 0, tokens: 0, clashes: 0, graded: 0 });
  const isSample = () => !chatLines.length && $('docs').value.trim() === S.docs.trim();

  function intro() {
    const chat = $('chat'); chat.replaceChildren(); const box = el('div', 'intro'); box.id = 'about';
    box.append(el('h2', null, 'Ask once, see both answers'));
    box.append(el('p', null, 'Plain RAG searches the documents and reads the best sentence. RAG + Bigger runs the same search and reader, with Bigger in front:'));
    const ol = el('ol'); for (const s of ['Bigger reads the paragraphs into facts. When its facts hold the answer, it answers straight away and no LLM tokens are spent.', 'Otherwise it widens the search with the groups it holds (a pig is an animal).', 'It reads each passage on top of its facts and drops the ones that clash (5 pigs when it read 3 first).', 'If the question has a word nothing mentions, it says it doesn\'t know instead of guessing.']) ol.append(el('li', null, s));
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
    const pair = el('div', 'pair'); const pc = card('Plain RAG', false), bc = card('RAG + Bigger', true); pair.append(pc.el, bc.el); chat.append(pair); pair.scrollIntoView({ behavior: 'smooth', block: 'end' });
    /* plain RAG: search, then the answer step */
    let t = performance.now(); const p = D.plainRag(ix, q); let pLLM = null;
    try { pLLM = await side(cfg, p.found.map((r) => r.chunk.text), q); } catch (e) { pLLM = { error: e.message }; }
    const pMs = performance.now() - t; const pClash = p.found.filter((r) => D.check(kb, r.chunk).clash).length;
    const pAns = pLLM ? (pLLM.error ? null : pLLM.text) : p.answer; const pTok = pLLM ? (pLLM.inTok ?? 0) + (pLLM.outTok ?? 0) : p.tokens;
    pc.set(pLLM?.error ? `LLM error: ${pLLM.error}` : pAns ?? (pLLM ? 'I don\'t know.' : null), pLLM?.error ? null : grade(q, pAns), [ms(pMs), tokLine(pLLM, p.tokens), `${p.found.length} passages`, pClash ? { warn: `${pClash} clash with the facts` } : null], () => howRag(p, pLLM), pAns == null);
    /* RAG + Bigger: Bigger first; the LLM only sees what Bigger could not answer, minus the passages that clash */
    t = performance.now(); const b = D.biggerRag(ix, kb, q); let bLLM = null;
    if (b.by === 'rag' && !b.missing.length) { try { bLLM = await side(cfg, b.found.map((r) => r.chunk.text), q); } catch (e) { bLLM = { error: e.message }; } }
    const bMs = performance.now() - t;
    const bAns = b.by === 'bigger' ? b.answer : bLLM ? (bLLM.error ? null : bLLM.text) : b.answer; const bTok = b.by === 'bigger' || b.missing.length ? 0 : bLLM ? (bLLM.inTok ?? 0) + (bLLM.outTok ?? 0) : b.tokens;
    const status = b.by === 'bigger' ? 'answered from facts' : b.missing.length ? 'does not know' : 'found in documents';
    const shown = b.by === 'bigger' ? cap(b.answer) : bLLM?.error ? `LLM error: ${bLLM.error}` : bAns ?? (b.missing.length ? `I don't know. No passage I kept mentions ${b.missing.map((w) => `"${w}"`).join(', ')}.` : 'I don\'t know.');
    bc.set(shown, bLLM?.error ? null : grade(q, bAns), [ms(bMs), status, b.by === 'bigger' || b.missing.length ? '0 LLM tokens' : tokLine(bLLM, b.tokens), b.dropped?.length ? `${b.dropped.length} passages dropped` : null], () => howBig(b, bLLM), bAns == null);
    tally(score.rag, pLLM?.error ? null : grade(q, pAns), pTok, pClash, pMs); tally(score.big, bLLM?.error ? null : grade(q, bAns), bTok, 0, bMs); renderScore();
  }
  const tokLine = (r, est) => r && !r.error ? (r.skipped ? '0 LLM tokens' : `${r.inTok ?? '?'} in + ${r.outTok ?? '?'} out tokens`) : `~${est} tokens an LLM would read`;
  const ms = (v) => ({ time: v < 1 ? `${v.toFixed(2)} ms` : v < 1000 ? `${v.toFixed(1)} ms` : `${(v / 1000).toFixed(2)} s` });
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  function tally(s, g, tokens, clashes, took) { s.ms += took; s.asked++; s.tokens += tokens; s.clashes += clashes; if (g) { s.graded++; s[g]++; } }

  function card(name, big) {
    const c = el('div', `card${big ? ' bg' : ''}`); const who = el('div', 'who'); who.append(el('span', 'name', name)); c.append(who);
    const ans = el('div', 'ans none', 'Thinking…'); const m = el('div', 'meta'); c.append(ans, m);
    const d = el('details', 'how'); d.append(el('summary', null, 'How it got this')); c.append(d); let how = () => [];
    d.addEventListener('toggle', () => { if (d.open && d.children.length === 1) how().forEach((n) => d.append(n)); });
    return { el: c, set(answer, g, meta, h, none = false) { how = h; if (g) who.append(el('span', `badge ${g}`, LABEL[g]));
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
      n('', s.tokens, llmCfg() ? 'LLM tokens' : 'LLM tokens (est.)'); n('', ms(s.ms / s.asked).time, 'avg per turn'); if (k === 'rag') n('m', s.clashes, 'clashes read'); side.append(nums); box.append(side); }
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

  $('ask').addEventListener('submit', (e) => { e.preventDefault(); const q = $('q').value.trim(); $('q').value = ''; if (!q) return; if (/\?\s*$/.test(q)) ask(q); else queue = queue.then(() => tell(q)); });
  $('use').onclick = reset;
  $('sample').onclick = () => { $('docs').value = S.docs; chatLines = []; reset(); };
  $('toggle').onclick = () => { const a = $('app'); if (matchMedia('(max-width: 860px)').matches) a.classList.toggle('open'); else a.classList.toggle('closed'); };
  $('aboutlink').onclick = (e) => { e.preventDefault(); $('about')?.scrollIntoView({ behavior: 'smooth' }); };
  $('docs').value = S.docs; reset();
})();
