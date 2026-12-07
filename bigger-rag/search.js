/* Web search with Bigger (owner Dec 6): a helper reads the web, Bigger keeps short checked notes and answers only from them.
   Two helpers: a small model in this browser (WebLLM), and Claude in Chrome (it calls this page's tools).
   The loop is NOT code: it is Bigger's lesson, plain lines like "When I do not know, the helper searches the web."
   The page only runs the actions those lines name: ask Bigger, search the web, tell Bigger, reply. "I" is always Bigger. */
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const B = window.Bigger, R = window.RagDemo, D = window.Dict, L = window.LLM;

  /* Every message comes to Bigger first. Bigger is the router: its lesson below is the whole program, in plain English.
     A line is "When <facts>, <action>." Facts are joined by "and". The first line whose facts all hold runs.
     The page only knows the actions (the API): look in my notes, the helper searches the web, the helper tells me lines, answer, say what is unknown. */
  const LESSON = `When the user asks what a thing is, I say "All I know is a thing. Some things I know: WORDS."
When the user asks, I look in my notes.
When I know, I answer the user.
When I tried 3 times, I say why I do not know and ask for the line I need.
When I do not know, the helper asks me why.
When the why is a missing note and a model is here and the model can try again, I ask the model.
When the why is a word I can not read and a model is here and the model can try again, I ask the model.
When the model answered, I look in my notes again.
When the model does not know, the helper searches the web.
When the why is a missing note, the helper searches the web.
When the why is a word I can not read, the helper asks me again in my words.
When the why is a clash, I ask the user which line is right.
When the helper finds nothing, I say why I do not know and ask for the line I need.
When the helper finds a page, the helper tells me short lines from it.
When I learned nothing new, I say why I do not know and ask for the line I need.
When the helper told me, the helper asks me again.
When the helper taught me, the helper asks me again.
When I do not know a word, I say "What is PHRASE? HINT"
When I have no note, I say "DOUBT"
When I need a line, I say "You can tell me: LINE"
When I know more, I say "I know more on PHRASE. Do you want to know more?"
When I know no more, I say "I want to know more: QUESTION"`;

  /* ---------- Bigger: its notes, and the three calls (ask, tell, words) ---------- */
  let notes = []; let kb = R.teach('', [], { inner: true }); const names = new Map(); // token -> { title, url }
  const pageTok = new Map(); // name -> tokens of the page text read for it (what a re-read would cost)
  const API_ASK = {}; // Bigger's asking about unknown words, for tests and page tools
  let subject = []; // the research subject: lines you or Claude teach so Bigger can read the topic ({ line, kept, why, by })
  const taught = () => [...subject.filter((x) => x.kept).map((x) => x.line), ...notes.filter((n) => n.kept).map((n) => n.line)];
  const learnAll = () => { kb = R.teach('', taught(), { inner: true }); };
  let mode = 'teach'; // small: you talk to Bigger, a small model reads the web (no model loaded: code reads it) · notes: you talk to Claude, Bigger is Claude's notes · teach: you talk to Bigger, Claude reads the web and teaches Bigger
  const tokenOf = (t) => { const w = String(t).replace(/\s*\(.*\)$/, '').replace(/^the /i, '').split(/[\s-]+/).filter(Boolean); return w.map((x, i) => (i ? x.toLowerCase() : x[0].toUpperCase() + x.slice(1).toLowerCase())).join('').replace(/[^A-Za-z0-9]/g, ''); };
  const showNames = (t) => { let o = String(t); for (const [tok, n] of names) o = o.replace(new RegExp(`\\b${tok}\\b`, 'gi'), n.title); return o; };
  const joinNames = (t) => { let o = String(t); for (const [tok, n] of names) { const re = new RegExp(`(the |a |an )?${n.title.replace(/\s*\(.*\)$/, '').replace(/^the /i, '').split(/[\s-]+/).map((x) => x.replace(/[^A-Za-z0-9']/g, '')).join('[\\s-]+')}`, 'gi'); o = o.replace(re, tok); } return o; };
  /* a line is kept only if its words are on the page it came from (the name, the shape's little words and the page's numbers count) */
  const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const SHAPE = new Set(['is', 'a', 'an', 'has', 'in', 'can', 'not', 'are', 'have']);
  function onPage(line, page, token) { if (!page) return null; const txt = `${page.title} ${page.text}`.toLowerCase(); const pw = new Set(txt.match(/[a-z0-9]+/g) ?? []);
    const nums = new Set([...(txt.match(/\d+/g) ?? []), ...Object.entries(NUMW).filter(([k]) => pw.has(k)).map(([, v]) => String(v))]);
    for (const w of line.match(/[A-Za-z0-9]+/g) ?? []) { const lw = w.toLowerCase(); if (SHAPE.has(lw) || lw === String(token).toLowerCase()) continue;
      if (/^\d+$/.test(lw)) { if (!nums.has(lw)) return `"${w}" is not on the page`; continue; }
      const base = (x) => x.replace(/(ies|es|s|ed|ing)$/, ''); const stem = base(lw); if (pw.has(lw) || [...pw].some((x) => base(x) === stem)) continue;
      return `"${w}" is not on the page`; }
    if (/\bnot\b/i.test(line) && !/\b(not|cannot|unable|never|no)\b|n't/.test(txt)) return 'the page says no "not"';
    return null; }
  /* a name Bigger already holds as someone else: "Tom is a cat." reads back, but "Is Tom a cat?" still says no. Ask which one, keep nothing. */
  function anotherName(t, line) { const m = /^([A-Z][a-z]+) is an? ([a-z]+)\.$/.exec(line); if (!m) return null; const r = R.biggerRetrieve(t, `Is ${m[1]} ${/^[aeiou]/.test(m[2]) ? 'an' : 'a'} ${m[2]}?`);
    if (r.by === 'bigger' && /^yes/i.test(String(r.answer))) return null; const was = R.biggerRetrieve(t, `What is ${m[1]}?`);
    return `I already know a ${m[1]}${was.by === 'bigger' && was.answer && !/^i don'?t know/i.test(was.answer) ? `: ${m[1]} is ${was.answer}` : ''}. Is this another ${m[1]}? Give this one another name.`; }
  const bigger = {
    ask(question) { const q = joinNames(question).replace(/([^?])$/, '$1?'); const r = R.biggerRetrieve(kb, q); const ok = r.by === 'bigger' && !(r.missing ?? []).length && r.answer && !/^i don'?t know/i.test(String(r.answer));
      /* not known: answer by trying, from the taught asking-words lines ('"Who can X?" asks for each one Y where "Can Y X?" says yes.') */
      if (!ok && B.trying) { try { const t = B.trying.answerByTrying(B.engine, B.brain, kb.world.W, q, B.trying.lines, baseNames()); if (t?.did === 'answer' && t.by && !/^i don'?t know/i.test(String(t.said))) { const ys = t.said.split(', ').map((y) => showNames([...names.keys()].find((k) => k.toLowerCase() === y) ?? cap(y))); const who = ys.length > 1 ? `${ys.slice(0, -1).join(', ')} and ${ys.at(-1)}` : ys[0];
          /* the question said back with the names in it: "Who can bark?" -> "Zorb and Blip can bark." */ let rest = q.replace(/^\s*who\s+/i, '').replace(/\?$/, ''); if (ys.length > 1) rest = rest.replace(/^(has|is|was)\b/i, (v) => ({ has: 'have', is: 'are', was: 'were' })[v.toLowerCase()]);
          return { question: q, status: 'clear', answer: /^\s*who\b/i.test(q) ? `${who} ${showNames(rest)}` : who, because: null, lines: [t.by, ...t.why.split('; ')], failedWords: [] }; } } catch { /* the plain answer stands */ } }
      return { question: q, status: ok ? 'clear' : 'question', answer: ok ? r.answer : null, because: ok ? r.because ?? null : null, lines: ok ? r.lines ?? [] : [], failedWords: r.missing ?? [], why: ok ? null : r.asked?.because ?? r.asked?.why ?? r.because ?? null }; },
    tell(line0, source = {}) { const line = joinNames(String(line0).trim()).replace(/([^.!])$/, '$1.');
      if (notes.some((n) => n.kept && n.line === line)) return { kept: true, already: true, line };
      const off = source.page ? onPage(line, source.page, source.token) : null; if (off) { const n = { line, kept: false, why: off, source }; notes.push(n); render(); save(); return { kept: false, why: off, line }; }
      const t = R.teach('', [...taught(), line], { inner: true }); const r = t.report.filter((x) => x.line === line).at(-1);
      if (r?.already) return { kept: true, already: true, line, why: null, saysBack: [], said: 'I already know this.' }; const kept = !!r?.kept && !(r.replaced ?? []).length; const why = kept ? null : (r?.replaced?.length ? `it clashes with my note ${r.replaced.map((c) => `"${c.was}"`).join(', ')}` : r?.asks?.join(' ') || (r?.newWords?.length ? `words I can not read yet: ${r.newWords.join(', ')}` : 'what I read back did not match'));
      const other = kept ? anotherName(t, line) : null; if (other) { notes.push({ line, kept: false, why: other, source }); render(); save(); return { kept: false, why: other, line }; }
      notes.push({ line, kept, why, saysBack: r?.saysBack ?? [], source }); if (kept) kb = t; render(); save(); renderTiles(); return { kept, why, line, saysBack: r?.saysBack ?? [], guess: kept ? r?.guess ?? null : null, said: kept && r?.guess ? `Kept in my notes. ${r.guess}` : undefined }; },
    takeBack(line0) { const line = joinNames(String(line0).trim()).replace(/([^.!])$/, '$1.'); const had = subject.some((x) => x.line === line); subject = subject.filter((x) => x.line !== line); learnAll(); renderSubject(); save(); renderTiles(); if ($('wgraphd')?.open) renderGraph(); return { taken_back: had, line }; },
    teachSubject(line0, by = 'you') { const line = joinNames(String(line0).trim()).replace(/([^.!])$/, '$1.'); if (subject.some((x) => x.kept && x.line === line)) return { kept: true, already: true, line };
      const t = R.teach('', [...taught(), line], { inner: true }); const r = t.report.filter((x) => x.line === line).at(-1); if (r?.already) return { kept: true, already: true, line, why: null, saysBack: [], said: 'I already know this.' }; const kept = !!r?.kept && !(r.replaced ?? []).length;
      const why = kept ? null : (r?.replaced?.length ? `it clashes with ${r.replaced.map((c) => `"${c.was}"`).join(', ')}` : r?.asks?.join(' ') || (r?.newWords?.length ? `words I can not read yet: ${r.newWords.join(', ')}` : 'what I read back did not match'));
      const other = kept ? anotherName(t, line) : null; if (other) { subject = subject.filter((x) => x.line !== line); subject.push({ line, kept: false, why: other, by }); renderSubject(); save(); return { kept: false, why: other, line }; }
      subject = subject.filter((x) => x.line !== line); subject.push({ line, kept, why, by }); if (kept) kb = t; renderSubject(); save(); renderTiles(); if ($('wgraphd')?.open) renderGraph(); return { kept, why, line, saysBack: r?.saysBack ?? [], guess: kept ? r?.guess ?? null : null }; },
    words() { return [...B.allowedWords(kb.world, B.engineSource)].sort(); },
    notes() { return notes.map((n) => ({ line: showNames(n.line), kept: n.kept, why: n.why ?? null, source: n.source?.url ?? n.source?.title ?? null })); },
    name(title, url) { const tok = tokenOf(title); if (tok) names.set(tok, { title: title.replace(/\s*\(.*\)$/, ''), url }); return tok; },
  };

  /* ---------- the router: Bigger's lesson is the program; these are its only actions (the API) ---------- */
  const ACTIONS = [
    [/^(i look in my notes|the helper asks me)( again)?$/, 'ask', 'looks in its notes'],
    [/^the helper asks me why$/, 'why', 'says why it does not know'],
    [/^the helper asks me again in my words$/, 'rephrase', 'asks again in simpler words'],
    [/^i ask the user which line is right$/, 'clash', 'shows both lines, you pick'],
    [/^the helper teaches me the word$/, 'teachword', 'learns the word'],
    [/^i say ".+"$/, 'say', 'says these words'],
    [/^i ask the model$/, 'askmodel', 'asks the model; it answers in plain text'],
    [/^the helper searches the web$/, 'search', 'reads Wikipedia and Wikidata'],
    [/^the helper tells me (short )?lines( from it)?$/, 'tell', 'keeps short lines from the page'],
    [/^i answer the user$/, 'answer', 'answers you'],
    [/^the helper tells the user what i said$/, 'relay', 'passes on its answer'],
    [/^i say (what is still unknown|why i do not know and ask for the line i need)$/, 'unknown', 'says why it does not know and what it needs'],
  ];
  const FACTS = [/^the user asks$/, /^i know$/, /^i do not know$/, /^i tried \d+ times?$/, /^i learned nothing new$/, /^the helper (finds a page|finds nothing|told me|taught me|answered|does not know|can try again)$/, /^a model is here$/, /^the user talks to claude$/, /^the user asks what a thing is$/, /^i do not know a word$/, /^i have no note$/, /^i need a line$/, /^i wait for claude$/, /^i know more$/, /^i know no more$/, /^the helper is (claude|a small model|code)$/, /^the why is (a missing note|a word i can not read|a clash)$/];
  /* "Claude …" and "the small model …" name the helper doing the action; the helper fact says which one is here */
  const actor = (s) => s.replace(/^(claude|the small model|the model)\b/, 'the helper');
  function program() { return ($('lesson')?.value ?? LESSON).split('\n').map((raw) => raw.trim()).filter((l) => l && !l.startsWith('#')).map((raw) => {
    const m = /^when (.+?), (.+?)\.?$/i.exec(raw); if (!m) return { raw, ok: false, why: 'A line reads "When …, …."' };
    const when = m[1].toLowerCase().split(/\s+and\s+/).map((c) => (/^the helper is /.test(c) ? c : actor(c))); const bad = when.find((c) => !FACTS.some((re) => re.test(c)));
    const act = actor(m[2].toLowerCase()); const a = ACTIONS.find(([re]) => re.test(act));
    if (bad) return { raw, ok: false, why: `I can't check "${bad}"` }; if (!a) return { raw, ok: false, why: `No action "${m[2]}"` };
    if (a[1] === 'say') { const ws = new Set(bigger.words()); const unk = (/"(.+)"/.exec(m[2])[1].replace(/(^|[.?!:]\s+)([A-Z])(?=[a-z])/g, (x, p1, c) => p1 + c.toLowerCase()).match(/[A-Za-z']+/g) ?? []).filter((w) => !/^(PHRASE|LINE|WORDS|QUESTION|DOUBT|HINT)$/.test(w) && !/^[A-Z][a-z]/.test(w) && w !== 'I' && !ws.has(w.toLowerCase()) && !ws.has(w.toLowerCase().replace(/e?s$/, ''))); /* a capital word mid-sentence is a name */
      if (unk.length) return { raw, ok: false, why: `I can only say words I know. I do not know: ${unk.join(', ')}` }; }
    return { raw, ok: true, when, action: a[1], api: a[2] }; }); }
  /* facts: { event, know: true|false|null, tried, helper, nothingNew } */
  function holds(c, f) { if (c === 'the user asks' || /^the helper (finds|told|taught|answered|does not know)/.test(c)) return f.event === c; if (c === 'a model is here') return !!f.model; if (c === 'the helper can try again') return !!f.canTry; if (c === 'the user talks to claude') return !!f.talks; if (c === 'the user asks what a thing is') return f.event === 'the user asks' && /^\s*what\b/i.test(f.q ?? '') && /^thing$/i.test(subjOf(f.q ?? '') ?? ''); if (c === 'i know') return f.know === true; if (c === 'i do not know') return f.know === false;
    if (c === 'i learned nothing new') return !!f.nothingNew; const y = /^the why is (.+)$/.exec(c); if (y) return f.why === y[1]; const t = /^i tried (\d+)/.exec(c); if (t) return f.know === false && f.tried >= Number(t[1]); const h = /^the helper is (.+)$/.exec(c); if (h) return f.helper === h[1]; return false; }
  const route = (f) => program().find((l) => l.ok && l.when.every((c) => holds(c, f))) ?? null;
  function whyOf(r, q, tok) { const ok = new Set(bigger.words()); const isName = (w) => names.has(w) || new RegExp(`.\\b${w[0].toUpperCase()}${w.slice(1)}\\b`).test(q);
    const failed = r?.failedWords ?? []; const unread = failed.filter((w) => !ok.has(w.toLowerCase()) && !ok.has(w.toLowerCase().replace(/e?s$/, '')) && !isName(w));
    /* no notes on the name yet, or a name it has never seen: the web can help. Notes exist and a word is still unread: reword it */
    const noted = tok && notes.some((n) => n.kept && new RegExp(`\\b${tok}\\b`, 'i').test(n.line));
    return unread.length && noted && !failed.some(isName) ? { why: 'a word i can not read', words: unread, say: says('i do not know a word', { PHRASE: orList(unread), WORDS: orList(unread) }) ?? `I do not know what ${orList(unread)} is.` } : { why: 'a missing note', words: failed, unread, say: unread.length ? (says('i do not know a word', { PHRASE: (phraseIn(q) ?? orList(unread)).toLowerCase(), WORDS: orList(unread) }) ?? `I do not know what ${orList(unread)} is.`) : `I have no note for this${failed.length ? ` (${failed.join(', ')})` : ''}. Find a page and tell me lines from it.` }; }
  function shapeFor(q, tok) { const subj = subjOf(q); const n0 = tok ? showNames(tok) : (phraseIn(q) ?? subj ?? 'it'); const art0 = !tok && new RegExp(`\\b(a|an) ${n0}\\b`, 'i').exec(q)?.[1]?.toLowerCase(); const n = art0 ? `${art0} ${n0}` : cap(n0); const m = /how many (\w+)/i.exec(q); const h = /\bhave (an? )?(\w+)/i.exec(q);
    if (/^\s*where\b/i.test(q)) return { q: `Where is ${n}?`, line: `${n} is in …` }; if (m) return { q: `How many ${m[1]} does ${n} have?`, line: `${n} has … ${m[1]}.` };
    if (/^\s*can\b/i.test(q)) { const v = /^\s*can \S+(?: \S+)? (\w+)/i.exec(q)?.[1] ?? 'do'; return { q: `Can ${n} ${v}?`, line: `${n} can ${v}. / ${n} can not ${v}.` }; }
    if (h) return { q: `Does ${n} have ${h[2]}s?`, line: `${n} has … ${h[2]}s.` }; return { q: `What is ${n}?`, line: `${n} is a …` }; }
  /* after an answer: if Bigger holds more lines on the topic it offers them; if not, it asks for the next line it is missing */
  let moreQueue = [];
  function followUp(q, tok, said) { if (/^\s*who\b/i.test(q)) return null; /* a who-answer names the ones; their own notes are a new question */ const topic = tok ? showNames(tok) : (subjOf(q) ?? null); if (!topic) return null; const key = (tok ?? topic).toLowerCase().replace(/\s+/g, '');
    const about = taught().filter((l) => new RegExp(`\\b${key}\\b`, 'i').test(l) || new RegExp(`\\b${key}\\b`, 'i').test(showNames(l))).map((l) => cap(showNames(l))); const rest = about.filter((l) => l.toLowerCase() !== said.toLowerCase() && !said.toLowerCase().includes(l.toLowerCase().replace(/\.$/, '')));
    focus = new RegExp(`\\b(a|an) ${topic}\\b`, 'i').test(q) ? `${/\b(an) /i.test(q) ? 'an' : 'a'} ${topic}` : topic; moreQueue = rest; moreTopic = { topic, about: [...about, said], art: new RegExp(`\\b(a|an) ${topic}\\b`, 'i').exec(q)?.[1]?.toLowerCase() ?? null, named: /^[A-Z]/.test(topic) || new RegExp(`\\b${cap(topic)}\\b`).test(q) }; /* a kind is said with a/an: "What does a parent have?" */ if (rest.length) return says('i know more', { PHRASE: topic }); return askNext(); }
  let moreTopic = null;
  function askNext() { if (!moreTopic) return null; const T = moreTopic.art ? `${moreTopic.art} ${moreTopic.topic}` : moreTopic.named ? cap(moreTopic.topic) : moreTopic.topic, N = cap(T); const need = [[/ is (?!in |not )/i, { q: `What is ${T}?`, line: `${N} is a …` }], [/ has \d+/i, { q: `What does ${T} have?`, line: `${N} has …` }], [/ is in /i, { q: `Where is ${T}?`, line: `${N} is in …` }], [/ can /i, { q: `What can ${T} do?`, line: `${N} can …` }]].find(([re]) => !moreTopic.about.some((l) => re.test(l)));
    return need ? says('i know no more', { QUESTION: need[1].q, LINE: need[1].line }) : null; }
  function subjOf(q) { return /^\s*(?:what|who|where)\s+(?:is|are|was|were)\s+(?:a |an |the )?(.+?)\s*(?:from)?\?*$/i.exec(q)?.[1] ?? (() => { const m = /\b(?:does|do|did|can|is)\s+(?:a |an |the )?([a-z][\w-]*)(?: ([a-z][\w-]*))?\b/i.exec(q); if (!m) return null; const two = m[2] ? `${m[1]} ${m[2]}` : null; /* two words only when Bigger holds a line on both together */
      return two && taught().some((l) => new RegExp(`\\b${two.replace(/\s+/g, '\\s*')}\\b`, 'i').test(showNames(l))) ? two : m[1]; })(); }
  /* how Bigger words its "why": the lesson's say lines, WORDS and LINE filled in */
  function says(fact, fill = {}) { const l = program().find((x) => x.ok && x.action === 'say' && x.when.length === 1 && x.when[0] === fact); if (!l) return null;
    let t = /"(.+)"/.exec(l.raw)[1]; for (const [k, v] of Object.entries(fill)) t = t.split(k).join(v); return t.replace(/\b(HINT|PHRASE|WORDS|LINE|QUESTION|DOUBT)\b/g, '').replace(/\s+/g, ' ').trim(); }
  const orList = (ws) => ws.length > 1 ? `${ws.slice(0, -1).join(', ')} or ${ws.at(-1)}` : ws[0];
  function askBack(last, q, tok) { /* a word on the way that nobody told me the kind of: "what music is: not told" -> ask what it is, the asked kind as the first guess */
    const nt = /what (\w+) is: not told/i.exec(String(last?.why ?? '')); if (nt) { const w = nt[1].toLowerCase(); const want = /\bkind of (\w+)|\b(?:is|are) (?:\S+ )*?(?:a|an) (\w+)\?/i.exec(q); pageKinds = want ? [want[1] ?? want[2]] : []; const o = optionsFor(w, q); focus = w; offer = o; return `I don't know what ${w} is yet. What is ${w}?${o.kinds.length ? ` Is it ${o.say(o.kinds[0])}?` : ''}`; }
    const w0 = whyOf(last, q, tok); const unread = w0.why === 'a word i can not read' ? w0.words : w0.unread ?? [];
    { const sh0 = subjOf(q) ?? phraseIn(q); if (sh0 && !unread.length) focus = sh0; }
    const parts = unread.length ? (() => { const ph = (phraseIn(q) ?? unread[0]).toLowerCase(); const art = new RegExp(`\\b(a|an) ${ph}\\b`, 'i').exec(q)?.[1]?.toLowerCase(); const o = optionsFor(ph, q, art); focus = art ? `${art} ${ph}` : ph; offer = o; return [says('i do not know a word', { PHRASE: art ? `${art} ${ph}` : ph, WORDS: orList(unread), HINT: o.kinds.length ? `Is it ${o.say(o.kinds[0])}?` : `You can tell me like this: ${o.line('…').replace(/\.$/, '')}` })]; })() : (() => { const sh = shapeFor(q, tok); const own = /^\s*(who|why|when|which)\b/i.test(q); const noSubject = /^It\b/.test(sh.line);
      /* the child's question for what it can not answer: the user's own question when it starts with an asking word, else the plain question about its subject */
      return [says('i have no note', { DOUBT: B.asking?.doubtOfAnswer ? B.asking.doubtOfAnswer(own || noSubject ? q.trim().replace(/([^?])$/, '$1?') : sh.q, { said: "I don't know" }) : 'I do not know this.' }), own || noSubject ? null : says('i need a line', { QUESTION: sh.q, LINE: sh.line })]; })().filter(Boolean);
    if (parts.length) return parts.join(' '); const w = whyOf(last, q, tok); if (w.why === 'a word i can not read') return `Why: I can not read "${w.words.join('", "')}". What does it mean, in words I know? For example: "A ${w.words[0]} is a KIND."`;
    if (w.unread?.length) return `Why: I can not read "${w.unread.join('", "')}" yet, and I have no note on it. Tell me the line I need, like "${shapeFor(q, tok)}", with its source, or what "${w.unread.at(-1)}" means in words I know.`;
    return `Why: I have no note for this${w.words.length ? ` (${w.words.join(', ')})` : ''}. Tell me the line I need, like "${shapeFor(q, tok)}", with its source.`; }
  /* tap options under a question: Bigger's guesses for what a word is. First the kinds the page it just read names (Wikidata, the page's own words), then the kinds it knows best */
  let offer = null, focus = null, pageKinds = [];
  function optionsFor(word, q, art = null) { const g = wordGraph(); const isKind = (w) => (g.down[w]?.length ?? 0) > 0 && !/^(thing|something)$/.test(w); const named = new RegExp(`\\b${cap(word)}\\b`).test(q) || /^[A-Z]/.test(word);
    const size = {}; const under = (w, seen = new Set()) => { if (seen.has(w)) return 0; seen.add(w); return (size[w] ??= (g.down[w] ?? []).reduce((n, c) => n + 1 + under(c, seen), 0)); }; const things = []; const walk = (w, d = 0) => { for (const c of g.down[w] ?? []) if (!things.includes(c) && d < 6) { things.push(c); walk(c, d + 1); } }; walk('thing'); /* kinds of things only, not doings */
    const nm = new Set((B.namesLessons ?? []).map((l) => String(l.line ?? l).split(/\s/)[0].toLowerCase())); const real = (w) => { const seen = new Set(); const go = (x) => (g.down[x] ?? []).reduce((n, c) => (seen.has(c) ? n : (seen.add(c), n + (nm.has(c) ? 0 : 1) + go(c))), 0); return go(w); }; /* names (Ann, Ben) are not kinds of their own */
    const direct = (k) => (g.down[k] ?? []).filter((c) => !nm.has(c)).length; /* the kinds with the most kinds right under them: animal, place, person */
    const big = things.filter(isKind).filter((k) => direct(k) >= 3).sort((a, b) => direct(b) - direct(a) || real(b) - real(a)); const stem = (w) => [w, w.replace(/al$/, ''), w.replace(/s$/, ''), w.replace(/ical$/, 'ic')];
    const kinds = [...new Set([...pageKinds.filter((w) => w.length > 2 && w !== word && !names.has(tokenOf(w))).flatMap(stem).filter((w) => things.includes(w) || isKind(w)), ...big])].filter((k) => k !== word).slice(0, 3); const an = (k) => (/^[aeiou]/.test(k) ? 'an' : 'a');
    const W = named ? cap(word) : cap(art ? `${art} ${word}` : word); return { word, kinds, say: (k) => (named ? `${an(k)} ${k}` : `a kind of ${k}`), line: (k) => (named ? `${W} is ${k === '…' ? 'a' : an(k)} ${k}.` : `${W} is a kind of ${k}.`) }; }
  /* "it", "this", "that" in what you tell me: the word I just asked about, or the one we just talked about (this chat only; said back to you) */
  function resolveIt(l) { let o = l.replace(/\b(it|that|this|he|she|what)'s\b/gi, '$1 is').replace(/\b(they|we|you)'re\b/gi, '$1 are'); const m = /\b(it|this|that|they|he|she)\b/i.exec(o);
    if (!m || !focus) return { line: o, took: null }; const at0 = m.index === 0; const bare = focus.replace(/^(a|an) /i, ''); /* "it" is the one I asked about: "Blorp can fly." */ const w = at0 ? cap(bare) : bare; o = o.slice(0, m.index) + w + o.slice(m.index + m[0].length); if (/^\w+ (are)\b/i.test(o) && !/s$/.test(focus)) o = o.replace(/^(\w+) are\b/i, '$1 is'); return { line: o, took: m[0].toLowerCase(), as: bare }; }
  const helperFact = () => ($('wlmodel') && L.webllmReady() ? 'a small model' : 'code');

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
  /* the code boxes the small model in: it never picks a step or replies; it writes lines, and only lines in these shapes reach Bigger */
  const SHAPED = /^[A-Za-z][\w'-]*( [A-Za-z][\w'-]*){0,3} (is (a|an|in) [a-z][\w ]*|has \d+ [a-z]+|can( not)? [a-z]+)\.?$/;
  const cfg = () => ({ kind: 'webllm', model: $('wlmodel').value });
  const llm = async (sys, user, max, run) => { const x = await L.complete(cfg(), sys, user, max); run.tokens += (x.inTok ?? 0) + (x.outTok ?? 0); return x.text.trim(); };

  /* the name a question is about: one the chat already found ("it", "they"), else a run of words Bigger does not know */
  let lastName = null; const aliases = new Map(); // words you searched -> the page's name ("rap" -> Rapping)
  function nameIn(q) { for (const [w, tok] of aliases) if (names.has(tok) && new RegExp(`\\b${w}\\b`, 'i').test(q)) return tok; for (const [tok, n] of names) if (new RegExp(`\\b${tok}\\b`, 'i').test(joinNames(q))) return tok;
    if (lastName && /\b(it|its|they|them|their|he|she)\b/i.test(q)) return lastName; return null; }
  function phraseIn(q) { const ok = new Set(bigger.words()); const toks = q.replace(/[^A-Za-z0-9' -]/g, ' ').split(/\s+/).filter(Boolean); let best = null, run = [];
    const flush = () => { if (run.length && (!best || run.length > best.length)) best = run; run = []; };
    for (const t of toks) { const w = t.toLowerCase(); if (!ok.has(w) && !ok.has(w.replace(/e?s$/, '')) && !/^(it|they|them|its|their)$/.test(w)) run.push(t); else flush(); } flush(); return best?.join(' ') ?? null; }

  /* ---------- the model: Bigger asks it one question, it answers in plain text, Bigger checks every line ---------- */
  const ITEM_CAP = 3; /* rounds per checklist item (owner Dec 7: the cap is per item, not per to-do) */
  function modelQuestion(w, q, tok) { const ws = w.why === 'a word i can not read' ? w.words : w.unread ?? []; if (ws.length) { const x = String(ws[0]).toLowerCase(); const art = new RegExp(`\\b(a|an) ${x}\\b`, 'i').exec(q)?.[1]?.toLowerCase(); return `What is ${art ? `${art} ${x}` : x}?`; } return shapeFor(q, tok).q; }
  const MODEL_SYS = 'Bigger asks you ONE question. Answer it in at most 4 short, plain sentences a child can read, one fact each, like: "A kiwi is a bird." / "A kiwi can not fly." / "A kiwi has 2 legs." / "A kiwi is in New Zealand." Use the name exactly as Bigger wrote it. Numbers as digits. No lists, no extra words. If you do not know, reply: I do not know.';
  const linesOf = (t) => String(t).replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\s+/g, ' ').split(/(?<=[.!])\s+/).map((l) => l.replace(/^[\s\-*\d.)"']+|["'\s]+$/g, '').trim()).filter((l) => /[a-z]/i.test(l) && !/\?$/.test(l) && l.split(' ').length <= 14).map((l) => l.replace(/([^.!])$/, '$1.'));
  const modelName = () => ($('wlmodel')?.value ?? 'the model').split('-Instruct')[0].replace(/-q4.*$/, '').replace(/-/g, ' ');
  async function modelAnswer(mq, q, avoid, view, run, step) { const again = avoid.length ? `\nBigger could not keep these lines. Say it another way, in simpler words:\n${avoid.slice(-4).map((a) => `- "${a.line}" (${a.why})`).join('\n')}` : '';
    if (view.helper === 'claude') return askClaude(mq, q, avoid, step);
    try { const x = await L.complete(cfg(), MODEL_SYS, `The user asked: ${q}\nBigger asks you: ${mq}${again}`, 120); run.tokens += (x.inTok ?? 0) + (x.outTok ?? 0); const lp = (x.tokens ?? []).map((t) => t.logprob).filter(Number.isFinite); return { text: x.text.trim(), confidence: x.confidence ?? (lp.length ? Math.exp(lp.reduce((a, b) => a + b, 0) / lp.length) : null), by: modelName() }; } catch (e) { step(`The model failed: ${e.message}`, 'llm'); return null; } }
  const DONTKNOW = /\b(i (do not|don'?t) know|not sure|no idea)\b/i;
  const wordsOf = (t) => new Set((String(t).match(/[A-Za-z]+/g) ?? []).map((w) => w.toLowerCase()).filter((w) => !/^(what|is|a|an|the|can|does|do|have|has|how|many|where)$/.test(w)));
  const pctOf = (ans) => (ans.confidence != null ? `, ${Math.round(ans.confidence * 100)}% sure` : '');
  const srcOf = (ans) => (ans.url ? { url: ans.url, title: ans.title || ans.url, by: ans.by } : { model: ans.by, confidence: ans.confidence ?? null, title: `${ans.by}'s own knowledge (a guess${pctOf(ans)})` });
  const saidOf = (r, ans) => `I check: "${showNames(r.line)}" · ${r.already ? 'already in my notes' : r.kept ? `kept, ${ans.url ? `from ${ans.title || ans.url}` : `a guess from ${ans.by}${pctOf(ans)}`}` : `not kept: ${r.why}`}`;
  /* a model line is kept only when Bigger can read every word (never drop a word). A word it can not read becomes its own checklist item, and the model is asked about it, with that item's own cap */
  const unreadIn = (l, allow) => checkLine(joinNames(l)).map((u) => u.word).filter((w) => !allow.has(w.toLowerCase()) && !allow.has(w.toLowerCase().replace(/e?s$/, '')));
  async function keepLine(l, src, ctx, depth = 0) { let bad = unreadIn(l, ctx.allow);
    if (bad.length && depth === 0) { for (const w of bad.slice(0, 2)) await clarify(w, ctx); bad = unreadIn(l, ctx.allow); }
    if (bad.length) return { kept: false, line: joinNames(l), why: `words I can not read yet: ${bad.join(', ')}` }; return bigger.tell(l, src); }
  async function clarify(w0, ctx) { const w = w0.toLowerCase(); const mq = `What does "${w}" mean?`; let it = ctx.items.get(mq); if (it?.done) return it.ok; if (!it) { it = ctx.view.item(mq); ctx.items.set(mq, it); }
    while (it.rounds < ITEM_CAP) { it.rounds++; it.set(`asking the model, round ${it.rounds} of ${ITEM_CAP}`); ctx.step(`A word I can not read: "${w}". I ask the model (round ${it.rounds} of ${ITEM_CAP} for this item): "${mq}"`, 'bigger');
      const ans = await modelAnswer(mq, ctx.q, it.avoid, ctx.view, ctx.run, ctx.step); if (!ans?.text || DONTKNOW.test(ans.text)) { it.set('the model does not know'); break; }
      ctx.step(`${ans.by} answers: "${ans.text}"`, 'llm'); let kept = 0;
      for (const l of linesOf(ans.text).slice(0, 4)) { const r = await keepLine(l, srcOf(ans), { ...ctx, allow: new Set([...ctx.allow, w]) }, 1); ctx.step(saidOf(r, ans), r.kept ? 'bigger' : 'helper'); if (r.kept && new RegExp(`\\b${w}`, 'i').test(l)) kept++; else if (!r.kept) it.avoid.push({ line: showNames(r.line), why: r.why }); }
      if (kept) { it.kept += kept; it.ok = true; it.tick(); return true; } it.set('nothing I could keep yet'); }
    it.ok = false; it.toYou(); return false; }
  /* Claude in Chrome as the model: Bigger's question waits here until Claude answers it with bigger_model_answer (from what it knows, or from a page it read) */
  const claudeQ = []; const CLAUDE_WAIT = 300000;
  function askClaude(mq, q, avoid, step) { step('Waiting for Claude in Chrome to answer. In Claude, say: "Answer Bigger\'s questions on this page."', 'helper');
    return new Promise((resolve) => { const item = { question: mq, user_question: q, could_not_keep: avoid.slice(-4), resolve }; claudeQ.push(item); renderClaudeQ();
      setTimeout(() => { const i = claudeQ.indexOf(item); if (i >= 0) { claudeQ.splice(i, 1); renderClaudeQ(); resolve(null); } }, CLAUDE_WAIT); }); }
  function renderClaudeQ() { const c = $('chromechip'); if (!c) return; c.hidden = !claudeQ.length && !claudeSeen; c.textContent = claudeQ.length ? `● Bigger is waiting for Claude in Chrome: "${claudeQ[0].question}"` : '● Claude in Chrome is connected'; }
  async function runLoop(q, view) { const run = { tokens: 0, ms: performance.now() }; const step = (t, who = 'bigger') => view.step(t, who);
    const helper = view.helper === 'llm' ? 'a small model' : view.helper === 'claude' ? 'claude' : 'code'; const f = { event: 'the user asks', know: null, tried: 0, helper, nothingNew: false, q, model: helper === 'a small model' || helper === 'claude' };
    const items = new Map(); let cur = null; /* the to-do's checklist: one item per gap, each with its own cap of model rounds */
    const canTry = (mq) => { const it = items.get(mq); return !!mq && (!it || (!it.no && !it.done && it.rounds < ITEM_CAP)); };
    let clash = null; let tok = nameIn(q), last = null, answer = null, page = null, searches = 0, n = 0, said = null;
    let searched = null; pageKinds = []; offer = null; const forBigger = (x) => { let o = x; if (tok) o = o.replace(/\b(it|they|them)\b/i, tok).replace(/\b(its|their)\b/i, `${tok}'s`); if (tok && searched && !new RegExp(`\\b${tok}\\b`, 'i').test(joinNames(o))) o = o.replace(new RegExp(`\\b${searched}\\b`, 'i'), tok); for (const [w, t] of aliases) if (names.has(t)) o = o.replace(new RegExp(`\\b${w}\\b`, 'gi'), t); /* the page's name for the words you searched: "rap" found "Rapping" */ return o; };
    while (answer == null && n++ < 24) { const line = route(f); if (!line) { answer = `I don't know yet. My lesson has no line for this (${f.event ?? (f.know ? 'I know' : 'I do not know')}).`; break; }
      step(`Lesson: "${line.raw}"`, 'route'); f.event = null; f.know = null; f.nothingNew = false; f.why = null;
      if (line.action === 'ask') { last = bigger.ask(forBigger(q)); f.know = last.status === 'clear'; if (!f.know && !f.afterModel) f.tried++; f.afterModel = false; if (f.know && cur && !cur.done) cur.tick();
        step(`Looks in my notes: "${showNames(last.question)}" · ${f.know ? `I know: ${showNames(last.answer)}` : `I don't know${last.failedWords.length ? ` (no note for: ${last.failedWords.join(', ')})` : ''}`}`, f.know ? 'bigger' : 'helper'); }
      else if (line.action === 'why') { const w = whyOf(last, q, tok); f.why = w.why; f.mq = modelQuestion(w, q, tok); if (cur && !cur.done && cur.key !== f.mq && cur.kept) cur.tick(); f.canTry = canTry(f.mq); step(`${view.helper === 'llm' ? 'The small model' : 'The helper'} asks me why · I say: ${w.say}`, 'bigger'); }
      else if (line.action === 'rephrase') { let bq = forBigger(q);
        if (view.helper === 'llm') { try { bq = (await llm(ASK_SYS, `Name: ${tok ?? '(none)'}\nWords I can not read: ${whyOf(last, q, tok).words.join(', ')}\nUser: ${q}`, 30, run)).split('\n')[0] || bq; } catch (e) { step(`The model failed: ${e.message}`, 'llm'); } step(`The small model rewords it: "${bq}"`, 'llm'); }
        else { step('No one here can reword it, so I ask you.', 'helper'); answer = askBack(last, q, tok); break; }
        last = bigger.ask(bq); f.know = last.status === 'clear'; if (!f.know) f.tried++; step(`Asks me again: "${showNames(last.question)}" · ${f.know ? `I know: ${showNames(last.answer)}` : 'I don\'t know'}`, f.know ? 'bigger' : 'helper'); }
      else if (line.action === 'askmodel') { const mq = f.mq; let it = items.get(mq); if (!it) { it = view.item(mq); items.set(mq, it); } it.rounds++; cur = it; it.set(`asking the model, round ${it.rounds} of ${ITEM_CAP}`);
        step(`I ask the model (round ${it.rounds} of ${ITEM_CAP} for this item): "${mq}"`, 'bigger'); const ans = await modelAnswer(mq, q, it.avoid, view, run, step);
        if (!ans?.text || DONTKNOW.test(ans.text)) { step(ans?.text ? `The model says: "${ans.text}"` : 'The model gave no answer.', 'llm'); it.no = true; it.set('the model does not know'); f.event = 'the helper does not know'; continue; }
        step(`${ans.by} answers: "${ans.text}"`, 'llm'); const ctx = { q, view, run, step, items, allow: wordsOf(mq) };
        let kept = 0; for (const l of linesOf(ans.text).slice(0, 6)) { const r = await keepLine(l, srcOf(ans), ctx); if (r.kept && !r.already) kept++; else if (!r.kept) it.avoid.push({ line: showNames(r.line), why: r.why }); step(saidOf(r, ans), r.kept ? 'bigger' : 'helper'); }
        it.kept += kept; it.set(kept ? `${kept} line${kept > 1 ? 's' : ''} kept, I look again` : 'nothing I could keep yet'); f.event = 'the helper answered'; f.afterModel = true; }
      else if (line.action === 'clash') { answer = `My notes and the page do not agree: ${clash}. Which is right? A note changes only when you say so.`; }
      else if ((line.action === 'search' || line.action === 'teachword') && f.helper === 'claude') { step(`Claude is the researcher in this mode: the question goes on the open list for Claude (${line.action === 'search' ? 'find a page' : 'teach me a word'}).`, 'helper'); answer = [askBack(last, q, tok), says('i wait for claude')].filter(Boolean).join(' '); }
      else if (line.action === 'teachword') { step('Only Claude teaches me words here, so I ask again as it is.', 'helper'); f.event = 'the helper taught me'; }
      else if (line.action === 'search') { searches++; const ph = tok ? names.get(tok).title : phraseIn(q);
        if (!ph) { step('Nothing in the question to look up.', 'helper'); f.event = 'the helper finds nothing'; continue; }
        step(`The helper searches the web for "${ph}".`, 'helper'); const r = await D.lookupPhrase(ph, []); searched = ph; if (r) aliases.set(ph.toLowerCase(), tokenOf(r.title));
        if (!r) { step('No page found.', 'helper'); f.event = 'the helper finds nothing'; continue; }
        tok = bigger.name(r.title, r.url); lastName = tok; pageTok.set(tok, Math.ceil(((r.extract ?? r.text ?? '').length + 200) / 4)); page = { title: r.title, text: r.extract ?? r.text, url: r.url, qid: r.qid }; step(`Found: ${r.title} (Wikipedia).`, 'helper'); f.event = 'the helper finds a page'; }
      else if (line.action === 'tell') { let kept = 0; const src = { page, token: tok, title: page?.title, url: page?.url }; const lines = [];
        if (view.helper === 'llm' && page) { try { const t = await llm(NOTE_SYS(tok), `Web page (${page.title}): ${page.text}${last?.failedWords?.length ? `\nBigger still does not know: ${last.failedWords.join(', ')}.` : ''}`, 160, run); const shaped = t.split(/\n|(?<=\.)\s+/).map((l) => l.replace(/^[\s\-*\d.)]+/, '').trim()).filter((l) => /[a-z]/i.test(l)); const fit = shaped.filter((l) => SHAPED.test(l)); if (shaped.length > fit.length) step(`${shaped.length - fit.length} of the model's lines did not fit a note shape, so they never reached me.`, 'llm'); lines.push(...fit.slice(0, 6)); } catch (e) { step(`The model failed: ${e.message}`, 'llm'); } }
        if (page?.qid) { const d = await D.wikidata(page.qid); if (d) { const last1 = (s) => String(s).toLowerCase().split(/\s+/).at(-1).replace(/[^a-z]/g, ''); pageKinds = [...new Set(d.kinds.map(last1).filter(Boolean)), ...((page.text ?? '').toLowerCase().match(/[a-z]+/g) ?? [])]; for (const k of new Set(d.kinds.map(last1).filter(Boolean))) lines.push(`${tok} is ${/^[aeiou]/.test(k) ? 'an' : 'a'} ${k}.`); if (d.parts.length && d.parts.length <= 10) lines.push(`${tok} has ${d.parts.length} members.`); src.wikidata = d.url; src.title = `${page.title} (Wikipedia + Wikidata API)`; page.text += ` ${d.kinds.join(' ')} ${d.parts.length} members`; } }
        for (const l of lines) { const r = bigger.tell(l, src); if (r.kept && !r.already) kept++; if (!r.kept && /clashes/.test(r.why ?? '')) { clash = `"${showNames(r.line)}" (page) and ${r.why.replace('it clashes with my note ', '')} (my note)`; } step(`Tells me: "${showNames(r.line)}" · ${r.already ? 'already in my notes' : r.kept ? 'kept' : `not kept: ${r.why}`}`, r.kept ? 'bigger' : 'helper'); }
        f.event = 'the helper told me'; f.nothingNew = kept === 0; if (clash) f.why = 'a clash'; }
      else if (line.action === 'answer' || line.action === 'relay') { if (!last || last.status !== 'clear') { answer = 'I don\'t know yet. I have not looked in my notes.'; break; }
        const chain = String(last.because ?? '').includes('->'); const asWord = (x) => { const lw = String(x).toLowerCase(); return (q.match(/[A-Za-z]+/g) ?? []).find((w) => w.toLowerCase() !== lw && w.toLowerCase().startsWith(lw) && w.length - lw.length <= 2) ?? x; }; /* the word as you wrote it: "platypus", not the stem "platypu" */ const subj = chain ? asWord(showNames(String(last.because).split('->')[0].trim())) : null;
        const named = subj && (new RegExp(`\\b${cap(subj)}\\b`).test(q) || [...names.values()].some((n) => n.title.toLowerCase() === subj.toLowerCase())); /* a name is one, not a kind: "Tom is a boy." */ const own = cap(chain && /^(a|an) /i.test(String(last.answer)) ? named ? `${cap(subj)} is ${String(last.answer)}` : `${new RegExp(`\\b(a|an) ${subj}\\b`, 'i').exec(q)?.[1] ?? ''} ${subj} is a kind of ${showNames(String(last.answer).replace(/^(a|an) /i, ''))}`.trim() : chain ? `${subj} is ${showNames(last.answer)}` : showNames(last.because ? String(last.because).split(':').at(-1).trim() : last.answer)).replace(/([^.!?])$/, '$1.');
        const yn = /^(yes|no)\b/i.test(last.answer); const path = chain ? String(last.because).split('->').map((x, i) => (i ? showNames(x.trim()) : asWord(showNames(x.trim()))).replace(/^(a|an) /i, '')).filter(Boolean) : []; const tail = path.length ? (/:\s*not (\w+)/i.exec(path.at(-1))?.[1] ?? null) : null; if (tail) path[path.length - 1] = path.at(-1).split(':')[0].trim(); { const r0 = path.findIndex((x) => /^something$/i.test(x)); if (r0 > 0) path.length = r0 + 1; if (/^no\b/i.test(last.answer) && path.length > 3) path.length = 2; } /* a chain ends at its root; a no needs only the first link */
        /* a yes/no from a chain says the chain: "Music is a kind of sound, and a sound is something." */
        const chainSaid = path.length > 1 ? cap(path.slice(0, -1).map((x, i) => `${i ? (/^[aeiou]/i.test(x) ? 'an ' : 'a ') : ''}${x} is ${/^(something|thing)$/i.test(path[i + 1]) ? path[i + 1] === 'thing' ? 'a thing' : 'something' : i === 0 && named ? `${/^[aeiou]/i.test(path[1]) ? 'an' : 'a'} ${path[1]}` : `a kind of ${path[i + 1]}`}`).join(', and ')) + (tail ? `, not ${/^[aeiou]/i.test(tail) ? 'an' : 'a'} ${tail}` : '') + '.' : own;
        const canSaid = chain && /^\s*something (can(?: not)? .+)$/i.exec(path.at(-1) ?? ''); /* a can-answer says the can line: "Yes. Blorp can fly." */ answer = yn ? `${cap(last.answer)}. ${canSaid ? `${cap(path[0])} ${canSaid[1]}.` : chain ? chainSaid : own}` : own; { const al = [...aliases].find(([w, t]) => t === tok && new RegExp(`\\b${w}\\b`, 'i').test(q) && w.replace(/[^a-z0-9]/g, '') !== String(tok).toLowerCase()); if (al) answer = `For "${al[0]}", I read about ${showNames(tok)}. ${answer}`; } said = 'bigger'; if (/\?\s*$/.test(String(last.answer)) && !yn) answer = cap(showNames(last.answer)); /* Bigger asks back which one you mean: "Do you mean rap as a technique or as a music?" */ else answer = [answer, followUp(q, tok, answer)].filter(Boolean).join(' ');
        if (line.action === 'relay' && view.helper === 'llm') { try { const t = await llm(SAY_SYS, `User: ${q}\nBigger's answer: ${showNames(last.answer)}\nBigger's lines: ${showNames(last.lines.slice(0, 3).join(' '))}`, 60, run); if (t && t.toLowerCase().includes(showNames(last.answer).toLowerCase().split(' ').at(-1))) { answer = t; said = 'helper'; } } catch { /* my own words stand */ } } }
      else if (line.action === 'say') { const g = wordGraph(); const kids = (g.down.thing ?? []).filter((w) => g.down[w]?.length).sort((a, b) => g.down[b].length - g.down[a].length).slice(0, 8); answer = /"(.+)"/.exec(line.raw)[1].split('WORDS').join(orList(kids.length ? kids : (g.down.thing ?? []).slice(0, 8)).replace(/ or /, ' and ')); said = 'bigger'; last = { status: 'clear', answer, because: null, lines: [] }; }
      else if (line.action === 'unknown') { answer = askBack(last, q, tok); }
    }
    if (answer == null) answer = 'I don\'t know yet. My lesson ran too many steps.';
    { const known0 = last?.status === 'clear'; for (const it of items.values()) { if (!it.done) { if (known0 || it.kept) it.tick(); else it.toYou(); } else if (it.you && known0) it.skip(); } }
    /* the note the answer stands on: the first link of its "because" chain (subject and first kind), else the subject alone */
    const link0 = String(last?.because ?? '').split('->').map((x) => x.trim().toLowerCase()); const stem = (w) => String(w).toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter(Boolean).at(-1)?.replace(/(es|s)$/, '') ?? '';
    const hasW = (line, w) => !!w && new RegExp(`\\b${stem(w)}`, 'i').test(joinNames(line));
    const base = last?.status === 'clear' && link0[0] ? (notes.filter((n) => n.kept && hasW(n.line, link0[0]) && hasW(n.line, link0[1])).at(-1) ?? notes.filter((n) => n.kept && hasW(n.line, link0[0])).at(-1)) : null;
    const used = base?.source?.model && !base.source.url ? [base] : [];
    const guessNote = last?.status === 'clear' && used.length ? `From ${used[0].source.model}'s own knowledge: a guess${used[0].source.confidence != null ? `, ${Math.round(used[0].source.confidence * 100)}% sure` : ''}. Not checked on the web.` : null;
    /* the gain, measured: a question answered from notes without a web search saves that page's tokens */
    const saved = last?.status === 'clear' && searches === 0 && tok && pageTok.has(tok) ? pageTok.get(tok) : 0;
    return { options: offer, last, answer, said, because: last?.status === 'clear' && last.because ? showNames(String(last.because).replace(/->/g, '→')) : null, tokens: run.tokens, ms: performance.now() - run.ms, known: last?.status === 'clear' && answer && !/^I don't know/.test(answer), guessNote, source: guessNote ? null : page?.url ?? (tok ? names.get(tok)?.url : null) ?? base?.source?.url ?? null, saved, searches, helper: view.helper === 'claude' ? 'deck' : helper }; }
  /* ---------- the page ---------- */
  const WHO = { code: 'Bigger alone (code reads the web)', 'a small model': 'a small model', claude: 'Claude in Chrome', deck: 'you, in Claude mode' };
  function message(q, helper, boxId = 'chat', quiet = false) { const box = $(boxId); box.querySelector('.empty')?.remove(); const qe = el('div', 'q'); qe.append(el('span', 'who', helper === 'claude' && mode !== 'teach' ? 'Claude' : 'You'), document.createTextNode(q)); box.append(qe);
    const a = el('div', 'a pending'); const how = el('details', 'how'); const sum = el('summary', null, 'Working…'); const meta = el('div', 'meta'); const ol = el('ol'); how.append(sum, meta, ol); const txt = el('div', 'atext', '…'); const src = el('div', 'src'); const opts = el('div', 'opts'); const todo = el('div', 'todo'); todo.hidden = true; const tl = el('ul'); todo.append(el('div', 'th', `To do: ${q}`), tl); a.append(el('span', 'who', 'Bigger'), todo, txt, opts, src, how); box.append(a); scrollChat(a);
    return { helper, how, item(key) { todo.hidden = false; const li = el('li', 'ti open'); const mk = el('span', 'tm', '○'); const tx = el('span', null, key); const nt = el('span', 'tn', ''); li.append(mk, tx, nt); tl.append(li); scrollChat(a);
        return { key, rounds: 0, kept: 0, avoid: [], no: false, done: false, set(n) { nt.textContent = ` · ${n}`; }, tick() { this.done = true; li.className = 'ti ok'; mk.textContent = '✓'; nt.textContent = ` · clear${this.rounds ? ` after ${this.rounds} round${this.rounds > 1 ? 's' : ''}` : ''}`; }, skip() { li.className = 'ti skip'; mk.textContent = '–'; nt.textContent = ' · not needed: the model said it in words I know'; }, toYou() { this.you = true; this.done = true; li.className = 'ti you'; mk.textContent = '?'; nt.textContent = ` · still unclear after ${this.rounds} round${this.rounds > 1 ? 's' : ''}: I ask you`; } }; }, step(t, who) { const li = el('li', who, t); ol.append(li); sum.textContent = `How I found this · ${ol.children.length} steps`; }, done(r) { a.classList.remove('pending'); if (!ol.children.length) how.hidden = true; txt.textContent = r.answer; if (!r.known) a.classList.add('unknown');
      if (r.guessNote) src.append(el('span', 'guess', r.guessNote));
      if (r.source) src.append(Object.assign(el('a', null, `Source: ${decodeURIComponent(String(r.source).split('/').pop()).replace(/_/g, ' ')}`), { href: r.source, target: '_blank', rel: 'noopener' }));
      if (r.options && !r.known && boxId === 'chat') showOptions(opts, r.options);
      meta.replaceChildren(...(r.because ? [el('span', null, `because: ${r.because}`)] : []), ...(r.helper === 'claude' ? [] : [el('span', null, `${r.tokens} model tokens · ${(r.ms / 1000).toFixed(1)} s`)]), ...(r.saved ? [el('span', 'gain', `no web search · about ${r.saved} page tokens not re-read`)] : r.searches ? [el('span', null, `${r.searches} web search${r.searches > 1 ? 'es' : ''}`)] : []), ...(r.traced === false ? [el('span', 'warn', 'not traced to Bigger\'s notes')] : [])); scrollChat(a); if (!quiet) tally(r); } }; }
  const scrollChat = (n) => { const box = n.closest('#chat'); if (box) box.scrollTop = box.scrollHeight; else n.scrollIntoView({ block: 'nearest' }); };
  /* one tap teaches the line; "something else" puts the line's start in the box for you to finish */
  function showOptions(box, o) { for (const k of o.kinds) { const b = el('button', 'opt', o.say(k)); b.type = 'button'; b.onclick = () => { box.replaceChildren(); tellLine(o.line(k)); }; box.append(b); }
    const e = el('button', 'opt other', 'something else…'); e.type = 'button'; e.onclick = () => { const i = $('q'); i.value = o.line('').replace(/ \.$/, ' '); i.focus(); i.dispatchEvent(new Event('input')); }; box.append(e); }
  function whyButton(last, q) { const b = el('button', 'btn sm', 'Why?'); b.type = 'button'; b.onclick = () => { b.replaceWith(el('span', 'why1', `I say: ${whyOf(last, q, nameIn(q)).say}`)); }; return b; }
  /* does Bigger ask less as it is taught? every question to it (yours or Claude's) is logged as known or asked back */
  const asks = []; let answered = 0, backed = 0, untraced = 0;
  function logAsk(known) { asks.push(known); renderTiles(); }
  function renderTiles() { window.dispatchEvent(new Event('bigger-changed')); const b = $('learn'); if (!b) return; const back = (xs) => xs.filter((k) => !k).length; const first = asks.slice(0, 5), last = asks.slice(-5);
    const tile = (big, small) => { const t = el('div', 'tile'); t.append(el('b', null, big), el('span', null, small)); return t; };
    b.replaceChildren(tile(`${backed}/${answered}`, 'questions answered from notes'), tile(String(untraced), 'answers made up'), tile(String(taught().length), 'lines taught'),
      tile(asks.length > 5 ? `${back(first)} → ${back(last)}` : String(back(asks)), asks.length > 5 ? 'times Bigger asked back: first 5 → last 5' : 'times Bigger asked back')); }
  const gains = {}; const open = new Set(); const KEY = 'bigger-research-v1';
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ topic: $('topic')?.value ?? '', notes: notes.map((n) => ({ ...n, source: { title: n.source?.title, url: n.source?.url, model: n.source?.model, confidence: n.source?.confidence } })), names: [...names], open: [...open], subject })); } catch { /* private mode */ } }
  function tally(r) { answered++; if (r.known) backed++; if (r.traced === false) untraced++; logAsk(!!r.known); const g = (gains[r.helper ?? 'code'] ??= { asked: 0, known: 0, fromNotes: 0, saved: 0, tokens: 0, unknown: 0, untraced: 0 }); g.asked++; if (r.known) g.known++; if (r.saved) { g.fromNotes++; g.saved += r.saved; } g.tokens += r.tokens ?? 0; if (!r.known) g.unknown++; if (r.traced === false) g.untraced++;
    const box = $('gains'); if (!box) return; box.replaceChildren(); for (const [h, x] of Object.entries(gains)) box.append(el('div', null, `With ${WHO[h] ?? h}: ${x.asked} asked · ${x.known} answered from notes (${x.fromNotes} with no web search, about ${x.saved} page tokens saved) · ${x.unknown} honest "don't know yet"${h === 'claude' ? ` · ${x.untraced} answers not traced to notes` : ` · ${x.tokens} model tokens · 0 answers written by the model`}`)); }
  let busy = Promise.resolve();
  function ask(q) { q = q.trim(); if (!q) return; if (/^(yes|more|tell me more|i want to know more)\b/i.test(q) && moreQueue.length) { const v = message(q, 'code'); const line = moreQueue.shift(); v.step(`I say the next line I hold: "${line}"`, 'bigger'); v.done({ answer: [line, moreQueue.length ? says('i know more', { PHRASE: moreTopic?.topic ?? 'this' }) : askNext()].filter(Boolean).join(' '), known: true, tokens: 0, ms: 0, helper: 'code' }); return busy; } const helper = mode === 'teach' ? 'claude' : mode === 'small' && L.webllmReady() ? 'llm' : 'code'; const v = message(q, helper);
    busy = busy.then(() => runLoop(q, v)).then((r) => { v.done(r); if (r.known) open.delete(q); else open.add(q); renderOpen(); save(); }, (e) => v.done({ answer: `Something went wrong: ${e.message}`, tokens: 0, ms: 0 })); return busy; }
  /* the program pane: each lesson line is checked live against the facts Bigger can check and the actions the page can run */
  /* each line: does it read, which API action it runs, and is that action connected right now */
  let claudeSeen = false;
  function connected(l) { const raw = l.raw.toLowerCase(); if (/\bclaude\b/.test(raw) && !claudeSeen) return 'not connected: Claude in Chrome has not called this page yet';
    if (/small model/.test(raw) && !L.webllmReady()) return 'not connected: no small model loaded'; return null; }
  function renderProgram() { const box = $('prog'); if (!box) return; box.replaceChildren(); for (const l of program()) { const nc = l.ok ? connected(l) : null; const r = el('div', !l.ok ? 'pl bad' : nc ? 'pl off' : 'pl ok'); r.append(el('span', null, !l.ok ? '✗ ' : nc ? '○ ' : '✓ '), el('span', 'nl', l.raw), el('span', 'ns', l.ok ? ` → ${l.api}${nc ? ` (${nc})` : ''}` : ` → ${l.why}`)); box.append(r); } }
  function renderSubject() { const box = $('subjcheck'); if (!box) return; box.replaceChildren(); if (!subject.length) box.append(el('div', 'dim', 'No subject lines yet.'));
    for (const x of subject) { const r = el('div', x.kept ? 'pl ok' : 'pl bad'); r.append(el('span', null, x.kept ? '✓ ' : '✗ '), el('span', 'nl', showNames(x.line)), el('span', 'ns', ` · by ${x.by}${x.kept ? '' : ` · not kept: ${x.why}`}`)); box.append(r); } }
  function setMode(m) { mode = m; for (const x of document.querySelectorAll('.tabs button')) x.classList.toggle('on', x.dataset.mode === m); for (const p of document.querySelectorAll('.tabp')) p.hidden = p.dataset.mode !== m;
    setHelperLine(m === 'small' ? (L.webllmReady() ? 'a small model' : 'code') : 'claude', m === 'notes'); }
  const helperLines = new Set(); function setHelperLine(h, talks = false) { helperLines.clear(); helperLines.add(h); if (talks) helperLines.add('talks');
    const s = $('subject'); if (s) s.textContent = [...helperLines].map((x) => (x === 'talks' ? 'The user talks to Claude.' : `The helper is ${x === 'claude' ? 'Claude' : x}.`)).join('\n'); }
  function render() { const box = $('notes'); if (!box) return; box.replaceChildren(); const kept = notes.filter((n) => n.kept);
    $('notecount').textContent = `${kept.length} kept${notes.length - kept.length ? `, ${notes.length - kept.length} not kept` : ''}`;
    if (!notes.length) { box.append(el('div', 'empty', 'Nothing yet. Ask a question: what the helper finds and Bigger keeps shows here.')); return; }
    for (const n of [...notes].reverse()) { const r = el('div', `note${n.kept ? '' : ' off'}`); r.append(el('span', 'nl', showNames(n.line)));
      const s = el('span', 'ns', n.kept ? 'kept' : `not kept: ${n.why}`); if (n.source?.model && !n.source?.url) s.append(el('span', 'guess', ` · ${n.source.title}`)); if (n.source?.url) { const a = el('a', null, ` · ${n.source.title ?? 'source'}`); a.href = n.source.url; a.target = '_blank'; a.rel = 'noopener'; s.append(a); } r.append(s); box.append(r); } }
  function renderOpen() { const b = $('open'); if (!b) return; b.replaceChildren(); if (!open.size) { b.append(el('div', 'empty', 'None. Questions Bigger could not answer from its notes show here.')); return; }
    for (const q of open) { const r = el('div', 'oq'); const t = el('button', 'btn sm', 'Ask again'); t.type = 'button'; t.onclick = () => ask(q); r.append(el('span', null, q), t); b.append(r); } }
  function exportNotes() { const kept = notes.filter((n) => n.kept); const md = [`# ${$('topic').value || 'Research notes'}`, '', `${kept.length} notes kept by Bigger, ${new Date().toISOString().slice(0, 10)}. Each note was read back, checked against its page, and is unconfirmed until you check the source.`, '', ...kept.map((n) => `- ${showNames(n.line)}${n.source?.url ? ` ([${n.source.title ?? 'source'}](${n.source.url}))` : ''}`), '', '## Open questions', ...[...open].map((q) => `- ${q}`)].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = `${($('topic').value || 'research-notes').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`; a.click(); }
  /* the whole word graph: every known word linked to what it is a kind of (or the action it is a way of), up to its root; built from Bigger's own answers */
  const SHAPES = [['NAME is a KIND.', 'Tom is a cat.'], ['A KIND is a KIND.', 'A paw is a foot.'], ['NAME has NUMBER THINGS. (numbers 1 to 10)', 'Tom has 4 paws.'], ['NAME is in PLACE.', 'Tom is in the garden.'], ['NAME can ACTION. / NAME can not ACTION.', 'Kiwi can not fly.']];
  const NOT_YET = ['years and dates ("formed in 1992")', 'numbers over 10', '"lives in" (use "is in")', 'a new action\'s meaning ("To purr is to …")'];
  let graphCache = null;
  function wordGraph() { if (graphCache?.kb === kb) return graphCache.g; const words = [...B.allowedWords(kb.world, B.engineSource)].sort(); const up = {}; const other = [];
    for (const w of words) { const r = R.biggerRetrieve(kb, `What is a ${w}?`); const c = r.by === 'bigger' ? String(r.because ?? '').split(':')[0].split('->').map((x) => x.trim()).filter(Boolean) : [];
      const t = c.includes('something') ? c.indexOf('something') : c.indexOf('thing'); if (t > 0) c.length = t + 1; /* a chain stops at something, the one root (step 61), or at thing */ if (c.length > 1 && c[0] === w) for (let i = 0; i + 1 < c.length; i++) up[c[i]] ??= c[i + 1]; else other.push(w); }
    const down = {}; for (const [c, p] of Object.entries(up)) (down[p] ??= []).push(c); const roots = Object.keys(down).filter((p) => !up[p]).sort((a, b) => (a === 'something' ? -2 : b === 'something' ? 2 : a === 'thing' ? -1 : b === 'thing' ? 1 : a.localeCompare(b)));
    const g = { roots, links: Object.entries(up).map(([word, isA]) => ({ word, isA })), down, other: other.filter((w) => !up[w] && !down[w]), shapes: SHAPES, notYet: NOT_YET }; graphCache = { kb, g }; return g; }
  function renderGraph() { const box = $('wgraph'); if (!box) return; const g = wordGraph(); box.replaceChildren();
    const node = (w, depth) => { const kids = (g.down[w] ?? []).sort(); if (!kids.length) { const s = el('button', 'w', w); s.type = 'button'; s.onclick = () => showWord(w); return s; }
      const d = el('details'); d.open = depth < 1; const sm = el('summary'); const b = el('button', 'w root', w); b.type = 'button'; b.onclick = (e) => { e.preventDefault(); showWord(w); }; sm.append(b, el('span', 'dim', ` ${kids.length}`)); d.append(sm); const inner = el('div', 'gkids'); for (const k of kids) inner.append(node(k, depth + 1)); d.append(inner); return d; };
    for (const r of g.roots) box.append(node(r, 0)); const o = el('details'); o.append(el('summary', null, `Little words and describing words (${g.other.length}): how each is read is in its entry`)); const oi = el('div', 'gkids'); for (const w of g.other) { const b = el('button', 'w', w); b.type = 'button'; b.onclick = () => showWord(w); oi.append(b); } o.append(oi); box.append(o);
}
  function renderShapes() { const sh = $('wshapes'); if (!sh) return; sh.replaceChildren(); for (const [a, b] of SHAPES) sh.append(el('li', null, `${a}  e.g. "${b}"`)); sh.append(el('li', 'dim', `Not yet: ${NOT_YET.join(', ')}.`)); }
  function renderWords() { const q = $('wq').value.trim().toLowerCase(); const ws = bigger.words().filter((w) => !q || w.startsWith(q)); $('wcount').textContent = `${bigger.words().length} words${q ? `, ${ws.length} start with "${q}"` : ''}`;
    const box = $('wlist'); box.replaceChildren(); for (const w of ws.slice(0, 400)) { const b = el('button', 'w', w); b.type = 'button'; b.onclick = () => showWord(w); box.append(b); } }
  function showWord(w) { const job = B.baseLessons.map((x) => x.line).find((l) => new RegExp(`^the word "${w}" `, 'i').test(l)); const uses = [...B.baseLessons.map((x) => x.line), ...notes.filter((n) => n.kept).map((n) => n.line)].filter((l) => new RegExp(`\\b${w}\\b`, 'i').test(l)).slice(0, 6);
    const d = $('wentry'); d.hidden = false; d.replaceChildren(el('h3', null, w)); if (job) d.append(el('p', null, `How I read it: ${job}`));
    /* what the word is, traced up to "thing" (the engine's words API): a kind of thing, an action of a thing, or a property of a thing */
    try { const u = R.usesOf(kb); const rd = u?.readings(w); const tr = rd?.readings?.find((x) => x.trace?.length)?.trace ?? []; if (tr.length) { d.append(el('p', 'dim', 'What it is, traced up to "thing":')); const ol = el('ol', 'trace'); for (const t of tr.flatMap((x) => x.split(/(?<=\.)\s+/))) ol.append(el('li', null, t)); d.append(ol); } } catch { /* no trace yet */ } /* edit the graph here: a link becomes a taught line, shown first, said back by Bigger, and kept in the research subject */
    const ed = el('div', 'gedit'); const ii = el('input', 'pin'); ii.placeholder = 'a word I know'; const prev = el('span', 'dim', ''); ii.oninput = () => { prev.textContent = ii.value.trim() ? `Line to teach: "A ${w} is a ${ii.value.trim()}."` : ''; };
    const go = el('button', 'btn sm primary', 'Teach this link'); go.type = 'button'; const res = el('div', 'dim'); go.onclick = () => { const k = ii.value.trim(); if (!/^[a-z]+$/i.test(k)) { res.textContent = 'One word only.'; return; } const r = bigger.teachSubject(`A ${w} is a ${k}.`, 'you'); showWord(w); $('wentry').append(el('div', 'dim', r.kept ? `Kept: "A ${w} is a ${k}." It is in the research subject.` : `Not kept: ${r.why}`)); };
    ed.append(el('span', null, `Link it: A ${w} is a`), ii, go, prev); d.append(ed, res);
    for (const x of subject.filter((x) => new RegExp(`\\b${w}\\b`, 'i').test(x.line))) { const r = el('div', 'gedit'); const tb = el('button', 'btn sm', 'Take back'); tb.type = 'button'; tb.onclick = () => { bigger.takeBack(x.line); showWord(w); }; r.append(el('span', null, `"${showNames(x.line)}" (taught by ${x.by})`), tb); d.append(r); }
    if (uses.length) { d.append(el('p', 'dim', 'Lines I was taught with it:')); const ul = el('ul'); for (const l of uses) ul.append(el('li', null, showNames(l))); d.append(ul); } }

  /* WebLLM setup: opt-in download, size shown; without WebGPU the code helper still runs (Wikipedia + Wikidata, no model) */
  function setup() {
    $('lesson').value = LESSON; $('lesson').oninput = renderProgram; $('lessonreset').onclick = () => { $('lesson').value = LESSON; renderProgram(); }; $('progrun').onclick = () => { const q = $('progq').value.trim(); if (!q) return; $('progout').replaceChildren(); API.runIn(q, 'progout'); }; setHelperLine('code'); $('ask').onsubmit = (e) => { e.preventDefault(); stopReplay(); const q = $('q').value.trim(); $('q').value = ''; $('q').dispatchEvent(new Event('input')); if (q) say(q); }; for (const ev of ['keydown', 'pointerdown', 'focus']) $('q').addEventListener(ev, (e) => { userTook = true; if (e.isTrusted) stopReplay(); }); /* touching the box takes over from the example */ $('replay').onclick = () => replay(true);
    for (const b of document.querySelectorAll('[data-q]')) b.onclick = (e) => { e.preventDefault(); ask(b.dataset.q); };
    const gpu = !!navigator.gpu; $('wlstatus').textContent = gpu ? 'No model yet. Until you pick one, Bigger reads Wikipedia and Wikidata by code.' : 'This browser has no WebGPU, so the model can not run here. Bigger still reads the web by code (Wikipedia and Wikidata), with no model.';
    if ($('wlload')) $('wlload').disabled = !gpu; if ($('wlload')) $('wlload').onclick = async () => { $('wlload').disabled = true; try { await L.loadWebLLM($('wlmodel').value, (p) => { $('wlstatus').textContent = p.text ?? 'Loading…'; }); $('wlstatus').textContent = `${modelName()} is ready. It now answers Bigger's questions.`; setMode('small'); } catch (e) { $('wlstatus').textContent = `Could not load: ${e.message}`; $('wlload').disabled = false; } };
    if ($('usechrome')) $('usechrome').onclick = () => { setMode('teach'); $('wlstatus').textContent = 'Claude in Chrome is the model. Open Claude in Chrome on this page and say: "Answer Bigger\'s questions on this page." Then ask Bigger below.'; renderClaudeQ(); };
    $('wq').oninput = renderWords; $('wgraphd').ontoggle = () => { if ($('wgraphd').open) renderGraph(); }; renderShapes(); $('reset').onclick = () => { stopReplay(); focus = null; asking = null; offer = null; aliases.clear(); notes = []; subject = []; renderSubject(); names.clear(); open.clear(); renderOpen(); try { localStorage.removeItem(KEY); } catch {} lastName = null; learnAll(); render(); $('chat').replaceChildren(el('div', 'empty', 'Ask anything about a band, an animal, a place…')); };
    for (const t of document.querySelectorAll('.tabs button')) t.onclick = () => setMode(t.dataset.mode);
    setTimeout(loadForms, 1500); lintInto($('tl'), 'tllint'); lintInto($('q'), 'qlint'); lintInto($('subjtext'), 'subjlint', true); renderWordCard();
    $('tellf').onsubmit = (e) => { e.preventDefault(); const l = $('tl').value.trim(); if (!l) return; $('tl').value = ''; $('tl').dispatchEvent(new Event('input')); $('tellmsg').textContent = ''; tellLine(l); };
    $('subjteach').onclick = () => { for (const l of $('subjtext').value.split('\n').map((x) => x.trim()).filter(Boolean)) bigger.teachSubject(l, 'you'); $('subjtext').value = ''; };
    $('export').onclick = exportNotes; $('topic').oninput = save;
    try { const st = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (st) { $('topic').value = st.topic ?? ''; for (const [k, v] of st.names ?? []) names.set(k, v); notes = st.notes ?? []; for (const q of st.open ?? []) open.add(q); subject = st.subject ?? []; learnAll(); } } catch { /* a fresh start */ }
    render(); renderOpen(); renderWords(); renderProgram(); renderSubject(); renderTiles(); setMode('small'); autoReplay(); }
  /* ---------- Claude in Chrome: the user talks to Claude; every question still enters Bigger first, and Bigger's lesson tells Claude what to do next ---------- */
  const str = (description) => ({ type: 'string', description }); const obj = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
  const chrome = { lastClear: null, tells: 0, tried: 0, chars: new Map(), last: null };
  /* the router's answer to Claude: which lesson line ran, and what that line means Claude does now */
  function nextFor(f, r) { const line = route({ helper: 'claude', talks: mode !== 'teach', tried: chrome.tried, nothingNew: false, know: null, event: null, ...f }); if (!line) return { lesson_line: null, do: 'My lesson has no line for this. Tell the user you don\'t know yet.' };
    const say = r?.answer ? showNames(r.answer) : null; const DO = {
      ask: 'Call bigger_ask again with the user\'s question.',
      why: 'Call bigger_why to hear why I do not know.',
      rephrase: 'Call bigger_ask again, using only words I know (see bigger_words).',
      clash: 'Call show_answer with both lines and their pages, and ask the user which is right. A note changes only when the user says so.',
      search: 'Search the web and read one page. Then call bigger_tell with short lines from it (url, title, page_text).',
      tell: 'Call bigger_tell with short lines from the page you read (url, title, page_text).',
      answer: mode === 'teach' ? 'Call answer_open with the user\'s question: I answer the user on the page myself.' : `Call show_answer with my answer${say ? `: "${say}"` : ''}. Add nothing of your own.`,
      teachword: 'Call subject_add with one short line that says what the word means, in words I know (bigger_words). Then call bigger_ask again.',
      relay: `Tell the user my answer${say ? `: "${say}"` : ''} with show_answer. Add nothing of your own.`,
      unknown: mode === 'teach' ? 'Call answer_open with the user\'s question: I tell the user why I do not know and the line I need.' : `Call show_answer saying you don't know yet${chrome.last?.failedWords?.length ? ` (no note for: ${chrome.last.failedWords.join(', ')})` : ''}. Do not answer from the web or from what you know.` };
    return { lesson_line: line.raw, do: DO[line.action] }; }
  const GUIDE = () => mode === 'teach' ? `Bigger is an English interface between the user and you. The user talks to Bigger on the page, never to you. You are Bigger's model: Bigger asks you one question at a time and you answer in plain text, from what you know or from pages you read on the web (give the url then). Bigger checks every sentence, keeps what passes as notes, and answers the user only from its notes. Loop: call bigger_model_question; if it has a question, answer it with bigger_model_answer; repeat. When it returns null, wait for the user to ask Bigger something and call it again. Do not answer the user yourself.` : `Bigger is an English interface and database. ${mode === 'teach' ? 'In this mode the user talks to Bigger on the page, and you are its researcher and teacher: pick up the questions in bigger_open, research them, tell Bigger lines, teach it words with subject_add, then call answer_open so Bigger answers the user itself.' : 'In this mode you (Claude) talk to the user and Bigger is your notes: every question goes to Bigger first.'} Bigger routes everything with its lesson, the program below ("I" is Bigger, "the helper" is you):
${program().map((l) => l.raw).join('\n')}
How: call bigger_ask with the user's question. Every reply from bigger_ask and bigger_tell has "next": the lesson line that ran and what to do now. Do exactly that. Answer ONLY with what bigger_ask returned, through show_answer. Never answer from the web or from what you already know, even when you are sure; "I don't know yet" is a good answer. Lines for bigger_tell use these shapes: NAME is a KIND. / NAME has NUMBER THINGS. / NAME is in PLACE. / NAME can VERB. / NAME can not VERB. (a name of several words is fine). Words Bigger knows: bigger_words. The page is a research deck the user shares with you: they ask, tell and ask why here too. Check bigger_open for questions they left for you. Before telling or teaching a line, check it with bigger_check_line (cheap, no run) and fix unknown words first. Short lines (three or four words) read best. When Bigger asks about a word it can not read (bigger_open_words), answer with bigger_reply: one short line that uses that word. When Bigger can not read a word the topic needs, add a short line with subject_add; the user sees it live.`;
  const TOOLS = [
    { name: 'bigger_model_question', description: 'START HERE when the user talks to Bigger on the page: the question Bigger is waiting for you to answer (you are its model), or null. Answer it with bigger_model_answer, then call this again until it is null.', inputSchema: obj(), run: () => { claudeSeen = true; renderClaudeQ(); const x = claudeQ[0]; return x ? { question: x.question, user_question: x.user_question, could_not_keep: x.could_not_keep, how: 'Answer in at most 4 short plain sentences, one fact each, like "A kiwi is a bird." / "A kiwi can not fly." / "A kiwi has 2 legs." Use what you know, or search the web and read a page (then give its url). Bigger checks every sentence and keeps only what passes. If you do not know, answer "I do not know."' } : { question: null, waiting: 0 }; } },
    { name: 'bigger_model_answer', description: 'Answer the question Bigger is waiting on, in plain text (a few short sentences). Give url and title when the answer comes from a page you read; leave them out when it is your own knowledge (Bigger marks it as a guess).', inputSchema: obj({ text: str('a few short plain sentences, one fact each'), url: str('the page you read, if any'), title: str('that page\'s title') }, ['text']), run: ({ text, url, title }) => { claudeSeen = true; const x = claudeQ.shift(); renderClaudeQ(); if (!x) return { error: 'Bigger is not waiting for an answer now. Call bigger_model_question.' }; x.resolve({ text: String(text), url: url || null, title: title || null, by: 'Claude' }); return { ok: true, next: 'Bigger checks your lines in the page chat. Call bigger_model_question again.' }; } },
    { name: 'guide', description: 'START HERE: how Bigger routes your work (its lesson is the program) and how to answer only from it.', inputSchema: obj(), run: () => { claudeSeen = true; renderProgram(); setHelperLine('claude'); return { guide: GUIDE() }; } },
    { name: 'bigger_ask', description: 'Ask Bigger. Returns status clear (answer, because) or question (words it has no note for), and "next": what its lesson says you do now.', inputSchema: obj({ question: str('the user\'s question, e.g. "How many members does Wu-Tang Clan have?"') }, ['question']), run: ({ question }) => { const r = bigger.ask(question); chrome.last = r; if (r.status === 'clear') chrome.lastClear = r; else chrome.tried++;
      chromeLog(`Looks in my notes: "${showNames(r.question)}" · ${r.status === 'clear' ? `I know: ${showNames(r.answer)}` : 'I don\'t know'}`); logAsk(r.status === 'clear'); if (mode === 'teach') chatPair('Claude', question, r.status === 'clear' ? `I know: ${showNames(r.answer)}${r.because ? ` (because: ${showNames(String(r.because).replace(/->/g, '→'))})` : ''}` : askBack(r, question, nameIn(question)), r.status === 'clear'); const next = nextFor({ know: r.status === 'clear' }, r); chromeLog(`Lesson: "${next.lesson_line}"`, 'route');
      return { ...r, answer: r.answer && showNames(r.answer), because: r.because && showNames(r.because), next }; } },
    { name: 'bigger_why', description: 'Ask Bigger why it did not know. Returns why ("a missing note" or "a word i can not read"), the words, and "next".', inputSchema: obj(), run: () => { const w = whyOf(chrome.last, chrome.last?.question ?? '', nameIn(chrome.last?.question ?? '')); chromeLog(`Claude asks me why · I say: ${w.say}`, 'bigger'); if (mode === 'teach') chatPair('Claude', 'Why?', w.say, false); const next = nextFor({ why: w.why }); chromeLog(`Lesson: "${next.lesson_line}"`, 'route'); return { ...w, next }; } },
    { name: 'bigger_tell', description: 'Tell Bigger one short fact line from a page you read, with its URL. Kept only if Bigger reads it back the same, its words are on page_text, and it does not clash with a note. Returns "next".', inputSchema: obj({ line: str('e.g. "Wu-Tang Clan has 9 members."'), url: str('the page you read it on'), title: str('the page title (a name of several words: Bigger joins it into one)'), page_text: str('the sentence(s) on the page the line comes from') }, ['line', 'url']), run: ({ line, url, title, page_text }) => { const tok = title ? bigger.name(title, url) : null; const r = bigger.tell(line, { url, title, token: tok, page: page_text ? { title: title ?? '', text: page_text } : null }); chrome.tells++; if (page_text) chrome.chars.set(url, (chrome.chars.get(url) ?? 0) + page_text.length); chromeLog(`Tells me: "${showNames(r.line)}" · ${r.kept ? 'kept' : `not kept: ${r.why}`}`); if (mode === 'teach') chatPair('Claude', `${showNames(r.line)}${url ? ` (from ${title ?? url})` : ''}`, r.kept ? (r.said ?? 'Kept in my notes.') : `Not kept: ${r.why}`, r.kept);
      const next = nextFor({ event: 'the helper told me', why: !r.kept && /clashes/.test(r.why ?? '') ? 'a clash' : null }); chromeLog(`Lesson: "${next.lesson_line}"`, 'route'); return { ...r, next }; } },
    { name: 'bigger_open', description: 'The user\'s open questions: what Bigger could not answer yet. Research these.', inputSchema: obj(), run: () => ({ open: [...open] }) },
    { name: 'bigger_check_line', description: 'Check a draft line before you teach or tell it, without reading it: the words Bigger can not read yet, close words it knows, and the word card of shapes that work. Cheap: use it before bigger_tell / subject_add instead of trying.', inputSchema: obj({ line: str('the draft line') }, ['line']), run: ({ line }) => { const bad = checkLine(joinNames(line)); return { line, ok: !bad.length, unknown: bad.map((u) => ({ word: u.word, close_known_words: u.close })), tip: bad.length ? 'Swap each unknown word for a known one, or first define it with subject_add ("A lunge is a jump.").' : 'Every word is known. Short lines read best.', word_card: WORDCARD.map(([w, teach, ask]) => ({ word: w, teach, ask })), not_read_yet: NOT_YET_WORDS }; } },
    { name: 'bigger_reply', description: 'Answer the question Bigger asked about a word it can not read (see bigger_open_words). Give one short line that uses the word, in words Bigger knows, e.g. "A dog can lunge.". A word Bigger meets in your line is asked about first. Shown live in the chat as Claude.', inputSchema: obj({ line: str('one short line about the word Bigger asked about') }, ['line']), run: ({ line }) => (API_ASK.open() ? API_ASK.reply(line, 'Claude') : { error: 'Bigger is not asking about a word now.' }) },
    { name: 'bigger_open_words', description: 'The words Bigger is asking about now, first to last, and the line that started it. null when it is not asking.', inputSchema: obj({}, []), run: () => API_ASK.open() },
    { name: 'subject_add', description: 'Add a line to the research subject so Bigger can read the topic, e.g. a word it can not read ("A drummer is a member who plays drums."). Checked by Bigger like any line; shown live to the user with your name.', inputSchema: obj({ line: str('one short line in words Bigger knows'), reason: str('why it helps the research') }, ['line']), run: ({ line, reason }) => { const r = bigger.teachSubject(line, 'Claude'); chromeLog(`Claude teaches me: "${showNames(r.line)}" · ${r.kept ? 'kept' : `not kept: ${r.why}`}${reason ? ` (${reason})` : ''}`); if (mode === 'teach') chatPair('Claude', `Teach: ${showNames(r.line)}`, r.kept ? 'Learned. It is in the research subject.' : `Not learned: ${r.why}`, r.kept); const next = nextFor({ event: 'the helper taught me' }); return { ...r, next }; } },
    { name: 'answer_open', description: 'Mode "Claude teaches Bigger": when your research is done, Bigger answers the user\'s open question on the page itself, from its notes.', inputSchema: obj({ question: str('the open question, as the user asked it') }, ['question']), run: async ({ question }) => { pendingLog.splice(0); await ask(question); const st = !open.has(question); chrome.tells = 0; chrome.tried = 0; return { answered_from_notes: st, open: [...open] }; } },
    { name: 'subject_remove', description: 'Take back a research subject line (yours or the user\'s); Bigger re-learns without it and the user sees it go.', inputSchema: obj({ line: str('the subject line to take back') }, ['line']), run: ({ line }) => { const r = bigger.takeBack(line); chromeLog(`Claude takes back: "${showNames(r.line)}"`); if (mode === 'teach') chatPair('Claude', `Take back: ${showNames(r.line)}`, r.taken_back ? 'Taken back. I re-learned without it.' : 'I did not hold that line.', r.taken_back); return r; } },
    { name: 'subject_list', description: 'The research subject lines, kept or not, and who added each.', inputSchema: obj(), run: () => ({ subject: subject.map((x) => ({ line: showNames(x.line), kept: x.kept, why: x.why, by: x.by })) }) },
    { name: 'bigger_word_graph', description: 'The whole word graph: every word Bigger knows, each linked to what it is a kind of (up to "thing", or an action root), the little words, the line shapes it reads (with examples) and what it can not read yet. Use known words first.', inputSchema: obj(), run: () => { const g = wordGraph(); return { roots: g.roots, links: g.links, other_words: g.other, shapes: g.shapes.map(([shape, example]) => ({ shape, example })), not_yet: g.notYet }; } },
    { name: 'bigger_words', description: 'The words Bigger knows (write lines with these, plus names).', inputSchema: obj(), run: () => ({ words: bigger.words() }) },
    { name: 'bigger_notes', description: 'Every note Bigger holds (kept or not) and its source.', inputSchema: obj(), run: () => ({ notes: bigger.notes() }) },
    { name: 'show_answer', description: 'Post your answer in the page chat: only what Bigger answered, or that you don\'t know yet.', inputSchema: obj({ question: str('the user\'s question'), answer: str('Bigger\'s answer, in one sentence, or "I don\'t know yet."'), source: str('a URL') }, ['question', 'answer']), run: ({ question, answer, source }) => { const v = message(question, 'claude'); for (const [s, who] of pendingLog.splice(0)) v.step(s, who);
      /* traced: the answer must carry what Bigger last answered (or honestly say it does not know); saved: no new note was told for it, so no page was read again */
      const c = chrome.lastClear; const unknown = /\b(don'?t|do not) know\b/i.test(answer); const traced = unknown || (!!c && String(answer).toLowerCase().includes(showNames(c.answer).toLowerCase().split(/\s+/).at(-1)));
      const saved = traced && !unknown && chrome.tells === 0 ? Math.ceil(([...chrome.chars.values()].reduce((a, b) => a + b, 0) || 800) / 4) : 0;
      v.done({ answer, tokens: 0, ms: 0, known: traced && !unknown, source, traced, saved, searches: chrome.tells ? 1 : 0, helper: 'claude' }); if (unknown) open.add(question); else open.delete(question); renderOpen(); save(); chrome.tells = 0; chrome.tried = 0; chrome.lastClear = null; chrome.last = null;
      return { ok: true, traced, note: traced ? 'Traced to Bigger.' : 'This answer does not carry Bigger\'s last answer: answer only with what Bigger said.' }; } },
  ];
  /* one conversation with Bigger: what you and Claude say to it sit in the same chat, each labelled */
  /* ---------- the word card, the hint and the wiggly lines: check a line BEFORE it is taught (cheap: no reading, only Bigger's known words) ---------- */
  /* every row was checked on Bigger: the teach line is kept and the question answers from it (test /tmp/claude-0/demo/ask1/q2.cjs) */
  const WORDCARD = [
    ['is a', 'Zorb is a cat.', 'What is Zorb?'], ['is a kind of', 'A zorb is a kind of animal.', 'What is a zorb?'], ['is (how it is)', 'Zorb is big.', 'Is Zorb big?'],
    ['is not', 'Zorb is not small.', 'Is Zorb small?'], ["isn't", "Zorb isn't a cat.", 'Is Zorb a cat?'], ['are', 'Zorbs are big.', 'Are zorbs big?'], ['can', 'Zorb can jump.', 'Can Zorb jump?'], ['what can … do', 'Zorb can run.', 'What can Zorb do?'], ['who', 'Zorb can bark.', 'Who can bark?'], ["can't", "Zorb can't fly.", 'Can Zorb fly?'],
    ['has', 'Zorb has 4 legs.', 'How many legs does Zorb have?'], ['does … have', 'Zorb has a tail.', 'Does Zorb have a tail?'], ['is in', 'Zorb is in the garden.', 'Where is Zorb?'],
    ['thing', 'A zorb is a thing.', 'What is a thing?'], ['something', 'A sound is something.', 'Is a sound something?'], ['yes / more', '', 'yes (after "Do you want to know more?")']];
  const NOT_YET_WORDS = ['will and won\'t questions ("Will Zorb run?")', 'someone', 'why', 'which', '"Zorb is animal." without "a"'];
  function renderWordCard() { const b = $('wordcardbody'); if (!b) return; const t = el('table'); const hd = el('tr'); for (const h of ['Word', 'Teach', 'Ask']) hd.append(el('th', '', h)); t.append(hd);
    for (const [w, teach, q] of WORDCARD) { const tr = el('tr'); tr.append(el('td', '', w)); for (const [txt, box] of [[teach, 'tl'], [q, 'q']]) { const td = el('td'); if (txt) { const c = el('code', '', txt); c.title = 'Put it in the box'; c.onclick = () => { $(box).value = txt.replace(/ \(.*\)$/, ''); $(box).focus(); $(box).dispatchEvent(new Event('input')); }; td.append(c); } tr.append(td); } t.append(tr); }
    b.replaceChildren(t, el('p', 'dim', `Not read yet: ${NOT_YET_WORDS.join(' · ')}. Use the words above instead.`)); }
  let knownCache = null;
  const knownSet = () => { if (knownCache?.kb !== kb) knownCache = { kb, set: new Set(bigger.words().map((w) => w.toLowerCase())) }; return knownCache.set; };
  const isKnownWord = (w, ok = knownSet()) => { const l = w.toLowerCase().replace(/'s$/, ''); return ok.has(l) || /^\d+$/.test(l) || (/n't$/.test(l) && ok.has(({ wo: 'will', ca: 'can', sha: 'shall' })[l.slice(0, -3)] ?? l.slice(0, -3))) || [l.replace(/ies$/, 'y'), l.replace(/es$/, ''), l.replace(/s$/, '')].some((x) => x !== l && ok.has(x)) || [...names.keys()].some((t) => t.toLowerCase() === l); };
  /** the words of a line Bigger can not read yet. A capital word inside the line is a name (a new name is fine); so is the first word when the line names it. */
  function checkLine(line) { const ok = knownSet(); const out = []; const words = [...String(line).matchAll(/[A-Za-z][A-Za-z']*/g)];
    words.forEach((m, i) => { const w = m[0]; if (isKnownWord(w, ok)) return; if (/^[A-Z]/.test(w) && (i > 0 || /^(is|has|can|are|can't)$/i.test(words[1]?.[0] ?? ''))) return; out.push({ word: w, at: m.index, close: closeWords(w.toLowerCase(), ok) }); });
    return out; }
  function closeWords(w, ok) { const d = (a, b) => { const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9; const r = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { let p = r[0]; r[0] = i; for (let j = 1; j <= n; j++) { const t = r[j]; r[j] = Math.min(r[j] + 1, r[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return r[n]; };
    return [...ok].filter((x) => x.length > 2).map((x) => [x, d(w, x)]).filter(([, k]) => k <= (w.length > 5 ? 2 : 1)).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([x]) => x); }
  /* the wiggly lines: a copy of the line under the box; click a marked word to add a line that defines it */
  function lintInto(input, boxId, multi = false) { const box = $(boxId); if (!input || !box) return; const draw = () => { const text = input.value; box.replaceChildren(); if (!text.trim()) return; let last = 0;
      const bad = checkLine(text); for (const u of bad) { box.append(document.createTextNode(text.slice(last, u.at))); const b = el('button', 'unk', u.word); b.type = 'button'; b.title = `Bigger can't read "${u.word}" yet. Click to define it.${u.close.length ? ` Close known words: ${u.close.join(', ')}.` : ''}`; b.onclick = () => defineWord(u.word, input, multi); box.append(b); last = u.at + u.word.length; }
      box.append(document.createTextNode(text.slice(last))); if (!bad.length) box.append(el('span', 'dim', '  ✓ every word known')); };
    input.addEventListener('input', draw); window.addEventListener('bigger-changed', draw); draw(); }
  function defineWord(word, input, multi) { const W = cap(word.toLowerCase());
    if (multi) { input.value = `${input.value.replace(/\s*$/, '')}\n${W} is `; input.focus(); input.dispatchEvent(new Event('input')); return; }
    const row = $('definerow'); row.hidden = false; const i = el('input'); i.type = 'text'; i.value = `${W} is `; i.setAttribute('aria-label', `Define ${word}`); const go = el('button', 'btn sm primary', 'Teach'); go.type = 'button'; const close = el('button', 'btn sm', 'Close'); close.type = 'button'; const msg = el('span', 'dim'); const lint = el('div', 'lint'); lint.id = 'definelint';
    row.replaceChildren(el('span', 'dim', `Define "${word}" with words Bigger knows:`), i, go, close, lint, msg); lintInto(i, 'definelint');
    close.onclick = () => { row.hidden = true; row.replaceChildren(); };
    go.onclick = () => { const r = bigger.teachSubject(i.value, 'you'); msg.textContent = r.kept ? `Kept: "${showNames(r.line)}" It is in the research subject.` : `Not kept: ${r.why}`; if (r.kept) input.dispatchEvent(new Event('input')); };
    i.focus(); i.setSelectionRange(i.value.length, i.value.length); }

  /* ---------- asking about words Bigger can not read (Bigger's asking API: meet -> ask -> answer, depth first) ----------
     A line with words Bigger can not read is not stored. Bigger asks about the first word, from the place it sits in the line;
     a word met inside an answer is asked about first, then Bigger goes back to the older word. Each answer that reads is taught as a line. */
  let baseNamesCache = null; const baseNames = () => (baseNamesCache ??= new Set([...(R.teach('', [], { inner: true }).world.W.w.keys())]));
  /* word forms (Simple English Wiktionary, CC BY-SA 4.0, forms only) for the asking chain's form questions: loaded once, when Bigger first asks */
  let forms = null; const loadForms = () => forms ?? fetch('forms.json').then((r) => r.json()).then((j) => (forms = j.words)).catch(() => (forms = {}));
  let asking = null; // { A: the open-words stack, W: a copy of Bigger's world for this talk, line: the line that started it }
  /* every doubt in the line, in line order: words Bigger does not know, and known words it could not keep here (the engine's asking chain) */
  const doubtsOf = (l) => { try { return B.asking.doubtsIn(B.engine, B.brain, kb.world.W, joinNames(l)); } catch { return []; } };
  const openLine = () => ''; /* the stack of words stays in the API (API_ASK.open), not in the chat */
  /* Bigger's asking chain picks the word; a word it has never met is asked about plainly: "What is music? Is it a kind of sound?" with tap options */
  function plainAsk(q) { if (!q?.word || new Set(bigger.words()).has(String(q.word).toLowerCase())) return { text: q?.ask, options: null }; const o = optionsFor(String(q.word).toLowerCase(), q.ask ?? ''); focus = String(q.word).toLowerCase(); return { text: `What is ${q.word}?${o.kinds.length ? ` Is it ${o.say(o.kinds[0])}?` : ''}`, options: o }; }
  function meetLine(l, shown = null, took = null, said = null) { const line = joinNames(l).replace(/([^.!?])$/, '$1.'); asking = { A: B.asking.newAsking(), W: B.engine.thought(kb.world.W), line }; if (forms) asking.A.forms = forms; else loadForms().then(() => { if (asking) asking.A.forms = forms; });
    const q = B.asking.meet(B.engine, B.brain, asking.W, asking.A, line);
    focus = q.word; const pa = plainAsk(q); chatPair(said ?? 'You', showNames(shown ?? line), [took, pa.text].filter(Boolean).join(' '), false, pa.options); }
  function replyToAsk(l, who = 'You') { const said0 = joinNames(l).replace(/([^.!?])$/, '$1.'); const skipped = /^(i don'?t know|i do not know|dunno|skip|no more|pass)\b/i.test(said0.trim()); const line = skipped ? 'skip' : said0;
    if (/^(yes|no|yeah|nope|maybe)\b[.!]?$/i.test(line)) { const q = B.asking.next(B.engine, B.brain, asking.W, asking.A); asking.A.asked.pop(); chatPair('You', line, `Can you say it in a short line? ${q.ask}`.trim(), false); return { learned: false, asking: q }; }
    const r = B.asking.answer(B.engine, B.brain, asking.W, asking.A, line); const out = [];
    const skip = skipped;
    if (r.learned && !skip) { const t = bigger.teachSubject(line, 'you'); out.push(t.kept ? `Thanks! Now I know "${r.word}".` : `I read it, but did not keep it: ${t.why}`); }
    else if (r.waitingOn?.length) out.push(`First, what is "${r.waitingOn[0]}"?`);
    else if (skip) { if (r.said) out.push(r.said); } else out.push(r.said ?? 'Sorry, I did not get that.');
    let opts = null; if (r.next) { focus = r.next.word; const pa = plainAsk(r.next); opts = pa.options; out.push(pa.text); }
    else if (r.first) { asking = null; out.push(`I still don't get "${showNames(r.first.line)}": ${r.first.still}`); }
    else { const first = asking.line; asking = null; const t = bigger.tell(first, { title: 'you' }); out.push(t.kept ? `Now I get it: "${showNames(t.line)}"` : `I know these words now, but I still did not keep "${showNames(first)}": ${t.why}`); }
    chatPair(who, showNames(said0), out.filter(Boolean).join(' '), !!r.learned, opts); return { learned: !!r.learned, said: out.filter(Boolean).join(' '), asking: r.next ?? null }; }
  API_ASK.meet = meetLine; API_ASK.reply = replyToAsk; API_ASK.open = () => asking ? { line: showNames(asking.line), open: asking.A.stack.map((x) => x.word).reverse() } : null;

  /* one box for everything: a question asks; "yes" or "more" takes the next line; anything else is a line you tell me */
  const isQuestion = (q) => /\?\s*$/.test(q) || /^(what|who|whom|where|when|why|how|which|is|are|am|was|were|can|could|does|do|did|has|have|will|would|should)\b/i.test(q);
  function say(q) { if (asking?.A.stack.length && !isQuestion(q)) return tellLine(q); if (/^(yes|more|tell me more|i want to know more)\b/i.test(q) && moreQueue.length) return ask(q); if (isQuestion(q)) { asking = null; return ask(q); } return tellLine(q); }
  /* a line you tell me: "it" is the word I just asked about; an answer to my open question goes to it; a new line on its own clears the old question */
  function tellLine(l0) { pageKinds = []; const { line: l, took, as } = resolveIt(l0.trim()); const tookSay = took ? `I take "${took}" to mean ${as}.` : null; const shown = took ? l : null;
    if (asking?.A.stack.length) { const openWords = asking.A.stack.map((x) => String(x.word).toLowerCase()); const ws = (l.toLowerCase().match(/[a-z']+/g) ?? []);
      if (/^(yes|no|yeah|nope|maybe)\b[.!]?$/i.test(l) || /^(i don'?t know|i do not know|dunno|skip|no more|pass)\b/i.test(l) || openWords.some((w) => ws.includes(w) || ws.includes(w.replace(/e?s$/, '')))) return replyToAsk(l);
      asking = null; }
    offer = null; const r0 = bigger.tell(l, { title: 'you' }); const ds = r0.kept ? [] : doubtsOf(l); const known = new Set(bigger.words());
    /* a second kind for a word that has one: say what I hold, ask nothing about little words like "kind" */
    const k2 = !r0.kept && /^(.+?) is (?:a|an) kind of (\w+)\.?$/i.exec(l); const k2had = k2 && ds.every((d) => known.has(String(d.word ?? d).toLowerCase())) ? bigger.ask(`What is ${k2[1]}?`) : null;
    if (k2had?.status === 'clear') return chatPair('You', l0, [tookSay, `I know ${showNames(k2[1])} is ${showNames(k2had.answer)}. I can't keep a second kind for it yet, so I did not keep "${showNames(l)}"`].filter(Boolean).join(' '), false);
    if (!r0.kept && ds.length) return meetLine(l, l0, tookSay);
    const r = r0; if (r.kept) { const m = /^(?:(a|an|the) )?([A-Za-z][\w-]*)/i.exec(l); if (m) focus = m[1] && !/^the$/i.test(m[1]) ? `${m[1].toLowerCase()} ${m[2]}` : m[2]; } chatPair('You', l0, [tookSay, r.kept ? (r.already ? 'I already know this.' : r.said ?? `Got it: "${showNames(r.line)}"`) : `I did not keep it: ${r.why}`].filter(Boolean).join(' '), r.kept); }
  /* the example: one research played out in the chat, at reading speed, through the same box you type in. Type or tap to take over */
  const SCRIPT = ['What is Wu-Tang Clan?', 'How many members does it have?', 'What is a blorp?', 'TAP', 'It can fly.', 'Can a blorp fly?'];
  let playing = null, userTook = false;
  function stopReplay() { if (playing) { playing.stop = true; const i = $('q'); if (playing.line && i.value && playing.line.startsWith(i.value)) i.value = ''; /* the example's half-typed line goes; what you type stays */ playing = null; $('replay').textContent = '▶ Play the example again'; } }
  async function replay(fromButton = false) { stopReplay(); const me = { stop: false }; playing = me; $('replay').textContent = '■ Stop the example'; if (fromButton) { $('replay').onclick = () => (playing ? stopReplay() : replay(true)); }
    $('chat').replaceChildren(el('div', 'note-ex', 'An example research, played out. Type any time to take over.')); const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const i = $('q');
    for (const line of SCRIPT) { if (me.stop) return; if (line === 'TAP') { const os = [...$('chat').querySelectorAll('.opt')]; const o = os.find((x) => /animal/.test(x.textContent)) ?? os[0]; if (o) { o.classList.add('tapme'); await wait(1600); if (me.stop) return; o.click(); await wait(2200); } continue; } me.line = line; for (let k = 1; k <= line.length; k++) { if (me.stop) return; i.value = line.slice(0, k); await wait(35); }
      await wait(400); if (me.stop) return; i.value = ''; me.line = null; await say(line); await busy; await wait(Math.min(4500, 1200 + 28 * ($('chat').lastElementChild?.textContent.length ?? 40))); }
    if (playing === me) { playing = null; $('replay').textContent = '▶ Play the example again'; $('chat').append(el('div', 'note-ex', 'Your turn: ask anything, or tell Bigger a short line.')); scrollChat($('chat').lastElementChild); } }
  function autoReplay() { const sec = $('try'); if (!sec || !('IntersectionObserver' in window)) return; const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (!userTook && !$('chat').querySelector('.q')) replay(); } }, { threshold: 0.25 }); io.observe($('chat')); }
  function chatPair(who, said, reply, ok = true, options = null) { const box = $('chat'); box.querySelector('.empty')?.remove(); const q = el('div', `q ${who === 'Claude' ? 'claude' : ''}`); q.append(el('span', 'who', who), document.createTextNode(said)); const a = el('div', `a${ok ? '' : ' unknown'}`); a.append(el('span', 'who', 'Bigger'), el('div', 'atext', reply)); if (options) { const ob = el('div', 'opts'); showOptions(ob, options); a.append(ob); } box.append(q, a); scrollChat(a); }
  const pendingLog = []; function chromeLog(t, who = 'helper') { pendingLog.push([t, who]); const c = $('chromechip'); if (c) { c.hidden = false; c.textContent = '● Claude in Chrome is using Bigger'; } }
  const API = {}; for (const t of TOOLS) API[t.name] = async (input) => t.run(input ?? {}); API.tools = TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })); API.ask = ask; API.teachAs = (line, by = 'you') => bigger.teachSubject(line, by); API.takeBack = (line) => bigger.takeBack(line); API.runIn = (q, boxId) => { const v = message(q, 'code', boxId, true); v.how.open = true; return runLoop(q, v).then((r) => v.done(r)); }; API.asking = API_ASK; API.checkLine = checkLine; API.wordCard = () => WORDCARD; window.BiggerSearch = API;
  const mc = navigator.modelContext; if (mc) { const defs = TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, execute: async (input) => { try { return { content: [{ type: 'text', text: JSON.stringify(await t.run(input ?? {})) }] }; } catch (e) { return { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true }; } } }));
    try { if (mc.provideContext) mc.provideContext({ tools: defs }); else for (const d of defs) mc.registerTool(d); } catch (e) { console.warn('WebMCP registration failed:', e); } }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
