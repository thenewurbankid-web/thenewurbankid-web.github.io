/* Phone-style autocomplete from what Bigger was taught (no LLM). Shared code: line-kb data/curriculum/knowledge/suggest/suggest.mjs at 9e507d1, wrapped for the browser as window.Suggest. */
(() => {
// AUTOCOMPLETE (owner Dec 4 2026 06:48 "so that users can teach and interact easily"). Phone-style help while typing a line,
// from what Bigger was TAUGHT, never from a model: the next word comes from the taught lines that share the last two (or one)
// words; a half-typed word is completed from the words Bigger knows; words Bigger does not know are named with where they are,
// so a page can underline them. No file or network access: the knowledge page and the BRAG demo run the same code.
const tok = (t) => String(t ?? '').toLowerCase().match(/[a-z']+|\d+/g) ?? [];
const START = '^';

/** lines: taught lines (strings); words: the words Bigger knows (any case; include forms like "pigs") */
function suggester({ lines = [], words = [] } = {}) {
  const known = new Set([...words].map((w) => String(w).toLowerCase()));
  const after1 = new Map(), after2 = new Map(), count = new Map();
  const bump = (m, k, w) => { let e = m.get(k); if (!e) m.set(k, (e = new Map())); e.set(w, (e.get(w) ?? 0) + 1); };
  for (const line of lines) for (const s of String(line).split(/[.!?]+/)) { const ws = tok(s); if (!ws.length) continue;
    const seq = [START, ...ws]; for (let i = 1; i < seq.length; i++) { bump(after1, seq[i - 1], seq[i]); if (i > 1) bump(after2, `${seq[i - 2]} ${seq[i - 1]}`, seq[i]); count.set(seq[i], (count.get(seq[i]) ?? 0) + 1); } }
  const ranked = (m) => [...(m ?? new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const isKnown = (w) => known.has(w) || /^\d+$/.test(w);
  return {
    /** text typed so far -> up to k { word, why } */
    next(text, k = 5) { const t = String(text ?? ''); const sentence = t.split(/[.!?]/).at(-1); const ws = tok(sentence); const partial = /[a-z']$/i.test(sentence) ? ws.pop() : null;
      const prev = [START, ...ws]; const p1 = prev.at(-1), p2 = prev.length > 1 ? `${prev.at(-2)} ${p1}` : null; const out = [], seen = new Set();
      const add = (w, why) => { if (seen.has(w) || (partial && !w.startsWith(partial)) || w === partial) return; seen.add(w); out.push({ word: w, why }); };
      if (p2) for (const [w, n] of ranked(after2.get(p2))) add(w, `taught after "${p2}" (${n}x)`);
      for (const [w, n] of ranked(after1.get(p1))) add(w, p1 === START ? `starts a taught line (${n}x)` : `taught after "${p1}" (${n}x)`);
      if (partial) for (const w of [...known].sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0) || a.localeCompare(b))) add(w, 'a word Bigger knows');
      if (!out.length) for (const [w, n] of ranked(count)) add(w, `a common taught word (${n}x)`);
      return out.slice(0, k); },
    /** text -> words Bigger does not know, with where they are (for underlining) */
    unknown(text) { const t = String(text ?? ''); const out = []; for (const m of t.matchAll(/[A-Za-z']+|\d+/g)) { const w = m[0].toLowerCase(); if (!isKnown(w)) out.push({ word: w, start: m.index, end: m.index + m[0].length }); } return out; },
  };
}
window.Suggest = { suggester };
})();
