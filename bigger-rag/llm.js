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
  const SYSTEM = 'You answer questions using ONLY the passages given. Reply with one short sentence. If the passages do not contain the answer, reply exactly: I don\'t know.';
  const prompt = (passages, question) => `Passages:\n${passages.map((p, i) => `[${i + 1}] ${p}`).join('\n')}\n\nQuestion: ${question}`;
  const clean = (t) => String(t ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();

  let webllm = null, webllmModel = null;
  /**
   * Loads a WebLLM model on the visitor's GPU (WebGPU). Downloaded once, cached by the browser.
   * @memberof LLM
   * @param {string} model e.g. "Qwen2.5-1.5B-Instruct-q4f16_1-MLC"
   * @param {function(number, string)} [onProgress] progress 0..1 and a status line
   * @returns {Promise<Object>} the WebLLM engine
   */
  async function loadWebLLM(model, onProgress) {
    if (webllm && webllmModel === model) return webllm;
    if (!navigator.gpu) throw new Error('This browser has no WebGPU. Use Chrome or Edge on a desktop, or connect an API.');
    const lib = await import(WEBLLM_URL);
    if (webllm) { try { await webllm.unload(); } catch {} }
    webllm = await lib.CreateMLCEngine(model, { initProgressCallback: (r) => onProgress?.(r.progress ?? 0, r.text ?? '') });
    webllmModel = model; return webllm;
  }

  /**
   * One call to the chosen LLM: a system prompt and one user message. Used by the answer step and by the code writer.
   * @memberof LLM
   * @param {Object} cfg {kind: 'webllm' | 'openai' | 'anthropic', model, base, key, onProgress}
   * @param {string} system
   * @param {string} user
   * @param {number} [maxTokens=80]
   * @returns {Promise<{text: string, inTok: ?number, outTok: ?number, ms: number}>} real token usage as the provider reports it
   */
  async function complete(cfg, system, user, maxTokens = 80) {
    const t0 = performance.now();
    if (cfg.kind === 'webllm') {
      const engine = await loadWebLLM(cfg.model, cfg.onProgress);
      const r = await engine.chat.completions.create({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0, max_tokens: maxTokens });
      return { text: clean(r.choices?.[0]?.message?.content), inTok: r.usage?.prompt_tokens ?? null, outTok: r.usage?.completion_tokens ?? null, ms: performance.now() - t0 };
    }
    if (cfg.kind === 'openai') {
      const base = (cfg.base || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const res = await fetch(`${base}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', ...(cfg.key ? { authorization: `Bearer ${cfg.key}` } : {}) },
        body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0, max_tokens: maxTokens }) });
      const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j.error?.message ?? `HTTP ${res.status}`);
      return { text: clean(j.choices?.[0]?.message?.content), inTok: j.usage?.prompt_tokens ?? null, outTok: j.usage?.completion_tokens ?? null, ms: performance.now() - t0 };
    }
    if (cfg.kind === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: cfg.model, system, max_tokens: maxTokens, temperature: 0, messages: [{ role: 'user', content: user }] }) });
      const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j.error?.message ?? `HTTP ${res.status}`);
      return { text: clean((j.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join(' ')), inTok: j.usage?.input_tokens ?? null, outTok: j.usage?.output_tokens ?? null, ms: performance.now() - t0 };
    }
    throw new Error('no LLM chosen');
  }
  /**
   * The answer step: one call to the chosen LLM with the system prompt, the passages (or fact lines) and the question.
   * @memberof LLM
   * @param {Object} cfg see {@link LLM.complete}
   * @param {string[]} passages what the model may use; nothing else
   * @param {string} question
   * @returns {Promise<{text: string, inTok: ?number, outTok: ?number, ms: number}>}
   */
  const answer = (cfg, passages, question) => complete(cfg, SYSTEM, prompt(passages, question), 80);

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
  window.LLM = { answer, complete, writeToEnglish, loadWebLLM, saysUnknown, SYSTEM, CODE_SYSTEM };
})();
