/**
 * Claude in Chrome (or any agent that drives this page) as the visitor's LLM.
 * A web page can not call the extension, so the page waits instead: each LLM step becomes a pending task; the agent reads it with
 * the get_pending_llm_task tool and answers with submit_llm_answer. The answer then goes through the same checks as any model
 * (the same closed-world prompt, the card picked by ID and filled by code).
 * Presence: the page only knows an agent is here once it calls one of the page's tools. Nothing else is guessed.
 * @namespace Agent
 */
(() => {
  let n = 0; const pending = []; const listeners = new Set();
  const state = { calls: 0, lastTool: null, lastAt: 0 };
  const emit = () => { for (const f of listeners) try { f(state, pending); } catch { /* a painter failed: keep going */ } };
  /**
   * Ask the agent: resolves with its text when it answers, rejects after the timeout.
   * @memberof Agent
   */
  function ask(system, user, ms = 180000) {
    return new Promise((resolve, reject) => { const task = { id: `t${++n}`, system, user, made: new Date().toISOString() };
      const timer = setTimeout(() => { const i = pending.indexOf(task); if (i >= 0) pending.splice(i, 1); emit(); reject(new Error('Claude in Chrome did not answer in time. Ask it to call get_pending_llm_task.')); }, ms);
      task.done = (text) => { clearTimeout(timer); resolve(text); }; pending.push(task); emit(); }); }
  /** The oldest task waiting for the agent, without its callbacks. @memberof Agent */
  const next = () => { const t = pending[0]; return t ? { id: t.id, system: t.system, user: t.user, waiting: pending.length, how: 'Answer it as the system text says, using only the facts in the user text, then call submit_llm_answer with this id.' } : { id: null, waiting: 0, how: 'Nothing is waiting. Ask a question in the chat (or with the ask tool) while "Claude in Chrome" is the model.' }; };
  /** Answer one task. @memberof Agent */
  function submit(id, text) { const i = pending.findIndex((t) => t.id === id); if (i < 0) return { ok: false, error: `No task ${id} is waiting (it may have timed out).` };
    const [t] = pending.splice(i, 1); t.done(String(text ?? '')); emit(); return { ok: true, waiting: pending.length }; }
  /** Called by every page tool: the only sign an agent is here. @memberof Agent */
  function touch(tool) { state.calls++; state.lastTool = tool; state.lastAt = Date.now(); emit(); }
  window.Agent = { ask, next, submit, touch, state, pending, onChange: (f) => { listeners.add(f); f(state, pending); } };
})();
