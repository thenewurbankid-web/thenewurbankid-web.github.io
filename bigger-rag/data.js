/**
 * Static code doing the labour: user JS that runs in the browser, sandboxed in a Web Worker (no page, no DOM, 2 s limit).
 * Two uses: JSON records -> English paragraphs, and a transform on each BRAG result.
 * @namespace Sandbox
 */
(() => {
  const WORKER = `onmessage = (e) => { try { const f = (0, eval)(e.data.code); if (typeof f !== 'function') throw new Error('the code must be a function, like (input) => ...');
    Promise.resolve(f(e.data.input)).then((r) => postMessage({ ok: true, r }), (err) => postMessage({ ok: false, e: String(err?.message ?? err) })); }
    catch (err) { postMessage({ ok: false, e: String(err?.message ?? err) }); } };`;
  const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
  /**
   * Runs a JS function (given as source text) on an input, in a fresh Web Worker.
   * @memberof Sandbox
   * @param {string} code source of a function, e.g. "(records) => ..."
   * @param {*} input any structured-cloneable value
   * @param {number} [ms=2000] time limit
   * @returns {Promise<{ok: boolean, r?: *, e?: string, ms: number}>}
   */
  function run(code, input, ms = 2000) {
    return new Promise((resolve) => { const t0 = performance.now(); const w = new Worker(url);
      const done = (v) => { clearTimeout(timer); w.terminate(); resolve({ ...v, ms: performance.now() - t0 }); };
      const timer = setTimeout(() => done({ ok: false, e: `stopped after ${ms / 1000} s` }), ms);
      w.onmessage = (e) => done(e.data); w.onerror = (e) => { e.preventDefault(); done({ ok: false, e: e.message }); };
      w.postMessage({ code, input }); });
  }
  const TRANSFORM = `// Transform each BRAG result. Runs in your browser, sandboxed.
// Gets { question, answer, by, facts: [{ fact, source, because }] }. Return anything.
({ answer, by, facts }) => ({
  answer,
  answeredBy: by === 'bigger' ? 'Bigger, from facts' : 'answer step',
  sources: [...new Set(facts.map((f) => f.source))],
  facts: facts.map((f) => f.fact),
})`;
  window.Sandbox = { run, TRANSFORM };
})();
