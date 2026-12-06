/* Web search with Bigger (owner Dec 6): a helper reads the web, Bigger keeps short checked notes and answers only from them.
   Two helpers: a small model in this browser (WebLLM), and Claude in Chrome (it calls this page's tools).
   The loop is NOT code: it is Bigger's lesson, plain lines like "When I do not know, the helper searches the web."
   The page only runs the actions those lines name: ask Bigger, search the web, tell Bigger, reply. "I" is always Bigger. */
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const B = window.Bigger, R = window.RagDemo, D = window.Dict, L = window.LLM;

  const LESSON = `When the user asks, the helper asks me.
When I know, the helper tells the user what I said.
When I do not know, the helper searches the web.
When the helper finds a page, it tells me short lines from it.
When the helper told me, it asks me again.
When I learned nothing new, I say what is still unknown.
When the helper tried 3 times, I say what is still unknown.`;

  /* ---------- Bigger: its notes, and the three calls (ask, tell, words) ---------- */
  let notes = []; let kb = R.teach('', []); const names = new Map(); // token -> { title, url }
  const pageTok = new Map(); // name -> tokens of the page text read for it (what a re-read would cost)
  const learnAll = () => { kb = R.teach('', notes.filter((n) => n.kept).map((n) => n.line)); };
  const tokenOf = (t) => { const w = String(t).replace(/\s*\(.*\)$/, '').replace(/^the /i, '').split(/[\s-]+/).filter(Boolean); return w.map((x, i) => (i ? x.toLowerCase() : x[0].toUpperCase() + x.slice(1).toLowerCase())).join('').replace(/[^A-Za-z0-9]/g, ''); };
  const showNames = (t) => { let o = String(t); for (const [tok, n] of names) o = o.replace(new RegExp(`\\b${tok}\\b`, 'gi'), n.title); return o; };
  const joinNames = (t) => { let o = String(t); for (const [tok, n] of names) { const re = new RegExp(`(the |a |an )?${n.title.replace(/\s*\(.*\)$/, '').replace(/^the /i, '').split(/[\s-]+/).map((x) => x.replace(/[^A-Za-z0-9']/g, '')).join('[\\s-]+')}`, 'gi'); o = o.replace(re, tok); } return o; };
  /* a line is kept only if its words are on the page it came from (the name, the shape's little words and the page's numbers count) */
  const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const SHAPE = new Set(['is', 'a', 'an', 'has', 'in', 'can', 'not', 'are', 'have']);
  function onPage(line, page, token) { if (!page) return null; const txt = `${page.title} ${page.text}`.toLowerCase(); const pw = new Set(txt.match(/[a-z0-9]+/g) ?? []); const flat = txt.replace(/[^a-z0-9]/g, '');
    const nums = new Set([...(txt.match(/\d+/g) ?? []), ...Object.entries(NUMW).filter(([k]) => pw.has(k)).map(([, v]) => String(v))]);
    for (const w of line.match(/[A-Za-z0-9]+/g) ?? []) { const lw = w.toLowerCase(); if (SHAPE.has(lw) || lw === String(token).toLowerCase()) continue;
      if (/^\d+$/.test(lw)) { if (!nums.has(lw)) return `"${w}" is not on the page`; continue; }
      const stem = lw.replace(/(ies|es|s)$/, ''); if (pw.has(lw) || pw.has(stem) || (lw.length > 5 && flat.includes(lw)) || (stem.length > 3 && [...pw].some((x) => x.startsWith(stem)))) continue;
      return `"${w}" is not on the page`; }
    return null; }
  const bigger = {
    ask(question) { const q = joinNames(question).replace(/([^?])$/, '$1?'); const r = R.biggerRetrieve(kb, q); const ok = r.by === 'bigger' && !(r.missing ?? []).length && r.answer;
      return { question: q, status: ok ? 'clear' : 'question', answer: ok ? r.answer : null, because: ok ? r.because ?? null : null, lines: ok ? r.lines ?? [] : [], failedWords: r.missing ?? [] }; },
    tell(line0, source = {}) { const line = joinNames(String(line0).trim()).replace(/([^.!])$/, '$1.');
      if (notes.some((n) => n.kept && n.line === line)) return { kept: true, already: true, line };
      const off = source.page ? onPage(line, source.page, source.token) : null; if (off) { const n = { line, kept: false, why: off, source }; notes.push(n); render(); save(); return { kept: false, why: off, line }; }
      const t = R.teach('', [...notes.filter((n) => n.kept).map((n) => n.line), line]); const r = t.report.filter((x) => x.line === line).at(-1);
      const kept = !!r?.kept && !(r.replaced ?? []).length; const why = kept ? null : (r?.replaced?.length ? `it clashes with my note ${r.replaced.map((c) => `"${c.was}"`).join(', ')}` : r?.asks?.join(' ') || (r?.newWords?.length ? `words I can not read yet: ${r.newWords.join(', ')}` : 'what I read back did not match'));
      notes.push({ line, kept, why, saysBack: r?.saysBack ?? [], source }); if (kept) kb = t; render(); save(); return { kept, why, line, saysBack: r?.saysBack ?? [] }; },
    words() { return [...B.allowedWords(kb.world, B.engineSource)].sort(); },
    notes() { return notes.map((n) => ({ line: showNames(n.line), kept: n.kept, why: n.why ?? null, source: n.source?.url ?? n.source?.title ?? null })); },
    name(title, url) { const tok = tokenOf(title); if (tok) names.set(tok, { title: title.replace(/\s*\(.*\)$/, ''), url }); return tok; },
  };

  /* ---------- the lesson drives the loop ---------- */
  const lessonLines = () => ($('lesson')?.value ?? LESSON).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const rule = (event) => { for (const l of lessonLines()) { const m = /^when (.+?), (.+?)\.?$/i.exec(l); if (m && m[1].toLowerCase() === event) return m[2].toLowerCase(); } return null; };
  const tries = () => { for (const l of lessonLines()) { const m = /^when the helper tried (\d+) times?/i.exec(l); if (m) return Number(m[1]); } return 3; };

  /* ---------- the in-browser helper: a small model, short prompts ---------- */
  const NOTE_SYS = (token) => `You read a web page and tell Bigger short lines it can keep. Never copy a page sentence: cut each fact down to one of these shapes: NAME is a KIND. / NAME has NUMBER THINGS. / NAME is in PLACE. / NAME can VERB. / NAME can not VERB. One fact per line, at most 6 lines, numbers as digits, names as ONE word. Leave out years, dates and anything that does not fit a shape. The name is ${token}.
Example page: 'Rex is a Norwegian sheepdog born in Oslo in 2015. He has four legs, two ears and is unable to climb trees.'
Example lines:
Rex is a dog.
Rex has 4 legs.
Rex has 2 ears.
Rex is in Oslo.
Rex can not climb.`;
  const ASK_SYS = 'Turn the user\'s question into ONE question for Bigger. Use one of these shapes: What is NAME? / How many THINGS does NAME have? / Where is NAME? / Can NAME VERB? / Is NAME a KIND? Use the name exactly as given, as one word. Reply with the question only.';
  const SAY_SYS = 'Tell the user Bigger\'s answer in one short sentence. Use ONLY Bigger\'s answer and its lines. Add nothing else.';
  const cfg = () => ({ kind: 'webllm', model: $('wlmodel').value });
  const llm = async (sys, user, max, run) => { const x = await L.complete(cfg(), sys, user, max); run.tokens += (x.inTok ?? 0) + (x.outTok ?? 0); return x.text.trim(); };

  /* the name a question is about: one the chat already found ("it", "they"), else a run of words Bigger does not know */
  let lastName = null;
  function nameIn(q) { for (const [tok, n] of names) if (new RegExp(`\\b${tok}\\b`, 'i').test(joinNames(q))) return tok;
    if (lastName && /\b(it|its|they|them|their|he|she)\b/i.test(q)) return lastName; return null; }
  function phraseIn(q) { const ok = new Set(bigger.words()); const toks = q.replace(/[^A-Za-z0-9' -]/g, ' ').split(/\s+/).filter(Boolean); let best = null, run = [];
    const flush = () => { if (run.length && (!best || run.length > best.length)) best = run; run = []; };
    for (const t of toks) { const w = t.toLowerCase(); if (!ok.has(w) && !ok.has(w.replace(/e?s$/, '')) && !/^(it|they|them|its|their)$/.test(w)) run.push(t); else flush(); } flush(); return best?.join(' ') ?? null; }

  async function runLoop(q, view) { const run = { tokens: 0, ms: performance.now() }; const step = (t, who = 'bigger') => view.step(t, who);
    let action = rule('the user asks'), tried = 0, last = null, answer = null, page = null, n = 0; let tok = nameIn(q);
    const forBigger = (x) => { let o = x; if (tok) o = o.replace(/\b(it|they|them)\b/i, tok).replace(/\b(its|their)\b/i, `${tok}'s`); return o; };
    while (action && answer == null && n++ < 24) {
      if (action === 'the helper asks me' || action === 'it asks me again') {
        let bq = forBigger(q); if (view.helper === 'llm' && tok) { try { bq = (await llm(ASK_SYS, `Name: ${tok}\nUser: ${q}`, 30, run)).split('\n')[0] || bq; } catch (e) { step(`The model failed: ${e.message}`, 'llm'); } }
        last = bigger.ask(bq); step(`Asks Bigger: "${showNames(last.question)}" · ${last.status === 'clear' ? `I know: ${showNames(last.answer)}` : `I don't know${last.failedWords.length ? ` (${last.failedWords.join(', ')})` : ''}`}`, last.status === 'clear' ? 'bigger' : 'helper');
        action = last.status === 'clear' ? rule('i know') : tried >= tries() ? rule(`the helper tried ${tries()} times`) : rule('i do not know'); }
      else if (action === 'the helper searches the web') { tried++; const ph = tok ? names.get(tok).title : phraseIn(q);
        if (!ph) { step('Nothing in the question to look up.', 'helper'); action = rule(`the helper tried ${tries()} times`); tried = tries(); continue; }
        step(`Searches the web for "${ph}" (search ${tried}).`, 'helper'); const r = await D.lookupPhrase(ph, []);
        if (!r) { step('No page found.', 'helper'); page = null; action = tried >= tries() ? rule(`the helper tried ${tries()} times`) : rule('i do not know'); if (tried >= tries()) continue; action = rule(`the helper tried ${tries()} times`); tried = tries(); continue; }
        tok = bigger.name(r.title, r.url); lastName = tok; pageTok.set(tok, Math.ceil(((r.extract ?? r.text ?? '').length + 200) / 4)); page = { title: r.title, text: r.extract ?? r.text, url: r.url, qid: r.qid }; step(`Found: ${r.title} (Wikipedia).`, 'helper'); action = rule('the helper finds a page'); }
      else if (action.startsWith('it tells me short lines')) { let kept = 0; const src = { page, token: tok, title: page?.title, url: page?.url };
        const lines = [];
        if (view.helper === 'llm') { try { const t = await llm(NOTE_SYS(tok), `Web page (${page.title}): ${page.text}${last?.failedWords?.length ? `\nBigger still does not know: ${last.failedWords.join(', ')}.` : ''}`, 160, run); lines.push(...t.split(/\n|(?<=\.)\s+/).map((l) => l.replace(/^[\s\-*\d.)]+/, '').trim()).filter((l) => /[a-z]/i.test(l)).slice(0, 6)); } catch (e) { step(`The model failed: ${e.message}`, 'llm'); } }
        if (page?.qid) { const d = await D.wikidata(page.qid); if (d) { const last1 = (s) => String(s).toLowerCase().split(/\s+/).at(-1).replace(/[^a-z]/g, ''); for (const k of new Set(d.kinds.map(last1).filter(Boolean))) lines.push(`${tok} is ${/^[aeiou]/.test(k) ? 'an' : 'a'} ${k}.`); if (d.parts.length && d.parts.length <= 10) lines.push(`${tok} has ${d.parts.length} members.`); src.wikidata = d.url; src.title = `${page.title} (Wikipedia + Wikidata API)`; page.text += ` ${d.kinds.join(' ')} ${d.parts.length} members`; } }
        for (const l of lines) { const r = bigger.tell(l, src); if (r.kept && !r.already) kept++; step(`Tells Bigger: "${showNames(r.line)}" · ${r.already ? 'already in my notes' : r.kept ? 'kept' : `not kept: ${r.why}`}`, r.kept ? 'bigger' : 'helper'); }
        action = kept === 0 && rule('i learned nothing new') ? rule('i learned nothing new') : rule('the helper told me'); }
      else if (action.startsWith('the helper tells the user what i said')) {
        const chain = String(last.because ?? '').includes('->'); const subj = chain ? showNames(String(last.because).split('->')[0].trim()) : null;
        const own = cap(chain ? `${subj} is ${showNames(last.answer)}` : showNames(last.because ? String(last.because).split(':').at(-1).trim() : last.answer)).replace(/([^.!?])$/, '$1.');
        const yesNo = /^(yes|no)\b/i.test(last.answer) ? `${cap(last.answer)}. ` : ''; answer = /^(yes|no)\b/i.test(last.answer) ? `${yesNo}${own}` : own;
        if (view.helper === 'llm') { try { const t = await llm(SAY_SYS, `User: ${q}\nBigger's answer: ${showNames(last.answer)}\nBigger's lines: ${showNames(last.lines.slice(0, 3).join(' '))}`, 60, run); if (t && t.toLowerCase().includes(showNames(last.answer).toLowerCase().split(' ').at(-1))) answer = t; } catch { /* Bigger's own words stand */ } } }
      else if (action.startsWith('i say what is still unknown')) answer = `I don't know yet. ${last?.failedWords?.length ? `I have no notes about: ${last.failedWords.join(', ')}.` : 'My notes do not say.'}${page ? ` I read ${page.title}.` : ''}`;
      else { answer = `My lesson has no step for "${action}".`; } }
    if (answer == null) answer = 'I don\'t know yet. My lesson has no next step.';
    /* the gain, measured: a question answered from notes without reading a page again saves that page's tokens */
    const saved = last?.status === 'clear' && tried === 0 && tok && pageTok.has(tok) ? pageTok.get(tok) : 0;
    return { answer, because: last?.status === 'clear' && last.because ? showNames(String(last.because).replace(/->/g, '→')) : null, tokens: run.tokens, ms: performance.now() - run.ms, known: last?.status === 'clear', source: page?.url ?? (tok ? names.get(tok)?.url : null), saved, searches: tried }; }

  /* ---------- the page ---------- */
  function message(q, helper) { const box = $('chat'); box.querySelector('.empty')?.remove(); box.append(el('div', 'q', q));
    const a = el('div', 'a pending'); const how = el('details', 'how'); const sum = el('summary', null, 'Working…'); const ol = el('ol'); how.append(sum, ol); const txt = el('div', 'atext', '…'); const meta = el('div', 'meta'); a.append(txt, meta, how); box.append(a); a.scrollIntoView({ block: 'nearest' });
    return { helper, step(t, who) { const li = el('li', who, t); ol.append(li); sum.textContent = `How I got this · ${ol.children.length} steps`; }, done(r) { a.classList.remove('pending'); if (!ol.children.length) how.hidden = true; txt.textContent = r.answer; if (!r.known) a.classList.add('unknown');
      meta.replaceChildren(el('span', null, r.known ? 'From Bigger\'s notes' : 'Not in Bigger\'s notes'), ...(r.because ? [el('span', null, `because: ${r.because}`)] : []), ...(r.source ? [Object.assign(el('a', null, 'source'), { href: r.source, target: '_blank', rel: 'noopener' })] : []), el('span', null, `${r.tokens} model tokens · ${(r.ms / 1000).toFixed(1)} s`), ...(r.saved ? [el('span', 'gain', `no page re-read · about ${r.saved} tokens saved`)] : r.searches ? [el('span', null, `${r.searches} web search${r.searches > 1 ? 'es' : ''}`)] : []), ...(r.traced === false ? [el('span', 'warn', 'not traced to Bigger\'s notes')] : [])); tally(r); } }; }
  const gains = { asked: 0, fromNotes: 0, saved: 0, searches: 0, untraced: 0, unknown: 0 };
  const open = new Set(); const KEY = 'bigger-research-v1';
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ topic: $('topic')?.value ?? '', notes: notes.map((n) => ({ ...n, source: { title: n.source?.title, url: n.source?.url } })), names: [...names], open: [...open] })); } catch { /* private mode */ } }
  function tally(r) { gains.asked++; if (r.saved) { gains.fromNotes++; gains.saved += r.saved; } gains.searches += r.searches ?? 0; if (r.traced === false) gains.untraced++; if (!r.known) gains.unknown++;
    const g = $('gains'); if (g) g.textContent = `${gains.asked} asked · ${gains.fromNotes} answered from notes with no page re-read (about ${gains.saved} tokens saved) · ${gains.searches} web searches · ${gains.unknown} said "don't know" · ${gains.untraced} not traced to notes`; }
  let busy = Promise.resolve();
  function ask(q) { q = q.trim(); if (!q) return; const helper = $('wlmodel') && L.webllmReady() ? 'llm' : 'code'; const v = message(q, helper);
    busy = busy.then(() => runLoop(q, v)).then((r) => { v.done(r); if (r.known) open.delete(q); else open.add(q); renderOpen(); save(); }, (e) => v.done({ answer: `Something went wrong: ${e.message}`, tokens: 0, ms: 0 })); return busy; }
  function render() { const box = $('notes'); if (!box) return; box.replaceChildren(); const kept = notes.filter((n) => n.kept);
    $('notecount').textContent = `${kept.length} kept${notes.length - kept.length ? `, ${notes.length - kept.length} not kept` : ''}`;
    if (!notes.length) { box.append(el('div', 'empty', 'Nothing yet. Ask a question: what the helper finds and Bigger keeps shows here.')); return; }
    for (const n of [...notes].reverse()) { const r = el('div', `note${n.kept ? '' : ' off'}`); r.append(el('span', 'nl', showNames(n.line)));
      const s = el('span', 'ns', n.kept ? 'kept' : `not kept: ${n.why}`); if (n.source?.url) { const a = el('a', null, ` · ${n.source.title ?? 'source'}`); a.href = n.source.url; a.target = '_blank'; a.rel = 'noopener'; s.append(a); } r.append(s); box.append(r); } }
  function renderOpen() { const b = $('open'); if (!b) return; b.replaceChildren(); if (!open.size) { b.append(el('div', 'empty', 'None. Questions Bigger could not answer from its notes show here.')); return; }
    for (const q of open) { const r = el('div', 'oq'); const t = el('button', 'btn sm', 'Ask again'); t.type = 'button'; t.onclick = () => ask(q); r.append(el('span', null, q), t); b.append(r); } }
  function exportNotes() { const kept = notes.filter((n) => n.kept); const md = [`# ${$('topic').value || 'Research notes'}`, '', `${kept.length} notes kept by Bigger, ${new Date().toISOString().slice(0, 10)}. Each note was read back, checked against its page, and is unconfirmed until you check the source.`, '', ...kept.map((n) => `- ${showNames(n.line)}${n.source?.url ? ` ([${n.source.title ?? 'source'}](${n.source.url}))` : ''}`), '', '## Open questions', ...[...open].map((q) => `- ${q}`)].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = `${($('topic').value || 'research-notes').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`; a.click(); }
  function renderWords() { const q = $('wq').value.trim().toLowerCase(); const ws = bigger.words().filter((w) => !q || w.startsWith(q)); $('wcount').textContent = `${bigger.words().length} words${q ? `, ${ws.length} start with "${q}"` : ''}`;
    const box = $('wlist'); box.replaceChildren(); for (const w of ws.slice(0, 400)) { const b = el('button', 'w', w); b.type = 'button'; b.onclick = () => showWord(w); box.append(b); } }
  function showWord(w) { const job = B.baseLessons.map((x) => x.line).find((l) => new RegExp(`^the word "${w}" `, 'i').test(l)); const uses = [...B.baseLessons.map((x) => x.line), ...notes.filter((n) => n.kept).map((n) => n.line)].filter((l) => new RegExp(`\\b${w}\\b`, 'i').test(l)).slice(0, 6);
    const d = $('wentry'); d.hidden = false; d.replaceChildren(el('h3', null, w)); if (job) d.append(el('p', null, `How I read it: ${job}`));
    /* what the word is, traced up to "thing" (the engine's words API): a kind of thing, an action of a thing, or a property of a thing */
    try { const u = R.usesOf(kb); const rd = u?.readings(w); const tr = rd?.readings?.find((x) => x.trace?.length)?.trace ?? []; if (tr.length) { d.append(el('p', 'dim', 'What it is, traced up to "thing":')); const ol = el('ol', 'trace'); for (const t of tr.flatMap((x) => x.split(/(?<=\.)\s+/))) ol.append(el('li', null, t)); d.append(ol); } } catch { /* no trace yet */ } if (uses.length) { d.append(el('p', 'dim', 'Lines I was taught with it:')); const ul = el('ul'); for (const l of uses) ul.append(el('li', null, showNames(l))); d.append(ul); } }

  /* WebLLM setup: opt-in download, size shown; without WebGPU the code helper still runs (Wikipedia + Wikidata, no model) */
  function setup() {
    $('lesson').value = LESSON; $('ask').onsubmit = (e) => { e.preventDefault(); const q = $('q').value; $('q').value = ''; ask(q); };
    for (const b of document.querySelectorAll('[data-q]')) b.onclick = (e) => { e.preventDefault(); ask(b.dataset.q); };
    const gpu = !!navigator.gpu; $('wlstatus').textContent = gpu ? 'Not loaded. Until it is, Bigger reads the web by code (Wikipedia and Wikidata), with no model.' : 'This browser has no WebGPU, so the model can not run here. Bigger still reads the web by code (Wikipedia and Wikidata), with no model.';
    $('wlload').disabled = !gpu; $('wlload').onclick = async () => { $('wlload').disabled = true; try { await L.loadWebLLM($('wlmodel').value, (p) => { $('wlstatus').textContent = p.text ?? 'Loading…'; }); $('wlstatus').textContent = `${$('wlmodel').value.split('-Instruct')[0]} is ready. It is now the helper.`; $('helpername').textContent = 'the small model'; } catch (e) { $('wlstatus').textContent = `Could not load: ${e.message}`; $('wlload').disabled = false; } };
    $('wq').oninput = renderWords; $('reset').onclick = () => { notes = []; names.clear(); open.clear(); renderOpen(); try { localStorage.removeItem(KEY); } catch {} lastName = null; learnAll(); render(); $('chat').replaceChildren(el('div', 'empty', 'Ask anything about a band, an animal, a place…')); };
    for (const t of document.querySelectorAll('.tabs button')) t.onclick = () => { for (const x of document.querySelectorAll('.tabs button')) x.classList.toggle('on', x === t); for (const p of document.querySelectorAll('.tabp')) p.hidden = p.id !== t.dataset.tab; };
    $('export').onclick = exportNotes; $('topic').oninput = save;
    try { const st = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (st) { $('topic').value = st.topic ?? ''; for (const [k, v] of st.names ?? []) names.set(k, v); notes = st.notes ?? []; for (const q of st.open ?? []) open.add(q); learnAll(); } } catch { /* a fresh start */ }
    render(); renderOpen(); renderWords(); }

  /* ---------- Claude in Chrome: Claude reads the web itself and uses Bigger as its note-taker ---------- */
  const str = (description) => ({ type: 'string', description }); const obj = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
  const GUIDE = () => `You are the helper. Bigger is your note-taker and your database: it keeps only short checked lines and answers only from them. Follow Bigger's lesson (it is the loop; "I" is Bigger):
${lessonLines().join('\n')}
How: for every question, call bigger_ask first. If Bigger does not know, search and read the web yourself, then call bigger_tell with short lines (shapes: NAME is a KIND. / NAME has NUMBER THINGS. / NAME is in PLACE. / NAME can VERB. / NAME can not VERB.; a name of several words is fine, Bigger joins it) and the page URL. Then bigger_ask again. Answer phase: answer ONLY from what bigger_ask returns. Never answer from the web or from what you already know, even when you are sure; if Bigger does not know after your research, say you don't know. Post every answer with show_answer (the page checks it is traced to Bigger and shows the gain: questions answered from notes need no page re-read). Words Bigger knows: bigger_words.`;
  const TOOLS = [
    { name: 'guide', description: 'START HERE: how to use Bigger as your note-taker, and its lesson (the loop to follow).', inputSchema: obj(), run: () => ({ guide: GUIDE() }) },
    { name: 'bigger_ask', description: 'Ask Bigger a question. Returns status clear (with answer and because) or question (with the words it does not know).', inputSchema: obj({ question: str('a short question, e.g. "How many members does Wu-Tang Clan have?"') }, ['question']), run: ({ question }) => { const r = bigger.ask(question); chrome.lastClear = r.status === 'clear' ? r : chrome.lastClear; chromeLog(`Asks Bigger: "${showNames(r.question)}" · ${r.status === 'clear' ? `I know: ${showNames(r.answer)}` : 'I don\'t know'}`); return { ...r, answer: r.answer && showNames(r.answer), because: r.because && showNames(r.because) }; } },
    { name: 'bigger_tell', description: 'Tell Bigger one short fact line from a page you read, with its URL. Bigger keeps it only if it reads it back the same, its words are on the page text you pass, and it does not clash with a note.', inputSchema: obj({ line: str('e.g. "Wu-Tang Clan has 9 members."'), url: str('the page you read it on'), title: str('the page title (a name of several words: Bigger joins it into one)'), page_text: str('the sentence(s) on the page the line comes from') }, ['line', 'url']), run: ({ line, url, title, page_text }) => { const tok = title ? bigger.name(title, url) : null; const r = bigger.tell(line, { url, title, token: tok, page: page_text ? { title: title ?? '', text: page_text } : null }); chrome.tells++; if (page_text) chrome.chars.set(url, (chrome.chars.get(url) ?? 0) + page_text.length); chromeLog(`Tells Bigger: "${showNames(r.line)}" · ${r.kept ? 'kept' : `not kept: ${r.why}`}`); return r; } },
    { name: 'bigger_words', description: 'The words Bigger knows (write lines with these, plus names).', inputSchema: obj(), run: () => ({ words: bigger.words() }) },
    { name: 'bigger_notes', description: 'Every note Bigger holds (kept or not) and its source.', inputSchema: obj(), run: () => ({ notes: bigger.notes() }) },
    { name: 'show_answer', description: 'Post your answer to the user in the page chat (only what Bigger answered).', inputSchema: obj({ question: str('the user\'s question'), answer: str('Bigger\'s answer, in one sentence'), source: str('a URL') }, ['question', 'answer']), run: ({ question, answer, source }) => { const v = message(question, 'chrome'); for (const s of pendingLog.splice(0)) v.step(s, 'helper');
      /* traced: the answer must carry what Bigger last answered; reused: no new note was told for it, so no page was read again */
      const c = chrome.lastClear; const traced = !!c && String(answer).toLowerCase().includes(showNames(c.answer).toLowerCase().split(/\s+/).at(-1));
      const saved = traced && chrome.tells === 0 ? Math.ceil(([...chrome.chars.values()].reduce((a, b) => a + b, 0) || 800) / 4) : 0;
      v.done({ answer, tokens: 0, ms: 0, known: traced, source, traced, saved, searches: chrome.tells ? 1 : 0 }); chrome.tells = 0; chrome.lastClear = null;
      return { ok: true, traced, note: traced ? 'Traced to Bigger\'s answer.' : 'This answer does not carry Bigger\'s last answer: only answer from Bigger.' }; } },
  ];
  const chrome = { lastClear: null, tells: 0, chars: new Map(), lastUrl: null };
  const pendingLog = []; function chromeLog(t) { pendingLog.push(t); const c = $('chromechip'); if (c) { c.hidden = false; c.textContent = '● Claude in Chrome is using Bigger'; } }
  const API = {}; for (const t of TOOLS) API[t.name] = async (input) => t.run(input ?? {}); API.tools = TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })); API.ask = ask; window.BiggerSearch = API;
  const mc = navigator.modelContext; if (mc) { const defs = TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, execute: async (input) => { try { return { content: [{ type: 'text', text: JSON.stringify(await t.run(input ?? {})) }] }; } catch (e) { return { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true }; } } }));
    try { if (mc.provideContext) mc.provideContext({ tools: defs }); else for (const d of defs) mc.registerTool(d); } catch (e) { console.warn('WebMCP registration failed:', e); } }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
