/**
 * The web dictionary: when a word is new to Bigger, look it up. A synonym made of words Bigger knows becomes ONE line
 * "<word> means <synonym>."; the source's definition is kept as it was written, with its source, and shown only when Bigger does not know.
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
  /**
   * Synonyms only, made of plain words: a synonym can stand in for the word ("purchase" -> "buy").
   * The head of a definition can not ("rain" is not "water", "snow" is not "from"), so definitions are never turned into synonyms.
   * @memberof Dict
   */
  function candidates(entry, word = '') { const self = word.toLowerCase();
    return [...new Set(entry.synonyms.map((x) => x.toLowerCase().trim()))].filter((x) => x !== self && /^[a-z' ]+$/.test(x) && x.split(' ').length <= 3); }
  /**
   * The definition to keep, as the source wrote it: the first one that does not use the word itself ("To have rain fall" says nothing new).
   * @memberof Dict
   */
  function definitionOf(entry, word = '') { const self = word.toLowerCase();
    const clean = (t) => t.replace(/\s+/g, ' ').trim();
    const uses = (t) => (t.toLowerCase().match(/[a-z']+/g) ?? []).some((w) => w === self || (w.startsWith(self) && w.length <= self.length + 2));
    const all = entry.definitions.map((d) => ({ pos: d.pos ?? null, text: clean(d.text) })).filter((d) => d.text);
    return all.find((d) => !uses(d.text)) ?? all[0] ?? null; }
  /**
   * Look a word up. Returns a synonym line ("<word> means <synonym>.") only when a synonym is made of words Bigger knows,
   * and the source's own definition either way. The definition is never read as facts: the page shows it, marked unconfirmed, when Bigger does not know.
   * @memberof Dict
   * @param {string} word the new word
   * @param {(w: string) => boolean} knows true when Bigger knows a word
   * @param {typeof fetch} [get] fetch, for tests
   * @returns {Promise<{word: string, line: string|null, means: string|null, source: string|null, url: string|null, tried: string[], definition: string|null, pos: string|null, definitions?: {pos: string|null, text: string}[]}>} definitions: every one that does not use the word itself, for the page to pick the simplest
   */
  /** Simpler forms to try when a word has no entry of its own: "falls" -> "fall", "falling" -> "fall", "made" has its own. @memberof Dict */
  const formsOf = (w) => [...new Set([w, w.replace(/ies$/, 'y'), w.replace(/es$/, ''), (/ss$/.test(w) ? w : w.replace(/s$/, '')), w.replace(/ing$/, ''), w.replace(/ing$/, 'e'), w.replace(/([a-z])\1ing$/, '$1'), w.replace(/ied$/, 'y'), w.replace(/ed$/, ''), w.replace(/d$/, '')])].filter((x) => x.length >= 2);
  async function lookup(word, knows, get = fetch) { const w0 = word.toLowerCase(); let last = null;
    for (const f of formsOf(w0)) { const r = await lookupOne(f, knows, get); if (r.line || r.definition) return { ...r, word: w0, form: f === w0 ? null : f }; last = last ?? r; }
    return last; }
  async function lookupOne(word, knows, get) { const w = word.toLowerCase(); const tried = [];
    for (const s of SOURCES) { const url = s.url(w); tried.push(s.name);
      try { const r = await get(url); if (!r.ok) continue; const entry = s.read(await r.json());
        const means = candidates(entry, w).find((x) => x.split(' ').every((p) => knows(p))) ?? null; const d = definitionOf(entry, w);
        const self = (t) => (t.toLowerCase().match(/[a-z']+/g) ?? []).some((x) => x === w || (x.startsWith(w) && x.length <= w.length + 2));
        const definitions = entry.definitions.map((x) => ({ pos: x.pos ?? null, text: x.text.replace(/\s+/g, ' ').trim() })).filter((x) => x.text && !self(x.text));
        if (means || d) return { word: w, means, line: means ? `${w[0].toUpperCase()}${w.slice(1)} means ${means}.` : null, source: s.name, url, tried, definition: d?.text ?? null, pos: d?.pos ?? null, definitions };
      } catch { /* blocked, offline or no entry: try the next source */ } }
    return { word: w, line: null, means: null, source: null, url: null, tried, definition: null, pos: null, definitions: [] }; }
  /**
   * Look up a whole phrase or name ("wu tang clan") in Wikipedia: the titles that are this phrase (punctuation and case aside),
   * best fit first: the summary that shares the most words with what was taught about it ("a rap group").
   * Only the first sentence is kept, with its source; nothing else is copied.
   * @memberof Dict
   * @param {string} phrase two or more words
   * @param {string[]} [context] words taught about it, used only to pick among pages
   * @param {typeof fetch} [get] fetch, for tests
   * @returns {Promise<{phrase: string, qid: string|null, title: string, text: string, description: string|null, url: string, source: string, fits: string[]}|null>}
   */
  async function lookupPhrase(phrase, context = [], get = fetch) { const norm = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); const want = norm(phrase);
    try { const r = await get(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(phrase)}&limit=5&namespace=0&format=json&origin=*`); if (!r.ok) return null;
      const titles = ((await r.json())[1] ?? []).filter((t) => norm(t.replace(/\s*\(.*\)$/, '')) === want); const out = [];
      for (const t of titles.slice(0, 3)) { const s2 = await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t.replace(/ /g, '_'))}`); if (!s2.ok) continue; const j = await s2.json();
        if (j.type === 'disambiguation' || !j.extract) continue; const text = (j.extract.match(/^.*?[.!?](?=\s|$)/) ?? [j.extract])[0];
        const words = new Set(norm(`${j.description ?? ''} ${j.extract}`).split(' ')); const fits = [...new Set(context.map((w) => w.toLowerCase()))].filter((w) => words.has(w) || words.has(`${w}s`));
        out.push({ phrase: want, qid: j.wikibase_item ?? null, title: j.title ?? t, text, extract: j.extract, description: j.description ?? null, url: j.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(t)}`, source: 'Wikipedia', fits }); }
      out.sort((a, b) => b.fits.length - a.fits.length); return out[0] ?? null;
    } catch { return null; } }
  /**
   * What Wikidata holds for an item, as plain data: its kinds (instance of), and its parts (has part) with each part's kinds and jobs.
   * Lines are made from this by the page, by code; nothing here is worded.
   * @memberof Dict
   * @param {string} qid a Wikidata item id, like "Q12345"
   * @param {typeof fetch} [get] fetch, for tests
   * @returns {Promise<{qid: string, label: string, kinds: string[], parts: {qid: string, label: string, kinds: string[], jobs: string[]}[], url: string}|null>}
   */
  async function wikidata(qid, get = fetch) { const api = (ids, props) => `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=${props}&languages=en&format=json&origin=*`;
    const ents = async (ids, props) => { const out = {}; for (let i = 0; i < ids.length; i += 50) { const r = await get(api(ids.slice(i, i + 50), props)); if (!r.ok) return null; Object.assign(out, (await r.json()).entities ?? {}); } return out; };
    const ids = (e, p) => (e?.claims?.[p] ?? []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
    const label = (e) => e?.labels?.en?.value ?? null;
    try { const top = (await ents([qid], 'claims|labels'))?.[qid]; if (!top) return null;
      const partIds = ids(top, 'P527'); const parts = partIds.length ? await ents(partIds, 'claims|labels') : {};
      const kindIds = [...new Set([...ids(top, 'P31'), ...ids(top, 'P279'), ...ids(top, 'P106'), ...Object.values(parts).flatMap((e) => [...ids(e, 'P31'), ...ids(e, 'P106')])])];
      const names = kindIds.length ? await ents(kindIds, 'labels') : {}; const nm = (q) => label(names?.[q]) ?? null;
      return { qid, label: label(top), kinds: [...ids(top, 'P31'), ...ids(top, 'P279')].map(nm).filter(Boolean), jobs: ids(top, 'P106').map(nm).filter(Boolean), url: `https://www.wikidata.org/wiki/${qid}`,
        parts: partIds.map((q) => ({ qid: q, label: label(parts[q]) ?? q, kinds: ids(parts[q], 'P31').map(nm).filter(Boolean), jobs: ids(parts[q], 'P106').map(nm).filter(Boolean) })) };
    } catch { return null; } }
  window.Dict = { lookup, wikidata, lookupPhrase, formsOf, candidates, definitionOf, SOURCES: SOURCES.map((s) => s.name) };
})();
