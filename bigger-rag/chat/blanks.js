/* Complete the sentence: the only thing the model is ever asked to do.
   In:  { blank: 'A kiwi is a ___ because ___.', context: ['lines from the chat'], avoid: [{ line, why }] }
   Out: { line: 'A kiwi is a bird because it has feathers.', fills: ['bird', 'it has feathers'], main, because, kept: true|false,
          confidence: [0.97, 0.42] (per fill, from the model's token logprobs; null when the model gives none), unsure: ['it has feathers'] }
   A fill is SURE when its least likely token has probability >= Blanks.SURE (0.8). Unsure fills are shown as guesses for the user to
   confirm. The number is evidence for Bigger and the user, never a reward or an answer by itself.
   The model never answers the user and never picks a step. It fills blanks; Bigger reads what comes back.
   Blanks.model(system, user) -> text can be swapped (tests use a mock; the page uses the in-browser model). */
(() => {
  const BLANK = '___';
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const fixedParts = (blank) => blank.split(BLANK).map((x) => x.trim()).filter(Boolean);
  /* the fills, read back against the blank: every fixed word must still be there, in order */
  function readFills(blank, text) {
    const parts = blank.split(BLANK).map((x) => x.trim());
    const re = new RegExp(`^\\s*${parts.map((p) => (p ? esc(p).replace(/\s+/g, '\\s+') : '')).join('\\s*(.+?)\\s*')}\\s*$`, 'i');
    const m = re.exec(text.trim().replace(/\s+/g, ' ')); return m ? m.slice(1).map((x) => x.trim().replace(/[.!]$/, '')) : null; }
  const SYSTEM = 'You fill blanks. You get ONE sentence with ___ blanks. Reply with that same sentence, every ___ replaced by a few short, plain words a child knows. Keep every other word exactly as it is. Reply with the one sentence only.';
  function userPrompt(blank, context, avoid, again) {
    const ctx = context.length ? `What we know:\n${context.map((l) => `- ${l}`).join('\n')}\n` : '';
    const no = avoid.length ? `Do not say these again:\n${avoid.map((a) => `- "${a.line}"${a.why ? ` (no, because ${a.why})` : ''}`).join('\n')}\n` : '';
    return `${ctx}${no}${again ? `You changed the fixed words last time. Keep these words exactly: ${fixedParts(blank).map((x) => `"${x}"`).join(', ')}.\n` : ''}Sentence: ${blank}`; }
  const clean = (t) => String(t ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^["'\s]+|["'\s]+$/g, '').split('\n').map((x) => x.trim()).filter(Boolean)[0] ?? '';
  /* free writing, then Bigger's post-check (the default since Dec 7 03:35: a hard lock bent meaning, 25/37 faithful locked vs 34/37 free):
     every word outside the session's and Bigger's words comes back as a question. lock (opt-in): the fills may only use those words, by a grammar */
  async function complete({ blank, context = [], avoid = [], allowed = [], lock = false }) {
    const V = window.VocabGrammar; const words = [...allowed, ...context.flatMap((l) => String(l).match(/[A-Za-z][A-Za-z'-]*/g) ?? []), ...(String(blank).match(/[A-Za-z][A-Za-z'-]*/g) ?? [])];
    const grammar = !lock || !V ? null : V.grammarOf(String(blank).split(BLANK).join('_'), words); const system = !lock || !V ? SYSTEM : `${SYSTEM} ${V.FLAG_RULE}`;
    const ask = async (again) => { const r = asReply(await Blanks.model(system, userPrompt(blank, context, avoid, again), grammar)); const raw = clean(r.text); return { ...(V ? V.outsideOf(raw, words, { plain: true }) : { line: raw, outside: [] }), reply: r }; }; /* the post-check: every word outside the chat's and Bigger's words comes back as a question */
    let o = await ask(false); let fills = readFills(blank, o.line);
    if (!fills) { o = await ask(true); fills = readFills(blank, o.line); } /* one more try, told which words to keep */
    const [main, because] = splitBecause(o.line);
    const confidence = fillConfidence(o.reply.raw, o.reply.tokens, fills ?? []);
    const unsure = (fills ?? []).filter((f, i) => confidence[i] != null && confidence[i] < Blanks.SURE);
    return { line: o.line, fills: fills ?? [], main, because, kept: !!fills, outside: o.outside, constrained: !!grammar, confidence, unsure }; }
  /* the model may answer with plain text (mocks, other models) or { text, raw, tokens: [{ token, logprob }] } (WebLLM) */
  function asReply(x) { return typeof x === 'string' || x == null ? { text: x, raw: null, tokens: null } : { text: x.text, raw: x.raw ?? x.text, tokens: x.tokens ?? null }; }
  /* per fill: the probability of its least likely token, found by laying the tokens over the raw reply */
  function fillConfidence(raw, tokens, fills) {
    if (!raw || !tokens?.length || !fills?.length) return fills?.map(() => null) ?? [];
    let pos = 0; const spans = tokens.map((t) => { const a = pos; pos += String(t.token ?? '').length; return { a, b: pos, p: Math.exp(t.logprob ?? 0) }; });
    const low = raw.toLowerCase(); const th = low.lastIndexOf('</think>'); let cur = th >= 0 ? th + 8 : 0;
    return fills.map((f) => { const i = f ? low.indexOf(String(f).toLowerCase(), cur) : -1; if (i < 0) return null; const j = i + f.length; cur = j;
      const ps = spans.filter((s) => s.b > i && s.a < j).map((s) => s.p); return ps.length ? Math.round(Math.min(...ps) * 100) / 100 : null; }); }
  function splitBecause(line) { const m = /^(.*?)[,\s]+because\s+(.*)$/i.exec(String(line).trim()); return m ? [m[1].trim().replace(/[.,]$/, '') + '.', m[2].trim().replace(/[.!]$/, '')] : [String(line).trim(), null]; }
  /* the in-browser model (WebLLM); Qwen3 is told not to think out loud */
  let modelId = null;
  async function webllmModel(system, user, grammar = null) { const L = window.LLM; const x = await L.complete({ kind: 'webllm', model: modelId, grammar }, system, /qwen3/i.test(modelId ?? '') ? `${user} /no_think` : user, 80); Blanks.tokens += (x.inTok ?? 0) + (x.outTok ?? 0); return { text: x.text, raw: x.raw, tokens: x.tokens }; }
  /* the Cockpit's shape (agent-blanks.mjs): complete(story, sentence with "_") -> the full completed sentence */
  async function completeSentence(story, sentence) { const ctx = Array.isArray(story) ? story : String(story ?? '').split(/\n+|(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
    return (await complete({ blank: String(sentence).replace(/(^|[^_])_(?!_)/g, `$1${BLANK}`), context: ctx })).line; }
  const Blanks = { BLANK, SURE: 0.8, complete, fillConfidence, completeSentence, readFills, splitBecause, model: webllmModel, tokens: 0, use(id) { modelId = id; } };
  window.Blanks = Blanks;
})();
