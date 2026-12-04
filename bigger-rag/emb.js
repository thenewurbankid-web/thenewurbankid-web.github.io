/**
 * The standard RAG search, in the browser: embeddings (all-MiniLM-L6-v2 through transformers.js), cosine similarity, top k.
 * Loaded only when the visitor asks for it (about 23 MB, cached by the browser). Until then RAG uses keyword search (BM25).
 * @namespace Embed
 */
(() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
  const MODEL = 'Xenova/all-MiniLM-L6-v2';
  const K = 3; // passages per question, as in the keyword search
  let embedder = null, loading = null; const vectors = new Map(); // passage text -> vector

  /**
   * Downloads and starts the embedding model once.
   * @memberof Embed
   * @param {function(number, string)} [onProgress] fraction 0..1 and a status line
   * @returns {Promise<void>}
   */
  function load(onProgress = () => {}) {
    loading ??= (async () => {
      onProgress(0, 'Loading transformers.js…'); const T = await import(LIB);
      const seen = {}; embedder = await T.pipeline('feature-extraction', MODEL, { dtype: 'q8', progress_callback: (p) => {
        if (p.status === 'progress' && p.total) { seen[p.file] = [p.loaded, p.total]; const v = Object.values(seen); onProgress(v.reduce((a, x) => a + x[0], 0) / v.reduce((a, x) => a + x[1], 0), `Downloading ${MODEL}…`); } } });
      onProgress(1, `Ready: ${MODEL}, cosine similarity, top ${K}.`);
    })().catch((e) => { loading = null; throw e; });
    return loading;
  }
  /** @memberof Embed @returns {boolean} */
  const ready = () => !!embedder;
  async function embed(texts) { const out = await embedder(texts, { pooling: 'mean', normalize: true }); return out.tolist(); }
  /**
   * The k passages closest in meaning to the question. Vectors are normalized, so the dot product is the cosine.
   * @memberof Embed
   * @param {Array.<{id: number, text: string}>} chunks the passages (one paragraph each)
   * @param {string} question
   * @param {number} [k=3]
   * @returns {Promise<Array.<{chunk: Object, score: number}>>}
   */
  async function search(chunks, question, k = K) {
    const todo = chunks.filter((c) => !vectors.has(c.text));
    if (todo.length) (await embed(todo.map((c) => c.text))).forEach((v, i) => vectors.set(todo[i].text, v));
    const [q] = await embed([question]);
    return chunks.map((c) => ({ chunk: c, score: vectors.get(c.text).reduce((s, x, i) => s + x * q[i], 0), hit: [] })).sort((a, b) => b.score - a.score).slice(0, k);
  }
  window.Embed = { load, ready, search, MODEL, K, LIB };
})();
