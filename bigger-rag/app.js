// The page: paragraphs (RAG searches them, Bigger reads them into read-only facts), a chat that asks both sides or tells Bigger a fact, and a running score.
(() => {
  const D = window.RagDemo, $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let S = window.SAMPLES.farm; let ix = null, kb = null, chunks = [], score = null;

  let chatLines = [], readMs = 0;
  function apply() {
    chunks = D.chunksOf($('docs').value); ix = D.index(chunks); const t0 = performance.now(); kb = D.teach($('docs').value, chatLines); readMs = performance.now() - t0;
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
  function reset() { apply(); score = { rag: blank(), ret: blank(), dir: blank() }; renderScore(); intro(); }
  function relearn(note) { apply(); if (note) { const t = el('div', 'told'); t.append(el('div', 'who', 'Bigger'), el('div', null, note)); $('chat').append(t); t.scrollIntoView({ behavior: 'smooth', block: 'end' }); } }
  /* a line without a question mark is a fact for Bigger: it reads it, and says back what it learned or why it could not */
  function tell(line) {
    line = line.trim().replace(/([^.!])$/, '$1.'); $('chat').append(el('div', 'q', line));
    chatLines = [...chatLines.filter((c) => c !== line), line]; apply();
    const r = kb.report.filter((x) => x.from === 'chat' && x.line === line).at(-1); const t = el('div', 'told'); t.append(el('div', 'who', 'Bigger'));
    if (r?.kept) { t.append(el('div', null, `Got it: ${r.saysBack.join(' ')}`)); if (r.replaced.length) t.append(el('div', 'says', `This replaces ${r.replaced.map((c) => `"${c.was}"`).join(', ')}. You can delete it in the facts list.`)); }
    else { chatLines = chatLines.filter((c) => c !== line); apply(); t.append(el('div', null, r?.already ? 'Nothing changed. I already hold that, or a name keeps the first kind it was given, and I ask if it is another one.' : `I couldn't read that${r?.newWords.length ? `. Words I don't hold yet: ${r.newWords.join(', ')}` : ''}. Teach me those words first, and I will read it.`)); }
    $('chat').append(t); t.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }
  const blank = () => ({ ms: 0, asked: 0, right: 0, wrong: 0, missed: 0, tokens: 0, clashes: 0, graded: 0 });
  const isSample = () => !chatLines.length && [S.docs, S.docsWrongFirst].filter(Boolean).map((x) => x.trim()).includes($('docs').value.trim());
  const wrongFirst = () => $('docs').value.trim() === S.docsWrongFirst.trim();

  function intro() {
    const chat = $('chat'); chat.replaceChildren(); const box = el('div', 'intro'); box.id = 'about';
    box.append(el('div', 'kick', 'A live comparison, in your browser'));
    box.append(el('h2', 'big', 'Right facts, not similar sentences.'));
    box.append(el('p', 'lead', 'Plain RAG searches for sentences that look like your question. BRAG has Bigger read the same sentences into facts and work the answer out by logic. Ask the same question; compare the two replies and the cards they fill from the table.'));
    const strip = el('div', 'strip'); for (const t of ['Browser only', 'No backend', 'No LLM needed', 'Answer keys from the data']) strip.append(el('span', null, t)); box.append(strip);
    /* the flow of one turn, drawn */
    const flow = el('div', 'flow'); const node = (k, v) => { const n = el('div', 'fn'); n.append(el('div', 'fk', k), el('div', 'fv', v)); return n; };
    const two = el('div', 'f2'); two.append(node('RAG · search', 'similar sentences → answer'), node('BRAG · Bigger', 'facts by logic → answer'));
    flow.append(node('Your question', isSample() ? `about the ${S.table} table` : 'about your text'), el('div', 'fa', '↓'), node('Same sentences', 'made from the table by the To English code'), el('div', 'fa', '↙ ↘'), two, el('div', 'fa', '↓'), node('Card', 'picks rows by ID + fields; code fills the values'));
    box.append(flow);
    if (isSample()) { box.append(el('div', 'kick', `Example · ${S.title}`)); box.append(el('p', 'lead', S.blurb)); }
    if (isSample() && S.examples) { const tr = el('div', 'try'); tr.append(el('div', 'tryh', 'Try one:'));
      for (const x of S.examples) { const b = el('button', 'ex'); b.dataset.testid = 'example'; b.append(el('b', null, x.q), el('span', null, x.shows)); b.onclick = () => ask(x.q); tr.append(b); }
      box.append(tr); }
    const how = el('details', 'fine'); how.append(el('summary', null, 'How it works'));
    how.append(el('p', null, 'Both sides first retrieve FACTS from the same paragraphs. RAG: the passages a search finds. BRAG: the facts Bigger finds by logic, after reading the paragraphs into what it knows. Then the same answer step (one prompt template, rephrase or generate) turns each side\'s facts into an answer. BRAG also answers directly, with no LLM, worded by the BRAG subject.'));
    how.append(el('p', null, 'Cards: an answerer never writes values. It returns {answer, card, ids, fields}; code fills the values from the table by ID, and an ID or field that is not in the table shows as an error. BRAG direct picks by code from Bigger\'s reasoning chain; with an LLM, both sides get the same pick prompt with their facts, each fact tagged with the row IDs it names.'));
    how.append(el('p', null, 'One BRAG subject (bottom left) is used for every example. It is plain lines; edit one and ask again.')); box.append(how);
    if (isSample()) { const all = el('details', 'fine'); all.append(el('summary', null, `All ${S.questions.length} test questions`)); const chips = el('div', 'chips');
      const run = el('button', 'btn sm', `Run all ${S.questions.length}`); run.onclick = () => { for (const x of S.questions) ask(x.q); }; chips.append(run);
      for (const x of S.questions) { const c = el('button', 'chip', x.q); c.onclick = () => ask(x.q); chips.append(c); } all.append(chips); box.append(all); }
    const fine = el('details', 'fine'); fine.append(el('summary', null, 'What the score does and does not mean'));
    const caveats = el('ul');
    for (const s of ['Measured offline with Qwen2.5-1.5B (generate mode, same prompt both sides) on the 34 questions: BRAG direct 34/34 at 0 tokens, with reasons. RAG + 1.5B LLM 18/34; the full table in the prompt 21/34; BRAG facts + LLM 19/34. These examples are written in simple school English on purpose, to show a large vocabulary is not always needed.',
      'With no LLM, RAG answers with a simple sentence picker, which can\'t say yes or no. Pick an LLM (top right) for a fair baseline; both sides then get the same prompt.',
      'The examples and questions were written for this demo, in the simple English Bigger reads. The answer keys are computed from the tables. A "no" about places or rules also counts "I don\'t know" as right.',
      'Two lines that clash are both held and flagged; asked about them, Bigger asks which is right. Order does not decide it. A place told twice is noticed too, and Bigger asks which is right.',
      'By design, a small vocabulary: Bigger reads simple English (numbers up to 10, one-word places, and the words it has been taught). The example tables are written in simple school English on purpose, to show that useful retrieval and deduction do not always need a large vocabulary or a big model. The vocabulary grows by teaching. On free text with harder words, Bigger skips the lines it can\'t read and shows them.',
      'The BRAG subject decides the wording. It says "no" when it was not told, because a table says all there is.']) caveats.append(el('li', null, s));
    fine.append(caveats); box.append(fine);
    const ag = el('details', 'fine'); ag.append(el('summary', null, 'Use it with Claude in Chrome'));
    ag.append(el('p', null, 'Every box has a label, and the page offers tools (window.BRAG, and WebMCP where the browser has it). Ask Claude, for example:'));
    const ex = el('ul'); for (const s of ['"Run all the questions and tell me which side got the most right."', '"Add an asset named Pip, a phone in the office, to the table, turn it into English, then ask: Where is Pip?"', '"Change the answering subject so that when it was not told it says no, then ask: Is Atlas a service?"', '"Upload this CSV as the table and write the To English code with the LLM."']) ex.append(el('li', null, s));
    ag.append(ex); box.append(ag);
    chat.append(box);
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
  const ask = (q, mood = 'question') => { queue = queue.then(() => turn(q, mood)).catch((e) => console.error(e)); return queue; };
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
     Each reply shows up as soon as it is ready; its reasoning sits in a closed "Reasoning" section. */
  const pause = (msv) => new Promise((ok) => setTimeout(ok, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : msv));
  /* types a short answer in, a few characters at a time (answers made without an LLM are ready at once; this is only display) */
  async function typeIn(c, text) { for (let i = 1; i <= text.length; i += 3) { c.stream(text.slice(0, i)); await pause(12); } c.stream(text); }
  async function turn(q, mood = 'question') {
    q = q.trim(); if (!q || !kb) return; const chat = $('chat'); const c0 = usableCfg(); const cfg = c0?.skip ? null : c0;
    const qb = el('div', 'q', q); chat.append(qb); const box = el('div', 'replies'); chat.append(box);
    const skipNote = c0?.skip ? { warn: c0.skip } : null; const mode = $('llmmode').value;
    const pending = (name, big) => { const c = card(name, big); box.append(c.el); c.el.scrollIntoView({ behavior: 'smooth', block: 'end' }); return c; };
    const done = (c) => { box.append(c.el); c.el.classList.remove('pending'); c.el.scrollIntoView({ behavior: 'smooth', block: 'end' }); };
    const dc = pending(cfg ? 'BRAG direct · no LLM' : 'BRAG', true), rc = cfg ? pending('BRAG + LLM', true) : null, pc = pending(cfg ? 'RAG + LLM' : 'RAG', false);

    /* retrieval, both sides (real work, timed): RAG searches the sentences; Bigger finds facts by logic */
    let t = performance.now(); const p = await ragSearch(q); const pF = ragFacts(p); const pFind = performance.now() - t; const pClash = p.found.filter((x) => D.check(kb, x.chunk).clash).length;
    t = performance.now();
    /* how Bigger heard the line (the BRAG subject's listening lines): a request is never told to the engine; it becomes the
       question its lesson line names ("find X" -> "Where is X?") or a list of every X Bigger holds. Asking never changes what Bigger holds. */
    const heard = mood === 'request' ? B.listening.listen(q, hearing, { world: kb.world.W, run: (x) => { const e = B.engine.execute(x, B.brain, kb.world.W); const a = B.answering.answer(e, policies, x); return { said: a.applied?.length ? a.said : e.said, why: e.why, asks: a.asks ?? [] }; } }) : null;
    const bq = heard?.asked ?? `${q.replace(/[.!?\s]+$/, '')}?`; const listed = heard && !heard.asked ? heard : null;
    const r = D.biggerRetrieve(kb, bq); r.missing ??= []; if (listed) r.missing = [];
    if (heard) qb.append(el('span', 'mood', ` · request${heard.asked ? `, asked as "${heard.asked}"` : ''}, never taught`));
    const made = new Set(r.facts.filter((f) => f.source?.kind === 'read').map((f) => f.s)); if (made.size) { r.facts = r.facts.filter((f) => !made.has(f.s)); r.lines = (r.lines ?? []).filter((x) => !made.has(x)); if (made.has(r.answer)) r.answer = null; } const w = r.missing.length || listed ? null : worded(bq); const rF = bragFacts(r); const rFind = performance.now() - t;
    /* cards: both sides' facts carry row IDs the same way; the answerer picks card, IDs and fields; code fills the values */
    const rows = records() ?? []; const C = window.Cards; const rules = rows.length ? C.rules(rows) : null;
    const pFT = C.tag(pF, rows), rFT = C.tag(rF, rows); const idsOf = (fs) => [...new Set(fs.flatMap((f) => C.idsIn(f, rows)))];
    const cards = {}; const cardFor = (c, pick, offered, path, who, side) => { if (!rows.length || !pick) return; const f = C.fill(pick, rows, offered); cards[side] = { pick, filled: { card: f.card, items: f.items.map(({ id, name, fields }) => ({ id, name, fields })), errors: f.errors, notes: f.notes } }; c.ui(C.render(f, showRow, path), pick, f, who); };
    const knowsNot = r.by !== 'bigger' && /don't know/i.test(r.asked?.said ?? '');
    const listedSaid = listed && !/don't know/i.test(listed.said ?? '') ? listed.said.split(', ').map((n) => (records() ?? []).find((x) => String(x.name).toLowerCase() === n)?.name ?? n).join(', ') : null;
    const asksBack = w?.asks.length && w.applied.some((l) => /clash|place changes/i.test(l)) ? w.asks[0] : null;
    const raw = listedSaid ?? asksBack ?? (r.missing.length || knowsNot ? null : w ? (w.said || (w.asks.length ? w.asks[0] : null)) : r.answer);
    const said = raw != null ? cap(raw) : listed ? `I don't know (${listed.why}).` : knowsNot ? `I don't know (${r.asked.because || 'not told'}).` : r.missing.length ? `I don't know. No fact I hold mentions ${r.missing.map((x) => `"${x}"`).join(', ')}.` : 'I don\'t know.';
    const bFacts = rF.map((x) => ({ s: x, src: (r.facts.find((f) => f.s === x) ?? {}).source }));
    const chainOf = (because) => String(because ?? '').split(':')[0].replace(/\s*->\s*thing\b/, '').replace(/->/g, '→');
    const bragSteps = async (c) => { c.step(`Retrieving facts by logic · ${r.facts.length} found${r.keptOut.length ? `, ${r.keptOut.length} kept out` : ''}`); await pause(140);
      if (r.by === 'bigger' && /->/.test(r.because ?? '')) { c.step(`Following ${chainOf(r.because)}`); await pause(160); }
      c.step(r.by === 'bigger' ? 'Deducing' : r.missing.length ? `No fact mentions ${r.missing.join(', ')}` : knowsNot ? 'Not told' : 'Picking the best fact'); await pause(120);
      if (w) { c.step(`Wording with the subject: ${w.applied[0]}`); await pause(120); } };

    /* BRAG direct: no LLM, 0 tokens */
    const dg = asksBack ? 'asks' : grade(q, raw);
    const runDirect = async () => { await bragSteps(dc); await typeIn(dc, said); dc.stop(rFind);
      dc.set(said, dg, [ms(rFind), '0 LLM tokens', r.by === 'bigger' ? `because ${r.because}` : r.missing.length ? 'does not know' : `${r.facts.length} facts`, ...(w?.asks ?? []).map((x) => ({ warn: `Bigger asks: ${x}` })), ...(w?.guesses ?? []).map((x) => `reading: ${x}`), w ? `worded by: ${w.applied.join(' ')}` : null, cfg ? null : skipNote], () => proof(r, null, w), raw == null, bFacts);
      const dPick = listedSaid ? { answer: said, card: 'list', ids: C.idsIn(listedSaid, rows), fields: C.pickByCode(r, null, q, rows).fields } : C.pickByCode(r, raw ?? null, q, rows); cardFor(dc, dPick, null, r.by === 'bigger' ? chainOf(r.because).split(' → ').map((x) => x.replace(/^in /, '').trim()).filter((x) => x && !/\s(can|has)\s/.test(x)).map((x) => rows.find((y) => [String(y.name).toLowerCase(), String(y.name).toLowerCase().replace(/s$/, '')].includes(x))?.name ?? x) : [], 'code (no LLM)', 'direct');
      done(dc); lastTx = { question: q, answer: raw ?? null, by: r.by, facts: r.facts.map((f) => ({ fact: f.s, source: f.source.kind === 'paragraph' ? `paragraph ${f.source.para}` : f.source.kind, because: f.source.because ?? f.because ?? null })) }; if ($('txon').checked) transformInto(dc.el, lastTx); };

    /* the answer step for each side, streamed; both sides in parallel (the browser model takes one at a time) */
    let pLLM = null, rLLM = null, pAns = p.answer, rAns = raw, pMs = pFind, rMs = rFind;
    const ask1 = async (c, facts, draft) => { if (!cfg || !facts.length) return null; c.tok.up = Math.ceil((window.LLM.MODES[mode].length + facts.join(' ').length + q.length) / 4);
      c.step(`${mode === 'rephrase' ? 'Rephrasing' : 'Generating'} with ${cfg.model || cfg.kind}`);
      const x = await side(cfg, C.tag(facts, rows), q, draft, (text) => { c.stream(text); c.tok.down = Math.ceil(text.length / 4); }, rules);
      if (x && !x.error) { if (x.inTok != null) c.tok.up = x.inTok; if (x.outTok != null) c.tok.down = x.outTok; } return x; };
    const runRag = async () => { const t1 = performance.now(); pc.step(`Searching · ${p.how}`); await pause(140);
      pLLM = await ask1(pc, pF, p.answer); pMs = pFind + (pLLM?.ms ?? 0);
      const ok = pLLM && !pLLM.error; pAns = ok ? pLLM.text : p.answer; const shown = pAns ?? (ok ? 'I don\'t know.' : null);
      if (!ok) { pc.step(`Picking the best sentence`); await pause(100); if (shown) await typeIn(pc, shown); }
      pc.stop(ok ? pMs : pFind);
      pc.set(shown, grade(q, pAns), [ms(ok ? pMs : pFind), tokLine(pLLM, p.tokens), `${p.found.length} passages`, pLLM?.error ? { warn: `LLM failed: ${pLLM.error}. Shown without it.` } : null, pLLM?.perr ? { warn: `LLM card JSON: ${pLLM.perr}` } : null, ok ? `before the LLM: "${p.answer ?? 'none'}"` : null, pClash ? { warn: `${pClash} disagree with Bigger's facts` } : null, skipNote], () => howRag(p, pLLM), pAns == null, pF.map((x) => ({ s: x })));
      if (ok) cardFor(pc, pLLM.pick, idsOf(pF), [], 'the LLM, from passages', 'rag'); done(pc); };
    const runBrag = async () => { if (!rc) return; const t1 = performance.now(); await bragSteps(rc);
      rLLM = await ask1(rc, rF, raw); rMs = rFind + (rLLM?.ms ?? 0);
      const ok = rLLM && !rLLM.error; rAns = ok ? rLLM.text : raw; const shown = ok ? rLLM.text ?? 'I don\'t know.' : said; if (!ok) await typeIn(rc, shown);
      rc.stop(rMs);
      rc.set(shown, !ok && asksBack ? 'asks' : grade(q, rAns), [ms(rMs), tokLine(rLLM, Math.ceil(rF.join(' ').length / 4)), `${rF.length} facts`, rLLM?.error ? { warn: `LLM failed: ${rLLM.error}. Shown without it.` } : null, rLLM?.perr ? { warn: `LLM card JSON: ${rLLM.perr}` } : null, ok ? `before the LLM: "${raw ?? 'I don\'t know'}"` : null], () => proof(r, rLLM, w), rAns == null, bFacts);
      if (ok) cardFor(rc, rLLM.pick, idsOf(rF), [], 'the LLM, from Bigger\'s facts', 'brag'); else cardFor(rc, C.pickByCode(r, raw ?? null, q, rows), null, [], 'code (no LLM)', 'brag'); done(rc); };
    if (cfg?.kind === 'webllm') { await Promise.all([runDirect(), runRag().then(runBrag)]); } else await Promise.all([runDirect(), runRag(), runBrag()]);

    const llmOut = (x) => x ? (x.error ? { error: x.error, prompt: x.sent } : { text: x.raw, prompt: x.sent, tokens: (x.inTok ?? 0) + (x.outTok ?? 0) }) : null;
    const pTok = pLLM && !pLLM.error ? (pLLM.inTok ?? 0) + (pLLM.outTok ?? 0) : p.tokens; const rTok = rLLM && !rLLM.error ? (rLLM.inTok ?? 0) + (rLLM.outTok ?? 0) : Math.ceil(rF.join(' ').length / 4);
    last = { q, mood, cards, search: p.how, rag: { answer: pAns, ownAnswer: p.answer, llm: llmOut(pLLM), facts: pF, ms: pMs }, brag: { answer: rAns, ms: rMs, direct: { answer: raw, ms: rFind, tokens: 0, subjectLines: w?.applied ?? [], asks: w?.asks ?? [], readings: w?.guesses ?? [], engineSaid: r.answer ?? null }, by: r.by, because: r.because ?? null, llm: llmOut(rLLM), facts: r.facts.map((f) => ({ fact: f.s, source: f.source })), keptOut: r.keptOut.map((x) => ({ line: x.line, clash: x.clash, replacedBy: x.replacedBy ?? null })), missing: r.missing ?? [] } };
    tally(score.rag, grade(q, pAns), pTok, pClash, pMs); tally(score.ret, !(rLLM && !rLLM.error) && asksBack ? 'asks' : grade(q, rAns), rTok, 0, rMs); tally(score.dir, dg, 0, 0, rFind); renderScore();
  }
  /* the exact prompt one side sent, for the proof */
  const promptBox = (llm) => { const d = el('div', 'sent'); d.append(el('div', 'tag', `Exact prompt sent, mode "${llm.mode}" (same template on both sides)`)); d.append(el('pre', null, `SYSTEM: ${llm.sent.system}\n\nUSER: ${llm.sent.user}`)); return d; };
  const tokLine = (r, est) => r && !r.error ? `${r.inTok ?? '?'} in + ${r.outTok ?? '?'} out tokens` : est ? `~${est} tokens an LLM would read` : '0 LLM tokens';
  const ms = (v) => ({ time: v < 1 ? `${v.toFixed(2)} ms` : v < 1000 ? `${v.toFixed(1)} ms` : `${(v / 1000).toFixed(2)} s` });
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  function tally(s, g, tokens, clashes, took) { s.ms += took; s.asked++; s.tokens += tokens; s.clashes += clashes; if (g) { s.graded++; s[g === 'asks' ? 'missed' : g]++; } }

  /* one chat reply: who, the answer, time and tokens; everything else (facts, notes, proof) under a closed "Reasoning" */
  function card(name, big) {
    const c = el('div', `card reply pending${big ? ' bg' : ''}`); const who = el('div', 'who'); who.append(el('span', 'name', name)); c.append(who);
    const live = el('div', 'live'); const spin = el('span', 'spin', '✻'); const verb = el('span', 'verb', 'Starting…'); const tick = el('span', 'tick'); live.append(spin, verb, tick);
    const steps = el('div', 'steps'); const ans = el('div', 'ans none', ''); const m = el('div', 'meta'); c.append(live, steps, ans, m);
    /* Claude Code-style live line: a turning glyph, a verb, and a ticker (elapsed · ↑ tokens in · ↓ tokens out) */
    const GLYPHS = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢']; let g = 0; const t0 = performance.now(); const tok = { up: 0, down: 0 };
    const fmt = (msv) => (msv < 1000 ? `${Math.round(msv)}ms` : `${(msv / 1000).toFixed(1)}s`); const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
    const paint = (msv) => { tick.textContent = `(${fmt(msv)}${tok.up || tok.down ? ` · ↑ ${k(tok.up)} · ↓ ${k(tok.down)} tokens` : ''})`; };
    const timer = setInterval(() => { g = (g + 1) % GLYPHS.length; spin.textContent = GLYPHS[g]; paint(performance.now() - t0); }, 110);
    let cur = null; const doneStep = () => { if (cur) { cur.className = 'st ok'; cur.firstChild.textContent = '✓'; } };
    const d = el('details', 'how'); d.append(el('summary', null, 'Reasoning')); c.append(d); let how = () => []; const inner = el('div', 'inner'); d.append(inner);
    d.addEventListener('toggle', () => { if (d.open && !inner.dataset.filled) { inner.dataset.filled = '1'; how().forEach((n) => inner.append(n)); } });
    return { el: c, tok,
      say(v) { verb.textContent = v; },
      /* the answer card, and its pick as JSON under Reasoning */
      ui(node, pick, filled, who) { ans.after(node); const b = el('div', 'pickbox'); b.append(el('div', 'tag', `Card picked by ${who}: card, IDs and fields only. Values were filled by code from the table, by ID.`), el('pre', null, JSON.stringify(pick, null, 1)));
        if (filled.errors.length) b.append(el('div', 'warn', `${filled.errors.length} error${filled.errors.length > 1 ? 's' : ''}: ${filled.errors.join('; ')}`)); else b.append(el('div', 'fs', 'Every ID and field exists in the table.'));
        d.insertBefore(b, inner); },
      step(text) { doneStep(); cur = el('div', 'st run'); cur.append(el('span', 'sti', '•'), el('span', null, text)); steps.append(cur); verb.textContent = text; },
      stream(text) { ans.className = 'ans'; ans.textContent = text; },
      stop(realMs) { doneStep(); clearInterval(timer); live.className = 'live done'; spin.textContent = '✓'; verb.textContent = 'Done'; paint(realMs ?? performance.now() - t0); },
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
    else step(n, 'Answer, the best matching fact', [el('div', 'pl', r.answer ?? '(none)'), el('div', 'fs', 'Bigger could not compose this one itself; the facts above are everything the answer step saw.')]);
    if (w) step(n + 1, 'Worded by the answering subject (no LLM)', [el('div', 'pl', `Engine said "${r.answer}"; the subject says "${w.said || w.asks.join(' ')}"`), ...w.applied.map((l) => el('div', 'subj-lines', l))]);
    if (llm?.sent) step(n + (w ? 2 : 1), llm.error ? `LLM wording failed: ${llm.error}` : 'Worded by the LLM, from the context above only', [...(llm.error ? [] : [el('div', 'pl', `"${llm.raw}" (${ms(llm.ms).time})`)]), promptBox(llm)]);
    return out;
  }
  function renderScore() {
    const box = $('score'); box.replaceChildren();
    for (const [k, name] of [['rag', llmCfg() ? 'RAG + LLM' : 'RAG'], ['ret', llmCfg() ? 'BRAG + LLM' : 'BRAG'], ...(llmCfg() ? [['dir', 'BRAG direct (no LLM)']] : [])]) { const s = score[k]; const side = el('div', 'side'); const h = el('h3', null, name); if (k !== 'rag') h.style.color = 'var(--bigger)'; side.append(h);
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
  const llmName = () => { const k = $('llmkind').value; return k === 'none' ? 'No LLM' : `${k === 'webllm' ? $('wlmodel').value.split('-Instruct')[0] + (window.LLM.webllmReady() ? '' : ' (not loaded)') : $('apimodel').value || k} · ${$('llmmode').value}`; };
  function onProgress(f, text) { $('wlbar').style.width = `${Math.round(f * 100)}%`; $('wltext').textContent = text; }
  function showLLM() { const k = $('llmkind').value; $('wlbox').hidden = k !== 'webllm'; $('apibox').hidden = !(k === 'openai' || k === 'anthropic');
    if (k === 'openai' && (!$('apimodel').value || $('apimodel').value.startsWith('claude'))) { $('apibase').value ||= 'https://api.openai.com/v1'; $('apimodel').value = 'gpt-4o-mini'; }
    if (k === 'anthropic' && (!$('apimodel').value || !$('apimodel').value.startsWith('claude'))) $('apimodel').value = 'claude-haiku-4-5';
    $('apibaserow').hidden = k !== 'openai'; save(); }
  function save() { $('llmsum').textContent = llmName(); const v = { kind: $('llmkind').value, mode: $('llmmode').value, wl: $('wlmodel').value, base: $('apibase').value, model: $('apimodel').value, remember: $('remember').checked, key: $('remember').checked ? $('apikey').value : '' };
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
        if (v == null || v === '') { tr.append(el('td', 'null', 'null')); return; }
        if (ty === 'enum') { const td = el('td'); td.append(el('span', 'pill', String(v))); tr.append(td); return; }
        tr.append(el('td', ty === 'pk' ? 'id' : ty === 'fk' ? 'fk' : ty === 'number' ? 'num' : ty === 'date' ? 'date' : null, ty === 'number' ? Number(v).toLocaleString('en-US') : String(v))); });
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
    renderData(); $('docs').value = S.docs; chatLines = []; reset(); }
  for (const [id, smp] of Object.entries(window.SAMPLES).filter(([, x]) => x.data)) { const o = el('option', null, smp.title); o.value = id; $('samplepick').append(o); }
  /* the example tabs: same page, same BRAG subject, another table */
  for (const id of ['search', 'handbook', 'assets']) { const b = el('button', null, window.SAMPLES[id].tab); b.dataset.id = id; b.dataset.testid = `example-tab-${id}`; b.setAttribute('role', 'tab');
    b.onclick = () => { pickSample(id); if (S.examples) ask(S.examples[0].q); }; $('extabs').append(b); }
  $('samplepick').onchange = () => pickSample($('samplepick').value);
  $('txcode').value = window.Sandbox.TRANSFORM;

  $('ask').addEventListener('submit', (e) => { e.preventDefault(); const q = $('q').value.trim(); $('q').value = ''; if (!q) return; send(q); });
  /* Ask or Tell, chosen by the visitor next to the chat box (default Ask). Ask: a question, or a request ("Show the coats in
     the loft.") run as a search; never taught. Tell: the line is taught to Bigger as a fact. */
  function send(line, how = $('qmode').value) {
    const kind = how === 'tell' ? 'something to learn' : B.listening.kindOf(line, hearing).kind;
    if (kind === 'something to learn' && how !== 'ask') { queue = queue.then(() => tell(line)); return 'tell'; }
    const mood = kind === 'request' ? 'request' : 'question'; ask(line, mood); return mood; }
  $('use').onclick = reset;
  $('sample').onclick = () => pickSample($('samplepick').value);

  /* the answering subject: plain lines ("When I was not told, I say I don't know.") that word Bigger's answer when the engine notices something */
  const B = window.Bigger; let policies = B.answering.readPolicies(B.answering.lesson); let hearing = B.listening.readListening(B.listening.lesson);
  /* the one BRAG subject holds both kinds of lines: how Bigger answers (answering) and how it listens (question, request,
     something to learn). Each reader takes its own lines; a line neither reads is named back. */
  function readSubject() { const text = $('subj').value; policies = B.answering.readPolicies(text); hearing = B.listening.readListening(text);
    const used = new Set([...policies.rules.map((x) => x.line), ...hearing.rules.map((x) => x.line), hearing.otherwise?.line, ...Object.values(hearing.requests).map((x) => x.line)].filter(Boolean).map((l) => l.trim()));
    const unread = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !used.has(l) && !/^when unsure, i /i.test(l));
    const nReq = Object.keys(hearing.requests).length;
    $('subjmsg').textContent = `${policies.rules.length} answering rule${policies.rules.length === 1 ? '' : 's'}, ${hearing.rules.length + (hearing.otherwise ? 1 : 0)} listening rules, ${nReq} request${nReq === 1 ? '' : 's'} read, mode "${policies.mode}".${unread.length ? ` Not read: ${unread.map((l) => `"${l}"`).join(', ')}` : ''}`;
    return { rules: policies.rules.map((x) => x.line), listening: [...hearing.rules.map((x) => x.line), hearing.otherwise?.line, ...Object.values(hearing.requests).map((x) => x.line)].filter(Boolean), mode: policies.mode, feedback: unread }; }
  /* runs the question once more to see the engine's signals, then lets the subject word it; null when no rule fired */
  function worded(q) { if (!policies.rules.length) return null; const x = B.engine.execute(q, B.brain, kb.world.W); const a = B.answering.answer(x, policies, q);
    return a.applied?.length ? { said: a.said ?? '', asks: a.asks ?? [], guesses: a.guesses ?? [], applied: [...new Set(a.applied)] } : null; }
  $('subj').value = window.BRAG_SUBJECT ?? B.answering.lesson; $('subj').addEventListener('input', () => { readSubject(); $('subjmode').value = policies.mode; }); readSubject(); $('subjmode').value = policies.mode;
  /* the Ask / Just understand switch is one line of the subject: switching it rewrites that line */
  $('subjmode').onchange = () => { const line = $('subjmode').value === 'ask' ? 'When unsure, I ask.' : 'When unsure, I just understand.'; const t = $('subj').value.split('\n').filter((l) => !/^\s*when unsure, i /i.test(l)); $('subj').value = [...t, line].join('\n'); readSubject(); };

  $('ragsearch').onchange = () => setRagSearch($('ragsearch').value);
  $('advanced').onchange = () => document.body.classList.toggle('adv', $('advanced').checked);
  /* panels: tabs, collapse, and the splitter between the work grid and the chat */
  const tabs2 = (a, b, boxA, boxB, after) => { const go = (second) => { $(a).classList.toggle('on', !second); $(b).classList.toggle('on', second); $(boxA).hidden = second; $(boxB).hidden = !second; after?.(second); }; $(a).onclick = () => go(false); $(b).onclick = () => go(true); return go; };
  const showFacts = tabs2('tabpara', 'tabfacts', 'docs', 'factsbox'); const showTx = tabs2('tabsubj', 'tabtx', 'subjbox', 'txbox', (tx) => { $('txonrow').hidden = !tx; });
  const fitRows = () => { const m = (id) => $(id).classList.contains('min'); $('work').style.gridTemplateRows = [['p-table', 'p-code'], ['p-para', 'p-tx']].map(([x, y]) => (m(x) && m(y) ? 'auto' : '1fr')).join(' '); };
  for (const p of document.querySelectorAll('.panel')) { const b = p.querySelector('.min'); b.onclick = () => { p.classList.toggle('min'); b.textContent = p.classList.contains('min') ? '+' : '–'; b.setAttribute('aria-expanded', String(!p.classList.contains('min'))); fitRows(); }; }
  { const sp = $('split'), app = $('app'); const set = (px) => { const w = Math.min(Math.max(px, 320), app.clientWidth - 420); app.style.setProperty('--chatw', `${w}px`); };
    sp.onpointerdown = (e) => { sp.setPointerCapture(e.pointerId); sp.onpointermove = (m) => set(app.getBoundingClientRect().right - m.clientX); sp.onpointerup = () => { sp.onpointermove = null; }; };
    sp.onkeydown = (e) => { const cur = $('app').querySelector('main').clientWidth; if (e.key === 'ArrowLeft') set(cur + 30); if (e.key === 'ArrowRight') set(cur - 30); }; }

  /* phone-style autocomplete (no LLM): next words from the taught lines (sentences, chat, school lessons), half-typed words
     completed from the words Bigger knows plus the table's names and values; words Bigger can't read are named under the box */
  let sug = null, caseOf = new Map(); const KEEP_LOWER = new Set(['a', 'an', 'the', 'is', 'in', 'of']);
  function buildSuggester() {
    const words = new Set(); for (const w of B.allowedWords(kb.world, B.engineSource)) words.add(w); for (const l of [...B.baseLessons.map((x) => x.line), ...kb.report.filter((x) => x.kept).map((x) => x.line)]) for (const w of l.toLowerCase().match(/[a-z']+/g) ?? []) words.add(w);
    caseOf = new Map(); for (const m of `${$('docs').value} ${JSON.stringify(records() ?? [])}`.matchAll(/\b[A-Z][a-z']+\b/g)) if (!caseOf.has(m[0].toLowerCase())) caseOf.set(m[0].toLowerCase(), m[0]);
    for (const r of records() ?? []) for (const v of Object.values(r)) for (const w of String(v ?? '').toLowerCase().match(/[a-z']+/g) ?? []) words.add(w);
    const lines = [...$('docs').value.split(/\n+/), ...chatLines, ...B.baseLessons.map((l) => l.line)];
    sug = window.Suggest.suggester({ lines, words: [...words] });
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
      if (bad.length) { unk.append('Bigger does not know: '); for (const w of bad.slice(0, 12)) unk.append(el('u', null, w)); } }
    input.addEventListener('input', show); input.addEventListener('click', show); input.addEventListener('focus', show); input.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow')) show(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Tab' && !e.shiftKey && strip.querySelector('button')) { e.preventDefault(); strip.querySelector('button').click(); } });
    return show;
  }
  const showDocsSug = wireSuggest($('docs'), $('sugdocs'), $('unkdocs')); const showQSug = wireSuggest($('q'), $('sugq'), $('unkq'));
  const apply0 = apply; apply = function () { apply0(); buildSuggester(); showDocsSug(); };
  pickSample('search');
  if (S.examples) ask(S.examples[0].q).then(() => [...$('chat').querySelectorAll('.q')].at(-1)?.scrollIntoView({ block: 'start' })); // the page opens on a worked example

  /* hooks for tools.js (browser agents such as Claude in Chrome): every section's action, with plain JSON results */
  const facts = () => kb.report.map((r) => ({ line: r.line, from: r.from, paragraph: r.para ?? null, learned: !!r.kept, clash: r.clash ?? null, saysBack: r.saysBack ?? [], newWords: r.newWords ?? [], replacedBy: r.replacedBy ?? null }));
  window.BRAGApp = {
    samples: () => Object.entries(window.SAMPLES).filter(([, x]) => x.tab).map(([id, x]) => ({ id, title: x.title, hasData: !!x.data, questions: x.questions.map((y) => y.q) })),
    pickSample: (id) => { pickSample(id); return { sample: $('samplepick').value, paragraphs: $('docs').value }; },
    getParagraphs: () => $('docs').value,
    setParagraphs: (text) => { $('docs').value = text; chatLines = []; reset(); return { passages: chunks.length, facts: facts().filter((f) => f.learned).length }; },
    reread: () => { reset(); return { passages: chunks.length, facts: facts().filter((f) => f.learned).length }; },
    facts,
    ask: async (q) => { const before = last; await ask(q, B.listening.kindOf(q, hearing).kind === 'request' ? 'request' : 'question'); return last === before ? null : last; },
    tell: async (line) => { await (queue = queue.then(() => tell(line))); const t = line.trim().replace(/([^.!])$/, '$1.'); const r = facts().filter((f) => f.from === 'chat' && f.line === t).at(-1); const said = [...([...$('chat').querySelectorAll('.told')].at(-1)?.children ?? [])].slice(1).map((x) => x.textContent).join(' '); return { ...(r ?? { line: t, learned: false }), bigger: said }; },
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
    getSubject: () => ({ text: $('subj').value, ...readSubject() }),
    setSubject: (text) => { $('subj').value = text; return readSubject(); },
    getTransformCode: () => $('txcode').value,
    setTransformCode: (code) => { $('txcode').value = code; return { ok: true }; },
    setTransformOn: (on) => { $('txon').checked = !!on; return { on: $('txon').checked }; },
    runTransform: async (payload) => (payload ?? lastTx) ? window.Sandbox.run($('txcode').value, payload ?? lastTx) : { ok: false, e: 'Ask a question first.' },
    getLast: () => last,
    getScore: () => score,
    setAnswerWith: (o) => { if (o.kind) $('llmkind').value = o.kind; if (o.mode) $('llmmode').value = o.mode; if (o.webllmModel) $('wlmodel').value = o.webllmModel; if (o.base != null) $('apibase').value = o.base; if (o.key != null) $('apikey').value = o.key; showLLM(); if (o.model) { $('apimodel').value = o.model; save(); } save(); return { kind: $('llmkind').value, mode: $('llmmode').value, model: $('llmkind').value === 'webllm' ? $('wlmodel').value : $('apimodel').value }; },
    setRagSearch: (kind) => setRagSearch(kind === 'embeddings' ? 'emb' : 'bm25'),
    loadWebLLM: async () => { try { const id = await window.LLM.loadWebLLM($('wlmodel').value, onProgress); $('wltext').textContent = `Ready: ${id}. Ask away.`; save(); return { ready: true, model: id }; } catch (e) { $('wltext').textContent = `Could not load: ${e.message}`; return { ready: false, error: e.message }; } },
  };
  window.dispatchEvent(new Event('brag-ready'));
})();
