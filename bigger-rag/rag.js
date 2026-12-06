// RAG vs RAG + Bigger, all in the browser. Plain RAG = BM25 search + a reader that takes the best sentence.
// RAG + Bigger = the same search and reader, with Bigger in front: (1) Bigger answers exactly when it knows, (2) it widens the
// search with the groups it holds (a pig is an animal), (3) it drops passages that clash with the facts it was told.
// Bigger is used only through its own API (buildWorld, askKB, knows); its engine is not changed.
/**
 * BRAG (Bigger RAG) demo, the page API. Everything runs in the browser.
 * @namespace RagDemo
 */
/**
 * A passage: one paragraph of the user's text.
 * @typedef {Object} Passage
 * @property {number} id 1-based paragraph number
 * @property {string} text the paragraph
 * @property {string[]} sents its sentences
 */
/** @typedef {Object} Index BM25 index over passages: docs, document frequencies, average length. */
/** @typedef {{chunk: Passage, score: number, hit: string[]}} Hit A passage found by search. */
/** @typedef {{was: string, now: string}} Clash A held fact and what a line would change it to. */
/**
 * What Bigger holds after reading.
 * @typedef {Object} Knowledge
 * @property {Object} world Bigger's world (engine state) built from its lessons plus the lines it kept
 * @property {Object[]} pack the lines it kept, in order
 * @property {Object[]} report one row per line read: {line, from, para, kept, clash, saysBack, newWords, replaced, replacedBy, already}
 * @property {string[]} told the facts it holds, said back as sentences
 * @property {Set<string>} school facts it knew from its school lessons before reading
 */
(() => {
  const g = typeof window !== 'undefined' ? window : globalThis;
  const B = () => g.Bigger;

  /* ---------- text pieces ---------- */
  const STOP = new Set('a an the is are was were be do does did of in on at to and or what who where how many much can could has have had it its this that these those there with for from by as i you he she they we not no yes when why which whose whom into about'.split(' '));
  const sentences = (text) => (String(text).replace(/\s+/g, ' ').match(/[^.!?]+[.!?]?/g) ?? []).map((s) => s.trim()).filter((s) => /[a-z0-9]/i.test(s));
  const stem = (w) => w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 3 && /(s|x|z|ch|sh)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
  const terms = (text) => (String(text).toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !STOP.has(w)).map(stem);
  const tokens = (text) => Math.ceil(String(text).length / 4); // about 4 characters per LLM token
  const chunksOf = (docs) => String(docs).split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean).map((text, i) => ({ id: i + 1, text, sents: sentences(text) }));
  const factsOf = (text) => sentences(text).map((s) => (/[.!?]$/.test(s) ? s : s + '.'));

  /* ---------- BM25 search ---------- */
  /**
   * Builds the BM25 index over the passages. Both RAG columns search this index.
   * @memberof RagDemo
   * @param {Passage[]} chunks passages from {@link RagDemo.chunksOf}
   * @returns {Index}
   */
  function index(chunks) {
    const docs = chunks.map((c) => { const t = terms(c.text); const tf = new Map(); for (const w of t) tf.set(w, (tf.get(w) ?? 0) + 1); return { c, tf, len: t.length }; });
    const df = new Map(); for (const d of docs) for (const w of d.tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);
    const avg = docs.reduce((s, d) => s + d.len, 0) / Math.max(1, docs.length);
    return { docs, df, avg, N: docs.length };
  }
  /**
   * BM25 search. Returns the top passages for a weighted query.
   * @memberof RagDemo
   * @param {Index} ix the index
   * @param {Array.<{term: string, weight: number}>} query stemmed terms with weights (Bigger's group words weigh 0.5)
   * @param {number} [k=3] how many passages
   * @returns {Hit[]}
   */
  function search(ix, query, k = 3) { // query: [{term, weight}]
    const k1 = 1.2, b = 0.75;
    return ix.docs.map((d) => { let score = 0; const hit = [];
      for (const { term, weight } of query) { const f = d.tf.get(term); if (!f) continue; const n = ix.df.get(term);
        const idf = Math.log(1 + (ix.N - n + 0.5) / (n + 0.5)); score += weight * idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / ix.avg)); hit.push(term); }
      return { chunk: d.c, score, hit }; }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
  }
  /* the reader, same on both sides: the sentence (from the passages found) that shares the most query weight */
  /**
   * The reader used when no LLM is chosen: the sentence, among the passages found, that shares the most query weight.
   * The same reader serves every column.
   * @memberof RagDemo
   * @param {Hit[]} found passages
   * @param {Array.<{term: string, weight: number}>} query
   * @returns {?{sentence: string, chunk: number, score: number}}
   */
  function read(found, query) {
    let best = null;
    for (const r of found) for (const s of r.chunk.sents) { const t = new Set(terms(s)); let sc = 0; for (const { term, weight } of query) if (t.has(term)) sc += weight; sc += r.score * 0.01;
      if (!best || sc > best.score) best = { sentence: s, chunk: r.chunk.id, score: sc }; }
    return best;
  }

  /* ---------- Bigger ---------- */
  /* Bigger reads the paragraphs line by line, in order, into its facts (every line is read; a line that clashes with a held fact
     is held too and flagged, so the engine notices the clash, step 23). Then it reads what the user said in the chat: the user's word wins, so a chat line that
     clashes replaces the paragraph lines behind the old fact. The facts list is read-only: it only changes through these two. */
  /**
   * Bigger reads the paragraphs line by line, in order, then the chat lines, into its facts.
   * A paragraph line that clashes with a held fact is held too and flagged; the engine notices the clash (step 23).
   * A chat line wins over what it clashes with, and the paragraph lines behind the old fact are set aside.
   * @memberof RagDemo
   * @param {string} paraText the paragraphs (a blank line starts a new passage)
   * @param {string[]} [chat=[]] fact lines the user typed in the chat
   * @returns {Knowledge}
   */
  /* a deep copy of a world: Maps, Sets, arrays and objects copied (keeping their kind); functions and classes shared, as they never change */
  function copyWorld(v, seen = new Map()) { if (v === null || typeof v !== 'object') return v; if (seen.has(v)) return seen.get(v);
    if (v instanceof Map) { const m = new Map(); seen.set(v, m); for (const [k, x] of v) m.set(copyWorld(k, seen), copyWorld(x, seen)); return m; }
    if (v instanceof Set) { const m = new Set(); seen.set(v, m); for (const x of v) m.add(copyWorld(x, seen)); return m; }
    if (Array.isArray(v)) { const m = new Array(v.length); seen.set(v, m); for (let i = 0; i < v.length; i++) m[i] = copyWorld(v[i], seen); return m; }
    if (v instanceof Date || v instanceof RegExp) return v;
    const m = Object.create(Object.getPrototypeOf(v)); seen.set(v, m); for (const k of Reflect.ownKeys(v)) { const d = Object.getOwnPropertyDescriptor(v, k); if ('value' in d) d.value = copyWorld(d.value, seen); Object.defineProperty(m, k, d); } return m; }
  /* the school lines read once per engine (bigger.js), kept frozen: every teach starts from a copy */
  /* TWO BIGGERS (owner Dec 6 03:30): the chat Bigger has the inner knowledge (the base plus the names it already knew, "Tom is a boy.");
     each example's Bigger starts from the base only, so what you teach there ("Tom is a cat.") is the first Tom and never leaks into the chat */
  /* the chat Bigger (engine thread, Dec 6 05:20): base subjects, then the teaching lesson, then the teacher's corrections told in teaching mode
     (each replaces a fact the base assumed), then the names it knew; session lines after that */
  const baseCaches = new Map(); const teachingLessons = (b) => (b.teaching?.lessonLines ?? []).map((line) => ({ line, source: { layer: 2, name: 'teaching' } }));
  const lessonsFor = (b, inner) => (inner ? [...b.baseLessons, ...teachingLessons(b), ...(b.namesLessons ?? [])] : b.baseLessons);
  function innerWorld(b) { const world = b.buildWorld(b.engine, b.brain, [...b.baseLessons, ...teachingLessons(b)], []); const W = world.W; const corrected = [];
    for (const line of b.teaching?.corrections ?? []) { W.source = 'teacher corrections'; const r = b.teaching.tell(W, line); W.source = null; corrected.push({ line, kept: r.kept, replaced: r.replaced }); }
    for (const l of b.namesLessons ?? []) { W.source = l.source.name; b.engine.execute(l.line, b.brain, W); W.source = null; } b.engine.execute('', b.brain, W); world.corrected = corrected; return world; }
  function baseWorld(b, inner = false) { let c = baseCaches.get(inner); if (c?.b !== b) { const world = inner ? innerWorld(b) : b.buildWorld(b.engine, b.brain, lessonsFor(b, inner), []); c = { b, W: world.W, world, told: b.knows(copyWorld(world.W)).told }; baseCaches.set(inner, c); }
    return { W: c.W, told: c.told, ...c.world }; }
  function teach(paraText, chat = [], opts = {}) { const inner = !!opts.inner;
    const b = B(); const pack = []; const report = []; const lines = [...chunksOf(paraText).flatMap((c) => factsOf(c.text).map((line) => ({ line, from: 'paragraphs', para: c.id }))), ...chat.map((line) => ({ line, from: 'chat' }))];
    /* speed (same result): the school lines are read ONCE per engine and copied; each new line is read on a copy of the world
       so far, the way buildWorld reads a pack (one story, in order), instead of rebuilding everything twice per line */
    const base = baseWorld(b, inner); const ok0 = b.allowedWords(base, b.engineSource);
    const readOn = (W, e) => { const X = copyWorld(W); X.source = e.source.name; b.engine.execute(e.line, b.brain, X); X.source = null; return X; };
    const replay = (pk) => pk.reduce(readOn, base.W);
    const entry = (line, from) => ({ line, source: { layer: 3, name: from === 'chat' ? 'chat' : 'paragraphs' } });
    let Wrun = base.W, kRun = base.told, lastRes = null, shadowed = false;
    for (const { line, from, para } of lines) {
      const e = entry(line, from); let gate = null;
      /* a line told in the chat goes through the say-back gate: Bigger says it back, and keeps it only if that matches (or asks) */
      const Wnext = from === 'chat' && b.sayBackGate ? (() => { const X = copyWorld(Wrun); const before = b.believe(X); X.source = e.source.name; const res = b.engine.execute(e.line, b.brain, X); lastRes = res; X.source = null; gate = b.sayBackGate(e.line, before, X, res); return X; })() : readOn(Wrun, e);
      /* two of one name ("Tom is a cat." when the Tom it knew is a boy): attention picks by context; told now wins in THIS session's world only */
      let WnextA = Wnext; if (gate?.verdict === 'ask' && b.attention?.nameInSession) { const misfit = (lastRes?.signals ?? []).find((x) => x.type === 'misfit');
        if (misfit) { const X2 = copyWorld(Wrun); X2.source = e.source.name; const a = b.attention.nameInSession(b.engine, b.brain, X2, e.line, misfit); X2.source = null; if (a.kept) { WnextA = X2; gate = { verdict: 'guess', guess: a.guess, why: a.why }; shadowed = true; } } }
      if (gate?.verdict === 'ask') { report.push({ line, from, para, kept: false, clash: null, saysBack: [], newWords: [], replaced: [], asks: gate.ask ?? [], gate }); continue; }
      const k0 = kRun; const now = b.knows(WnextA).told;
      const added = now.filter((s) => !k0.includes(s)); const clash = clashOf(k0, now);
      const unknown = [...new Set((line.toLowerCase().match(/[a-z]+'[a-z]+|[a-z]+/g) ?? []).filter((w) => !known(ok0, w) && !pack.some((e) => e.line.toLowerCase().match(/[a-z]+'[a-z]+|[a-z]+/g)?.includes(w))))];
      const r = { line, from, para, kept: false, clash, saysBack: added, newWords: unknown, replaced: [], guess: gate?.verdict === 'guess' ? gate.guess : null, gate };
      if (from === 'chat' && added.length && clash) { /* the user's correction wins: take out the lines that said the old fact */
        for (const c of clash) for (const old of report) if (old.kept && old.saysBack.includes(c.was)) { old.kept = false; old.replacedBy = line; const i = pack.findIndex((e) => e.line === old.line); if (i >= 0) pack.splice(i, 1); r.replaced.push(c); }
        r.clash = null; }
      r.already = !added.length && !unknown.length && !r.clash;
      /* engine step 23: a clashing line is read too, so the engine holds both and NOTICES the clash; what to say then is
         the BRAG subject's ("When two lines clash, I ask which is right."). Order no longer decides the answer. */
      r.kept = added.length > 0 || !!r.clash; if (r.clash) r.bothHeld = true;
      if (r.kept) { pack.push(e); if (r.replaced.length) Wrun = replay(pack); else Wrun = WnextA; kRun = b.knows(Wrun).told; } else if (r.replaced.length) { Wrun = replay(pack); kRun = b.knows(Wrun).told; }
      report.push(r);
    }
    const world = b.buildWorld(b.engine, b.brain, lessonsFor(b, inner), pack);
    if (shadowed || inner) world.W = Wrun; /* a replay would lose the session's shadowed name and the teacher's corrections: keep the world as read */
    return { inner, world, pack, report, told: b.knows(world.W).told, school: new Set(base.told), readAfter: (extra) => b.knows(extra.reduce(readOn, Wrun)).told };
  }
  /* a change is a CLASH when reading a line makes Bigger drop a fact it held (the cows move from the barn to the field), say the
     same fact with another number (3 pigs / 5 pigs) or flip can / can not. Not a clash: learning a closer kind ("a girl is a
     thing" becomes "a girl is a person"), or a change the line explains with an action Bigger read ("Ben gets 2 eggs": 4 -> 6). */
  /**
   * Whether reading a line changed a held fact. A clash is: a fact dropped, the same fact with another number, or can / can not flipped.
   * Not a clash: a closer kind ("thing" to "person"), or a change explained by an action Bigger read ("gets 2 eggs").
   * @memberof RagDemo
   * @param {string[]} k0 facts held before (Bigger's told sentences)
   * @param {string[]} now facts held after
   * @returns {?Clash[]} null when nothing clashes
   */
  function clashOf(k0, now) {
    const nowSet = new Set(now), had = new Set(k0); const added = now.filter((s) => !had.has(s));
    if (added.some((s) => / did "/.test(s))) return null;
    const dropped = k0.filter((x) => !nowSet.has(x) && !/ kind of thing\.$/.test(x));
    const flips = added.flatMap((n) => k0.filter((o) => clashes(o, n)).map((o) => ({ was: o, now: n })));
    const out = [...dropped.map((was) => ({ was, now: added.find((n) => shapeOf(n)[0] === shapeOf(was)[0]) ?? '(dropped)' })), ...flips];
    const seen = new Set(); const uniq = out.filter((c) => { const k = c.was + '|' + c.now; if (seen.has(k)) return false; seen.add(k); return true; });
    return uniq.length ? uniq : null;
  }
  /* a n't word ("isn't", "won't") is known when its word and "not" are: the n't ending is taught in logic-words */
  const known = (ok, w) => (/n't$/.test(w) && ok.has('not') && known(ok, ({ wo: 'will', ca: 'can', sha: 'shall' })[w.slice(0, -3)] ?? w.slice(0, -3))) || /'s$/.test(w) && known(ok, w.slice(0, -2)) || ok.has(w) || (w.endsWith('s') && ok.has(w.slice(0, -1))) || (w.endsWith('es') && ok.has(w.slice(0, -2))) || (w.endsWith('ies') && ok.has(w.slice(0, -3) + 'y')) || /^\d+$/.test(w);

  /* a passage CLASHES with what Bigger was told when reading it on top of the facts makes Bigger drop a fact it held
     (the hat moves from the bed to the box), or say the same fact with another number (3 pigs / 5 pigs), or flip can / can not */
  const shapeOf = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter(Boolean);
  function clashes(oldS, newS) {
    const a = shapeOf(oldS), c = shapeOf(newS);
    if (a.length === c.length) { const diff = a.map((w, i) => w !== c[i] ? i : -1).filter((i) => i >= 0); if (diff.length === 1 && /^\d+$/.test(a[diff[0]]) && /^\d+$/.test(c[diff[0]])) return true; }
    const noNot = (x) => x.filter((w) => w !== 'not').join(' ');
    return a.includes('not') !== c.includes('not') && noNot(a) === noNot(c);
  }
  /**
   * Reads one passage on top of the facts and reports whether any of it clashes.
   * @memberof RagDemo
   * @param {Knowledge} kb
   * @param {Passage} chunk
   * @returns {{clash: boolean, why: Clash[]}}
   */
  function check(kb, chunk) { /* a passage, read on top of the facts: does any of it clash? */
    const b = B();
    const extra = chunk.sents.map((line) => ({ line, source: { layer: 3, name: `passage ${chunk.id}` } }));
    const now = kb.readAfter ? kb.readAfter(extra) : b.knows(b.buildWorld(b.engine, b.brain, lessonsFor(b, kb.inner), [...kb.pack, ...extra]).W).told;
    const why = clashOf(kb.told, now); return { clash: !!why, why: why ?? [] };
  }
  /* Bigger's groups widen the search: for each word of the question, the kind it belongs to and the things of that kind */
  /**
   * Bigger's groups widen a question: for each word, the kind it belongs to and the things of that kind.
   * @memberof RagDemo
   * @param {Knowledge} kb
   * @param {string} question
   * @returns {Array.<{term: string, why: string}>} e.g. {term: 'pig', why: 'pig is a animal'}
   */
  function widen(kb, question) {
    const W = kb.world.W; const out = new Map(); const add = (w, why) => { const t = stem(w); if (!STOP.has(t) && !out.has(t)) out.set(t, why); };
    const words = (question.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => !STOP.has(w));
    for (const raw of words) { const w = W.w.get(raw) ? raw : W.w.get(stem(raw)) ? stem(raw) : null; if (!w) continue; const x = W.w.get(w); if (x.base) continue;
      if (x.kind && x.kind !== 'thing') add(x.kind, `${w} is a ${x.kind}`);
      for (const [n, y] of W.w) if (y.kind === w && !y.same && !y.base && !n.includes('#')) add(n, `${n} is a ${w}`); }
    for (const w of words) out.delete(stem(w));
    return [...out].map(([term, why]) => ({ term, why }));
  }

  /* ---------- the two sides ---------- */
  /**
   * Column 1, plain RAG: BM25 search, then the reader.
   * @memberof RagDemo
   * @param {Index} ix
   * @param {string} question
   * @returns {{answer: ?string, from: ?number, found: Hit[], tokens: number}} tokens: what an LLM would read (characters / 4)
   */
  function plainRag(ix, question) {
    const q = terms(question).map((term) => ({ term, weight: 1 }));
    const found = search(ix, q); const best = read(found, q);
    const context = found.map((r) => r.chunk.text).join('\n\n') + '\n\nQuestion: ' + question;
    return { answer: best?.sentence ?? null, from: best?.chunk ?? null, found, tokens: found.length ? tokens(context) : 0 };
  }
  /**
   * Column 2, RAG + Bigger: Bigger answers if its facts hold the answer (CLEAR); otherwise it widens the query, the search runs,
   * clashing passages are dropped, and words Bigger could not place must appear in what is kept, or the answer is "I don't know".
   * @memberof RagDemo
   * @param {Index} ix
   * @param {Knowledge} kb
   * @param {string} question
   * @returns {Object} by: 'bigger' | 'rag', with answer, found, dropped, missing, tokens, ms
   */
  function biggerRag(ix, kb, question) {
    const b = B(); const t0 = performance.now();
    const asked = askBigger(b, kb, question);
    if (asked.status === 'clear') return { by: 'bigger', asked, answer: asked.said, because: asked.because, sources: [...new Map(asked.sources.filter((s) => s.line).map((s) => [s.from + '|' + s.line, { from: s.from, line: s.line }])).values()], tokens: 0, ms: performance.now() - t0 };
    const extra = widen(kb, question);
    const q = [...terms(question).map((term) => ({ term, weight: 1 })), ...extra.map((e) => ({ term: e.term, weight: 0.5 }))];
    const found = search(ix, q, 5); const kept = [], dropped = [];
    for (const r of found) { const c = check(kb, r.chunk); (c.clash ? dropped : kept).push({ ...r, clash: c }); }
    const top = kept.slice(0, 3);
    /* the words Bigger could not place must appear in what was found, or there is nothing to answer from */
    const missing = (asked.failedWords ?? []).filter((w) => !STOP.has(w)).filter((w) => !top.some((r) => terms(r.chunk.text).includes(stem(w))));
    const best = missing.length ? null : read(top, q);
    const context = top.map((r) => r.chunk.text).join('\n\n') + '\n\nQuestion: ' + question;
    return { by: 'rag', asked, extra, found: top, dropped, missing, answer: best?.sentence ?? null, from: best?.chunk ?? null, tokens: top.length && !missing.length ? tokens(context) : 0, ms: performance.now() - t0 };
  }


  /* RAG BY BIGGER: Bigger is the retriever. It does not search the paragraphs; it retrieves from what it holds: the facts it
     read (told) and what follows from them by its chains (a kind of a kind, what a kind can do, having a kind), each with its
     "because". It ranks them by the question's words and Bigger's groups (widen), and that set of sentences is the augmentation.
     If Bigger can answer outright, the answer is composed from those facts and no LLM is called. */
  /* where a fact came from: the paragraph or chat line that said it, Bigger's school lessons, or worked out (follows) */
  /**
   * Where a retrieved fact came from: a paragraph (with its number), the chat, Bigger's school lessons, or worked out (with its because).
   * @memberof RagDemo
   * @param {Knowledge} kb
   * @param {Object} f a fact {s, kind, because}
   * @returns {Object} {kind, para, line, because}
   */
  function sourceOf(kb, f) {
    if (f.kind === 'follows') return { kind: 'worked out', because: f.because };
    const r = kb.report.find((x) => x.kept && x.saysBack.includes(f.s)); if (r) return r.from === 'chat' ? { kind: 'chat', line: r.line } : { kind: 'paragraph', para: r.para, line: r.line };
    return kb.school.has(f.s) ? { kind: 'school' } : { kind: 'read' };
  }
  /**
   * Column 3, BRAG: Bigger is the retriever. It retrieves from what it holds (told facts and what follows from them),
   * ranked by the question's words and its groups, each with its source. It composes the answer when it can (no LLM);
   * otherwise those fact lines are the augmentation the answer step reads.
   * @memberof RagDemo
   * @param {Knowledge} kb
   * @param {string} question
   * @param {number} [k=6] how many facts
   * @returns {Object} by: 'bigger' | 'facts', with answer, because, facts (each with source), keptOut, extra, lines, missing, tokens, ms
   */
  function biggerRetrieve(kb, question, k = 6) {
    const b = B(); const t0 = performance.now();
    const asked = askBigger(b, kb, question);
    const kn = b.knows(kb.world.W); const extra = widen(kb, question);
    const q = [...terms(question).map((term) => ({ term, weight: 1 })), ...extra.map((e) => ({ term: e.term, weight: 0.5 }))];
    const all = [...kn.told.map((s) => ({ s, kind: 'told' })), ...kn.follows.map((f) => ({ s: f.s, kind: 'follows', because: f.because }))];
    const facts = all.map((f) => { const t = new Set(terms(f.s)); let score = 0; const hit = []; for (const { term, weight } of q) if (t.has(term)) { score += weight; hit.push(term); } return { ...f, score, hit }; })
      .map((f) => ({ ...f, source: sourceOf(kb, f), score: kb.school.has(f.s) ? f.score * 0.3 : f.score }))
      .filter((f) => f.score > 0).sort((x, y) => y.score - x.score || (x.kind === 'told' ? -1 : 1)).slice(0, k);
    /* the lines Bigger did NOT learn because they clash, when they touch this question: shown as kept out, with the reason */
    const keptOut = kb.report.filter((r) => r.clash || r.replacedBy).filter((r) => { const t = new Set(terms(r.line)); return q.some(({ term, weight }) => weight === 1 && t.has(term)); });
    const lines = facts.map((f) => f.because ? `${f.s} (because ${f.because})` : f.s);
    if (asked.status === 'clear') return { by: 'bigger', asked, answer: asked.said, because: asked.because, facts, extra, lines, keptOut, tokens: 0, ms: performance.now() - t0 };
    const missing = (asked.failedWords ?? []).filter((w) => !STOP.has(w)).filter((w) => !facts.some((f) => terms(f.s).includes(stem(w))));
    const best = missing.length || !facts.length ? null : read([{ chunk: { id: 'facts', sents: facts.map((f) => f.s) }, score: 0 }], q);
    return { by: 'facts', asked, facts, extra, lines, keptOut, missing, answer: best?.sentence ?? null, tokens: facts.length && !missing.length ? tokens(lines.join('\n') + '\n\nQuestion: ' + question) : 0, ms: performance.now() - t0 };
  }

  /* the fixed words of every learned question shape ("Is X a kind of Y?" teaches kind, of) count as known, so the vocabulary
     check lets the engine read the shape (engine thread, step 52); any other unknown word still gets a question back */
  function shapeWords(W) { const out = new Set(); for (const sh of W.shapes ?? W.knowledge?.shapes ?? []) for (const w of sh.from ?? []) { const x = String(w).toLowerCase().replace(/[^a-z']/g, ''); if (x && !/^[xyz]('s)?$/.test(x)) out.add(x); } return out; }
  function askBigger(b, kb, question) { const ok = b.allowedWords(kb.world, b.engineSource); const shape = shapeWords(kb.world.W);
    const unknown = [...new Set((String(question).toLowerCase().match(/[a-z]+/g) ?? []))].filter((w) => !ok.has(w) && !ok.has(w.replace(/e?s$/, '')) && !ok.has(w.replace(/ies$/, 'y')));
    const onlyShape = unknown.length > 0 && unknown.every((w) => shape.has(w));
    return b.askKB(b.engine, b.brain, kb.world, question, onlyShape ? undefined : b.engineSource); }
  /* how each word was used (the engine thread's understanding/words API): read on its own copy of the world, only when the
     word search first asks, so teaching and answering stay exactly as they were. Cached per knowledge. */
  let usesBase = null;
  function usesOf(kb) { const b = B(); if (!b.words) return null; if (kb.uses) return kb.uses;
    if (usesBase?.b !== b) { const U = b.words.newUses(), W = b.engine.newWorld(); for (const l of b.baseLessons) { W.source = l.source.name; b.words.readLine(b.engine.execute, l.line, b.brain, W, U); W.source = null; } b.engine.execute('', b.brain, W); usesBase = { b, U, W }; }
    const U = copyWorld(usesBase.U), W = copyWorld(usesBase.W); for (const e of kb.pack) { W.source = e.source.name; b.words.readLine(b.engine.execute, e.line, b.brain, W, U); W.source = null; }
    kb.uses = { U, W, C: b.words.conceptsOf(U), readings: (w) => b.words.tracedReadingsOf(U, W, w, kb.uses.C) }; return kb.uses; }
  /* NAMES BY CONTEXT (owner Dec 6 03:28 'prefer cat as per context'): the names Bigger already knew (Tom is a boy, ...) are not in the
     session's world, so a name you tell is the first one with that name. They stay as "what I already knew": asked only when the session
     never told that name, and shown next to a taught name as "another Tom". */
  const alsoKnew = (name) => (B().namesLessons ?? []).map((l) => l.line).filter((l) => new RegExp(`^${name}\\s`).test(l));
  g.RagDemo = { alsoKnew, biggerRetrieve, usesOf, search, read, widen, clashOf, sourceOf, chunksOf, factsOf, index, teach, plainRag, biggerRag, terms, tokens, check };
})();
