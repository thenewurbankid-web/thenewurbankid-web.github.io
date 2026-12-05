// The page: paragraphs (RAG searches them, Bigger reads them into read-only facts), a chat that asks both sides or tells Bigger a fact, and a running score.
(() => {
  const D = window.RagDemo, $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let S = window.SAMPLES.farm; let ix = null, kb = null, chunks = [], score = null;

  let chatLines = [], readMs = 0; let webFacts = []; // lines made from web finds: unconfirmed session knowledge, read like chat lines
  function apply() {
    chunks = D.chunksOf($('docs').value); ix = D.index(chunks); const t0 = performance.now(); kb = D.teach($('docs').value, [...chatLines, ...webFacts.map((f) => f.line)]); readMs = performance.now() - t0;
    $('doccount').textContent = `${chunks.length}`; $('factn').textContent = `${kb.report.filter((r) => r.kept).length}`;
    const kept = kb.report.filter((r) => r.kept).length; $('factcount').textContent = `${kept} of ${kb.report.length} lines learned · reading took ${ms(readMs).time}`;
    const ul = $('reportlist'); ul.replaceChildren();
    for (const r of kb.report) {
      const kind = r.bothHeld ? 'clash' : r.kept ? 'ok' : r.replacedBy ? 'gone' : r.clash ? 'clash' : r.already ? 'had' : 'no';
      const li = el('li', kind); li.append(el('span', 'i', { ok: '✓', gone: '↺', clash: '⚠', had: '·', no: '✗' }[kind]));
      const body = el('div'); const l = el('span', 'l', r.line); body.append(l); if (r.from === 'chat') body.append(el('span', 'src', 'from chat'));
      const why = kind === 'ok' ? `says back: ${r.saysBack.join(' ')}${r.replaced.length ? ` · replaced: ${r.replaced.map((c) => `"${c.was}"`).join(', ')}` : ''}`
        : kind === 'gone' ? `replaced from chat by "${r.replacedBy}"` : kind === 'clash' ? `${r.clash.map((c) => `clashes with "${c.was}"`).join('; ')}. Bigger holds both and asks which is right when asked.`
        : kind === 'had' ? 'already knew this' : `could not read it${r.newWords.length ? `; words it doesn't hold: ${r.newWords.join(', ')}` : ''}`;
      body.append(el('div', 'says', why)); li.append(body);
      if (r.from === 'chat') { const x = el('button', 'del', '×'); x.title = 'Delete this fact'; x.setAttribute('aria-label', `Delete "${r.line}"`); x.onclick = () => { chatLines = chatLines.filter((c) => c !== r.line); relearn(`Deleted "${r.line}". Bigger re-read the paragraphs without it.`); }; li.append(x); } else li.append(el('span'));
      ul.append(li); }
  }
  function reset() { apply(); saidBy = { rag: new Set(), dir: new Set() }; lastName = null; score = { rag: blank(), ret: blank(), dir: blank() }; renderScore(); intro(); }
  /* what is told goes to Bigger: shown in both windows Bigger answers in */
  function toBigger(...nodes) { for (const id of ['dir', 'brag']) { const b = laneBody(id); if (!b) continue; b.querySelector('.empty')?.remove(); for (const n of nodes) b.append(id === 'dir' ? n : n.cloneNode(true)); b.scrollTop = b.scrollHeight; } }
  function relearn(note) { apply(); if (note) { const t = el('div', 'told'); t.append(el('div', 'who', 'Bigger'), el('div', null, note)); toBigger(t); } }
  /* a line without a question mark is a fact for Bigger: it reads it, and says back what it learned or why it could not */
  function tell(line) {
    line = line.trim().replace(/([^.!])$/, '$1.'); const qb = el('div', 'q', line); qb.append(el('span', 'mood', ' · told to Bigger'));
    chatLines = [...chatLines.filter((c) => c !== line), line]; apply();
    const r = kb.report.filter((x) => x.from === 'chat' && x.line === line).at(-1); const t = el('div', 'told'); t.append(el('div', 'who', 'Bigger'));
    if (r?.asks?.length) { t.append(el('div', null, `I did not keep it. I read it as: ${(r.gate?.said ?? []).join(' ') || 'nothing I can keep'} That does not match your line, so I ask: ${r.asks.join(' ')}`)); chatLines = chatLines.filter((c) => c !== line); apply(); }
    else if (r?.kept) { t.append(el('div', null, `Got it: ${r.saysBack.join(' ')}${r.guess ? ` (my guess: ${[].concat(r.guess).join(' ')})` : ''}`)); if (r.replaced.length) t.append(el('div', 'says', `This replaces ${r.replaced.map((c) => `"${c.was}"`).join(', ')}. You can delete it in the facts list.`)); }
    else { chatLines = chatLines.filter((c) => c !== line); apply(); t.append(el('div', null, r?.already ? 'Nothing changed. I already hold that, or a name keeps the first kind it was given, and I ask if it is another one.' : `I couldn't read that${r?.newWords.length ? `. Words I don't hold yet: ${r.newWords.join(', ')}` : ''}. Teach me those words first, and I will read it.`)); }
    toBigger(qb, t);
  }
  const blank = () => ({ ms: 0, asked: 0, right: 0, wrong: 0, missed: 0, tokens: 0, clashes: 0, graded: 0 });
  const isSample = () => !chatLines.length && [S.docs, S.docsWrongFirst].filter(Boolean).map((x) => x.trim()).includes($('docs').value.trim());
  const wrongFirst = () => $('docs').value.trim() === S.docsWrongFirst.trim();

  /* three chat windows side by side, each its own chat: RAG + LLM, BRAG + LLM, BRAG direct */
  const LANES = [{ id: 'rag', name: 'RAG', sub: 'search, then the LLM', big: false }, { id: 'brag', name: 'BRAG + LLM', sub: 'Bigger\'s facts, then the LLM', big: true }, { id: 'dir', name: 'BRAG, no LLM', sub: 'Bigger alone, 0 tokens', big: true }];
  const laneBody = (id) => document.querySelector(`.lane[data-lane="${id}"] .lb`);
  function makeLanes() { const box = $('chat'); box.replaceChildren();
    for (const L of LANES) { const lane = el('div', `lane${L.big ? ' big' : ''}`); lane.dataset.lane = L.id; lane.dataset.testid = `chat-${L.id}`;
      const h = el('div', 'lh'); h.append(el('b', null, L.name), el('span', null, L.sub));
      /* the LLM settings live in the chat: a model chip in each LLM window opens them right there */
      if (L.id !== 'dir') { const chip = el('button', 'mchip', 'Model: No LLM ▾'); chip.type = 'button'; chip.dataset.testid = `model-chip-${L.id}`; chip.title = 'LLM settings for the LLM windows'; chip.onclick = () => openCfg(L.id); h.append(chip); } const b = el('div', 'lb'); b.append(el('div', 'empty', L.id === 'brag' && !llmCfg() ? 'Pick a model with the Model chip above to run this window. Bigger\'s own answer is in BRAG, no LLM.' : 'Ask below, or in the bar above to ask all three.'));
      const f = el('div', 'lf'); const form = el('form'); const inp = el('input'); inp.placeholder = `Ask ${L.name} only`; inp.setAttribute('aria-label', `Ask ${L.name} only`); inp.dataset.testid = `chat-input-${L.id}`; const go = el('button', 'btn sm', 'Send'); go.type = 'submit';
      form.append(inp, go); form.onsubmit = (e) => { e.preventDefault(); const v = inp.value.trim(); inp.value = ''; if (v) send(v, $('qmode').value, [L.id]); }; f.append(form);
      const cfgBox = el('div', 'lcfg'); cfgBox.hidden = true; lane.append(h, cfgBox, b, f); box.append(lane); } paintChips();
    /* phones: the three windows are swipeable; these tabs jump between them */
    if (!$('lanetabs')) { const tabs = el('div', 'lanetabs'); tabs.id = 'lanetabs'; for (const L of LANES) { const t = el('button', null, L.name); t.type = 'button'; t.onclick = () => { const ln = document.querySelector(`.lane[data-lane="${L.id}"]`); box.scrollTo({ left: ln.offsetLeft - box.offsetLeft, behavior: 'smooth' }); }; tabs.append(t); } box.before(tabs);
      const mark = () => { const i = Math.round(box.scrollLeft / Math.max(1, box.clientWidth)); [...tabs.children].forEach((t, k) => t.classList.toggle('on', k === i)); }; box.addEventListener('scroll', mark, { passive: true }); mark(); } }
  function openCfg(id) { const body = $('llmbody'); const box = document.querySelector(`.lane[data-lane="${id}"] .lcfg`); const open = box.hidden || !box.contains(body);
    for (const x of document.querySelectorAll('.lcfg')) x.hidden = true; if (open) { box.append(body); box.hidden = false; } }
  function paintChips() { const k = $('llmkind').value; const name = k === 'none' ? 'No LLM' : k === 'webllm' ? `${$('wlmodel').value.split('-Instruct')[0].replace('Qwen2.5-', 'Qwen ')} in browser${window.LLM.webllmReady() ? '' : ' (not loaded)'}` : `Your API key · ${$('apimodel').value || k}`;
    for (const c of document.querySelectorAll('.mchip')) { c.textContent = `Model: ${name} ▾`; c.classList.toggle('on', k !== 'none'); }
    const mh = $('modehint'); if (mh) mh.textContent = $('llmmode').value === 'rephrase' ? 'Each window first answers without the LLM (RAG: its closest sentence; BRAG: Bigger\'s answer). The LLM only rewords that answer, using the same facts.' : 'The LLM gets the question and the facts its window found, and writes the answer.'; }
  /* day / night: remembered; the first visit follows the system, else day */
  { const paintT = () => { const dark = document.documentElement.dataset.theme === 'dark'; $('thm').textContent = dark ? '☾ Night' : '☀ Day'; $('thm').title = `Switch to ${dark ? 'day' : 'night'}`; };
    $('thm').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('brag-theme', t); } catch {} paintT(); }; paintT(); }
  /* the hero: the name and one line at a time about Bigger; sections fade in as they scroll into view */
  { const TAGS = ['Only knows what it\'s taught.', 'Answers with reasons, not guesses.', 'Zero tokens, instant.', 'Teach it in plain English.', 'Runs in your browser.', 'Change a line, change the answer.'];
    let ti = 0; const tag = $('htag'); if (tag && !matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(() => { tag.classList.add('out'); setTimeout(() => { ti = (ti + 1) % TAGS.length; tag.textContent = TAGS[ti]; tag.classList.remove('out'); }, 450); }, 2600);
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { threshold: 0.08 });
    for (const x of document.querySelectorAll('.reveal')) io.observe(x);
    const links = [...document.querySelectorAll('#fmenu a')]; const spy = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) for (const a of links) a.classList.toggle('on', a.getAttribute('href') === `#${e.target.id}`); }, { rootMargin: '-45% 0px -50% 0px' });
    for (const a of links) { const t = document.querySelector(a.getAttribute('href')); if (t) spy.observe(t); } }
  /* the scroll story (owner Dec 4): plain RAG, then each step Bigger adds, then a small vocabulary missing a word, one taught
     line fixing it, and the web dictionary. Every answer below is computed now by the real code; the counters come from stats.js. */
  function storyOf(T) { const H = window.SAMPLES.handbook; const hkb = D.teach(H.docs); const rows = H.data; const Q = 'Can Leo buy?', Q2 = 'Can Leo purchase?', LINE = 'Purchase means buy.';
    const rag = D.plainRag(D.index(D.chunksOf(H.docs)), Q); const br = D.biggerRetrieve(hkb, Q); const rs = reasonsOf(br, rows); const bigAns = `${cap(br.answer)}. Because ${rs?.because ?? br.because}.`;
    const subjText = (extra = '') => `${$('basics').value}\n${extra}\n${$('subj').value}`;
    const before = withSubject(subjText(), () => { const h2 = hearLine(Q2, 'question'); return D.biggerRetrieve(hkb, h2.q); });
    const after = withSubject(subjText(LINE), () => { const h2 = hearLine(Q2, 'question'); return { h: h2, r: D.biggerRetrieve(hkb, h2.q) }; });
    const rAfter = reasonsOf(after.r, rows);
    const said = (r) => (r.by === 'bigger' && r.answer ? `${cap(r.answer)}.` : r.missing?.length ? `I don't know. I was not taught ${r.missing.map((x) => `"${x}"`).join(', ')}.` : 'I don\'t know.');
    const ragCode = T.ragRetrievalLines + T.llmLines;
    const beats = [
      { k: 'Step 1', t: 'Plain RAG', p: 'Search finds sentences that look like the question, and an LLM writes an answer from them.', q: Q,
        out: [['Search found', rag.found.slice(0, 3).map((x) => x.chunk.text).join(' ')], ['It answers', rag.answer ?? 'nothing']], m: { right: T.score.ragLlm, tokens: `~${T.ragTokensPerQuestion}`, code: ragCode }, tone: 'bad', note: 'The facts are there, but split across sentences. Search returns sentences that look similar and picks one; joining them is left to the LLM.' },
      { k: 'Step 2', t: 'Bigger reads the facts', p: 'Bigger reads the same sentences line by line into facts, and follows the links between them.', q: Q,
        out: [['Bigger finds', br.facts.slice(0, 3).map((f) => f.s).join(' ')]], m: { right: T.score.bragLlm, tokens: `~${T.ragTokensPerQuestion}`, code: T.bragGlueLines + T.llmLines }, note: 'The right facts now, with their sources. An LLM still writes the answer.' },
      { k: 'Step 3', t: 'Bigger answers by logic', p: 'No LLM: Bigger works the answer out from what it was taught, and says why.', q: Q,
        out: [['Bigger answers', bigAns]], m: { right: T.score.bragNoLlm, tokens: '0', code: T.bragGlueLines }, tone: 'good', note: 'Right, instant, and it shows its "because".' },
      { k: 'Step 4', t: 'The LLM only rewords', p: 'Want friendlier wording? An LLM can reword Bigger\'s answer. It never adds facts, and the card is filled by code.', q: Q,
        out: [['Optional', 'The same answer, worded by the model you pick. The facts stay Bigger\'s.']], m: { right: T.score.bragNoLlm, tokens: 'optional', code: T.bragGlueLines + T.llmLines } },
      { k: 'Step 5', t: 'A word it was never taught', p: 'Its vocabulary is small on purpose. A new word is not guessed: Bigger says which word it does not know.', q: Q2,
        out: [['Bigger answers', said(before)]], m: { right: T.score.bragNoLlm, tokens: '0', code: T.bragGlueLines }, tone: 'warn', note: 'Honest: it names the word instead of making something up.' },
      { k: 'Step 6', t: 'Teach it one line', p: 'Type one plain line in Everyday basics. No retraining, no code.', q: Q2, teach: LINE,
        out: [['Bigger answers', after.r.by === 'bigger' ? `${cap(after.r.answer)}. Because ${rAfter?.because ?? after.r.because}.` : said(after.r)]], m: { right: T.score.bragNoLlm, tokens: '0', code: T.bragGlueLines }, tone: 'good', note: 'Same question, now answered. Remove the line and it is exactly as before.' },
      { k: 'Step 7', t: 'Or let it learn from the web', p: 'Turn on "Use the web" in the chat. A new word is looked up in a free dictionary and becomes one line, marked unconfirmed until you accept it.', q: Q2,
        out: [['It learns', `${LINE} · unconfirmed · from dictionaryapi.dev`], ['You decide', 'Accept it, or remove it with one click. Nothing else changes.']], m: { right: T.score.bragNoLlm, tokens: '0', code: T.bragGlueLines } },
    ];
    const wrap = el('div', 'story'); const meter = el('div', 'meter'); meter.dataset.testid = 'story-meter'; const cells = {};
    for (const [key, label] of [['right', 'Right answers'], ['tokens', 'LLM tokens per question'], ['code', 'Lines of code to write']]) { const c = el('div', 'mc'); const b = el('b', null, '–'); c.append(b, el('span', null, label)); cells[key] = b; meter.append(c); }
    const meterTitle = el('div', 'mt', 'Step 1 · Plain RAG'); meter.prepend(meterTitle);
    const list = el('div', 'beatsv'); const set = (i) => { const x = beats[i]; meterTitle.textContent = `${x.k} · ${x.t}`; for (const k in cells) { if (cells[k].textContent !== String(x.m[k])) { cells[k].textContent = String(x.m[k]); cells[k].classList.remove('tick'); void cells[k].offsetWidth; cells[k].classList.add('tick'); } } for (const [j, n] of [...list.children].entries()) n.classList.toggle('on', j === i); };
    beats.forEach((x, i) => { const b = el('div', `sbeat${x.tone ? ' ' + x.tone : ''}`); b.dataset.testid = 'story-step'; b.append(el('div', 'sk2', x.k), el('h3', null, x.t), el('p', null, x.p));
      if (x.teach) { const t = el('div', 'teach'); t.append(el('span', null, 'You type'), el('code', null, x.teach)); b.append(t); }
      const chat = el('div', 'schat'); chat.append(el('div', 'squ', x.q)); for (const [l, v2] of x.out) { const o = el('div', 'so'); o.append(el('span', null, l), el('div', null, v2)); chat.append(o); } b.append(chat);
      if (x.note) b.append(el('p', 'snote', x.note)); list.append(b); });
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) set([...list.children].indexOf(e.target)); }, { rootMargin: '-40% 0px -45% 0px' });
    for (const n of list.children) io.observe(n); set(0);
    wrap.append(meter, list); return wrap; }
  /* 02: RAG vs BRAG, step by step, with numbers counted from this repo (stats.js, made by docs-src/gen-stats.mjs) */
  function vsSection() { const T = window.BRAG_STATS; const v = $('s-vs'); if (!v || !T) return; v.replaceChildren();
    const hd = el('div', 'shd'); hd.append(el('span', 'sk', 'BRAG · step 1 / RAG vs BRAG'), el('h2', null, 'From RAG to BRAG, one step at a time'), el('p', null, `Scroll. Each step is run live on the Company handbook; the counters are counted from this demo's own files on ${T.counted}.`)); v.append(hd);
    v.append(storyOf(T));
    v.append(el('h3', 'vsh', 'The numbers, side by side'));
    const box = el('div', 'vs'); const head = el('div', 'vhead'); head.append(el('span'), el('span', null, 'Traditional RAG'), el('span', null, 'BRAG')); box.append(head);
    const row = (k, title, rag, brag, gain) => { const r = el('div', 'vrow'); const h = el('div', 'vstep'); h.append(k, el('b', null, title)); const a = el('div', 'vc'); a.dataset.who = 'RAG'; const b = el('div', 'vc b'); b.dataset.who = 'BRAG';
      for (const [box2, [n, t]] of [[a, rag], [b, brag]]) { if (n) box2.append(el('span', 'n', n)); box2.append(t); } if (gain) b.append(el('span', 'gain', gain)); r.append(h, a, b); box.append(r); };
    const te = T.toEnglishLines; row('Step 1', 'Turn data into sentences', [`${Math.min(...te)}–${Math.max(...te)} lines`, 'A small To English function per table. The same sentences go to both.'], [`${Math.min(...te)}–${Math.max(...te)} lines`, 'The same function. Nothing extra.'], null);
    row('Step 2', 'Find what answers it', [`${T.ragRetrievalLines + T.embeddingLines} lines`, `Chunking and keyword search (${T.ragRetrievalLines} lines), or embeddings (${T.embeddingLines} lines and a 23 MB model). Finds sentences that look similar.`], [`${T.bragGlueLines} lines`, 'Bigger reads the sentences into facts and finds the ones that answer it by logic. The engine is a library, like a vector database.'], 'No index to tune; clashing lines are flagged.');
    row('Step 3', 'Say how to answer', ['Prompt tuning', 'Rules live in the prompt and in code.'], [`${T.subjectLines} plain lines`, 'Everyday basics and the listen-and-answer lines, in plain English. Change a line, the answer changes.'], 'Anyone can read and edit the rules.');
    row('Step 4', 'Write the answer', [`~${T.ragTokensPerQuestion} tokens`, `An LLM call for every question (the prompt's characters ÷ 4), ${T.llmLines} lines of LLM code.`], ['0 tokens', 'Bigger answers itself, instantly. An LLM is optional, only to word it.'], `${T.llmLines} fewer lines, no LLM bill.`);
    row('Step 5', 'Check it', [T.score.ragLlm, `Right with a ${T.score.model.split(',')[0]} LLM on the ${T.questions} test questions (the whole table in the prompt: ${T.score.fullTable}).`], [T.score.bragNoLlm, 'Right with no LLM. Every answer shows its facts and its "because".'], 'Answer keys are computed from the tables.');
    v.append(box);
    const not = el('div', 'notdo'); not.append(el('b', null, 'What BRAG does not do (yet). '), 'It does not answer open-ended questions about things it was not taught, and it skips text with words it does not know (and names them). It reads numbers up to 10 and one-word places. These examples are small and written in simple English on purpose. ');
    const lk = el('a', null, 'What the score does and does not mean'); lk.href = '#s-more'; not.append(lk, '.'); v.append(not); }
  /* 03: set up. Step 1: the LLM (or none); step 2: the demo. The settings panel itself is moved here until a Model chip asks for it. */
  function setupSection() { const ch = $('llmchoices'); if (!ch) return; ch.replaceChildren();
    const opts = [['none', 'No LLM', 'Start now. BRAG answers on its own; the LLM windows wait.'], ['webllm', 'In-browser model', 'Qwen, downloaded once (0.4 to 2 GB). Needs WebGPU.'], ['openai', 'Your API key', 'OpenAI-compatible or Anthropic. The key stays in this browser.'], ['agent', 'Claude in Chrome', 'Claude drives this page and words the answers. Needs the extension.']];
    const paint = () => { for (const b of ch.children) b.classList.toggle('on', b.dataset.k === ($('llmkind').value === 'anthropic' ? 'openai' : $('llmkind').value)); };
    for (const [k, b, t] of opts) { const c = el('button', 'choice'); c.type = 'button'; c.dataset.k = k; c.dataset.testid = `setup-llm-${k}`; c.append(el('b', null, b), el('span', null, t));
      c.onclick = () => { if (!(k === 'openai' && $('llmkind').value === 'anthropic')) { $('llmkind').value = k; $('llmkind').dispatchEvent(new Event('change')); } for (const x of document.querySelectorAll('.lcfg')) x.hidden = true; if (k === 'none') $('llmpop').append($('llmbody')); else $('setupslot').append($('llmbody')); paint(); }; ch.append(c); }
    paint(); $('llmkind').addEventListener('change', paint);
    const dc = $('democards'); dc.replaceChildren(); for (const id of ['search', 'handbook', 'assets', 'web']) { const X = window.SAMPLES[id]; const c = el('button', 'choice'); c.type = 'button'; c.dataset.id = id; c.dataset.testid = `setup-demo-${id}`;
      c.append(el('b', null, X.title), el('span', null, X.blurb.split('. ')[0] + '.')); c.onclick = () => { pickSample(id); if (S.examples) ask(S.examples[0].q); for (const x of dc.children) x.classList.toggle('on', x === c); $('s-ask').scrollIntoView({ behavior: 'smooth' }); }; dc.append(c); } }
  /* a little word's taught job: its line 'The word "is" links what it is.' (word forms), else the first taught line about it ("not" in logic words) */
  const jobLine = (w) => { const L = B.baseLessons.map((x) => x.line); const re = new RegExp(`^the word "${w}" `, 'i'); return L.find((l) => re.test(l)) ?? L.find((l) => new RegExp(`^"?${w}"? (means|turns|is the|joins|says)`, 'i').test(l)) ?? null; };
  let modelBuilt = false;
  function buildModel() {
    /* 01: what Bigger is, in one simple picture; the example's blurb sits with the live demo */
    const sm = $('s-model'); sm.replaceChildren(); const box = el('div', 'intro'); box.id = 'about';
    const hd = el('div', 'shd'); hd.append(el('span', 'sk', '01 / What Bigger is'), el('h2', null, 'It knows what it was taught, and says why.'), el('p', null, 'Teach it plain lines. It works the answer out from them, with no LLM.')); sm.append(hd);
    /* a worked example in three beats, run live by the real engine on two taught lines: nothing here is canned */
    const TAUGHT = ['Leo is an intern.', 'An intern is a worker.', 'A worker can not buy.'], ASK = 'Can Leo buy?';
    const wkb = D.teach(TAUGHT.join(' ')); const wr = D.biggerRetrieve(wkb, ASK); const wrs = reasonsOf(wr, [{ name: 'Leo' }]);
    const chainTxt = String(wr.because ?? '').replace(/\bleo\b/g, 'Leo'); const [path0, tail] = chainTxt.split(':'); const nodes = [...path0.split('->').map((x) => x.trim()).filter((x) => x && x !== 'thing'), ...(tail ? [tail.trim()] : [])];
    const model = el('div', 'model'); const beats = el('div', 'beats');
    const beat = (n, label, body) => { const b = el('div', 'beat'); b.style.setProperty('--d', `${n * 0.9}s`); b.append(el('div', 'bl', label), body); beats.append(b); return b; };
    const t1 = el('div', 'bt'); for (const l of TAUGHT) t1.append(el('div', 'line', l)); beat(0, 'You teach', t1);
    /* every word of every taught line shows: the things are nodes, the words that join them are the labels on the links (read from the lines, by code) */
    const words = (l) => l.replace(/[.?!]$/, '').split(/\s+/); const lowerAll = (a) => a.map((x) => x.toLowerCase());
    const gnodes = nodes.slice(0, tail ? -1 : undefined); if (tail) gnodes.push(words(tail).at(-1));
    const linkOf = (a, b) => { for (const l of TAUGHT) { const ws = words(l), lw = lowerAll(ws); const i = lw.indexOf(a.toLowerCase()), j = lw.lastIndexOf(b.toLowerCase()); if (i >= 0 && j > i) return { label: ws.slice(i + 1, j).join(' ').toLowerCase(), lead: i > 0 ? ws.slice(0, i).join(' ') : '', line: l }; } return { label: '→', lead: '', line: '' }; };
    /* every word on its own (owner Dec 5 "every word"): the words that join two things each show as one chip, read by its taught job line */
    const used = new Map(); const g = el('div', 'graph'); gnodes.forEach((x, k) => { if (k) { const ln = linkOf(gnodes[k - 1], x); const a = el('span', 'ga words'); a.title = ln.line;
        for (const w of ln.label.split(' ').filter(Boolean)) { const c = el('span', 'gw', w); const j = jobLine(w); if (j) { c.title = j; used.set(w, j); } else c.classList.add('nojob'); a.append(c); } g.append(a); }
      g.append(el('span', `gn${k === gnodes.length - 1 && tail ? ' end' : ''}`, x)); });
    const kg = el('div'); kg.append(g); if (used.size) { const jl = el('div', 'gjobs'); jl.dataset.testid = 'word-jobs'; jl.append(el('div', 'gjh', 'Each little word is read by a line it was taught:'));
      for (const [w, j] of used) { const r = el('div', 'gj'); r.append(el('b', null, w), el('span', null, j)); jl.append(r); } kg.append(jl); } beat(1, 'Bigger knows', kg);
    const t3 = el('div', 'bt'); t3.append(el('div', 'line wq', ASK), el('div', 'line wa', wr.by === 'bigger' ? `${cap(wr.answer)}. Because ${(() => { const used = gnodes.slice(1).map((x, k) => linkOf(gnodes[k], x).line.replace(/\.$/, '')).filter(Boolean); const ls = used.map((l, k) => (k ? l[0].toLowerCase() + l.slice(1) : l)); return ls.length > 1 ? `${ls.slice(0, -1).join(', ')}, and ${ls.at(-1)}` : ls[0] ?? (wrs?.because ?? chainTxt); })()}.` : 'I don\'t know.')); beat(2, 'You ask', t3);
    const replay = el('button', 'btn sm ghost', '↻ Play again'); replay.onclick = () => { beats.classList.remove('play'); void beats.offsetWidth; beats.classList.add('play'); };
    new IntersectionObserver((es, o) => { if (es.some((e) => e.isIntersecting)) { beats.classList.add('play'); o.disconnect(); } }, { threshold: 0.4 }).observe(beats);
    const left = el('div', 'mleft'); left.append(beats, replay);
    /* the three layers, nested: understanding is worked out from subjects, which the code reads */
    const nest = el('div', 'nest'); const box3 = (cls, b, t, inner) => { const d = el('div', `nb ${cls}`); d.append(el('b', null, b), el('span', null, t)); if (inner) d.append(inner); return d; };
    nest.append(box3('l1', 'Code', 'the engine; changes only by approved steps', box3('l2', 'Subjects', 'plain lines you teach and edit', box3('l3', 'Understanding', 'what it works out, each fact with its source'))));
    const pts = el('div', 'pchips'); for (const t of ['Taught, not trained', 'Answers with reasons', 'No LLM needed', 'Runs in your browser']) pts.append(el('span', null, t));
    const right = el('div', 'mright'); right.append(nest, pts); model.append(left, right); sm.append(model);
    sm.append(box); vsSection();
  }
  function intro() {
    if (!document.querySelector('.lane')) makeLanes();
    /* 01 and the RAG vs BRAG story are the same for every example: built once, after the chat is on screen, so picking an example stays quick */
    if (!modelBuilt) { modelBuilt = true; setTimeout(buildModel, 30); }
    if (isSample()) { const tr1 = $('tryrow'); tr1.dataset.blurb = `${S.title}: ${S.blurb}`; }
    const tr0 = $('tryrow'); tr0.replaceChildren(); const more = $('s-more'); more.replaceChildren(); const moreBox = el('div', 'intro'); more.append(el('div', 'shd'), moreBox); more.firstChild.append(el('span', 'sk', '04 / Docs'), el('h2', null, 'How it works, and what the score means'));
    if (isSample()) tr0.append(el('p', 'lead', `Example · ${S.title}. ${S.blurb}`));
    { const rb = $('runbar'); rb.replaceChildren(); if (isSample() && S.questions.length) { const N = S.questions.length; const run = el('button', 'btn big', `▶ Run all ${N} test questions`); run.dataset.testid = 'run-all'; const rp = el('span', 'rp', 'The score fills in as each answer is checked against the table.');
      run.onclick = () => { if (run.disabled) return; run.disabled = true; let done = 0; fast++; $('score').scrollIntoView({ behavior: 'smooth', block: 'center' });
        for (const x of S.questions) { ask(x.q); queue = queue.then(() => { done++; run.textContent = `Running… ${done} / ${N}`; }); }
        queue = queue.then(() => { fast--; run.disabled = false; run.textContent = `▶ Run all ${N} again`; rp.textContent = `Done: ${N} questions asked in every window.`; }); };
      rb.append(run, rp); } }
    if (isSample() && S.examples) { const tr = el('div', 'try'); tr.append(el('div', 'tryh', 'Try one:'));
      for (const x of S.examples) { const b = el('button', 'ex'); b.dataset.testid = 'example'; b.append(el('b', null, x.q), el('span', null, x.shows)); b.onclick = () => ask(x.q); tr.append(b); }
      tr0.append(tr); }
    const how = el('details', 'fine'); how.append(el('summary', null, 'How it works'));
    how.append(el('p', null, 'RAG and BRAG first find FACTS in the same paragraphs. RAG: the passages a search finds. BRAG: the facts Bigger finds by logic, after reading the paragraphs into what it knows. Then the same answer step (one prompt template: the LLM writes the answer from facts, or rewords the answer) turns each side\'s facts into an answer. BRAG also answers directly, with no LLM, worded by the listen-and-answer lines.'));
    how.append(el('p', null, 'Cards: an answerer never writes values. It returns {answer, card, ids, fields}; code fills the values from the table by ID, and an ID or field that is not in the table shows as an error. BRAG with no LLM picks by code from Bigger\'s reasoning chain; with an LLM, both sides get the same pick prompt with their facts, each fact tagged with the row IDs it names.'));
    how.append(el('p', null, 'Two subjects are used for every example, both plain lines you can edit: Everyday basics (short words like "cant", polite wrappers like "tell me", and "why" or "explain", which ask for Bigger\'s reasons) and the listen-and-answer lines (how Bigger listens and answers). Your AI can suggest basics lines; Bigger reads each one and you accept the ones it can read.'));
    how.append(el('p', null, 'Each window is its own chat. While it works, one line shows the current step; click it to open every step, tagged Bigger, LLM, Search or Code. Bigger\'s steps are its own English: the facts it holds, its "because", and its answer.')); moreBox.append(how);
    if (isSample() && S.questions.length) { const all = el('details', 'fine'); all.append(el('summary', null, `All ${S.questions.length} test questions`)); const chips = el('div', 'chips');
      for (const x of S.questions) { const c = el('button', 'chip', x.q); c.onclick = () => ask(x.q); chips.append(c); } all.append(chips); moreBox.append(all); }
    const web = el('details', 'fine'); web.append(el('summary', null, 'How Bigger uses the web'));
    for (const t of ['Off by default. Turn on "Use the web" under the chat box. Nothing is looked up until you do.', 'When a word in your question is new to Bigger, the page asks a free dictionary: dictionaryapi.dev first, then Wiktionary. Only the word is sent.', 'Word by word until it resolves: Bigger keeps the simplest definition (the one with the fewest words it does not know), then looks up each new word in it the same way, simplest first, until every word reaches words it knows. At most 12 lookups per question, as a safety net. The whole chain shows in the thinking line.', 'A definition is kept as the source wrote it, with its source, and is never read as facts: asked "What is snow?", Bigger says it does not know and quotes the definition, marked unconfirmed. Only a real synonym made of words Bigger knows becomes a line it uses, "<word> means <synonym>." ("Purchase means buy.").', 'Everything is listed under "Words Bigger knows". Accept it, or remove it: Bigger is then exactly as before.', 'synonyms.com (STANDS4) needs a key of your own and is not wired in yet.']) web.append(el('p', null, t)); moreBox.append(web);
    const agd = el('details', 'fine'); agd.append(el('summary', null, 'Claude in Chrome and the page tools'));
    for (const t of ['The page offers its tools to browser agents: WebMCP where the browser has it, and window.BRAG for any script. An agent should call guide first: it explains the page, the rules, and every tool.', 'Pick "Claude in Chrome" as the model and the LLM windows wait for Claude: it reads each step with get_pending_llm_task and answers with submit_llm_answer, under the same prompt and card checks as any model.', 'Claude can make examples for you (create_example), run their test questions (run_test_questions), and delete them. They stay in your browser under "Made by Claude".', 'The page only knows an agent is here once it calls a tool; then the "Agent connected" chip lights up.']) agd.append(el('p', null, t)); moreBox.append(agd);
    const gap = el('details', 'fine'); gap.append(el('summary', null, 'Known gaps'));
    for (const t of ['A line Bigger can not fully keep is left out and named, never stored wrong: definitions with words it does not know yet, every, some, most, past tense, hearsay ("Tom says ..."), "or" lines, numbers over 10. The checker names them. Engine steps for them are in progress.', 'The up-to-date list is under Known limits, next to the score, and in the spec.']) gap.append(el('p', null, t)); moreBox.append(gap);
    /* roots: older systems that also took English, said honestly */
    const roots = el('details', 'fine'); roots.dataset.testid = 'roots'; roots.append(el('summary', null, 'Roots: Bigger is not the first'));
    for (const t of ['SHRDLU (Terry Winograd, MIT, 1968 to 1970) moved blocks on a pretend table. You could tell it things and ask about them in English, and it could even take a new word from a definition ("a steeple is ..."). But it only knew its small blocks world, and only the wordings its hand-written grammar covered.', 'CHAT-80 (David Warren and Fernando Pereira, Edinburgh, around 1980) answered English questions about world geography, quickly, on the computers of its day. Its facts were written in Prolog by its makers, not taught in English, and a question worded outside its grammar failed.', 'Bigger takes from both: plain English in, logic inside, small and fast. What is different: what it knows and how it listens are plain lines you can read and change; it learns from lessons and says back what it learned; and when it was not taught something, it says so or asks, instead of guessing.']) roots.append(el('p', null, t)); moreBox.append(roots);
    const fine = el('details', 'fine'); fine.append(el('summary', null, 'What the score does and does not mean'));
    const caveats = el('ul');
    for (const s of ['Measured offline with Qwen2.5-1.5B (the LLM writes the answer from facts, the same prompt for RAG and BRAG) on the 34 questions: BRAG with no LLM 34/34 at 0 tokens, with reasons. RAG + 1.5B LLM 18/34; the full table in the prompt 21/34; BRAG facts + LLM 19/34. These examples are written in simple school English on purpose, to show a large vocabulary is not always needed.',
      'With no LLM, RAG answers with a simple sentence picker, which can\'t say yes or no. Pick a model with the Model chip in an LLM window for a fair baseline; RAG and BRAG then get the same prompt.',
      'The examples and questions were written for this demo, in the simple English Bigger reads. The answer keys are computed from the tables. A "no" about places or rules also counts "I don\'t know" as right.',
      'Two lines that clash are both held and flagged; asked about them, Bigger asks which is right. Order does not decide it. A place told twice is noticed too, and Bigger asks which is right.',
      'By design, a small vocabulary: Bigger reads simple English (numbers up to 10, one-word places, and the words it has been taught). The example tables are written in simple school English on purpose, to show that useful retrieval and deduction do not always need a large vocabulary or a big model. The vocabulary grows by teaching. On free text with harder words, Bigger skips the lines it can\'t read and shows them.',
      'The listen-and-answer lines decide the wording. It says "no" when it was not told, because a table says all there is.']) caveats.append(el('li', null, s));
    fine.append(caveats); moreBox.append(fine);
    const ag = el('details', 'fine'); ag.append(el('summary', null, 'Use it with Claude in Chrome'));
    ag.append(el('p', null, 'Every box has a label, and the page offers tools (window.BRAG, and WebMCP where the browser has it). Ask Claude, for example:'));
    const ex = el('ul'); for (const s of ['"Run all the questions and tell me which window got the most right."', '"Add an asset named Pip, a phone in the office, to the table, turn it into English, then ask: Where is Pip?"', '"Change the answering subject so that when it was not told it says no, then ask: Is Atlas a service?"', '"Upload this CSV as the table and write the To English code with the LLM."']) ex.append(el('li', null, s));
    ag.append(ex); moreBox.append(ag);
  }

  /* right / wrong / missed against the sample's answer key; own text has no key */
  function grade(q, answer) {
    const key = isSample() ? S.questions.find((x) => x.q.toLowerCase() === q.trim().toLowerCase()) : null; if (!key) return null;
    const t = ` ${String(answer ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ')} `, at = (w) => t.indexOf(` ${w} `);
    if (answer == null) return key.unknownOk ? 'right' : 'missed';
    /* the answer is what comes first: "Summit has 6 sizes, more than Drizzle" is right even though Drizzle is named after */
    const first = (ws) => Math.min(...ws.map(at).filter((i) => i >= 0), Infinity); const r = first(key.right), w = first(key.wrong);
    if (w < r) return 'wrong';
    return (key.all ? key.right.every((x) => at(x) >= 0) : r < Infinity) ? 'right' : 'missed';
  }
  const LABEL = { right: 'Right', wrong: 'Wrong', missed: 'Missed', asks: 'Asks back' };

  /* one turn at a time: a local model can only answer one question at once */
  let queue = Promise.resolve();
  const ask = (q, mood = 'question', sides) => { queue = queue.then(() => turn(q, mood, sides)).catch((e) => console.error(e)); return queue; };
  /* the answer step, same prompt template for both sides; an LLM failure never loses the answer: it falls back to the no-LLM one */
  async function side(cfg, facts, q, draft, onText, rules = null) {
    if (!cfg || !facts.length) return null; const mode = $('llmmode').value;
    try { const r = await window.LLM.answer(cfg, facts, q, mode, draft, onText, rules);
      if (rules) { const { pick, error } = window.Cards.parse(r.text); const said = pick?.answer ?? ''; return { ...r, mode, pick, perr: error, text: !pick || window.LLM.saysUnknown(said) ? null : said, raw: r.text }; }
      return { ...r, mode, text: window.LLM.saysUnknown(r.text) ? null : r.text, raw: r.text }; }
    catch (e) { return { error: e.message, mode, sent: { system: `${window.LLM.MODES[mode]}${rules ? ` ${rules}` : ''}`, user: window.LLM.prompt(facts, q, mode, draft) } }; }
  }
  /* a chip on a card was clicked: show that row (and cell) in the table, and its sentence in the paragraphs */
  function showRow(ri, col) {
    const p = $('p-table'); if (p.classList.contains('min')) p.querySelector('.min').click(); if ($('datatable').hidden) $('tabtable').click();
    for (const x of document.querySelectorAll('#datatable .hl, #datatable .hlc')) x.classList.remove('hl', 'hlc');
    const tr = document.querySelector(`#datatable tr[data-row="${ri}"]`); if (!tr) return; tr.classList.add('hl'); const td = col ? tr.querySelector(`td[data-col="${CSS.escape(col)}"]`) : null; if (td) td.classList.add('hlc');
    (td ?? tr).scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    const rows = records() ?? []; const name = String(rows[ri]?.name ?? Object.values(rows[ri] ?? {})[1] ?? ''); const docs = $('docs'); if (!name || docs.hidden) return;
    /* the paragraph that starts a sentence with this name */
    const starts = new RegExp(`(^|[.!?]\\s+)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    let at = 0; for (const part of docs.value.split(/(\n\s*\n)/)) { if (!/^\s*$/.test(part) && starts.test(part)) { docs.focus({ preventScroll: true }); docs.setSelectionRange(at, at + part.length);
      docs.scrollTop = (docs.value.slice(0, at).split('\n').length - 1) * (docs.scrollHeight / docs.value.split('\n').length) - 8; return; } at += part.length; }
  }
  /* RAG's search: keyword (BM25, instant) or the standard embeddings search once its model is loaded; never waits for a download */
  async function ragSearch(q) {
    /* with "Use the web" on, the search also reads what the web lookups found (the Wikipedia lines), as passages of their own */
    const webCh = $('webon')?.checked ? webLines.filter((x) => x.phrase && x.definition).map((x, i) => ({ id: `web ${i + 1}`, text: `${x.title}: ${x.extract ?? x.definition}`, sents: [x.extract ?? x.definition] })) : [];
    if (webCh.length) { const all = [...chunks, ...D.chunksOf(webCh.map((c) => c.text).join('\n\n'))]; return { ...D.plainRag(D.index(all), joinNames(q).replace(/\b([A-Z][a-z]+)\b/g, (t) => showNames(t))), how: `keyword search (BM25), top 3 of ${all.length} passages, ${webCh.length} from the web (Wikipedia)` }; }
    const want = $('ragsearch').value === 'emb'; const of = `of ${chunks.length} passages`;
    if (!want || !window.Embed.ready()) return { ...D.plainRag(ix, q), how: `keyword search (BM25), top 3 ${of}${want ? ' (embeddings still loading)' : ''}` };
    const found = await window.Embed.search(chunks, q); const best = D.read(found, D.terms(q).map((term) => ({ term, weight: 1 })));
    return { answer: best?.sentence ?? null, from: best?.chunk ?? null, found, tokens: D.tokens(found.map((r) => r.chunk.text).join('\n\n') + '\n\nQuestion: ' + q), how: `embeddings (${window.Embed.MODEL}), cosine, top ${window.Embed.K} ${of}` };
  }
  async function setRagSearch(kind) { $('ragsearch').value = kind; if (kind !== 'emb') { $('embtext').textContent = 'Keyword search: instant, no download.'; return { search: 'keyword' }; }
    try { await window.Embed.load((f, t) => { $('embtext').textContent = `${t}${f > 0 && f < 1 ? ` ${Math.round(f * 100)}%` : ''}`; }); return { search: 'embeddings', model: window.Embed.MODEL, ready: true }; }
    catch (e) { $('embtext').textContent = `Could not load embeddings: ${e.message}. Using keyword search.`; $('ragsearch').value = 'bm25'; return { search: 'keyword', error: e.message }; } }
  /* which LLM can answer right now: a browser model that is not loaded yet is skipped, never waited for */
  function usableCfg() { const cfg = llmCfg(); if (cfg?.kind === 'webllm' && !window.LLM.webllmReady()) return { skip: 'The browser model is not loaded yet (press Load), so this turn ran without an LLM.' }; return cfg; }
  /* each side's FACTS, the only thing its answer step sees: RAG = the passages retrieved by search; BRAG = the facts Bigger retrieved by logic */
  const ragFacts = (p) => p.found.map((r) => r.chunk.text);
  const bragFacts = (r) => (r.missing.length ? [] : r.lines);
  /* one question, up to three replies in parallel: RAG (+ LLM), BRAG + LLM, and BRAG direct (no LLM, worded by the subject).
     Each reply shows up as soon as it is ready; its steps and details open from its thinking line. */
  const pause = (msv) => new Promise((ok) => setTimeout(ok, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : msv));
  /* types a short answer in, a few characters at a time (answers made without an LLM are ready at once; this is only display) */
  /* display pace of the thinking line, ms per step (0 = instant); runs of many questions are always instant */
  let fast = 0; const pace = () => (fast ? 0 : Number($('pace')?.value ?? 0));
  async function typeIn(c, text) { if (!pace()) { c.stream(text); return; } for (let i = 1; i <= text.length; i += 3) { c.stream(text.slice(0, i)); await pause(12); } c.stream(text); }
  /* the page reads a few more kinds of subject lines (the engine is not changed): "Cant means can not.", "When asked to tell me X,
     I hear X.", "When asked why X, I give my reasons." and "When a word is new to me, I answer without it and say so." */
  let more = { means: [], hear: [], reasons: [], withoutNew: false, used: [] }; let lastAsked = null;
  function readMore(text) { const out = { means: [], endings: [], polite: [], politeOn: false, noApos: false, hear: [], reasons: [], withoutNew: false, used: [] };
    const list = (x) => x.toLowerCase().split(/\s*,\s*|\s+(?:or|and)\s+/).map((w) => w.trim()).filter(Boolean);
    for (const raw of String(text).split('\n')) { const t = raw.trim(); let m; const use = () => out.used.push(t);
      /* short words: "n't means not." (an ending, any word Bigger knows before it), "'s after it or who means is.", "Can't means can not." */
      if ((m = /^('[a-z]+|n't|nt) after (.+?) means ([a-z' ]+?)\.?$/i.exec(t))) { out.endings.push([m[1].toLowerCase(), m[3].toLowerCase(), list(m[2])]); use(); }
      else if ((m = /^('[a-z]+|n't) means ([a-z' ]+?)\.?$/i.exec(t))) { out.endings.push([m[1].toLowerCase(), m[2].toLowerCase(), null]); use(); }
      else if (/^an apostrophe can be left out\.?$/i.test(t)) { out.noApos = true; use(); }
      else if ((m = /^([a-z']+(?: [a-z']+){0,2}) means ([a-z' ]+?)\.?$/i.exec(t)) && !/\bx\b/i.test(m[1])) { out.means.push([m[1].toLowerCase(), m[2].toLowerCase()]); use(); }
      /* polite asks: the concept, then the words */
      else if (/^a polite word asks for what comes after it\.?$/i.test(t)) { out.politeOn = true; use(); }
      else if ((m = /^(.+?) (?:are|is a) polite words?\.?$/i.exec(t))) { out.polite.push(...list(m[1])); use(); }
      /* reasons: "Why asks for my reasons." */
      else if ((m = /^(.+?) asks? for my reasons\.?$/i.exec(t))) { out.reasons.push(...list(m[1])); use(); }
      /* the older long shapes still read */
      else if ((m = /^when asked (?:to )?([a-z' ]+?) x, i hear x\.?$/i.exec(t))) { out.hear.push(m[1].toLowerCase()); use(); }
      else if ((m = /^when asked (?:to )?([a-z' ]+?) x, i give my reasons\.?$/i.exec(t))) { out.reasons.push(m[1].toLowerCase()); use(); }
      else if (/^when a word is new to me, i answer without it and say so\.?$/i.test(t)) { out.withoutNew = true; use(); } }
    if (out.politeOn) out.hear.push(...out.polite);
    out.hear.sort((a, b) => b.length - a.length); out.reasons.sort((a, b) => b.length - a.length);
    return out; }
  /* short words to long ones, by the basics: whole words first ("can't"), then endings ("n't" after a word Bigger knows) */
  let knownWords = new Set();
  function expandWords(t) { const drop = (x) => x.replace(/'/g, '');
    return t.replace(/[A-Za-z']+/g, (word) => { const lw = word.toLowerCase();
      for (const [a, b] of more.means) if (lw === a || (more.noApos && a.includes("'") && lw === drop(a))) return b;
      /* without its apostrophe, an ending is read only after the words its line names ("there" is not "the are") */
      for (const [end, b, after] of more.endings) for (const f of more.noApos && after ? [end, drop(end)] : [end]) { if (!lw.endsWith(f) || lw.length === f.length) continue; const stem = lw.slice(0, -f.length);
        if (after ? after.includes(stem) : knownWords.has(stem)) return `${stem} ${b}`; }
      return word; }); }
  /* one line -> the one question Bigger asks, and whether the visitor wants the reasons. Every step follows a subject line. */
  function hearLine(line, mood) {
    let t = expandWords(joinNames(line)); for (const [a, b] of more.means.filter(([a]) => a.includes(' '))) t = t.replace(new RegExp(`(^|[^a-z'])${a}(?![a-z'])`, 'gi'), `$1${b}`);
    const notes = t !== line ? [`"${line}" read as "${t}"`] : []; let q = null, reasons = null, m2 = mood, whyQ = null;
    for (let part of t.split(/(?<=[.?!])\s+/).map((x) => x.trim()).filter(Boolean)) {
      for (let d = 0; d < 6; d++) { const k = B.listening.kindOf(part, hearing); const low = part.toLowerCase();
        const wrap = more.hear.find((w) => low.startsWith(`${w} `)); if (wrap) { part = part.slice(wrap.length).trim(); continue; }
        const verb = more.reasons.find((w) => low === w || low.startsWith(`${w} `) || low.startsWith(`${w}?`) || low.startsWith(`${w}.`));
        if (k.kind === 'request' || verb) {
          if (verb) { reasons = reasons ?? 'that'; const X = part.slice(verb.length).trim().replace(/^(it|that|this|so)?\s*[.?!]*$/i, '');
            /* "explain why ...": the next words may ask for reasons too */ if (X && more.reasons.some((w) => X.toLowerCase().startsWith(`${w} `))) { part = X; continue; }
            if (X && !q) { q = X; m2 = 'question'; reasons = 'why'; whyQ = `why ${X.replace(/[.?!\s]+$/, '')}?`; } break; } }
        if (!q) { q = part; m2 = k.kind === 'request' ? 'request' : 'question'; } else if (k.kind !== 'request') notes.push(`one question at a time, so "${part}" waits`); break; } }
    if (!q && reasons && lastAsked) q = lastAsked; if (!q) q = t;
    const heard = q !== line || reasons ? `"${q.replace(/[.!?\s]*$/, '?')}"${reasons ? ', and you want my reasons' : ''}` : null;
    return { q, mood: m2, reasons, whyQ, heard: [heard, ...notes].filter(Boolean).join('; ') || null, note: heard ? `heard as ${heard}` : null }; }
  /* Bigger's own reasons: the fact it worked out and the engine's own "because" (its English), or the told line it used */
  function reasonsOf(r, rows) { if (r.by !== 'bigger') return null;
    const names = (x) => String(x).replace(/[a-z][a-z' ]*/gi, (w) => w).replace(/\b([a-z]+)\b/g, (w) => rows.find((y) => [String(y.name).toLowerCase(), String(y.name).toLowerCase().replace(/s$/, '')].includes(w))?.name.split(' ')[0] ?? w);
    const wo = r.facts.find((f) => f.source?.kind === 'worked out' && f.source.because && !/->/.test(f.source.because));
    if (wo) return { so: names(wo.s), because: names(wo.source.because) };
    const told = r.facts.find((f) => f.source?.line && f.s.toLowerCase().replace(/\.$/, '') === String(r.because).toLowerCase());
    if (told) return { so: told.source.line, because: `I was told "${told.source.line}"${told.source.para ? ` (sentence ${told.source.para})` : ''}` };
    return { so: null, because: names(r.because) }; }
  /* the web dictionary (off by default): a word new to Bigger is looked up, and the entry becomes ONE line, "<word> means <words it knows>.",
     kept apart from the basics and marked unconfirmed until the visitor accepts it. Remove it and Bigger is exactly as before. */
  /* v2: a line only from a synonym; the definition kept apart (older saves picked words from definitions, "Snow means from": dropped) */
  let webLines = (() => { try { return JSON.parse(localStorage.getItem('bigger-web-words') ?? '[]').filter((x) => x.v === 2); } catch { return []; } })();
  const saveWeb = () => { try { localStorage.setItem('bigger-web-words', JSON.stringify(webLines)); } catch { /* private mode */ } };
  /* only synonym lines you ACCEPTED are read: an unconfirmed one never rewrites your question ("rap" stays "rap") */
  const webText = () => webLines.filter((x) => x.ok && x.line).map((x) => x.line).join('\n');
  /* word by word until it resolves, simplest path first: a new word is looked up and I keep its SIMPLEST definition (fewest words
     I don't know); the words of it that I don't know are looked up next, the simplest definitions' words first, until every word
     reaches words I know. WEB_MAX lookups is only a safety net. All of it stays unconfirmed. */
  const WEB_MAX = 12;
  const newWordsIn = (text, seen) => [...new Set(sug.unknown(text).map((u) => u.word.toLowerCase()))].filter((w) => !caseOf.has(w) && !seen.has(w) && /^[a-z']{2,}$/.test(w));
  /* the web research walkthrough: subject and lesson boxes, a switch, and questions that go to all three windows */
  if ($('websubj')) { $('websubj').value = window.WEB_SUBJECT; $('weblesson').value = window.WEB_LESSON; }
  /* the web research subject and lesson (BRAG-style plain lines): the page does only what a lesson line says */
  const webSubj = () => $('websubj')?.value ?? window.WEB_SUBJECT; const webLesson = () => $('weblesson')?.value ?? window.WEB_LESSON;
  const lessonSays = (re) => webLesson().split('\n').some((l) => re.test(l.trim()));
  const webDoes = () => ({ names: lessonSays(/^when i don't know a name, i look it up on the web\.?$/i), words: lessonSays(/^when i don't know a word, i look it up in the dictionary\.?$/i), count: lessonSays(/^when a lookup gives a list, i count it\.?$/i), say: lessonSays(/^when i use a line from the web, i say where it came from\.?$/i),
    more: lessonSays(/^when asked to tell more, i give the next line i have not said\.?$/i), it: lessonSays(/^when asked about it, it is the last name i was asked about\.?$/i), one: lessonSays(/^when i answer, i use one line\.?$/i) });
  const webShapes = () => webSubj().split('\n').map((l) => l.trim()).filter((l) => /\bNAME\b/.test(l) && !l.startsWith('#'));
  const partsWord = (kind) => { for (const l of webSubj().split('\n')) { const m = /^the parts of an? ([a-z]+) are its ([a-z]+)\.?$/i.exec(l.trim()); if (m && m[1].toLowerCase() === kind) return m[2].toLowerCase(); } return null; };
  const sourceOrder = () => webSubj().split('\n').map((l) => /\b(wikipedia|wikidata|dictionary)\b/i.exec(l)?.[1].toLowerCase()).filter(Boolean);
  /* a name found on the web is read as ONE word by Bigger ("wu tang clan" -> Wutangclan), and shown back as its title */
  const tokenOf = (ph) => ph.split(' ').map((w, i) => (i ? w : w[0].toUpperCase() + w.slice(1))).join('');
  const webNames = () => webLines.filter((x) => x.phrase && x.definition).map((x) => ({ ph: x.word, token: tokenOf(x.word), title: x.title }));
  function joinNames(t) { for (const n of webNames()) { const re = new RegExp(n.ph.split(' ').join('[\\s-]+'), 'gi'); t = t.replace(re, n.token); } return t; }
  const showNames = (t) => { let o = String(t); for (const n of webNames()) o = o.replace(new RegExp(`\\b${n.token}\\b`, 'gi'), n.title); return o; };
  /* from a Wikidata find to lines, by the subject's shapes: kinds, and counts of the parts by kind and by job */
  function factLinesOf(name, d) { const shapes = webShapes(); const out = []; const last = (l) => String(l).toLowerCase().split(/\s+/).at(-1).replace(/[^a-z]/g, '');
    const plural = (w) => (/[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : /(s|x|ch|sh)$/.test(w) ? `${w}es` : `${w}s`);
    const kinds = [...new Set(d.kinds.map(last).filter(Boolean))];
    for (const sh of shapes) {
      if (/\bKIND\b/.test(sh)) for (const k of kinds) out.push({ line: sh.replace('NAME', name).replace('KIND', k), from: `Wikidata: ${d.label} is an instance of ${k}` });
      if (/\bNUMBER\b/.test(sh) && d.parts.length) { const tally = new Map(); for (const p of d.parts) for (const j of new Set([...p.jobs, ...p.kinds].map(last).filter((x) => x && x !== 'human'))) tally.set(j, (tally.get(j) ?? 0) + 1);
        const pw = kinds.map(partsWord).find(Boolean); if (pw) tally.set(pw.replace(/s$/, ''), d.parts.length);
        for (const [j, n] of tally) out.push({ line: sh.replace('NAME', name).replace('NUMBER', String(n)).replace('THINGS', n === 1 ? j : plural(j)), n, from: `Wikidata: ${n} of the ${d.parts.length} parts of ${d.label}${pw && j === pw.replace(/s$/, '') ? '' : ` are ${plural(j)}`}` }); } }
    return out; }
  /* names and phrases first ("wu tang clan"): a phrase is the part before "is/are/has" in a line you taught, when the question
     has it, or a run of words I don't know (with one word on each side). Looked up whole, in Wikipedia; the page that fits what
     you taught about it ("a rap group") wins. Its words are then not looked up one by one. */
  function phrasesIn(line) { const q = ` ${line.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ')} `; const out = [];
    for (const r of kb.report) { const m = /^(.+?) (?:is|are|has|have) /i.exec(r.line.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').trim()); const ph = m?.[1].replace(/^(the|a|an) /, ''); if (ph && ph.includes(' ') && q.includes(` ${ph} `)) out.push(ph); }
    const toks = q.trim().split(' '); const unk = new Set(newWordsIn(line, new Set()));
    for (let i = 0; i < toks.length; i++) { if (!unk.has(toks[i])) continue; let j = i; while (j + 1 < toks.length && unk.has(toks[j + 1])) j++; if (j > i) { if (i > 0 && j + 1 < toks.length) out.push(toks.slice(i - 1, j + 2).join(' ')); if (j + 1 < toks.length) out.push(toks.slice(i, j + 2).join(' ')); out.push(toks.slice(i, j + 1).join(' ')); } i = j; }
    return [...new Set(out)].slice(0, 4); }
  async function learnPhrases(line, seen) { const notes = []; if (!webDoes().names) return notes;
    for (const ph of phrasesIn(line)) { if (seen.has(ph) || [...seen].some((x) => x.includes(' ') && x.includes(ph))) continue; seen.add(ph);
      const about = kb.report.filter((r) => r.line.toLowerCase().includes(ph)).flatMap((r) => r.line.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => !ph.split(' ').includes(w) && knownWords.has(w) && w.length > 2);
      const r = await window.Dict.lookupPhrase(ph, about);
      notes.push(r ? { word: ph, phrase: true, definition: r.text, source: r.source, url: r.url, title: r.title, fits: r.fits, depth: 0, parent: null, newWords: [], tried: ['Wikipedia'] } : { word: ph, phrase: true, definition: null, tried: ['Wikipedia'], depth: 0, parent: null, newWords: [] });
      if (r) { webLines.push({ v: 2, word: ph, line: null, source: r.source, url: r.url, definition: r.text, extract: r.extract ?? r.text, pos: r.description, title: r.title, fits: r.fits, qid: r.qid, phrase: true, ok: false, at: new Date().toISOString().slice(0, 10) }); for (const w of ph.split(' ')) seen.add(w);
        /* a list found (Wikidata parts): counted, made into lines by the subject's shapes, read by Bigger through the say-back gate */
        if (r.qid && webDoes().count && sourceOrder().includes('wikidata')) { const d = await window.Dict.wikidata(r.qid); const name = tokenOf(ph);
          if (d) { const made = factLinesOf(name, d); const kept = [], dropped = [];
            for (const f of made) { if (f.n > 10) { dropped.push({ ...f, why: 'numbers over 10 are not read yet' }); continue; } webFacts.push({ line: f.line, from: f.from, url: d.url, phrase: ph }); }
            apply(); for (const f of made.filter((x) => !(x.n > 10))) { const rr = kb.report.filter((x) => x.from === 'chat' && x.line === f.line.replace(/([^.!])$/, '$1.')).at(-1); if (rr?.kept) kept.push(f); else { dropped.push({ ...f, why: rr?.asks?.join(' ') || 'the say-back did not match' }); webFacts = webFacts.filter((x) => x.line !== f.line); } }
            if (dropped.length) apply();
            notes.push({ word: ph, wikidata: true, title: d.label, url: d.url, parts: d.parts.length, kept: kept.map((f) => showNames(f.line)), dropped: dropped.map((f) => `${showNames(f.line)} (${f.why})`), depth: 0, parent: null, newWords: [], tried: ['Wikidata'] }); } }
        break; } }
    return notes; }
  async function learnFromWeb(line) { if (!sug || !window.Dict) return []; const seen = new Set(webLines.map((x) => x.word)); for (const x of webLines) if (x.phrase) for (const w of x.word.split(' ')) seen.add(w);
    const notes = await learnPhrases(line, seen); if (!webDoes().words) { if (notes.length) { saveWeb(); readSubject(); buildSuggester(); renderWeb(); } return notes; }
    let frontier = newWordsIn(line, seen).slice(0, 3).map((w) => ({ w, parent: null, depth: 0, cost: 0 })); for (const x of frontier) seen.add(x.w); let n = 0;
    while (frontier.length && n < WEB_MAX) { frontier.sort((a, b) => a.cost - b.cost || a.depth - b.depth);
      const batch = frontier.splice(0, Math.min(4, WEB_MAX - n)); n += batch.length;
      const got = await Promise.all(batch.map(async (x) => ({ ...x, r: await window.Dict.lookup(x.w, (k) => knownWords.has(k)) })));
      for (const g of got) { const r = g.r;
        /* the simplest definition: fewest words I don't know (and not yet looked up), then the shortest */
        const scored = (r.definitions ?? []).map((d) => ({ ...d, nw: newWordsIn(d.text, seen) })).sort((a, b) => a.nw.length - b.nw.length || a.text.length - b.text.length);
        const best = scored[0]; if (best) { r.definition = best.text; r.pos = best.pos; }
        const inDef = best ? best.nw : [];
        notes.push({ ...r, depth: g.depth, parent: g.parent, newWords: inDef });
        if (r.line || r.definition) webLines.push({ v: 2, word: r.word, line: r.line, source: r.source, url: r.url, definition: r.definition, pos: r.pos, parent: g.parent, ok: false, at: new Date().toISOString().slice(0, 10) });
        for (const w of inDef) { seen.add(w); frontier.push({ w, parent: r.word, depth: g.depth + 1, cost: g.cost + inDef.length }); } } }
    if (notes.length) notes.left = frontier.map((x) => x.w);
    if (notes.some((x) => x.line || x.definition)) { saveWeb(); readSubject(); buildSuggester(); renderWeb(); }
    return notes; }
  function renderWeb() { const box = $('weblearned'); if (!box) return; box.replaceChildren(); if (!webLines.length) { box.hidden = true; return; } box.hidden = false;
    box.append(el('div', 'wlh', `Learned from the web (${webLines.length}). A synonym is only a suggestion until you accept it: your question is never reworded with it. A definition is only quoted when I don't know.`));
    for (const x of webLines) { const row = el('div', `wlr${x.ok ? ' ok' : ''}`); row.dataset.testid = 'web-word'; row.append(el('code', null, x.line ?? `${cap(x.word)}: ${x.definition}`), el('span', 'src', `${x.line ? '' : 'definition, quoted, not read as facts · '}${x.parent ? `a word in "${x.parent}" · ` : ''}${x.ok ? 'accepted' : 'unconfirmed'} · from ${x.source}`));
      if (x.definition) row.title = `${x.source}: ${x.definition}`;
      if (!x.ok) { const a = el('button', 'btn sm', 'Accept'); a.dataset.testid = 'web-accept'; a.onclick = () => { x.ok = true; saveWeb(); readSubject(); buildSuggester(); renderWeb(); }; row.append(a); }
      const rm = el('button', 'btn sm ghost', 'Remove'); rm.dataset.testid = 'web-remove'; rm.onclick = () => { webLines = webLines.filter((y) => y !== x); saveWeb(); readSubject(); buildSuggester(); renderWeb(); }; row.append(rm); box.append(row); } }
  /* the chat so far, fed back in (web research lessons): what each window has already said, and the last name asked about */
  let saidBy = { rag: new Set(), dir: new Set() }; let lastName = null;
  const flat = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
  const nameRe = (n) => new RegExp(n.ph.split(' ').join('[\\s-]*'), 'i');
  /* every line Bigger holds about a name: what it kept from your text and from the web, in the order it learned them */
  const heldAbout = (n) => [...new Set([...kb.report.filter((x) => x.kept !== false && new RegExp(`\\b${n.token}\\b`, 'i').test(x.line)).map((x) => x.line), ...webFacts.filter((f) => f.phrase === n.ph).map((f) => f.line)])];
  async function turn(line, mood = 'question', sides = ['rag', 'brag', 'dir']) {
    line = line.trim(); if (!line || !kb) return; asked.add(line); const c0 = usableCfg(); const cfg = c0?.skip ? null : c0;
    /* how the line was heard, by the subject's listening lines: one question per line, "explain it" asks for the reasons */
    const webNotes = $('webon')?.checked ? await learnFromWeb(line) : [];
    const h = hearLine(line, mood); let q = h.q; mood = h.mood; lastAsked = q;
    /* web research lessons: the chat is the context. "Tell me more" gives the next line not said yet; "it" is the last name asked about */
    const web = $('webon')?.checked ? webDoes() : {}; const bubble = [];
    if (!flat(line).includes(flat(showNames(q).replace(/[.!?\s]+$/, '')))) bubble.push(h.note);
    for (const n of webNames()) { const m = nameRe(n).exec(line); if (m) bubble.push(`"${m[0]}" is ${n.title}, one name from the web`); }
    const tm = web.more ? /^(?:(?:please |can you )?tell me )?more(?: about (.+?))?[.?!\s]*$/i.exec(line.trim()) : null; let tellMore = null;
    if (tm) { tellMore = (tm[1] && webNames().find((n) => nameRe(n).test(tm[1]))) || (!tm[1] ? lastName : null); if (tellMore) { q = `What is ${tellMore.token}?`; bubble.push(`tell more: the next line about ${tellMore.title} not said yet in this chat`); } }
    if (!tellMore && web.it && lastName && /\b(it|they|them)\b/i.test(q) && !webNames().some((n) => new RegExp(`\\b${n.token}\\b`, 'i').test(q))) { q = q.replace(/\b(it|they|them)\b/i, lastName.token); bubble.push(`"it" is ${lastName.title}, the last name you asked about`); }
    lastName = webNames().find((n) => new RegExp(`\\b${n.token}\\b`, 'i').test(q)) ?? lastName;
    const on = (id) => sides.includes(id) && laneBody(id);
    const scrollLane = (id) => { const b = laneBody(id); if (b) b.scrollTop = b.scrollHeight; };
    const qbs = sides.filter(on).filter((id) => id !== 'brag' || cfg).map((id) => { const b = laneBody(id); b.querySelector('.empty')?.remove(); const qb = el('div', 'q', line); b.append(qb); for (const x of bubble.filter(Boolean)) qb.append(el('span', 'mood', ` · ${x}`)); return qb; });
    const skipNote = c0?.skip ? { warn: c0.skip } : null; const mode = $('llmmode').value;
    const pending = (name, big, id) => { const c = card(name, big); c.lane = id; if (on(id)) { laneBody(id).append(c.el); scrollLane(id); } return c; };
    const done = (c) => { c.el.classList.remove('pending'); scrollLane(c.lane); };
    if (!cfg && on('brag') && !laneBody('brag').querySelector('.nollm')) { const n = el('div', 'told nollm'); n.append(el('div', 'who', 'BRAG + LLM'), el('div', null, 'No LLM chosen, so this window waits. Pick a model with the Model chip above. Bigger\'s own answer is in BRAG, no LLM.')); laneBody('brag').append(n); scrollLane('brag'); }
    const dc = pending('Bigger', true, 'dir'), rc = cfg && on('brag') ? pending('Bigger → LLM', true, 'brag') : null, pc = pending(cfg ? 'Search → LLM' : 'Search', false, 'rag');
    if (!on('rag')) pc.skip = true;

    /* retrieval, both sides (real work, timed): RAG searches the sentences; Bigger finds facts by logic */
    let t = performance.now(); const p = await ragSearch(q);
    if (tellMore) { const next = p.found.flatMap((x) => x.chunk.text.split(/(?<=[.!?])\s+/)).find((x) => ![...saidBy.rag].some((y) => flat(y).includes(flat(x)) || flat(x).includes(flat(y)))); p.answer = next ?? null; }
    if (p.answer) saidBy.rag.add(p.answer); const pF = ragFacts(p); const pFind = performance.now() - t; const pClash = p.found.filter((x) => D.check(kb, x.chunk).clash).length;
    t = performance.now();
    /* how Bigger heard the line (the listening lines): a request is never told to the engine; it becomes the
       question its lesson line names ("find X" -> "Where is X?") or a list of every X Bigger holds. Asking never changes what Bigger holds. */
    const heard = mood === 'request' ? B.listening.listen(q, hearing, { world: kb.world.W, run: (x) => { const e = B.engine.execute(x, B.brain, kb.world.W); const a = B.answering.answer(e, policies, x); return { said: a.applied?.length ? a.said : e.said, why: e.why, asks: a.asks ?? [] }; } }) : null;
    const bq = heard?.asked ?? `${q.replace(/[.!?\s]+$/, '')}?`; let bqUsed = bq; const listed = heard && !heard.asked ? heard : null;
    let r = D.biggerRetrieve(kb, bq); r.missing ??= []; if (listed) r.missing = [];
    /* "why ...": a reason Bigger was told comes first (engine step 31); otherwise the reasons are its own chain */
    let toldWhy = null; if (h.whyQ) { const rw = D.biggerRetrieve(kb, h.whyQ); if (rw.by === 'bigger' && rw.answer) { toldWhy = h.whyQ; r = rw; r.missing ??= []; h.reasons = null; } }
    if (heard) for (const qb of qbs) qb.append(el('span', 'mood', ` · request${heard.asked ? `, asked as "${heard.asked}"` : ''}, never taught`));
    const made = new Set(r.facts.filter((f) => f.source?.kind === 'read').map((f) => f.s)); if (made.size) { r.facts = r.facts.filter((f) => !made.has(f.s)); r.lines = (r.lines ?? []).filter((x) => !made.has(x)); if (made.has(r.answer)) r.answer = null; } let skipped = [];
    if (toldWhy) bqUsed = toldWhy;
    if (r.missing.length && !listed && more.withoutNew) { const bq2 = bq.replace(new RegExp(`\\b(${r.missing.map((x) => x.replace(/[^a-z0-9']/gi, '')).join('|')})\\b`, 'gi'), ' ').replace(/\s+/g, ' ').replace(/\s+\?/, '?'); const r2 = D.biggerRetrieve(kb, bq2); r2.missing ??= [];
      if (!r2.missing.length && (r2.by === 'bigger')) { skipped = r.missing; Object.assign(r, r2); bqUsed = bq2; } }
    const w = r.missing.length || listed ? null : worded(bqUsed); const rF = bragFacts(r); const rFind = performance.now() - t;
    /* cards: both sides' facts carry row IDs the same way; the answerer picks card, IDs and fields; code fills the values */
    const rows = records() ?? []; const C = window.Cards; const rules = rows.length ? C.rules(rows) : null;
    const pFT = C.tag(pF, rows), rFT = C.tag(rF, rows); const idsOf = (fs) => [...new Set(fs.flatMap((f) => C.idsIn(f, rows)))];
    const cards = {}; const cardFor = (c, pick, offered, path, who, side) => { if (!rows.length || !pick) return; const f = C.fill(pick, rows, offered); cards[side] = { pick, filled: { card: f.card, items: f.items.map(({ id, name, fields }) => ({ id, name, fields })), errors: f.errors, notes: f.notes } }; c.ui(C.render(f, showRow, path), pick, f, who); };
    const knowsNot = r.by !== 'bigger' && /don't know/i.test(r.asked?.said ?? '');
    const listedSaid = listed && !/don't know/i.test(listed.said ?? '') ? listed.said.split(', ').map((n) => (records() ?? []).find((x) => String(x.name).toLowerCase() === n)?.name ?? n).join(', ') : null;
    const asksBack = w?.asks.length && w.applied.some((l) => /clash|place changes/i.test(l)) ? w.asks[0] : null;
    let raw = listedSaid ?? asksBack ?? (r.missing.length || knowsNot ? null : w ? (w.said || (w.asks.length ? w.asks[0] : null)) : r.answer);
    if (tellMore) { const next = heldAbout(tellMore).find((x) => !saidBy.dir.has(flat(x))); raw = next ?? `That is all I hold about ${tellMore.token}.`; r.missing = []; h.reasons = null; }
    /* what was said: the answer, and a held line it came from (it has the answer and a word of the question: "10" from "Wu-Tang Clan has 10 members.") */
    if (raw != null) { saidBy.dir.add(flat(raw)); const qw = (q.toLowerCase().match(/[a-z]{3,}/g) ?? []).map((x) => x.replace(/s$/, ''));
      for (const n of webNames()) for (const l of heldAbout(n)) if (flat(l).includes(flat(raw)) && (flat(raw).length >= 6 || qw.some((x) => l.toLowerCase().includes(x) && !n.token.toLowerCase().includes(x)))) saidBy.dir.add(flat(l)); }
    const rs = tellMore ? null : reasonsOf(r, rows); const dot = (x) => `${cap(x)}`.replace(/([^.!?])$/, '$1.');
    const why = h.reasons && raw != null && rs ? (h.reasons === 'why' && rs.so ? `${rs.so} Because ${rs.because}.` : `${dot(raw)}${rs.so ? ` ${rs.so}` : ''} Because ${rs.because}.`) : null;
    const guess = skipped.length && raw != null ? `Reading it without ${skipped.map((x) => `"${x}"`).join(', ')}, a word I was not taught: ` : '';
    /* when Bigger does not know, it still says what it holds about a word of the question: its "X means Y." line (from the web: marked) */
    const chainOf2 = (w) => { const out = []; const walk = (p) => { for (const y of webLines.filter((z) => z.parent === p)) { out.push(y.word); walk(y.word); } }; walk(w); return out; };
    const defLines = raw == null ? webLines.filter((x) => x.definition && !x.parent && new RegExp(`(^|[^a-z'])${x.word}(?![a-z'])`, 'i').test(line)).map((x) => `${x.source} says (unconfirmed): ${x.phrase ? `${x.title}${x.fits?.length ? ` (fits what you taught: ${x.fits.join(', ')})` : ''}` : `${cap(x.word)}${x.pos ? ` (${x.pos})` : ''}`}: ${x.definition.replace(/([^.!?])$/, '$1.')}${chainOf2(x.word).length ? ` (I looked up the words in it too: ${chainOf2(x.word).join(', ')}.)` : ''}`) : [];
    const meantLines = raw == null ? more.means.filter(([a]) => new RegExp(`(^|[^a-z'])${a}(?![a-z'])`, 'i').test(line)).map(([a, b]) => { const wl = webLines.find((x) => x.word === a); return `${cap(a)} means ${b}${wl ? ` (from ${wl.source}${wl.ok ? '' : ', unconfirmed'})` : ''}.`; }) : [];
    const suggestLines = raw == null ? webLines.filter((x) => x.line && !x.ok && new RegExp(`(^|[^a-z'])${x.word}(?![a-z'])`, 'i').test(line)).map((x) => `${cap(x.word)} might mean ${x.line.replace(/^.*? means /i, '').replace(/\.$/, '')} (a synonym from ${x.source}, unconfirmed; accept it under Words to use it).`) : [];
    const heldNote = `${suggestLines.length ? ` ${suggestLines.join(' ')}` : ''}${meantLines.length ? ` All I hold about it: ${meantLines.join(' ')}` : ''}${defLines.length ? ` ${defLines.join(' ')}` : ''}`;
    const said0 = raw != null ? `${guess}${why ?? (guess && rs?.so ? `${dot(raw)} ${rs.so}` : cap(raw))}` : listed ? `I don't know (${listed.why}).` : knowsNot ? `I don't know (${r.asked.because || 'not told'}).` : r.missing.length ? `I don't know. No fact I hold mentions ${r.missing.map((x) => `"${x}"`).join(', ')}.` : 'I don\'t know.';
    const usedWeb = webFacts.filter((f) => (r.facts ?? []).some((x) => x.source?.line === f.line || String(x.s ?? '').toLowerCase().includes(tokenOf(f.phrase).toLowerCase())));
    const webNote = usedWeb.length && raw != null && webDoes().say ? ` (from Wikidata, unconfirmed: ${[...new Set(usedWeb.map((f) => f.url))].join(' ')})` : '';
    const tmNote = tellMore && webDoes().say && raw && webFacts.some((f) => f.line.replace(/([^.!])$/, '$1.') === raw.replace(/([^.!])$/, '$1.')) ? ` (from Wikidata, unconfirmed: ${webFacts.find((f) => f.phrase === tellMore.ph)?.url})` : '';
    /* "When I answer, I use one line.": what I don't know is said in one line, with the first thing I found, not all of it */
    const said = showNames(raw == null ? (web.one ? `${said0}${defLines[0] ? ` ${defLines[0]}` : suggestLines[0] ? ` ${suggestLines[0]}` : ''}` : `${said0}${heldNote}`) : `${said0}${tellMore ? tmNote : webNote}`);
    const bFacts = rF.map((x) => ({ s: x, src: (r.facts.find((f) => f.s === x) ?? {}).source }));
    const chainOf = (because) => String(because ?? '').split(':')[0].replace(/\s*->\s*thing\b/, '').replace(/->/g, '→');
    /* the thinking line is a replay at reading speed (display only; the real time is shown when done). One line per
       understanding step; the detail (each fact) goes straight into the opened chain without a pause. */
    /* words of a line as a visitor would write them: names from the table keep their capitals; "leo, buy" -> "Leo and buy" */
    const andList = (ws) => (ws.length > 1 ? `${ws.slice(0, -1).join(', ')} and ${ws.at(-1)}` : ws[0] ?? '');
    const wordsOf = (text) => andList(D.terms(text).map((x) => (records() ?? []).find((y) => String(y.name).toLowerCase() === x)?.name ?? x)) || 'the question';
    /* the thinking line, high level (owner Dec 4): 3 or 4 plain sentences of what Bigger is doing, built from this turn's data.
       Every detail (each fact, the chain, the subject lines) goes quietly into the chain that opens on click. */
    const bragSteps = async (c) => { const say = async (text, who = 'bigger') => { c.step(text, who); await pause(pace()); }; const note = (text, who = 'bigger') => c.step(text, who, true);
      for (const n of webNotes.filter((x) => !x.parent && !x.wikidata)) await say(n.phrase ? `Looking up "${n.word}" on the web as one name.` : `Looking up "${n.word}" on the web, word by word until it resolves (simplest definitions first).`, 'search');
      for (const n of webNotes) { const pre = `${'  '.repeat(n.depth)}${n.parent ? `↳ in "${n.parent}": ` : ''}`;
        if (n.wikidata) { note(`Wikidata: ${n.title} has ${n.parts} parts. Lines I made and kept: ${n.kept.join(' ') || 'none'}${n.dropped.length ? ` Not kept: ${n.dropped.join('; ')}` : ''}`, 'search'); continue; }
        if (n.phrase) { note(n.definition ? `"${n.word}" as one name: ${n.title} · ${n.source}, unconfirmed${n.fits?.length ? `. Fits what you taught: ${n.fits.join(', ')}` : ''}. ${n.definition}` : `"${n.word}" as one name: no page found (tried Wikipedia)`, 'search'); continue; }
        note(n.definition || n.line ? `${pre}${n.word}${n.form ? ` (as "${n.form}")` : ''}: ${n.definition ?? ''}${n.line ? ` (synonym: ${n.line})` : ''} · ${n.source}, unconfirmed${n.newWords.length ? `. New to me: ${n.newWords.join(', ')}` : ''}` : `${pre}${n.word}: no entry (tried ${n.tried.join(', ')})`, 'search'); }
      if (webNotes.length) { const none = webNotes.filter((x) => !x.definition && !x.line).map((x) => x.word);
        note(webNotes.left?.length ? `Stopped after ${WEB_MAX} lookups (a safety net). Still new to me: ${[...webNotes.left, ...none].join(', ')}.` : none.length ? `Resolved except ${none.join(', ')}: no dictionary entry.` : 'Resolved: every word of these definitions is one I know or have just looked up.', 'search'); }
      await say('Understanding the question.');
      if (h.heard) note(`I heard: ${h.heard}`); if (heard) note(`A request (${heard.because}).${heard.asked ? ` I ask: ${heard.asked}` : ''}`);
      if (skipped.length) note(`I was not taught ${skipped.map((x) => `"${x}"`).join(', ')}, so I read the question without it.`);
      await say(`Finding what I know about ${wordsOf(bqUsed)}.`);
      for (const f of r.facts) note(`I know: ${f.s}`); for (const x of r.keptOut) note(`I keep out: ${x.line}`);
      if (r.missing.length) await say(`I know nothing about ${r.missing.map((x) => `"${x}"`).join(', ')}, so I won't guess.`);
      else if (r.by === 'bigger') { await say('Working it out.'); note(`Because ${rs?.because ?? r.because}.`); note(`So: ${rs?.so ?? r.answer}`); }
      else await say(knowsNot ? 'Nobody told me that.' : 'I can not work it out, so I give the closest fact I know.');
      if (w) { await say('Putting it in words.'); for (const l of w.applied) note(`My subject says: ${l}`); } };

    /* BRAG direct: no LLM, 0 tokens */
    const dg = asksBack ? 'asks' : grade(line, raw);
    const runDirect = async () => { await bragSteps(dc); dc.step('Filling the card from the table by ID', 'code', true); await typeIn(dc, said); dc.stop(rFind);
      dc.set(said, dg, [ms(rFind), '0 LLM tokens', r.by === 'bigger' ? `because ${r.because}` : r.missing.length ? 'does not know' : `${r.facts.length} facts`, ...(w?.asks ?? []).map((x) => ({ warn: `Bigger asks: ${x}` })), ...(w?.guesses ?? []).map((x) => `reading: ${x}`), w ? `worded by: ${w.applied.join(' ')}` : null, cfg ? null : skipNote], () => proof(r, null, w), raw == null, bFacts);
      const dPick = listedSaid ? { answer: said, card: 'list', ids: C.idsIn(listedSaid, rows), fields: C.pickByCode(r, null, q, rows).fields } : C.pickByCode(r, raw ?? null, q, rows); cardFor(dc, dPick, null, r.by === 'bigger' ? chainOf(r.because).split(' → ').map((x) => x.replace(/^in /, '').trim()).filter((x) => x && !/\s(can|has)\s/.test(x)).map((x) => rows.find((y) => [String(y.name).toLowerCase(), String(y.name).toLowerCase().replace(/s$/, '')].includes(x))?.name ?? x) : [], 'code (no LLM)', 'direct');
      done(dc); lastTx = { question: q, answer: raw ?? null, by: r.by, facts: r.facts.map((f) => ({ fact: f.s, source: f.source.kind === 'paragraph' ? `paragraph ${f.source.para}` : f.source.kind, because: f.source.because ?? f.because ?? null })) }; if ($('txon').checked) transformInto(dc.el, lastTx); };

    /* the answer step for each side, streamed; both sides in parallel (the browser model takes one at a time) */
    let pLLM = null, rLLM = null, pAns = p.answer, rAns = raw, pMs = pFind, rMs = rFind;
    const ask1 = async (c, facts, draft) => { if (!cfg || !facts.length || c.skip) return null; c.tok.up = Math.ceil((window.LLM.MODES[mode].length + facts.join(' ').length + line.length) / 4);
      c.step(`${mode === 'rephrase' ? 'Rewording the answer' : 'Writing the answer'} with ${(cfg.model || cfg.kind).split('-Instruct')[0]}.`, 'llm'); c.step(`It reads ${facts.length} ${c === pc ? 'sentences' : 'facts'} and nothing else.`, 'llm', true);
      const x = await side(cfg, C.tag(facts, rows), line, draft, (text) => { c.stream(text); c.tok.down = Math.ceil(text.length / 4); }, rules);
      if (x && !x.error) { if (x.inTok != null) c.tok.up = x.inTok; if (x.outTok != null) c.tok.down = x.outTok; c.step(x.pick ? `Picked card "${x.pick.card}", IDs ${x.pick.ids.join(', ') || 'none'}, fields ${x.pick.fields.join(', ') || 'none'}` : `Wrote: ${x.raw}`, 'llm', true); } else if (x?.error) c.step(`The LLM failed: ${x.error}`, 'llm'); return x; };
    const runRag = async () => { const t1 = performance.now(); pc.step(`Searching the sentences for ${andList(D.terms(q).map((x) => `"${x}"`)) || 'the question'}.`, 'search'); pc.step(`How: ${p.how}`, 'search', true); await pause(pace());
      pc.step(p.found.length ? `Found ${p.found.length} similar sentence${p.found.length === 1 ? '' : 's'}.` : 'No sentence shares a word with the question.', 'search'); for (const x of p.found) pc.step(`Found (score ${x.score.toFixed(2)}): ${x.chunk.text}`, 'search', true); await pause(pace());
      pLLM = await ask1(pc, pF, p.answer); pMs = pFind + (pLLM?.ms ?? 0);
      const ok = pLLM && !pLLM.error; pAns = ok ? pLLM.text : p.answer; const shown = pAns ?? (ok ? 'I don\'t know.' : null);
      if (!ok) { if (p.found.length) pc.step('Picking the closest sentence.', 'search'); pc.step(p.answer ? `Closest: ${p.answer}` : 'No sentence fits.', 'search', true); await pause(pace()); if (shown) await typeIn(pc, shown); }
      pc.stop(ok ? pMs : pFind);
      pc.set(shown, grade(line, pAns), [ms(ok ? pMs : pFind), tokLine(pLLM, p.tokens), `${p.found.length} passages`, pLLM?.error ? { warn: `LLM failed: ${pLLM.error}. Shown without it.` } : null, pLLM?.perr ? { warn: `LLM card JSON: ${pLLM.perr}` } : null, ok ? `before the LLM: "${p.answer ?? 'none'}"` : null, pClash ? { warn: `${pClash} disagree with Bigger's facts` } : null, skipNote], () => howRag(p, pLLM), pAns == null, pF.map((x) => ({ s: x })));
      if (ok) { pc.step('Filling the card from the table by ID', 'code', true); cardFor(pc, pLLM.pick, idsOf(pF), [], 'the LLM, from passages', 'rag'); } done(pc); };
    const runBrag = async () => { if (!rc) return; const t1 = performance.now(); await bragSteps(rc);
      rLLM = await ask1(rc, rF, raw); rMs = rFind + (rLLM?.ms ?? 0);
      const ok = rLLM && !rLLM.error; rAns = ok ? rLLM.text : raw; const shown = ok ? rLLM.text ?? 'I don\'t know.' : said; if (!ok) await typeIn(rc, shown);
      rc.stop(rMs);
      rc.set(shown, !ok && asksBack ? 'asks' : grade(line, rAns), [ms(rMs), tokLine(rLLM, Math.ceil(rF.join(' ').length / 4)), `${rF.length} facts`, rLLM?.error ? { warn: `LLM failed: ${rLLM.error}. Shown without it.` } : null, rLLM?.perr ? { warn: `LLM card JSON: ${rLLM.perr}` } : null, ok ? `before the LLM: "${raw ?? 'I don\'t know'}"` : null], () => proof(r, rLLM, w), rAns == null, bFacts);
      rc.step('Filling the card from the table by ID', 'code', true); if (ok) cardFor(rc, rLLM.pick, idsOf(rF), [], 'the LLM, from Bigger\'s facts', 'brag'); else cardFor(rc, C.pickByCode(r, raw ?? null, q, rows), null, [], 'code (no LLM)', 'brag'); done(rc); };
    if (cfg?.kind === 'webllm') { await Promise.all([runDirect(), runRag().then(runBrag)]); } else await Promise.all([runDirect(), runRag(), runBrag()]);

    const llmOut = (x) => x ? (x.error ? { error: x.error, prompt: x.sent } : { text: x.raw, prompt: x.sent, tokens: (x.inTok ?? 0) + (x.outTok ?? 0) }) : null;
    const pTok = pLLM && !pLLM.error ? (pLLM.inTok ?? 0) + (pLLM.outTok ?? 0) : p.tokens; const rTok = rLLM && !rLLM.error ? (rLLM.inTok ?? 0) + (rLLM.outTok ?? 0) : Math.ceil(rF.join(' ').length / 4);
    last = { q: line, asked: q, reasons: h.reasons, skipped, mood, cards, search: p.how, rag: { answer: pAns, ownAnswer: p.answer, llm: llmOut(pLLM), facts: pF, ms: pMs }, brag: { answer: rAns, ms: rMs, direct: { answer: raw, ms: rFind, tokens: 0, subjectLines: w?.applied ?? [], asks: w?.asks ?? [], readings: w?.guesses ?? [], engineSaid: r.answer ?? null }, by: r.by, because: r.because ?? null, llm: llmOut(rLLM), facts: r.facts.map((f) => ({ fact: f.s, source: f.source })), keptOut: r.keptOut.map((x) => ({ line: x.line, clash: x.clash, replacedBy: x.replacedBy ?? null })), missing: r.missing ?? [] } };
    if (on('rag')) tally(score.rag, grade(line, pAns), pTok, pClash, pMs); if (rc || (!cfg && on('dir'))) tally(score.ret, !(rLLM && !rLLM.error) && asksBack ? 'asks' : grade(line, rAns), rTok, 0, rMs); if (on('dir')) tally(score.dir, dg, 0, 0, rFind); renderScore();
  }
  /* the exact prompt one side sent, for the proof */
  const promptBox = (llm) => { const d = el('div', 'sent'); d.append(el('div', 'tag', `Exact prompt sent, mode "${llm.mode}" (the same template for RAG and BRAG)`)); d.append(el('pre', null, `SYSTEM: ${llm.sent.system}\n\nUSER: ${llm.sent.user}`)); return d; };
  const tokLine = (r, est) => r && !r.error ? `${r.inTok ?? '?'} in + ${r.outTok ?? '?'} out tokens` : est ? `~${est} tokens an LLM would read` : '0 LLM tokens';
  const ms = (v) => ({ time: v < 0.1 ? 'under 0.1 ms' : v < 1 ? `${v.toFixed(2)} ms` : v < 1000 ? `${v.toFixed(1)} ms` : `${(v / 1000).toFixed(2)} s` });
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  function tally(s, g, tokens, clashes, took) { s.ms += took; s.asked++; s.tokens += tokens; s.clashes += clashes; if (g) { s.graded++; s[g === 'asks' ? 'missed' : g]++; } }

  /* one chat reply: who, the answer, time and tokens; everything else (facts, notes, proof) opens with the steps from the thinking line */
  function card(name, big) {
    const c = el('div', `card reply pending${big ? ' bg' : ''}`); const who = el('div', 'who'); who.append(el('span', 'name', name)); c.append(who);
    const live = el('div', 'live'); const spin = el('span', 'spin', '✻'); const verb = el('span', 'verb', 'Starting…'); const tick = el('span', 'tick'); live.append(spin, verb, tick);
    const steps = el('div', 'steps'); live.title = 'Show every step'; live.setAttribute('role', 'button'); live.tabIndex = 0; live.dataset.testid = 'thinking-line';
    const flip = () => { steps.classList.toggle('open'); live.classList.toggle('open'); d.hidden = !steps.classList.contains('open'); if (!d.hidden && !inner.dataset.filled) { inner.dataset.filled = '1'; how().forEach((n) => inner.append(n)); } }; live.onclick = flip; live.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
    /* the details (facts used, card JSON, passages, prompt) open with the steps from the thinking line: no separate dropdown */
    const d = el('div', 'how'); d.hidden = true; d.append(el('div', 'tag', 'Details')); let how = () => []; const inner = el('div', 'inner'); d.append(inner);
    const ans = el('div', 'ans none', ''); const m = el('div', 'meta'); c.append(live, steps, d, ans, m);
    /* Claude Code-style live line: a turning glyph, a verb, and a ticker (elapsed · ↑ tokens in · ↓ tokens out) */
    const GLYPHS = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢']; let g = 0; const t0 = performance.now(); const tok = { up: 0, down: 0 };
    const fmt = (msv) => (msv < 1000 ? `${Math.round(msv)}ms` : `${(msv / 1000).toFixed(1)}s`); const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
    const paint = (msv) => { tick.textContent = `(${fmt(msv)}${tok.up || tok.down ? ` · ↑ ${k(tok.up)} · ↓ ${k(tok.down)} tokens` : ''})`; };
    const timer = setInterval(() => { g = (g + 1) % GLYPHS.length; spin.textContent = GLYPHS[g]; paint(performance.now() - t0); }, 110);
    let cur = null; const doneStep = () => { if (cur) { cur.className = 'st ok'; cur.firstChild.textContent = '✓'; } };
    return { el: c, tok,
      say(v) { verb.textContent = v; },
      /* the answer card, and its pick as JSON in the details */
      ui(node, pick, filled, who) { ans.after(node); const b = el('div', 'pickbox'); b.append(el('div', 'tag', `Card picked by ${who}: card, IDs and fields only. Values were filled by code from the table, by ID.`), el('pre', null, JSON.stringify(pick, null, 1)));
        if (filled.errors.length) b.append(el('div', 'warn', `${filled.errors.length} error${filled.errors.length > 1 ? 's' : ''}: ${filled.errors.join('; ')}`)); else b.append(el('div', 'fs', 'Every ID and field exists in the table.'));
        d.insertBefore(b, inner); },
      step(text, whoBy = 'bigger', quiet = false) { if (quiet) { const d0 = el('div', 'st ok sub'); d0.append(el('span', 'sti', '·'), el('span', `who2 ${whoBy}`, whoBy), el('span', null, text)); steps.append(d0); return; }
        doneStep(); cur = el('div', 'st run'); cur.append(el('span', 'sti', '•'), el('span', `who2 ${whoBy}`, whoBy), el('span', null, text)); steps.append(cur); steps.scrollTop = steps.scrollHeight; if (!live.classList.contains('done')) verb.textContent = text; },
      stream(text) { ans.className = 'ans'; ans.textContent = text; },
      stop(realMs) { doneStep(); clearInterval(timer); live.classList.add('done'); spin.textContent = '✓'; verb.textContent = `${steps.children.length} steps`; const real = realMs ?? performance.now() - t0; tick.textContent = `· ${fmt(real)} real${tok.up || tok.down ? ` · ↑ ${k(tok.up)} ↓ ${k(tok.down)}` : ''}`; live.title = `Show every step. Real time ${fmt(real)}${pace() ? '; the line was replayed slowly so you can read it' : ''}.`; },
      set(answer, g, meta, h, none = false, facts = null) { how = h; if (g) who.append(el('span', `badge ${g}`, LABEL[g]));
      ans.className = `ans${answer == null || none ? ' none' : ''}`; ans.textContent = answer ?? 'No sentence found.';
      const notes = el('div', 'notes');
      for (const x of meta) { if (!x) continue; if (x.time) m.append(el('span', 'time', `⏱ ${x.time}`)); else if (x.warn) m.append(el('span', 'warn', x.warn)); else if (/tokens$/.test(x)) m.append(el('span', null, x)); else notes.append(el('div', null, x)); }
      if (notes.children.length) d.insertBefore(notes, inner);
      if (facts) { const fl = el('div', 'cfacts'); fl.append(el('div', 'tag', `Facts used (${facts.length})`)); if (!facts.length) fl.append(el('div', 'fs', 'none')); for (const f of facts) { const row = el('div', 'cf'); row.append(el('span', null, f.s)); if (f.src) row.append(el('span', `chip ${f.src.kind.replace(' ', '-')}`, f.src.kind === 'paragraph' ? `¶${f.src.para}` : f.src.kind)); fl.append(row); } d.insertBefore(fl, inner); } } };
  }
  const pass = (r, drop, extra) => { const p = el('div', `pass${drop ? ' drop' : ''}`); p.append(el('div', 'tag', `passage ${r.chunk.id} · score ${r.score.toFixed(2)}${extra ? ' · ' + extra : ''}`)); p.append(el('div', 't', r.chunk.text)); return p; };
  function howRag(p, llm) {
    const out = []; if (llm && !llm.error) out.push(el('div', null, `The LLM read these passages and wrote: "${llm.raw}" (${ms(llm.ms).time})`)); if (llm?.sent) out.push(promptBox(llm));
    out.push(el('div', null, p.found.length ? `Top ${p.found.length} passages, ${p.how}. The reader picked the best sentence from passage ${p.from}.` : 'No passage shares a word with the question.'));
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
  function proof(r, llm, w) {
    const out = [];
    /* the turn as a sequence: who asked whom, and what came back */
    const seq = el('div', 'seq'); const msg = (a, b, text, cls = '') => { const row = el('div', `sq ${cls}`); row.append(el('span', 'sa', a), el('span', 'arrow', '→'), el('span', 'sa', b), el('span', 'sm', text)); seq.append(row); };
    msg('User', 'Bigger', `"${r.asked.question}"`);
    msg('Bigger', 'Facts', `look up ${D.terms(r.asked.question).length} words${r.extra.length ? ` + ${r.extra.length} group words` : ''}`);
    msg('Facts', 'Bigger', `${r.facts.length} facts${r.keptOut.length ? `, ${r.keptOut.length} kept out` : ''}`, 'back');
    if (r.by === 'bigger') msg('Bigger', 'Answer', `composes "${r.answer}"`, 'end');
    else if (r.missing.length) msg('Bigger', 'Answer', `"I don't know" (no fact mentions ${r.missing.join(', ')})`, 'end');
    else msg('Bigger', 'Answer', `best matching fact`, 'end');
    if (llm && !llm.error) { msg('Bigger', 'LLM', 'its answer + facts + question'); msg('LLM', 'Answer', `"${llm.raw}"`, 'end'); }
    out.push(seq);
    const step = (n, title, body) => { const s = el('div', 'step'); const h = el('div', 'sh'); h.append(el('span', 'sn', `${n}.`), ' ', el('span', null, title)); s.append(h); for (const b of body) s.append(b); out.push(s); };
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
    else step(n, 'Answer, the best matching fact', [el('div', 'pl', r.answer ?? '(none)'), el('div', 'fs', 'Bigger could not compose this one itself; the facts above are everything the answer step saw.')]);
    if (w) step(n + 1, 'Worded by the answering subject (no LLM)', [el('div', 'pl', `Engine said "${r.answer}"; the subject says "${w.said || w.asks.join(' ')}"`), ...w.applied.map((l) => el('div', 'subj-lines', l))]);
    if (llm?.sent) step(n + (w ? 2 : 1), llm.error ? `LLM wording failed: ${llm.error}` : 'Worded by the LLM, from the context above only', [...(llm.error ? [] : [el('div', 'pl', `"${llm.raw}" (${ms(llm.ms).time})`)]), promptBox(llm)]);
    return out;
  }
  function renderScore() {
    const box = $('score'); box.replaceChildren();
    for (const [k, name] of [['rag', llmCfg() ? 'RAG + LLM' : 'RAG'], ['ret', llmCfg() ? 'BRAG + LLM' : 'BRAG'], ...(llmCfg() ? [['dir', 'BRAG, no LLM']] : [])]) { const s = score[k]; const side = el('div', 'side'); const h = el('h3', null, name); if (k !== 'rag') h.style.color = 'var(--bigger)'; side.append(h);
      if (!s.asked) { side.append(el('div', 'empty', 'Ask a question to start the score.')); box.append(side); continue; }
      const nums = el('div', 'nums'); const n = (cls, v, l) => { const d = el('div', cls); d.append(el('b', null, String(v))); d.append(document.createTextNode(l)); nums.append(d); };
      if (s.graded) { n('g', s.right, 'right'); n('w', s.wrong, 'wrong'); n('m', s.missed, 'missed'); } else n('', s.asked, 'asked');
      n('', s.tokens, llmCfg() ? 'LLM tokens' : 'LLM tokens (est.)'); n('', ms(s.ms / s.asked).time, 'avg per turn'); if (k === 'rag') n('m', s.clashes, 'passages Bigger disagrees with'); side.append(nums); box.append(side); }
  }

  /* ---------- the answer step settings ---------- */
  const store = (() => { try { return JSON.parse(localStorage.getItem('bigger-rag-llm') ?? 'null'); } catch { return null; } })();
  function llmCfg() { const k = $('llmkind').value; if (k === 'none') return null;
    if (k === 'webllm') return { kind: k, model: $('wlmodel').value, onProgress };
    if (k === 'agent') return { kind: k, model: 'Claude in Chrome' };
    return { kind: k, base: $('apibase').value.trim(), model: $('apimodel').value.trim(), key: $('apikey').value.trim() }; }
  const llmName = () => { const k = $('llmkind').value; return k === 'none' ? 'No LLM' : k === 'agent' ? `Claude in Chrome · ${$('llmmode').value}` : `${k === 'webllm' ? $('wlmodel').value.split('-Instruct')[0] + (window.LLM.webllmReady() ? '' : ' (not loaded)') : $('apimodel').value || k} · ${$('llmmode').value}`; };
  function onProgress(f, text) { $('wlbar').style.width = `${Math.round(f * 100)}%`; $('wltext').textContent = text; }
  $('llmclose').onclick = () => { for (const x of document.querySelectorAll('.lcfg')) x.hidden = true; };
  function showLLM() { const k = $('llmkind').value; $('wlbox').hidden = k !== 'webllm'; $('agentbox').hidden = k !== 'agent'; $('apibox').hidden = !(k === 'openai' || k === 'anthropic');
    if (k === 'openai' && (!$('apimodel').value || $('apimodel').value.startsWith('claude'))) { $('apibase').value ||= 'https://api.openai.com/v1'; $('apimodel').value = 'gpt-4o-mini'; }
    if (k === 'anthropic' && (!$('apimodel').value || !$('apimodel').value.startsWith('claude'))) $('apimodel').value = 'claude-haiku-4-5';
    $('apibaserow').hidden = k !== 'openai'; save(); }
  function save() { $('llmsum').textContent = llmName(); paintChips(); const v = { kind: $('llmkind').value, mode: $('llmmode').value, wl: $('wlmodel').value, base: $('apibase').value, model: $('apimodel').value, remember: $('remember').checked, key: $('remember').checked ? $('apikey').value : '' };
    try { localStorage.setItem('bigger-rag-llm', JSON.stringify(v)); } catch {} }
  for (const id of ['llmkind', 'llmmode', 'wlmodel', 'apibase', 'apimodel', 'apikey', 'remember']) $(id).addEventListener('change', id === 'llmkind' ? showLLM : save);
  $('wlload').onclick = async () => { $('wlload').disabled = true; try { const id = await window.LLM.loadWebLLM($('wlmodel').value, onProgress); $('wltext').textContent = `Ready: ${id}. Ask away.`; } catch (e) { $('wltext').textContent = `Could not load: ${e.message}`; $('wlbar').style.width = '0'; console.error(e); } $('wlload').disabled = false; save(); renderScore(); };
  /* the LLM is off on every visit: the page answers instantly; settings other than the choice are remembered */
  if (store) { $('llmmode').value = store.mode ?? 'generate'; $('wlmodel').value = store.wl ?? $('wlmodel').value; $('apibase').value = store.base ?? ''; $('apimodel').value = store.model ?? ''; $('remember').checked = !!store.remember; $('apikey').value = store.key ?? ''; }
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
  const colType = window.Table.colType;
  let sortBy = null;
  function renderData() {
    if (!$('datajson').value.trim()) { $('datatable').replaceChildren(el('p', 'help', 'No table yet. Upload an Excel or CSV file, or paste JSON in the JSON view.')); $('datafoot').textContent = ''; return; }
    let rows; try { rows = JSON.parse($('datajson').value); if (!Array.isArray(rows)) throw new Error('the JSON must be an array of rows'); } catch (e) { $('datatable').replaceChildren(el('p', 'help', `JSON error: ${e.message}`)); return; }
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))]; const types = cols.map((c, i) => colType(c, i, rows.map((r) => r[c])));
    let view = rows.map((r, i) => ({ r, i }));
    if (sortBy) { const { c, dir } = sortBy; view.sort((a, b) => { const x = a.r[c], y = b.r[c]; return (x == null) - (y == null) || (x < y ? -1 : x > y ? 1 : 0) * dir; }); }
    const t = el('table'); const h = el('tr'); h.append(el('th', 'rn', '#'));
    cols.forEach((c, i) => { const th = el('th'); th.append(el('span', null, c + (sortBy?.c === c ? (sortBy.dir > 0 ? ' ▲' : ' ▼') : ''))); th.append(el('span', `ty ${types[i]}`, types[i] === 'pk' ? 'PK · id' : types[i] === 'fk' ? 'FK · id' : types[i]));
      th.title = 'Sort'; th.onclick = () => { sortBy = sortBy?.c === c ? { c, dir: -sortBy.dir } : { c, dir: 1 }; renderData(); }; h.append(th); });
    const thead = el('thead'); thead.append(h); t.append(thead); const tb = el('tbody');
    for (const { r, i } of view) { const tr = el('tr'); tr.append(el('td', 'rn', String(i + 1)));
      cols.forEach((c, k) => { const v = r[c]; const ty = types[k];
        if (v == null || v === '') { tr.append(el('td', ty === 'number' ? 'null ncell' : 'null', 'null')); return; }
        if (ty === 'enum') { const td = el('td'); td.append(el('span', 'pill', String(v))); tr.append(td); return; }
        tr.append(el('td', ty === 'pk' ? 'id' : ty === 'fk' ? 'fk' : ty === 'number' ? 'ncell' : ty === 'date' ? 'date' : null, ty === 'number' ? Number(v).toLocaleString('en-US') : String(v))); });
      tr.dataset.row = String(i); [...tr.children].slice(1).forEach((td, k) => { td.dataset.col = cols[k]; }); tb.append(tr); }
    t.append(tb); $('datatable').replaceChildren(t); $('datafoot').textContent = `${rows.length} rows · ${cols.length} columns`;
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
  $('download').onclick = () => downloadTable();
  async function downloadTable() { const rows = records(); if (!rows) { $('upmsg').textContent = 'No table to download.'; return { ok: false, error: 'no table' }; }
    try { const r = await window.Table.download(rows, `${$('tname').textContent || 'table'}.xlsx`, $('tname').textContent || 'table'); $('upmsg').textContent = `Saved ${r.file}. Edit it in Excel, then upload it back.`; return { ok: true, ...r }; }
    catch (e) { $('upmsg').textContent = `Couldn't make the Excel file: ${e.message}`; return { ok: false, error: e.message }; } }
  $('upload').onchange = async () => { const f = $('upload').files[0]; if (f) await uploadTable(f.name, await f.arrayBuffer()); $('upload').value = ''; };
  async function writeCode(how) {
    const rows = records(); if (!rows) { $('tomsg').textContent = 'Load a table first.'; return { ok: false, error: 'no table' }; }
    if (how === 'starter') { $('tocode').value = window.Table.starter(rows); $('tomsg').textContent = 'Starter code written from your columns (no LLM). Edit the sentences, then Run.'; return { ok: true, code: $('tocode').value, by: 'starter' }; }
    const cfg = llmCfg(); if (!cfg) { $('tomsg').textContent = 'Pick an LLM under "Answer with" first, or use Starter code.'; return { ok: false, error: 'no LLM chosen' }; }
    $('towrite').disabled = true; $('tomsg').textContent = 'the LLM is writing the code…';
    try { const r = await window.LLM.writeToEnglish(cfg, rows); $('tocode').value = r.code;
      $('tomsg').textContent = `Written by ${cfg.model} in ${ms(r.ms).time}${r.outTok != null ? `, ${r.inTok} + ${r.outTok} tokens` : ''}. Read it, then Run.`; return { ok: true, code: r.code, by: cfg.model };
    } catch (e) { $('tomsg').textContent = `Error: ${e.message}`; return { ok: false, error: e.message }; } finally { $('towrite').disabled = false; }
  }
  $('towrite').onclick = () => writeCode('llm'); $('tostart').onclick = () => writeCode('starter');
  function pickSample(id) { S = window.SAMPLES[id] ?? window.SAMPLES.assets; $('samplepick').value = id; $('tname').textContent = S.table ?? (S.data ? id : 'none');
    $('datajson').value = S.data ? JSON.stringify(S.data, null, 2) : '';  for (const b of $('extabs').children) b.classList.toggle('on', b.dataset.id === id); $('tocode').value = S.data ? S.toEnglish : ''; $('tomsg').textContent = ''; $('upmsg').textContent = 'Read in your browser. Nothing is uploaded.';
    renderData(); $('docs').value = S.docs; chatLines = []; if ($('webon')) $('webon').checked = !!S.web; if ($('webpane')) $('webpane').hidden = !S.web; reset(); }
  for (const [id, smp] of Object.entries(window.SAMPLES).filter(([, x]) => x.data)) { const o = el('option', null, smp.title); o.value = id; $('samplepick').append(o); }
  /* the example tabs: same page, same listen-and-answer lines, another table */
  for (const id of ['search', 'handbook', 'assets', 'web']) { const b = el('button', null, window.SAMPLES[id].tab); b.dataset.id = id; b.dataset.testid = `example-tab-${id}`; b.setAttribute('role', 'tab');
    b.onclick = () => { pickSample(id); if (S.examples) ask(S.examples[0].q); }; $('extabs').append(b); }
  setupSection();
  for (const a of document.querySelectorAll('[data-pick]')) a.addEventListener('click', () => { pickSample(a.dataset.pick); if (S.examples) ask(S.examples[0].q); });
  { const adv = document.querySelector('header .advt'); if (adv) $('s-data').querySelector('.shd').append(adv); } // the code toggle sits with the data
  $('samplepick').onchange = () => pickSample($('samplepick').value);
  $('txcode').value = window.Sandbox.TRANSFORM;

  $('q').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('ask').requestSubmit(); } });
  $('ask').addEventListener('submit', (e) => { e.preventDefault(); const q = $('q').value.trim(); $('q').value = ''; if (!q) return; send(q); });
  /* Ask or Tell, chosen by the visitor next to the chat box (default Ask). Ask: a question, or a request ("Show the coats in
     the loft.") run as a search; never taught. Tell: the line is taught to Bigger as a fact. */
  function send(line, how = $('qmode').value, sides) {
    /* a line that starts with a polite word or a reasons word (Everyday basics) is asked, never told */
    const low = expandWords(line).toLowerCase().trim(); const asks = [...more.hear, ...more.reasons].some((w) => low === w || low.startsWith(`${w} `) || low.startsWith(`${w}?`));
    const kind = how === 'tell' ? 'something to learn' : asks ? 'question' : B.listening.kindOf(line, hearing).kind;
    if (kind === 'something to learn' && how !== 'ask') { queue = queue.then(() => tell(line)); return 'tell'; }
    const mood = kind === 'request' ? 'request' : 'question'; ask(line, mood, sides); return mood; }
  $('use').onclick = reset;
  $('sample').onclick = () => pickSample($('samplepick').value);

  /* the answering subject: plain lines ("When I was not told, I say I don't know.") that word Bigger's answer when the engine notices something */
  const B = window.Bigger; let policies = B.answering.readPolicies(B.answering.lesson); let hearing = B.listening.readListening(B.listening.lesson);
  /* the listen-and-answer lines holds both kinds of lines: how Bigger answers (answering) and how it listens (question, request,
     something to learn). Each reader takes its own lines; a line neither reads is named back. */
  /* the line readers, one place: which lines of a text Bigger (or the page) reads, and which it can not */
  /* kinds of words (owner Dec 4: teach the concept once): "What, who and where are question words." names a kind; a line that says
     "a question word" is read with the kind's words in its place, and "to list or name X" as one line for each. The engine reads the
     result unchanged; every expanded line remembers the line it came from, so the checker reports on your lines. */
  const kindsIn = (text) => { const k = {}; for (const raw of String(text).split('\n')) { const m = /^(.+?) are ([a-z]+) words\.?$/i.exec(raw.trim()); if (m) k[m[2].toLowerCase()] = m[1].toLowerCase().split(/\s*,\s*|\s+(?:or|and)\s+/).map((w) => w.trim()).filter(Boolean); } return k; };
  const allKinds = () => kindsIn(`${$('basics').value}\n${$('subj').value}`);
  /* a line the page already reads as a concept stays as it is ("A polite word asks for what comes after it.") */
  const readsAsIs = (t) => readMore(t).used.length > 0;
  function expandKinds(text, kinds = allKinds()) { const origin = new Map(); const out = [];
    const orList = (ws) => (ws.length > 1 ? `${ws.slice(0, -1).join(', ')} or ${ws.at(-1)}` : ws[0]);
    for (const raw of String(text).split('\n')) { const t = raw.trim(); let lines = [t];
      if (!/ are [a-z]+ words\.?$/i.test(t) && !readsAsIs(t)) { const re = /\b(an? ([a-z]+) word)((?: or an? [a-z]+ word)*)/i; const m = re.exec(t);
        if (m) { const names = [m[2], ...[...m[3].matchAll(/an? ([a-z]+) word/gi)].map((x) => x[1])].map((x) => x.toLowerCase()); if (names.every((n) => kinds[n])) lines = [t.replace(m[0], orList(names.flatMap((n) => kinds[n])))]; }
        const m2 = /^(when asked to) ([a-z]+(?: or [a-z]+)+) (x, .*)$/i.exec(lines[0]); if (m2) lines = m2[2].split(/ or /i).map((w) => `${m2[1]} ${w} ${m2[3]}`); }
      for (const l of lines) { out.push(l); if (l !== t) origin.set(l, t); } }
    return { text: out.join('\n'), origin }; }
  const linesRead = (text0) => { const { text, origin } = expandKinds(text0); const P = B.answering.readPolicies(text), H = B.listening.readListening(text), M = readMore(text);
    const used = new Set([...M.used, ...P.rules.map((x) => x.line), ...H.rules.map((x) => x.line), H.otherwise?.line, ...Object.values(H.requests).map((x) => x.line)].filter(Boolean).map((l) => l.trim()).flatMap((l) => [l, origin.get(l)].filter(Boolean)));
    for (const raw of String(text0).split('\n')) if (/ are [a-z]+ words\.?$/i.test(raw.trim()) && !/polite words?\.?$/i.test(raw.trim())) used.add(raw.trim());
    return { used, unread: text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !used.has(l) && !/^when unsure, i /i.test(l)) }; };
  /* each box is shown as Subject (what Bigger knows) | Lesson (what Bigger does: the "When ..." lines) | Your lines (owner Dec 4).
     The three panes are composed into one text, the same text every reader gets; Bigger's checker marks each line it can't read. */
  const isLesson = (l) => /^when /i.test(l.trim());
  function splitParts(text) { const parts = { s: [], l: [], u: [] }; let mine = false, pend = [];
    for (const raw of String(text).split('\n')) { const t = raw.trim(); if (/^# your lines/i.test(t)) { mine = true; pend = []; continue; } if (!t) continue;
      if (t.startsWith('#')) { pend.push(t); continue; } const to = mine ? 'u' : isLesson(t) ? 'l' : 's'; parts[to].push(...pend, t); pend = []; }
    return { s: parts.s.join('\n'), l: parts.l.join('\n'), u: parts.u.join('\n') }; }
  const compose = (p) => [p.s, p.l, p.u.trim() ? `# Your lines\n${p.u}` : ''].filter((x) => x.trim()).join('\n');
  let fromPane = false;
  function syncDown() { if (fromPane) return; for (const id of ['basics', 'subj']) { const p = splitParts($(id).value); for (const k of ['s', 'l', 'u']) { const ta = $(`${id}-${k}`); if (ta && ta.value !== p[k]) ta.value = p[k]; } } }
  for (const id of ['basics', 'subj']) for (const k of ['s', 'l', 'u']) { const ta = $(`${id}-${k}`); if (!ta) continue;
    ta.addEventListener('focus', () => { base[id] = $(id).value; });
    ta.addEventListener('input', () => { fromPane = true; try { $(id).value = compose({ s: $(`${id}-s`).value, l: $(`${id}-l`).value, u: $(`${id}-u`).value }); $(id).dispatchEvent(new Event('input')); } finally { fromPane = false; } }); }
  /* Everyday basics come first, then the listen-and-answer lines: one text to every reader */
  function readSubject() { const bu = linesRead($('basics').value).unread; $('basicsmsg').textContent = `${$('basics').value.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).length - bu.length} lines read.${bu.length ? ` Not read: ${bu.map((l) => `"${l}"`).join(', ')}` : ''}`;
    const text = expandKinds(`${$('basics').value}\n${webText()}\n${$('subj').value}`).text; policies = B.answering.readPolicies(text); hearing = B.listening.readListening(text); more = readMore(text);
    const unread = linesRead(`${$('basics').value}\n${$('subj').value}`).unread.filter((l) => $('subj').value.split('\n').map((x) => x.trim()).includes(l)); syncDown();
    const nReq = Object.keys(hearing.requests).length;
    $('subjmsg').textContent = `${policies.rules.length} answering rule${policies.rules.length === 1 ? '' : 's'}, ${hearing.rules.length + (hearing.otherwise ? 1 : 0)} listening rules, ${nReq} request${nReq === 1 ? '' : 's'} read, ${more.used.length} read by the page, mode "${policies.mode}".${unread.length ? ` Not read: ${unread.map((l) => `"${l}"`).join(', ')}` : ''}`;
    return { rules: policies.rules.map((x) => x.line), page: more.used, listening: [...hearing.rules.map((x) => x.line), hearing.otherwise?.line, ...Object.values(hearing.requests).map((x) => x.line)].filter(Boolean), mode: policies.mode, feedback: unread }; }
  /* ---------- live feedback while a subject is edited: what Bigger now reads, and which answers change ---------- */
  /* one basics line, said back as what Bigger understands from it */
  function sayLine(line) { const m = readMore(line); if (!m.used.length) return null;
    if (m.means.length) return `I read "${m.means[0][0]}" as "${m.means[0][1]}".`;
    if (m.endings.length) { const [e, b, after] = m.endings[0]; return after ? `After ${after.join(', ')}, I read "${e}" as "${b}".` : `A word I know with "${e}" at the end: I read the word, then "${b}".`; }
    if (m.noApos) return 'I read a word the same with or without its apostrophe.';
    if (m.politeOn) return 'When a line starts with a polite word, I answer what comes after it.';
    if (m.polite.length) return `Polite words: ${m.polite.join(', ')}.`;
    if (m.reasons.length) return `"${m.reasons.join('", "')}" asks for my reasons: I answer and say why.`;
    if (m.hear.length) return `I skip "${m.hear[0]}" and answer what comes after it.`;
    if (m.withoutNew) return 'A word I was not taught: I answer without it and say so.';
    return null; }
  /* the answer Bigger (no LLM) gives a line, quickly, without drawing anything */
  function quickSay(line) { const h = hearLine(line, 'question'); let bq = `${h.q.replace(/[.!?\s]+$/, '')}?`; let r = D.biggerRetrieve(kb, bq); r.missing ??= [];
    if (h.whyQ) { const rw = D.biggerRetrieve(kb, h.whyQ); if (rw.by === 'bigger' && rw.answer) { r = rw; r.missing ??= []; bq = h.whyQ; h.reasons = null; } }
    if (r.missing.length) return "I don't know.";
    const w = worded(bq); const raw = w ? (w.said || w.asks?.[0] || null) : r.answer; if (raw == null) return "I don't know.";
    const rs = h.reasons ? reasonsOf(r, records() ?? []) : null; if (!rs) return cap(raw); return h.reasons === 'why' && rs.so ? `${rs.so} Because ${rs.because}.` : `${cap(raw).replace(/([^.!?])$/, '$1.')}${rs.so ? ` ${rs.so}` : ''} Because ${rs.because}.`; }
  /* run fn with another subject text read in, then put the current one back */
  function withSubject(text0, fn) { const text = expandKinds(text0, { ...allKinds(), ...kindsIn(text0) }).text; const keep = [policies, hearing, more]; policies = B.answering.readPolicies(text); hearing = B.listening.readListening(text); more = readMore(text);
    try { return fn(); } finally { [policies, hearing, more] = keep; } }
  const asked = new Set(); // every line asked this visit: they are checked again when a subject changes
  const base = { basics: null, subj: null };
  function feedback(which) { if (!kb) return; const box = $(which === 'basics' ? 'basicsdiff' : 'subjdiff'); const now = $(which).value; const was = base[which] ?? now;
    box.replaceChildren(); const lines = (t) => t.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    const gone = lines(was).filter((l) => !lines(now).includes(l)), added = lines(now).filter((l) => !lines(was).includes(l));
    const unknownIn = (l) => (sug ? [...new Set(sug.unknown(expandWords(l)).map((u) => u.word.toLowerCase()))] : []);
    const said = (l) => (which === 'basics' ? sayLine(l) : null) ?? (linesRead(`${l}`).used.has(l) || linesRead(`${$('basics').value}\n${l}`).used.has(l) ? `I follow: ${l}` : null) ?? (() => { const u = unknownIn(l); return `I can not read this line yet: "${l}"${u.length ? `. Words I don't know: ${u.join(', ')}. Teach each one with a simpler line, made of words I know.` : '. Its words are known, but not this way of saying it.'}`; })();
    if (added.length || gone.length) { box.append(el('div', 'dh', 'What changed in what Bigger understands'));
      for (const l of added) { const t = said(l); box.append(el('div', /^I can not read/.test(t) ? 'add unr' : 'add', `+ ${t}`)); } for (const l of gone) box.append(el('div', 'del', `− no longer: ${said(l)}`)); }
    const other = which === 'basics' ? $('subj').value : $('basics').value; const full = (t) => (which === 'basics' ? `${t}\n${other}` : `${other}\n${t}`);
    const probes = [...new Set([...(isSample() ? S.questions.map((x) => x.q) : []), ...asked])].slice(0, 60);
    if (added.length || gone.length) { const diff = []; for (const q of probes) { const a = withSubject(full(was), () => quickSay(q)), b2 = withSubject(full(now), () => quickSay(q)); if (a !== b2) diff.push([q, a, b2]); }
      box.append(el('div', 'dh', diff.length ? `Answers that change (${diff.length} of ${probes.length} questions checked)` : `No answer changes (${probes.length} questions checked)`));
      for (const [q, a, b2] of diff.slice(0, 8)) { const d = el('div', 'chg'); d.append(`"${q}": `, el('i', null, `was "${a}"`), ` → now "${b2}"`); box.append(d); } }
    const all = el('details'); all.append(el('summary', null, `What Bigger reads in these lines (${lines(now).length})`)); for (const l of lines(now)) all.append(el('div', null, said(l))); box.append(all); }
  for (const id of ['basics', 'subj']) { $(id).addEventListener('focus', () => { base[id] = $(id).value; }); let tmo = null; $(id).addEventListener('input', () => { clearTimeout(tmo); tmo = setTimeout(() => feedback(id), 350); }); }
  /* runs the question once more to see the engine's signals, then lets the subject word it; null when no rule fired */
  function worded(q) { if (!policies.rules.length) return null; const x = B.engine.execute(q, B.brain, kb.world.W); const a = B.answering.answer(x, policies, q);
    return a.applied?.length ? { said: a.said ?? '', asks: a.asks ?? [], guesses: a.guesses ?? [], applied: [...new Set(a.applied)] } : null; }
  $('basics').value = window.BASICS_SUBJECT ?? ''; $('basics').addEventListener('input', () => { readSubject(); if (kb) { buildSuggester(); renderWords(); } });
  $('basicsreset').onclick = () => { $('basics').value = window.BASICS_SUBJECT ?? ''; readSubject(); if (kb) buildSuggester(); };
  renderWeb();
  /* teach the basics with your AI: it only writes lines; Bigger reads each one; you accept the ones it can read */
  const BASICS_AI = 'You write lines for a small reader called Bigger. Reply with lines only, one per line, no numbering, no other text. Teach the idea, not examples: one short line per idea. Use only these shapes:\n<word> means <words>.\n<ending like n\'t or \'s> means <words>.\n<words>, <words> and <words> are polite words.\n<word> asks for my reasons.\nWrite at most 4 lines, in simple English.';
  $('basicsform').onsubmit = async (e) => { e.preventDefault(); const want = $('basicsask').value.trim(); const box = $('basicssug'); if (!want) return; const cfg = llmCfg();
    box.replaceChildren(); if (!cfg) { box.append(el('p', 'help', 'Pick a model with the Model chip in an LLM chat window first: the browser model, or your own API key. Or write the line by hand on the left.')); return; }
    $('basicsgo').disabled = true; box.append(el('p', 'help', 'Asking your AI…'));
    try { const r = await window.LLM.complete(cfg, BASICS_AI, `Teach Bigger this: ${want}\n\nLines it already has:\n${$('basics').value}`, 220);
      const lines = r.text.split('\n').map((l) => l.replace(/^[-*\d.)\s]+/, '').trim()).filter((l) => l && !l.startsWith('#')).slice(0, 8); const { used } = linesRead(lines.join('\n'));
      box.replaceChildren(el('p', 'help', `Your AI wrote ${lines.length} line${lines.length === 1 ? '' : 's'}. Bigger read ${lines.filter((l) => used.has(l)).length}.`));
      const ok = lines.filter((l) => used.has(l) && !$('basics').value.split('\n').map((x) => x.trim()).includes(l));
      for (const l of lines) { const row = el('div', `sl${used.has(l) ? '' : ' bad'}`); row.append(el('span', used.has(l) ? 'ok' : 'no', used.has(l) ? '✓' : '✗'), el('span', null, l)); if (!used.has(l)) row.append(el('span', 'help', 'Bigger can not read this shape')); box.append(row); }
      if (ok.length) { const acc = el('button', 'btn sm', `Accept ${ok.length} line${ok.length === 1 ? '' : 's'}`); acc.dataset.testid = 'basics-accept'; acc.onclick = () => { $('basics').value = `${$('basics').value.trimEnd()}\n${ok.join('\n')}`; readSubject(); if (kb) buildSuggester(); box.replaceChildren(el('p', 'help', `Added ${ok.length}. Bigger re-read the basics; ask again.`)); }; box.append(acc); } }
    catch (err) { box.replaceChildren(el('p', 'help', `Your AI failed: ${err.message}`)); }
    $('basicsgo').disabled = false; };
  $('subj').value = window.BRAG_SUBJECT ?? B.answering.lesson; $('subj').addEventListener('input', () => { readSubject(); $('subjmode').value = policies.mode; }); readSubject(); $('subjmode').value = policies.mode;
  /* the Ask / Just understand switch is one line of the subject: switching it rewrites that line */
  $('subjmode').onchange = () => { const line = $('subjmode').value === 'ask' ? 'When unsure, I ask.' : 'When unsure, I just understand.'; const t = $('subj').value.split('\n').filter((l) => !/^\s*when unsure, i /i.test(l)); $('subj').value = [...t, line].join('\n'); readSubject(); };

  $('ragsearch').onchange = () => setRagSearch($('ragsearch').value);
  document.body.classList.add('adv'); // the code is always shown (owner Dec 4)
  /* panels: tabs and collapse */
  const tabs2 = (a, b, boxA, boxB, after) => { const go = (second) => { $(a).classList.toggle('on', !second); $(b).classList.toggle('on', second); $(boxA).hidden = second; $(boxB).hidden = !second; after?.(second); }; $(a).onclick = () => go(false); $(b).onclick = () => go(true); return go; };
  /* data section: one column, every panel always shown (owner Dec 4): table, its code, sentences, facts, output code */
  const showFacts = (f) => $(f ? 'p-facts' : 'p-para').scrollIntoView({ behavior: 'smooth', block: 'start' });
  for (const p of document.querySelectorAll('.panel')) { const b = p.querySelector('.min'); if (!b) continue; b.onclick = () => { p.classList.toggle('min'); b.textContent = p.classList.contains('min') ? '+' : '–'; b.setAttribute('aria-expanded', String(!p.classList.contains('min'))); }; }

  /* phone-style autocomplete (no LLM): next words from the taught lines (sentences, chat, school lessons), half-typed words
     completed from the words Bigger knows plus the table's names and values; words Bigger can't read are named under the box */
  let sug = null, caseOf = new Map(); const KEEP_LOWER = new Set(['a', 'an', 'the', 'is', 'in', 'of']);
  function buildSuggester() {
    const words = new Set(); for (const w of B.allowedWords(kb.world, B.engineSource)) words.add(w); for (const l of [...B.baseLessons.map((x) => x.line), ...kb.report.filter((x) => x.kept).map((x) => x.line)]) for (const w of l.toLowerCase().match(/[a-z']+/g) ?? []) words.add(w);
    caseOf = new Map(); for (const m of `${$('docs').value} ${JSON.stringify(records() ?? [])}`.matchAll(/\b[A-Z][a-z']+\b/g)) if (!caseOf.has(m[0].toLowerCase())) caseOf.set(m[0].toLowerCase(), m[0]);
    knownWords = new Set(words); for (const l of more.used) for (const w of l.toLowerCase().match(/[a-z']+/g) ?? []) words.add(w); // the subject's everyday basics
    for (const r of records() ?? []) for (const v of Object.values(r)) for (const w of String(v ?? '').toLowerCase().match(/[a-z']+/g) ?? []) words.add(w);
    const lines = [...$('docs').value.split(/\n+/), ...chatLines, ...B.baseLessons.map((l) => l.line)];
    sug = window.Suggest.suggester({ lines, words: [...words] }); queueMicrotask(() => { try { renderDict(); } catch { /* the dictionary is not wired yet */ } });
  }
  function wireSuggest(input, strip, unk) {
    const before = () => input.value.slice(0, input.selectionStart ?? input.value.length);
    const accept = (word) => { const b = before(); const m = /[A-Za-z']+$/.exec(b); const start = m ? b.length - m[0].length : b.length; const atStart = /(^|[.!?])\s*$/.test(b.slice(0, start)); const named = KEEP_LOWER.has(word) ? word : caseOf.get(word) ?? word; const cased = atStart ? named[0].toUpperCase() + named.slice(1) : named;
      const pre = b.slice(0, start) + (start && !/\s$/.test(b.slice(0, start)) ? ' ' : ''); const after = input.value.slice(b.length);
      input.value = pre + cased + ' ' + after; const at = (pre + cased + ' ').length; input.setSelectionRange(at, at); input.focus(); show(); };
    function show() { if (!sug) return; const list = sug.next(before(), 5); strip.replaceChildren();
      for (const x of list) { const btn = el('button', null, caseOf.get(x.word) ?? x.word); btn.type = 'button'; btn.title = x.why; btn.onmousedown = (e) => e.preventDefault(); btn.onclick = () => accept(x.word); strip.append(btn); }
      if (list.length) strip.append(el('span', 'hint', 'Tab takes the first'));
      const bad = [...new Set(sug.unknown(input.value).map((u) => u.word))]; unk.replaceChildren();
      if (bad.length) { unk.append('Bigger does not know: '); for (const w of bad.slice(0, 12)) unk.append(el('u', null, w)); const a = el('a', null, "See Bigger's words"); a.href = '#s-dict'; unk.append(a); } }
    input.addEventListener('input', show); input.addEventListener('click', show); input.addEventListener('focus', show); input.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow')) show(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Tab' && !e.shiftKey && strip.querySelector('button')) { e.preventDefault(); strip.querySelector('button').click(); } });
    return show;
  }
  const showDocsSug = wireSuggest($('docs'), $('sugdocs'), $('unkdocs')); const showQSug = wireSuggest($('q'), $('sugq'), $('unkq'));
  /* the words Bigger knows, grouped by where each came from, and a map of how they link (opened as needed) */
  const FROM = (f) => (f === 'paragraphs' ? 'This example (the sentences)' : f === 'chat' ? 'Told in the chat' : /^subject /.test(f ?? '') ? `School lesson: ${f.slice(8)}` : f ? `Base: ${f}` : 'Base lessons');
  const worldWords = () => [...kb.world.W.w.values()].filter((x) => typeof x.n === 'string' && !x.archived && !x.n.includes('#') && /^[a-z][a-z' -]*$/.test(x.n));
  function renderWords() { if (!kb || !$('wordsd').open) { if (kb) $('wordcount').textContent = `(${worldWords().length + more.means.length}) · click to open`; return; }
    const q = $('wordq').value.trim().toLowerCase(); const groups = new Map();
    for (const x of worldWords()) { const g = FROM(x.from); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x.n); }
    groups.set('Everyday basics', [...more.means.map(([a, b]) => `${a} = ${b}`), ...more.endings.map(([e, b]) => `…${e} = ${b}`), ...more.hear.map((w) => `${w} … (polite)`), ...more.reasons.map((w) => `${w} … (reasons)`)]);
    const order = [...groups.keys()].sort((a, b) => (a.startsWith('This') ? -1 : b.startsWith('This') ? 1 : a.startsWith('Told') ? -1 : b.startsWith('Told') ? 1 : a.localeCompare(b)));
    const list = $('wordlist'); list.replaceChildren(); let n = 0;
    for (const g of order) { const ws = [...new Set(groups.get(g))].sort().filter((w) => !q || w.includes(q)); n += ws.length; if (!ws.length) continue;
      const d = el('details'); d.open = !!q || g.startsWith('This'); d.append(el('summary', null, `${g} (${ws.length})`)); const box = el('div', 'ws');
      for (const w of ws) { const b = el('button', 'w', w); b.type = 'button'; if (kb.world.W.w.has(w)) { b.title = 'Show in the word map'; b.onclick = () => showInMap(w); } else b.disabled = !b.title; box.append(b); }
      d.append(box); list.append(d); }
    $('wordcount').textContent = `(${n}${q ? ` matching "${q}"` : ''})`; if (!$('wordmap').children.length) mapRoots(); }
  /* one word's links, read from what Bigger holds */
  function linksOf(w) { const W = kb.world.W, x = W.w.get(w); if (!x) return []; const out = []; const all = worldWords();
    if (x.kind && x.kind !== 'thing') out.push(['a kind of', x.kind]);
    for (const y of all) if (y.kind === w) out.push(['kind', y.n]);
    if (x.at) out.push([`is ${x.at.rel}`, x.at.n]); for (const y of all) if (y.at?.n === w) out.push([`${y.at.rel} it`, y.n]);
    for (const c of x.can ?? []) out.push(['can', c]); for (const c of x.cannot ?? []) out.push(['can not', c]);
    for (const h of x.has ?? []) out.push([`has${h.count != null ? ` ${h.count}` : ''}`, h.n]);
    for (const [a, b] of more.means) if (b.split(' ').includes(w)) out.push(['said as', a]);
    return out; }
  function mapNode(w, rel = null) { const node = el('div', 'mn'); const row = el('div', 'mr'); const has = linksOf(w).length > 0;
    if (rel) row.append(el('span', 'rel', rel)); const t = el('button', `tw${has ? ' has' : ''}`, w); t.type = 'button'; row.append(t);
    if (has) { const br = el('button', 'br', '⊞'); br.type = 'button'; br.title = 'Open this whole branch'; br.onclick = () => openBranch(node, w, 3); row.append(br); }
    node.append(row); node.dataset.w = w; t.onclick = () => toggleNode(node, w); return node; }
  function toggleNode(node, w, force) { const open = force ?? !node.classList.contains('open'); node.classList.toggle('open', open); node.querySelector(':scope > .kids')?.remove();
    if (open) { const kids = el('div', 'kids'); for (const [rel, v] of linksOf(w)) kids.append(mapNode(v, rel)); node.append(kids); } }
  function openBranch(node, w, depth, seen = new Set()) { if (depth < 0 || seen.has(w)) return; seen.add(w); toggleNode(node, w, true);
    for (const k of node.querySelectorAll(':scope > .kids > .mn')) if (linksOf(k.dataset.w).length) openBranch(k, k.dataset.w, depth - 1, seen); }
  /* the top of the map: the example's own kinds with nothing above them */
  function mapRoots() { const m = $('wordmap'); m.replaceChildren(); const mine = worldWords().filter((x) => x.from === 'paragraphs' || x.from === 'chat');
    const tops = [...new Set(mine.map((x) => { let y = x, k = 0; while (y.kind && y.kind !== 'thing' && kb.world.W.w.get(y.kind) && k++ < 20) y = kb.world.W.w.get(y.kind); return y.n; }))].filter((w) => !kb.world.W.w.get(w)?.at).sort();
    for (const w of tops) m.append(mapNode(w)); if (!tops.length) m.append(el('p', 'help', 'No words from this example yet.')); }
  function showInMap(w) { const m = $('wordmap'); m.replaceChildren(); const node = mapNode(w); node.classList.add('hit'); m.append(node); toggleNode(node, w, true);
    const back = el('button', 'btn sm', 'Back to the top words'); back.onclick = mapRoots; m.prepend(back); }
  /* the dictionary (BRAG step 3): every word Bigger knows, A to Z, from what it holds; a combobox search filters it */
  function dictEntries() { const m = new Map(); const add = (w, from, extra) => { if (!/^[a-z][a-z'-]*$/.test(w)) return; const e = m.get(w) ?? { w, from: new Set(), means: [] }; e.from.add(from); if (extra) e.means.push(extra); m.set(w, e); };
    if (!kb) return m;
    for (const x of worldWords()) add(x.n, FROM(x.from));
    for (const [a, b] of more.means) if (!a.includes(' ')) add(a, 'Everyday basics', `${a} means ${b}`);
    for (const w of knownWords) add(w, 'Base vocabulary');
    return m; }
  let dictSel = -1, dictMatches = [];
  const dictFind = (q, all) => { if (!q) return []; const p = all.filter((e) => e.w.startsWith(q)), c = all.filter((e) => !e.w.startsWith(q) && e.w.includes(q)); return [...p, ...c]; };
  function renderDict() { const box = $('dictlist'); if (!box) return; const all = [...dictEntries().values()].sort((a, b) => a.w.localeCompare(b.w));
    const q = $('dictq').value.trim().toLowerCase(); const shown = q ? dictFind(q, all) : all;
    $('dictcount').textContent = q ? `${shown.length} of ${all.length} words match "${q}"` : `${all.length} words Bigger knows right now (they change with the example and what you teach)`;
    const byL = new Map(); for (const e of [...shown].sort((a, b) => a.w.localeCompare(b.w))) { const L = e.w[0].toUpperCase(); if (!byL.has(L)) byL.set(L, []); byL.get(L).push(e); }
    box.replaceChildren(); $('dletters').replaceChildren();
    for (const [L, es] of byL) { const h = el('h4', null, L); h.id = `dl-${L}`; const wrap = el('div', 'dwrap');
      for (const e of es) { const b = el('button', 'dw', e.w); b.type = 'button'; b.dataset.w = e.w; b.title = [...e.from].join(', '); b.onclick = () => pickDict(e.w); wrap.append(b); }
      box.append(h, wrap); const a = el('a', null, L); a.href = `#dl-${L}`; a.onclick = (ev) => { ev.preventDefault(); box.scrollTop = h.offsetTop - box.offsetTop; }; $('dletters').append(a); }
    if (!shown.length) box.append(el('p', 'help', `"${q}" is not a word Bigger knows. A question with it gets "I don't know". Teach it one line made of words that are here.`));
    dictOptions(q, all); }
  function dictOptions(q, all) { const ul = $('dictopts'); dictMatches = dictFind(q, all).slice(0, 8); ul.replaceChildren(); dictSel = -1;
    dictMatches.forEach((e, i) => { const li = el('li'); li.id = `dopt-${i}`; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false'); li.append(el('b', null, e.w), el('span', null, [...e.from][0])); li.onmousedown = (ev) => ev.preventDefault(); li.onclick = () => pickDict(e.w); ul.append(li); });
    const open = dictMatches.length > 0 && document.activeElement === $('dictq'); ul.hidden = !open; $('dictq').setAttribute('aria-expanded', String(open)); }
  function dictMove(d) { if (!dictMatches.length) return; dictSel = (dictSel + d + dictMatches.length) % dictMatches.length;
    [...$('dictopts').children].forEach((li, i) => li.setAttribute('aria-selected', String(i === dictSel))); $('dictq').setAttribute('aria-activedescendant', `dopt-${dictSel}`); $(`dopt-${dictSel}`)?.scrollIntoView({ block: 'nearest' }); }
  function pickDict(w) { const e = dictEntries().get(w); $('dictq').value = w; $('dictopts').hidden = true; $('dictq').setAttribute('aria-expanded', 'false'); renderDict();
    for (const b of document.querySelectorAll('#dictlist .dw')) b.classList.toggle('on', b.dataset.w === w);
    const d = $('dentry'); d.replaceChildren(); d.hidden = !e; if (!e) return;
    d.append(el('h3', null, w), el('div', 'src', `Every reading I hold for "${w}": each one a chain of concepts traced back to "thing", with the lines that support it. Correct a line, or teach one to fill a gap.`));
    renderUnderstanding(d, w, e); }
  /* ALL the readings Bigger holds for a word (owner: knowing a word means knowing something about it): what it says back,
     the lines it read the word in, its meaning lines, its links, and web definitions (unconfirmed). Each can be corrected. */
  function readingsOf(w) { const re = new RegExp(`(^|[^a-z'])${w.replace(/[^a-z']/g, '')}(e?s)?(?![a-z'])`, 'i'); const out = [];
    const chatSaid = new Set(kb.report.filter((r) => r.from === 'chat' && r.kept).flatMap((r) => r.saysBack));
    const exSaid = new Set(kb.report.filter((r) => r.from !== 'chat' && r.kept).flatMap((r) => r.saysBack));
    for (const t of kb.told ?? []) if (re.test(t)) out.push({ group: 'What I understand (said back)', text: t, from: chatSaid.has(t) ? 'told in the chat' : exSaid.has(t) ? 'this example' : kb.school.has(t) ? 'school lessons' : 'worked out', status: 'taught', fix: t });
    for (const [a, b] of more.means) if (a === w || b.split(' ').includes(w)) out.push({ group: 'Meaning lines', text: `${cap(a)} means ${b}.`, from: webLines.some((x) => x.word === a && x.line) ? 'the web' : 'Everyday basics', status: webLines.some((x) => x.word === a && x.line && !x.ok) ? 'unconfirmed' : 'taught', fix: `${cap(a)} means ${b}.` });
    for (const [rel, v] of (kb.world.W.w.has(w) ? linksOf(w) : [])) out.push({ group: 'How it links', text: `${w} ${rel} ${v}`, from: 'worked out from the lines', status: 'worked out', fix: null });
    const seen = new Set(); const used = (line, from) => { if (!line || seen.has(line) || !re.test(line) || line.trim().startsWith('#')) return; seen.add(line); out.push({ group: 'Lines I read it in', text: line.trim(), from, status: 'read', fix: null }); };
    for (const r of kb.report) used(r.line, r.from === 'chat' ? 'told in the chat' : 'this example');
    for (const l of B.baseLessons) used(l.line, `school: ${l.source.name}`);
    for (const l of `${$('basics').value}\n${$('subj').value}`.split('\n')) used(l, 'Everyday basics / listen-and-answer lines');
    for (const x of webLines.filter((y) => y.word === w && y.definition)) out.push({ group: 'From the web', text: `${x.definition}`, from: x.source, status: x.ok ? 'accepted' : 'unconfirmed', fix: null });
    return out; }
  /* a word's READINGS: each a pattern Bigger found, explained as a chain of concepts traced back to "thing", with the lines that support it */
  const keysOf = (v) => (v instanceof Set ? [...v] : v instanceof Map ? [...v.keys()] : Array.isArray(v) ? v.map((x) => x?.n ?? x?.action ?? x) : v && typeof v === 'object' ? Object.keys(v) : []);
  function chainTo(w) { const W = kb.world.W.w; const out = [w]; let x = W.get(w); for (let k = 0; x?.kind && k < 12 && !out.includes(x.kind); k++) { out.push(x.kind); x = W.get(x.kind); } return out; } /* the chain ends where what Bigger holds ends: nothing is added (owner Dec 5: a happening is not a thing) */
  function wordReadings(w) { const W = kb.world.W.w, x = W.get(w); const all = [...W.values()].filter((y) => typeof y.n === 'string' && !y.archived && !y.n.includes('#'));
    const lines = [...kb.report.map((r) => ({ line: r.line, from: r.from === 'chat' ? 'told in the chat' : 'this example' })), ...B.baseLessons.map((l) => ({ line: l.line, from: `school: ${l.source.name}` })), ...`${$('basics').value}\n${$('subj').value}`.split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((line) => ({ line, from: 'Everyday basics' }))];
    const has = (t, v) => new RegExp(`(^|[^a-z'])${String(v).replace(/[^a-z' ]/g, '')}(e?s)?(?![a-z'])`, 'i').test(t);
    const support = (...ws) => lines.filter((l) => ws.every((v) => has(l.line, v))).slice(0, 4);
    const R = []; const add = (label, chain, sup, more) => R.push({ label, chain, sup, more });
    if (x && x.kind) { const c = chainTo(w); add(`a kind of ${c[1]}`, c, support(w, c[1])); }
    if (x?.formOf) add(`a form of "${x.formOf}"`, [w, ...chainTo(x.formOf)], support(w));
    const kids = all.filter((y) => y.kind === w).map((y) => y.n); if (kids.length) add(`has kinds: ${kids.slice(0, 8).join(', ')}${kids.length > 8 ? ', …' : ''}`, chainTo(w), support(kids[0], w));
    const doers = all.filter((y) => keysOf(y.can).includes(w) || keysOf(y.cannot).includes(w) || (y.did ?? []).some((d) => d.action === w)).map((y) => y.n);
    if (doers.length) add(`a doing: ${doers.slice(0, 6).join(', ')} ${doers.length === 1 ? 'does it, or can not' : 'do it, or can not'}`, chainTo(doers[0]).concat([]), support(doers[0], w), `${w} is something ${chainTo(doers[0]).slice(-2, -1)[0] ?? 'a thing'} does`);
    const describes = all.filter((y) => keysOf(y.desc).includes(w)).map((y) => y.n); if (describes.length) add(`says how something is: ${describes.slice(0, 6).join(', ')}`, chainTo(describes[0]), support(describes[0], w));
    const here = all.filter((y) => y.at?.n === w).map((y) => y.n); if (here.length) add(`a place: ${here.slice(0, 6).join(', ')} ${here.length === 1 ? 'is' : 'are'} ${all.find((y) => y.at?.n === w).at.rel} it`, chainTo(here[0]), support(here[0], w));
    if (x?.at) add(`is ${x.at.rel} ${x.at.n}`, [w, x.at.n, ...chainTo(x.at.n).slice(1)], support(w, x.at.n));
    for (const h of x?.has ?? []) add(`has ${h.count != null ? `${h.count} ` : ''}${h.word ?? h.n}`, [w, ...chainTo(h.n)], support(w, h.n));
    const owners = all.filter((y) => (y.has ?? []).some((h) => h.n === w)).map((y) => y.n); if (owners.length) add(`had by: ${owners.slice(0, 6).join(', ')}`, chainTo(owners[0]), support(owners[0], w));
    if (!R.length) { const def = support(w).filter((l) => /\b(is|are) (a|the|an)? ?words?\b|\bmeans\b|\bsays\b/i.test(l.line)); add(def.length ? 'a little word, taught by what it says' : 'a word I read in these lines', [w, 'word', 'thing'], def.length ? def : support(w)); }
    return R; }
  /* the engine thread's readings (told / guess / question), each traced step by step to "thing", with its evidence lines */
  function wordGraphU(w, u) { const r = u.readings(w); const g = el('div', 'wgraph'); g.dataset.testid = 'word-graph'; const root = el('div', 'wgroot', w); g.append(root);
    g.append(el('div', 'wglabel', `Seen in ${r.seen} line${r.seen === 1 ? '' : 's'} · ${r.readings.length} reading${r.readings.length === 1 ? '' : 's'} · all unconfirmed until you confirm them`));
    const stepsOf = (x) => (x.trace ?? []).flatMap((t) => t.split(/(?<=\.)\s+/)); const own = r.readings.length ? stepsOf(r.readings[0]) : [];
    const chainBox = (steps) => { const tr = el('div', 'wgtrace'); steps.forEach((t, i) => { if (i) tr.append(el('span', 'wgarrow', '↓')); tr.append(el('div', 'wgstep', t)); }); return tr; };
    /* every possible meaning, each named by the concept closest to "thing" in its chain ("A worker is a thing." -> a worker) */
    const nearThing = (steps) => { for (let i = steps.length - 1; i >= 0; i--) { const m = /^(?:an? |to )?([a-z' ]+?) is (?:an? )?thing\.$/i.exec(steps[i].trim()); if (m) return m[1].toLowerCase(); } return null; };
    const meanings = new Map(); r.readings.forEach((x, i) => { const full = [...own, ...stepsOf(x).filter((t) => !own.includes(t))]; const about = stepsOf(x).map((t) => /^That is about (?:an? )?([a-z' ]+)\.$/i.exec(t.trim())?.[1]).find(Boolean);
      let m = about ? `about ${/^[aeiou]/.test(about) ? 'an' : 'a'} ${about}` : nearThing(stepsOf(x).length ? full : []);
      if (!m && x.status === 'told') m = /\bis (?:an? )?((?:kind of )?[a-z']+)\b/i.exec(x.says.replace(/^"[^"]+"\s*/, ''))?.[1]?.replace(/^kind of $/, '') || null; if (!m || m === w || m === 'kind') return; const e = meanings.get(m) ?? { m, readings: [], status: new Set() }; e.readings.push(i); e.status.add(x.status); meanings.set(m, e); });
    const ml = el('div', 'wgmeans'); ml.dataset.testid = 'word-meanings'; ml.append(el('div', 'wglabel', meanings.size ? `${meanings.size} possible meaning${meanings.size === 1 ? '' : 's'} of "${w}" (the concept just before "thing" in each chain):` : `No chain reaches "thing" yet. Teach "${w}" with a line like "A ${w} is a …".`));
    for (const e of meanings.values()) { const b = el('button', `wgmean ${e.status.has('told') ? 'told' : [...e.status][0]}`); b.type = 'button'; b.dataset.testid = 'word-meaning'; b.append(el('b', null, e.m.startsWith('about ') ? e.m : `${/^[aeiou]/.test(e.m) ? 'an' : 'a'} ${e.m}`), el('small', null, ` ${e.readings.length} reading${e.readings.length === 1 ? '' : 's'} · ${[...e.status].join(', ')}`));
      b.onclick = () => { const nodes = g.querySelectorAll('[data-testid=word-reading]'); nodes.forEach((nd, i) => nd.classList.toggle('hit', e.readings.includes(i))); nodes[e.readings[0]]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }; ml.append(b); }
    g.insertBefore(ml, root.nextSibling);
    if (own.length) { const oc = chainBox(own); oc.classList.add('own'); oc.dataset.testid = 'word-trace'; g.append(el('div', 'wglabel', `What "${w}" is, traced back to "thing":`), oc); }
    for (const x of r.readings) { const n = el('div', `wgr ${x.status}`); n.dataset.testid = 'word-reading'; const top = el('div', 'wgtop'); top.append(el('span', `wgst ${x.status}`, x.status === 'told' ? 'told' : x.status === 'guess' ? 'guess' : 'question'), el('span', 'wgsays', x.says.replace(/^"([^"]+)"/, '$1'))); n.append(top);
      const extra = stepsOf(x).filter((t) => !own.includes(t)); if (extra.length) n.append(chainBox(extra));
      const sup = el('ul', 'wgsup'); for (const l of x.lines ?? []) sup.append(el('li', null, l)); if (x.count > (x.lines?.length ?? 0)) sup.append(el('li', 'help', `and ${x.count - x.lines.length} more`)); if (sup.children.length) n.append(sup);
      g.append(n); }
    return g; }
  function wordGraph(w) { const g = el('div', 'wgraph'); g.dataset.testid = 'word-graph'; const root = el('div', 'wgroot', w); g.append(root);
    for (const r of wordReadings(w)) { const n = el('div', 'wgr'); n.dataset.testid = 'word-reading'; n.append(el('div', 'wglabel', r.label));
      const ch = el('div', 'wgchain'); r.chain.forEach((c, i) => { if (i) ch.append(el('span', 'wgarrow', '→')); const b = el('button', 'wgc', c); b.type = 'button'; if (c !== w && dictEntries().has(c)) { b.onclick = () => pickDict(c); b.title = `See "${c}"`; } else b.disabled = true; ch.append(b); }); n.append(ch);
      const sup = el('ul', 'wgsup'); for (const l of r.sup) { const li = el('li'); li.append(el('span', null, l.line.trim()), el('small', null, ` · ${l.from}`)); sup.append(li); }
      if (!r.sup.length) sup.append(el('li', 'help', 'worked out from the links above')); n.append(sup); g.append(n); }
    return g; }
  function renderUnderstanding(d, w, e) { { const j = jobLine(w); if (j) { const jb = el('div', 'gjobs'); jb.dataset.testid = 'word-job'; jb.append(el('div', 'gjh', 'How I read this word (a taught line):'), el('div', 'gj', j)); d.append(jb); } } if (kb) { const u = D.usesOf?.(kb); d.append(u ? wordGraphU(w, u) : wordGraph(w)); } const all = readingsOf(w); const groups = new Map(); for (const r of all) { if (!groups.has(r.group)) groups.set(r.group, []); groups.get(r.group).push(r); }
    const sum = el('div', 'dsum'); sum.textContent = `The uses behind these readings: ${[...groups].map(([g, rs]) => `${rs.length} in "${g}"`).join(' · ')}. Open one to correct a line.`; d.append(sum);
    for (const [g, rs] of groups) { const sec = el('details', 'dgroup'); sec.open = false; sec.append(el('summary', null, `${g} (${rs.length})`)); const ul = el('ul');
      for (const r of rs.slice(0, 40)) { const li = el('li'); li.dataset.testid = 'reading'; li.append(el('span', 'rt', r.text), el('span', `rs ${r.status.replace(/ /g, '')}`, `${r.status} · ${r.from}`));
        if (r.fix) { const b = el('button', 'btn sm ghost', 'Correct'); b.type = 'button'; b.title = 'Put this line in the box below to change it, then Teach'; b.onclick = () => { inp.value = r.fix; inp.focus(); }; li.append(b); }
        ul.append(li); }
      if (rs.length > 40) ul.append(el('li', 'help', `and ${rs.length - 40} more`)); sec.append(ul); d.append(sec); }
    if (!all.length) d.append(el('p', 'help', `"${w}" is in my word list, but no line tells me about it yet. Teach one below.`));
    /* teach a line about the word, right here: Bigger reads it like a chat line, and the readings above update */
    const f = el('form', 'dteach'); const inp = el('input'); inp.placeholder = `Teach a line about "${w}", in words I know`; inp.dataset.testid = 'dict-teach'; const go = el('button', 'btn', 'Teach'); go.type = 'submit';
    const msg = el('div', 'help'); f.append(inp, go); d.append(f, msg);
    f.onsubmit = (ev) => { ev.preventDefault(); const line = inp.value.trim(); if (!line) return; tell(line); const t = line.replace(/([^.!])$/, '$1.'); const r = kb.report.filter((x) => x.from === 'chat' && x.line === t).at(-1);
      msg.textContent = r?.kept ? `Got it: ${r.saysBack.join(' ')}` : r?.already ? 'Nothing changed: I already hold that.' : `I couldn't read that line${r?.newWords?.length ? `: new words ${r.newWords.join(', ')}` : ''}.`;
      inp.value = ''; const keep = msg.textContent; pickDict(w); $('dentry').querySelector('.dteach + .help').textContent = keep; }; }
  $('dictq').addEventListener('input', renderDict); $('dictq').addEventListener('focus', () => dictOptions($('dictq').value.trim().toLowerCase(), [...dictEntries().values()]));
  $('dictq').addEventListener('blur', () => { $('dictopts').hidden = true; $('dictq').setAttribute('aria-expanded', 'false'); });
  $('dictq').addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); dictMove(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); dictMove(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); const m = dictMatches[Math.max(dictSel, 0)]; if (m) pickDict(m.w); } else if (e.key === 'Escape') { $('dictopts').hidden = true; $('dictq').setAttribute('aria-expanded', 'false'); } });
  $('wordsd').addEventListener('toggle', renderWords); $('wordq').addEventListener('input', renderWords);
  $('mapall').onclick = () => { mapRoots(); for (const nd of $('wordmap').querySelectorAll(':scope > .mn')) openBranch(nd, nd.dataset.w, 4); };
  $('mapnone').onclick = mapRoots;
  const apply0 = apply; apply = function () { apply0(); buildSuggester(); showDocsSug(); $('wordmap').replaceChildren(); renderWords(); feedback('basics'); feedback('subj'); };
  /* paint the page first, then let Bigger read the first example (it takes a moment on a phone) */
  requestAnimationFrame(() => setTimeout(() => { pickSample('search');
    if (S.examples) ask(S.examples[0].q); // the page opens on a worked example, without scrolling
  }, 0));

  /* hooks for tools.js (browser agents such as Claude in Chrome): every section's action, with plain JSON results */
  const facts = () => kb.report.map((r) => ({ line: r.line, from: r.from, paragraph: r.para ?? null, learned: !!r.kept, clash: r.clash ?? null, saysBack: r.saysBack ?? [], newWords: r.newWords ?? [], replacedBy: r.replacedBy ?? null }));
  { const pr = $('agentprompts'); for (const t of ['Call the guide tool, then ask all three chats "Can Leo buy?" and compare the answers.', 'Be my LLM: answer every pending LLM task on this page until I stop you.', 'Make a new example for me: a small table of my pets, as sentences, with 6 test questions and their answers. Then run the test questions and tell me the scores.', 'Which words in my question does Bigger not know? Teach it one plain line for each.'])
      { const li = el('li', null, t); const b = el('button', 'btn sm ghost', 'Copy'); b.type = 'button'; b.onclick = () => { navigator.clipboard?.writeText(t); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1200); }; li.append(b); pr.append(li); }
    $('agentuse').onclick = () => { $('llmkind').value = 'agent'; $('llmkind').dispatchEvent(new Event('change')); }; }
  /* Claude in Chrome: the panel's live status, and the chip that lights up only once an agent calls a page tool */
  window.Agent?.onChange((st, pend) => { const chip = $('agentchip'); if (chip) { chip.hidden = !st.calls; chip.textContent = pend.length ? `● Agent connected · ${pend.length} waiting` : '● Agent connected'; chip.title = st.calls ? `${st.calls} tool call${st.calls === 1 ? '' : 's'}; last: ${st.lastTool}` : ''; }
    const s1 = $('agentstatus'); if (s1) s1.textContent = st.calls ? `Connected: an agent called ${st.calls} tool${st.calls === 1 ? '' : 's'} on this page (last: ${st.lastTool}). ${pend.length ? `${pend.length} answer${pend.length === 1 ? '' : 's'} waiting for it.` : ''}` : 'Not seen yet. The page can only tell an agent is here once it calls one of the page tools.';
    $('agentcta')?.classList.toggle('lit', !!st.calls); });
  /* examples Claude makes for the visitor: kept in this browser, in their own "Made by Claude" group, checked by Bigger like any text */
  const MINE = 'bigger-made-by-claude'; const loadMine = () => { try { return JSON.parse(localStorage.getItem(MINE) ?? '{}'); } catch { return {}; } };
  function addExample(x, save = true) { const id = `my-${String(x.id ?? x.title ?? 'example').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)}`;
    const docs = String(x.sentences ?? '').trim(); if (!docs) throw new Error('Give the example its sentences (the text Bigger and RAG read). Rows alone are not enough: write them as sentences, one fact per line.');
    const questions = (x.questions ?? []).map((k) => ({ q: k.q, right: (k.right ?? []).map((w) => String(w).toLowerCase()), wrong: (k.wrong ?? []).map((w) => String(w).toLowerCase()), all: !!k.all, unknownOk: !!k.unknownOk }));
    window.SAMPLES[id] = { tab: x.title, title: x.title, madeBy: 'Claude', table: x.table ?? null, data: x.rows ?? null, toEnglish: x.toEnglish ?? '', docs, blurb: x.blurb ?? `Made by Claude: ${x.title}.`, examples: questions.slice(0, 4).map((k) => ({ q: k.q, shows: 'Made by Claude.' })), questions };
    if (save) { const m = loadMine(); m[id] = x; try { localStorage.setItem(MINE, JSON.stringify(m)); } catch { /* private mode */ } }
    paintMine(); const t = D.teach(docs); return { id, sentences: docs.split('\n').filter((l) => l.trim()).length, read: t.report.filter((r) => r.kept).length, notRead: t.report.filter((r) => !r.kept && !r.already).map((r) => ({ line: r.line, newWords: r.newWords })), questions: questions.length }; }
  function paintMine() { const box = $('mine'); if (!box) return; box.replaceChildren(); const ids = Object.keys(window.SAMPLES).filter((id) => window.SAMPLES[id].madeBy); box.hidden = !ids.length; if (!ids.length) return;
    box.append(el('div', 'mh', 'Made by Claude')); for (const id of ids) { const X = window.SAMPLES[id]; const c = el('div', 'choice mineitem'); const b = el('button', 'btn sm', 'Open'); b.onclick = () => { pickSample(id); $('s-ask').scrollIntoView({ behavior: 'smooth' }); };
      const d = el('button', 'btn sm ghost', 'Delete'); d.onclick = () => deleteExample(id); c.append(el('b', null, X.title), el('span', null, `${X.questions.length} test questions · ${X.docs.split('\n').filter((l) => l.trim()).length} sentences`), (() => { const r = el('div', 'mrow'); r.append(b, d); return r; })()); box.append(c); } }
  function deleteExample(id) { if (!window.SAMPLES[id]?.madeBy) return { deleted: false }; delete window.SAMPLES[id]; const m = loadMine(); delete m[id]; try { localStorage.setItem(MINE, JSON.stringify(m)); } catch { /* private mode */ } if (S === undefined || !window.SAMPLES[$('samplepick').value]) pickSample('search'); paintMine(); return { deleted: true }; }
  async function runTests(id) { if (id) pickSample(id); const X = S; const n0 = JSON.parse(JSON.stringify(score)); fast++; try { for (const k of X.questions) await ask(k.q); await queue; } finally { fast--; } return { example: X.title, questions: X.questions.length, score, note: 'rag = RAG; ret = BRAG with the LLM; dir = BRAG with no LLM. right, wrong, missed are graded against the keys you gave.' }; }
  for (const x of Object.values(loadMine())) try { addExample(x, false); } catch { /* a stored example no longer reads */ }
  window.BRAGApp = {
    samples: () => Object.entries(window.SAMPLES).filter(([, x]) => x.tab).map(([id, x]) => ({ id, title: x.title, hasData: !!x.data, questions: x.questions.map((y) => y.q) })),
    pickSample: (id) => { pickSample(id); return { sample: $('samplepick').value, paragraphs: $('docs').value }; },
    getParagraphs: () => $('docs').value,
    setParagraphs: (text) => { $('docs').value = text; chatLines = []; reset(); return { passages: chunks.length, facts: facts().filter((f) => f.learned).length }; },
    reread: () => { reset(); return { passages: chunks.length, facts: facts().filter((f) => f.learned).length }; },
    facts,
    ask: async (q) => { const before = last; fast++; try { await ask(q, B.listening.kindOf(q, hearing).kind === 'request' ? 'request' : 'question'); } finally { fast--; } return last === before ? null : last; },
    tell: async (line) => { await (queue = queue.then(() => tell(line))); const t = line.trim().replace(/([^.!])$/, '$1.'); const r = facts().filter((f) => f.from === 'chat' && f.line === t).at(-1); const said = [...([...document.querySelectorAll('.lane[data-lane="dir"] .told')].at(-1)?.children ?? [])].slice(1).map((x) => x.textContent).join(' '); return { ...(r ?? { line: t, learned: false }), bigger: said }; },
    chatFacts: () => [...chatLines],
    deleteChatFact: (line) => { const n = chatLines.length; chatLines = chatLines.filter((c) => c !== line && c !== line.trim().replace(/([^.!])$/, '$1.')); if (chatLines.length === n) return { deleted: false }; relearn(`Deleted "${line}". Bigger re-read the paragraphs without it.`); return { deleted: true }; },
    getData: () => { try { return JSON.parse($('datajson').value); } catch { return null; } },
    uploadTable: (name, bytes) => uploadTable(name, bytes),
    downloadTable: () => downloadTable(),
    writeToEnglishCode: (how) => writeCode(how),
    setData: (rows) => { $('datajson').value = JSON.stringify(rows, null, 2); renderData(); return { records: rows.length }; },
    showData: (as) => { tab(as === 'json'); return { showing: as === 'json' ? 'json' : 'table' }; },
    getToEnglishCode: () => $('tocode').value,
    setToEnglishCode: (code) => { $('tocode').value = code; return { ok: true }; },
    runToEnglish: async () => { const r = await toEnglish(); return r.ok ? { ok: true, paragraphs: $('docs').value, message: $('tomsg').textContent } : { ok: false, error: r.e ?? $('tomsg').textContent }; },
    getSubject: () => ({ text: $('subj').value, basics: $('basics').value, ...readSubject() }),
    getBasics: () => ({ text: $('basics').value, unread: linesRead($('basics').value).unread }),
    setBasics: (text) => { $('basics').value = text; readSubject(); if (kb) buildSuggester(); return { unread: linesRead(text).unread }; },
    setSubject: (text) => { $('subj').value = text; return readSubject(); },
    getTransformCode: () => $('txcode').value,
    setTransformCode: (code) => { $('txcode').value = code; return { ok: true }; },
    setTransformOn: (on) => { $('txon').checked = !!on; return { on: $('txon').checked }; },
    runTransform: async (payload) => (payload ?? lastTx) ? window.Sandbox.run($('txcode').value, payload ?? lastTx) : { ok: false, e: 'Ask a question first.' },
    getLast: () => last,
    createExample: (x) => addExample(x), deleteExample: (id) => deleteExample(id), runTests: (id) => runTests(id),
    examplesMine: () => Object.entries(window.SAMPLES).filter(([, x]) => x.madeBy).map(([id, x]) => ({ id, title: x.title, questions: x.questions.length })),
    getScore: () => score,
    setAnswerWith: (o) => { if (o.kind) $('llmkind').value = o.kind; if (o.mode) $('llmmode').value = o.mode; if (o.webllmModel) $('wlmodel').value = o.webllmModel; if (o.base != null) $('apibase').value = o.base; if (o.key != null) $('apikey').value = o.key; showLLM(); if (o.model) { $('apimodel').value = o.model; save(); } save(); return { kind: $('llmkind').value, mode: $('llmmode').value, model: $('llmkind').value === 'webllm' ? $('wlmodel').value : $('apimodel').value }; },
    setRagSearch: (kind) => setRagSearch(kind === 'embeddings' ? 'emb' : 'bm25'),
    loadWebLLM: async () => { try { const id = await window.LLM.loadWebLLM($('wlmodel').value, onProgress); $('wltext').textContent = `Ready: ${id}. Ask away.`; save(); return { ready: true, model: id }; } catch (e) { $('wltext').textContent = `Could not load: ${e.message}`; return { ready: false, error: e.message }; } },
  };
  window.dispatchEvent(new Event('brag-ready'));
})();
