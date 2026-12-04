/**
 * The web dictionary: when a word is new to Bigger, look it up and turn the entry into ONE plain line Bigger can read,
 * "<word> means <a word Bigger knows>.". Nothing is copied: only a pointer from the new word to a known one.
 * Sources, tried in order: dictionaryapi.dev (free, no key), then Wiktionary's definition API (origin allowed).
 * The line is only offered; the page marks it unconfirmed until the visitor accepts it.
 * @namespace Dict
 */
(() => {
  const SOURCES = [
    { name: 'dictionaryapi.dev', url: (w) => `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`, read: readFreeDictionary },
    { name: 'Wiktionary', url: (w) => `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(w)}`, read: readWiktionary },
  ];
  /* dictionaryapi.dev: [{ meanings: [{ partOfSpeech, synonyms, definitions: [{ definition, synonyms }] }] }] */
  function readFreeDictionary(json) { const out = { synonyms: [], definitions: [] };
    for (const e of Array.isArray(json) ? json : []) for (const m of e.meanings ?? []) { out.synonyms.push(...(m.synonyms ?? []));
      for (const d of m.definitions ?? []) { out.synonyms.push(...(d.synonyms ?? [])); if (d.definition) out.definitions.push({ pos: m.partOfSpeech, text: d.definition }); } }
    return out; }
  /* Wiktionary REST: { en: [{ partOfSpeech, definitions: [{ definition: "<html>" }] }] } */
  function readWiktionary(json) { const out = { synonyms: [], definitions: [] };
    for (const m of json?.en ?? []) for (const d of m.definitions ?? []) { const text = String(d.definition ?? '').replace(/<[^>]+>/g, '').trim(); if (text) out.definitions.push({ pos: m.partOfSpeech?.toLowerCase(), text }); }
    return out; }
  const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'or', 'and', 'in', 'on', 'by', 'for', 'with', 'as', 'that', 'which', 'something', 'someone', 'one', 'is', 'be']);
  /**
   * Candidate meanings, best first: synonyms, then the head of each definition, as a pair and word by word ("Condensed water falling from a cloud" -> "condensed water", "condensed", "water", "falling"). A definition that uses the word itself is skipped.
   * @memberof Dict
   */
  function candidates(entry, word = '') { const c = []; const self = word.toLowerCase();
    for (const s of entry.synonyms) c.push(s.toLowerCase());
    for (const d of entry.definitions) { const words = d.text.toLowerCase().replace(/\(.*?\)/g, '').match(/[a-z']+/g) ?? [];
      /* a definition that uses the word itself ("To have rain fall") says nothing new about it: skip it */
      if (self && words.some((w) => w === self || w.startsWith(self) && w.length <= self.length + 2)) continue;
      /* the head: the words before the first small word ("Condensed water falling | from a cloud") */
      const head = []; for (const w of words) { if (STOP.has(w)) { if (head.length) break; continue; } head.push(w); }
      if (head.length >= 2) c.push(head.slice(0, 2).join(' ')); c.push(...head); }
    return [...new Set(c)].filter((x) => /^[a-z' ]+$/.test(x) && x.split(' ').length <= 3); }
  /**
   * Look a word up and pick the first meaning made only of words Bigger knows.
   * @memberof Dict
   * @param {string} word the new word
   * @param {(w: string) => boolean} knows true when Bigger knows a word
   * @param {typeof fetch} [get] fetch, for tests
   * @returns {Promise<{word: string, line: string|null, means: string|null, source: string|null, url: string|null, tried: string[], definition: string|null}>}
   */
  async function lookup(word, knows, get = fetch) { const w = word.toLowerCase(); const tried = [];
    for (const s of SOURCES) { const url = s.url(w); tried.push(s.name);
      try { const r = await get(url); if (!r.ok) continue; const entry = s.read(await r.json());
        const means = candidates(entry, w).find((x) => x !== w && x.split(' ').every((p) => knows(p)));
        if (means) return { word: w, means, line: `${w[0].toUpperCase()}${w.slice(1)} means ${means}.`, source: s.name, url, tried, definition: entry.definitions[0]?.text ?? null };
      } catch { /* blocked, offline or no entry: try the next source */ } }
    return { word: w, line: null, means: null, source: null, url: null, tried, definition: null }; }
  window.Dict = { lookup, candidates, SOURCES: SOURCES.map((s) => s.name) };
})();
