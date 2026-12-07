// THE ANSWER STEP: who writes the final answer from the passages. Same prompt and same passages rules on both sides.
//   none    : the sentence picker (no LLM)
//   webllm  : a small model running in this browser with WebGPU (WebLLM, Qwen2.5), downloaded once, cached by the browser
//   openai  : any OpenAI-compatible endpoint (OpenAI, Groq, Together, OpenRouter, a local server...) with the visitor's key
//   anthropic: Anthropic's Messages API with the visitor's key
// Keys stay in this browser tab (and in localStorage only if the visitor ticks "remember"). Nothing is sent anywhere else.
/**
 * The answer step shared by all columns: no LLM, WebLLM in the browser, or the visitor's own API.
 * @namespace LLM
 */
(() => {
  const WEBLLM_URL = 'https://esm.run/@mlc-ai/web-llm@0.2.89';
  /* the two modes; RAG and BRAG always get the same mode and the same template, only the facts (and draft answer) differ */
  const MODES = {
    generate: 'Answer the question using ONLY the facts given. The facts are complete: if they do not say something is so, it is not so. Reply with one short sentence. If the facts do not contain the answer, reply exactly: I don\'t know.',
    rephrase: 'Rephrase the given answer into one short, natural sentence, using ONLY the facts given. The facts are complete: if they do not say something is so, it is not so. Do not add, guess or change any fact, name, number, place or yes/no. If the answer is empty or the facts do not support it, reply exactly: I don\'t know.',
  };
  const SYSTEM = MODES.generate;
  const prompt = (facts, question, mode = 'generate', draft = null) => `Facts:\n${facts.map((p) => `- ${p}`).join('\n')}\n\nQuestion: ${question}${mode === 'rephrase' ? `\nAnswer to rephrase: ${draft ?? '(none)'}` : ''}`;
  const clean = (t) => String(t ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();

  let webllm = null, webllmModel = null, loading = null, loadingModel = null;
  /** Whether a WebLLM model is loaded and ready (questions never wait for a download). @memberof LLM @returns {?string} the model id, or null */
  const webllmReady = () => (webllm ? webllmModel : null);
  /**
   * Loads a WebLLM model on the visitor's GPU (WebGPU). Downloaded once, cached by the browser. One load at a time:
   * a second call while loading returns the same promise. If the GPU lacks 16-bit float shaders (shader-f16),
   * the 32-bit build of the same model is loaded instead, since that is the most common cause of a failed load.
   * @memberof LLM
   * @param {string} model e.g. "Qwen2.5-0.5B-Instruct-q4f16_1-MLC"
   * @param {function(number, string)} [onProgress] progress 0..1 and a status line
   * @returns {Promise<string>} the model id actually loaded
   */
  function loadWebLLM(model, onProgress) {
    if (webllm && webllmModel === model) return Promise.resolve(model);
    if (loading) return loading;
    loadingModel = model;
    loading = (async () => {
      if (!navigator.gpu) throw new Error('This browser has no WebGPU. Use Chrome or Edge on a desktop, or connect an API.');
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) throw new Error('WebGPU is on, but no GPU adapter was found. Try Chrome on a desktop, or connect an API.');
      let id = model;
      if (/q4f16/.test(id) && !adapter.features.has('shader-f16')) { id = id.replace('q4f16_1', 'q4f32_1'); onProgress?.(0, `Your GPU has no 16-bit shaders; loading ${id} instead.`); }
      const lib = await import(WEBLLM_URL);
      if (webllm) { try { await webllm.unload(); } catch {} webllm = null; }
      webllm = await lib.CreateMLCEngine(id, { initProgressCallback: (r) => onProgress?.(r.progress ?? 0, r.text ?? '') });
      webllmModel = model; return id;
    })().finally(() => { loading = null; loadingModel = null; });
    return loading;
  }
  /** rejects after ms with a clear message, so a stuck call never holds the chat */
  const within = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`${what} took longer than ${ms / 1000} s`)), ms))]);

  /**
   * One call to the chosen LLM: a system prompt and one user message. Used by the answer step and by the code writer.
   * @memberof LLM
   * @param {Object} cfg {kind: 'webllm' | 'openai' | 'anthropic', model, base, key, onProgress}
   * @param {string} system
   * @param {string} user
   * @param {number} [maxTokens=80]
   * @param {?function(string)} [onText] called with the text so far as it streams in
   * @returns {Promise<{text: string, inTok: ?number, outTok: ?number, ms: number}>} real token usage as the provider reports it
   */
  /* reads a server-sent-events body line by line and hands each JSON event to onEvent */
  async function readSSE(res, onEvent) {
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
    for (;;) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue; const data = line.slice(5).trim(); if (!data || data === '[DONE]') continue;
        try { onEvent(JSON.parse(data)); } catch { /* skip a broken event */ } } }
  }
  async function complete(cfg, system, user, maxTokens = 80, onText = null) {
    const t0 = performance.now(); let text = ''; let inTok = null, outTok = null;
    const add = (t) => { if (!t) return; text += t; onText?.(text); };
    const result = () => ({ text: clean(text), inTok, outTok, ms: performance.now() - t0 });
    if (cfg.kind === 'agent') { if (!window.Agent) throw new Error('agent.js is not loaded'); add(await window.Agent.ask(system, user)); return result(); }
    if (cfg.kind === 'webllm') {
      if (!webllm) throw new Error('the browser model is not loaded yet: press Load first');
      /* logprobs: how sure the model was of each token it wrote (read by Blanks as a per-fill confidence) */
      const toks = []; const run = async () => { const stream = await webllm.chat.completions.create({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], ...(cfg.grammar ? { response_format: { type: 'grammar', grammar: cfg.grammar } } : {}), temperature: 0, max_tokens: maxTokens, stream: true, stream_options: { include_usage: true }, logprobs: true, top_logprobs: 1 });
        for await (const ch of stream) { add(ch.choices?.[0]?.delta?.content); for (const t of ch.choices?.[0]?.logprobs?.content ?? []) toks.push({ token: t.token, logprob: t.logprob }); if (ch.usage) { inTok = ch.usage.prompt_tokens ?? null; outTok = ch.usage.completion_tokens ?? null; } } };
      await within(run(), 60000, 'The browser model'); return { ...result(), raw: text, tokens: toks };
    }
    if (cfg.kind === 'openai') {
      const base = (cfg.base || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const res = await within(fetch(`${base}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', ...(cfg.key ? { authorization: `Bearer ${cfg.key}` } : {}) },
        body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0, max_tokens: maxTokens, stream: true, stream_options: { include_usage: true } }) }), 30000, 'The API');
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error?.message ?? `HTTP ${res.status}`); }
      if (!/event-stream/.test(res.headers.get('content-type') ?? '')) { const j = await res.json(); add(j.choices?.[0]?.message?.content); inTok = j.usage?.prompt_tokens ?? null; outTok = j.usage?.completion_tokens ?? null; return result(); }
      await within(readSSE(res, (e) => { add(e.choices?.[0]?.delta?.content); if (e.usage) { inTok = e.usage.prompt_tokens ?? null; outTok = e.usage.completion_tokens ?? null; } }), 60000, 'The API');
      return result();
    }
    if (cfg.kind === 'anthropic') {
      const res = await within(fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: cfg.model, system, max_tokens: maxTokens, temperature: 0, stream: true, messages: [{ role: 'user', content: user }] }) }), 30000, 'The API');
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error?.message ?? `HTTP ${res.status}`); }
      await within(readSSE(res, (e) => { if (e.type === 'message_start') inTok = e.message?.usage?.input_tokens ?? null; if (e.type === 'content_block_delta') add(e.delta?.text); if (e.type === 'message_delta') outTok = e.usage?.output_tokens ?? outTok; if (e.type === 'error') throw new Error(e.error?.message ?? 'stream error'); }), 60000, 'The API');
      return result();
    }
    throw new Error('no LLM chosen');
  }
  /**
   * The answer step, the same for both sides: one call with the same system prompt and the same template.
   * Only the context differs: retrieved passages for RAG, Bigger's answer and facts for BRAG.
   * @memberof LLM
   * @param {Object} cfg see {@link LLM.complete}
   * @param {string[]} passages what the model may use; nothing else
   * @param {string} question
   * @param {('generate'|'rephrase')} [mode='generate'] generate: answer from the facts; rephrase: reword the side's own answer, using the facts only
   * @param {?string} [draft] the side's own answer (rephrase mode)
   * @param {?function(string)} [onText] streaming callback
   * @returns {Promise<{text: string, inTok: ?number, outTok: ?number, ms: number, sent: {system: string, user: string}}>} sent = the exact prompt
   */
  const answer = async (cfg, passages, question, mode = 'generate', draft = null, onText = null, card = null) => { const system = card ? `${MODES[mode] ?? SYSTEM} ${card}` : MODES[mode] ?? SYSTEM; const user = prompt(passages, question, mode, draft); return { ...(await complete(cfg, system, user, card ? 200 : 80, onText)), sent: { system, user } }; };

  const CODE_SYSTEM = 'You write JavaScript. Reply with ONE arrow function and nothing else: (records) => string. It turns an array of table rows into English paragraphs, one paragraph per row, joined with "\n\n". Use very simple sentences a child reads, each ending with a period, like "Rover is a cat. Rover is in the shop. Rover has 2 toys." Use only the words is, are, a, an, in, on, has, have and the values. Skip empty values. Do not use other functions, imports, or network.';
  /**
   * Asks the chosen LLM to write the To English function for a table. The code is only returned, never run here:
   * the page shows it in the editable box and runs it in the sandbox when the visitor says so.
   * @memberof LLM
   * @param {Object} cfg see {@link LLM.complete}
   * @param {Object[]} records the table rows (only the columns and 3 rows are sent)
   * @returns {Promise<{code: string, inTok: ?number, outTok: ?number, ms: number}>}
   */
  async function writeToEnglish(cfg, records) {
    const cols = [...new Set(records.flatMap((r) => Object.keys(r)))];
    const user = `Columns: ${cols.join(', ')}\nFirst rows:\n${JSON.stringify(records.slice(0, 3), null, 1)}\n\nWrite the function.`;
    const r = await complete(cfg, CODE_SYSTEM, user, 400);
    const m = r.text.match(/```(?:[a-z]*)\n?([\s\S]*?)```/i); let code = (m ? m[1] : r.text).trim();
    const at = code.search(/\(\s*records|\brecords\s*=>|function\s*\(/); if (at > 0) code = code.slice(at);
    return { ...r, code: code.replace(/;\s*$/, '') };
  }
  const saysUnknown = (t) => /^i\s*(do not|don'?t)\s*know/i.test(String(t).trim());
  window.LLM = { answer, prompt, MODES, complete, webllmReady, writeToEnglish, loadWebLLM, saysUnknown, SYSTEM, CODE_SYSTEM };
})();
