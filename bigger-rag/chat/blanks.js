/* Complete the sentence: the only thing the model is ever asked to do.
   In:  { blank: 'A kiwi is a ___ because ___.', context: ['lines from the chat'], avoid: [{ line, why }] }
   Out: { line: 'A kiwi is a bird because it has feathers.', fills: ['bird', 'it has feathers'], main, because, kept: true|false,
          confidence: [0.97, 0.42] (per fill, from the model's token logprobs; null when the model gives none), unsure: ['it has feathers'] }
   A fill is SURE when its least likely token has probability >= Blanks.SURE (0.8). Sure fills are kept as proposals; unsure ones are
   shown as guesses for the user to confirm. The number is evidence for Bigger and the user, never a reward or an answer by itself.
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
  /* the model may answer with plain text (mocks, other models) or { text, raw, tokens: [{ token, logprob }] } (WebLLM) */
  const asReply = (x) => (typeof x === 'string' || x == null ? { text: x, raw: null, tokens: null } : { text: x.text, raw: x.raw ?? x.text, tokens: x.tokens ?? null });
  /* per fill: the probability of its least likely token, found by laying the tokens over the raw reply */
  function fillConfidence(raw, tokens, fills) {
    if (!raw || !tokens?.length || !fills?.length) return fills?.map(() => null) ?? [];
    let pos = 0; const spans = tokens.map((t) => { const a = pos; pos += String(t.token ?? '').length; return { a, b: pos, p: Math.exp(t.logprob ?? 0) }; });
    const low = raw.toLowerCase(); let cur = Math.max(0, low.lastIndexOf('</think>') >= 0 ? low.lastIndexOf('</think>') + 8 : 0);
    return fills.map((f) => { const i = low.indexOf(String(f).toLowerCase(), cur); if (i < 0 || !f) return null; const j = i + f.length; cur = j;
      const ps = spans.filter((s) => s.b > i && s.a < j).map((s) => s.p); return ps.length ? Math.round(Math.min(...ps) * 100) / 100 : null; }); }
  async function complete({ blank, context = [], avoid = [] }) {
    let r = asReply(await Blanks.model(SYSTEM, userPrompt(blank, context, avoid, false))); let text = clean(r.text); let fills = readFills(blank, text);
    if (!fills) { r = asReply(await Blanks.model(SYSTEM, userPrompt(blank, context, avoid, true))); text = clean(r.text); fills = readFills(blank, text); } /* one more try, told which words to keep */
    const [main, because] = splitBecause(text);
    const confidence = fillConfidence(r.raw, r.tokens, fills ?? []);
    const unsure = (fills ?? []).filter((f, i) => confidence[i] != null && confidence[i] < Blanks.SURE);
    return { line: text, fills: fills ?? [], main, because, kept: !!fills, confidence, unsure }; }
  function splitBecause(line) { const m = /^(.*?)[,\s]+because\s+(.*)$/i.exec(String(line).trim()); return m ? [m[1].trim().replace(/[.,]$/, '') + '.', m[2].trim().replace(/[.!]$/, '')] : [String(line).trim(), null]; }
  /* the in-browser model (WebLLM); Qwen3 is told not to think out loud */
  let modelId = null;
  async function webllmModel(system, user) { const L = window.LLM; const x = await L.complete({ kind: 'webllm', model: modelId }, system, /qwen3/i.test(modelId ?? '') ? `${user} /no_think` : user, 80); Blanks.tokens += (x.inTok ?? 0) + (x.outTok ?? 0); return { text: x.text, raw: x.raw, tokens: x.tokens }; }
  /* the Cockpit's shape (agent-blanks.mjs): complete(story, sentence with "_") -> the full completed sentence */
  async function completeSentence(story, sentence) { const ctx = Array.isArray(story) ? story : String(story ?? '').split(/\n+|(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
    return (await complete({ blank: String(sentence).replace(/(^|[^_])_(?!_)/g, `$1${BLANK}`), context: ctx })).line; }
  const Blanks = { BLANK, SURE: 0.8, complete, completeSentence, readFills, splitBecause, fillConfidence, model: webllmModel, tokens: 0, use(id) { modelId = id; } };
  window.Blanks = Blanks;
})();
