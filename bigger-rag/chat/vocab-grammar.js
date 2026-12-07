/* Copied from the Cockpit (construct-private packages/line-cockpit/server/vocab-grammar.mjs, line/cockpit-react b1b830721), unchanged but for
   the export lines: the post-check (default) and the opt-in lock on the small model's words. */
(() => {
// @step check: the small model's words are held to the words the session and Bigger know (owner 2026-12-07 02:48 "the neural
//   network output constrained to session and bigger vocab is the way"). Two ways: the POST-CHECK (default since 03:35: the model
//   writes freely, and every word outside the set comes back as a question for Bigger) and the LOCK (opt-in: a grammar whose "_"
//   fills are runs of allowed words; a word outside the set can only come out marked <like this>). The lock bent meaning in two
//   trials ("two" -> "tweets"; 25/37 faithful locked vs 34/37 free), so it is not the default
// @pattern interpreter: one tiny grammar language (GBNF / XGrammar EBNF, the same syntax both runtimes read) built from data, never
//   hand-written per sentence
// @pattern adapter: the same grammar string drives WebLLM in the browser (response_format grammar) and llama.cpp in a test run

const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
const clean = (w) => String(w).toLowerCase().trim();

/** The allowed words, lowercased and deduplicated: words only (letters, inner ' or -), longest first so a prefix never shadows. */
function wordSet(words) {
  const out = new Set(); for (const w of words ?? []) { const c = clean(w); if (/^[a-z][a-z'-]*$/.test(c)) out.add(c); }
  return [...out].sort((a, b) => b.length - a.length || a.localeCompare(b));
}

/** The grammar for one incomplete sentence ("_" marks each fill). allowed: the words a fill may use; flag: let a word outside the
 *  set come out as <word> (the default), so the model can say it needs one instead of bending a known word. */
function grammarOf(blank, allowed, { flag = true, most = 24 } = {}) {
  const parts = String(blank).split('_'); const words = wordSet(allowed);
  const root = parts.map((p, i) => [p ? `"${esc(p)}"` : null, i < parts.length - 1 ? 'fill' : null]).flat().filter(Boolean).join(' ');
  // a fill: one to `most` words, each separated by a space or ", " (bounded, so the model always reaches the sentence's next part)
  const more = Array.from({ length: most - 1 }, () => '(sep word').join(' ') + ')?'.repeat(most - 1);
  return [
    `root ::= ${root || '""'}`,
    `fill ::= word ${more}`,
    'sep ::= " " | ", "',
    `word ::= known | [0-9]+${flag ? ' | "<" [a-z]+ ">"' : ''}`,
    `known ::= ${words.length ? words.map((w) => `"${esc(w)}"`).join(' | ') : '"the"'}`,
  ].join('\n');
}

/** The words outside the set, and the sentence with any <marks> taken off. Marked words (the lock) always count; plain: also every
 *  unmarked word of the line (the post-check, when no reader is at hand). A word that is in the set after all is not a question. */
function outsideOf(line, allowed = [], { plain = false } = {}) {
  const ok = new Set(wordSet(allowed)); const text = String(line ?? '');
  const marked = [...text.matchAll(/<([a-z]+)>/g)].map((m) => m[1]);
  const free = plain ? (text.replace(/<[a-z]+>/g, ' ').toLowerCase().match(/[a-z][a-z'-]*/g) ?? []) : [];
  const outside = [...new Set([...marked, ...free])].filter((w) => !ok.has(w));
  return { line: String(line ?? '').replace(/<([a-z]+)>/g, '$1'), outside };
}

/** The one sentence the system prompt adds when the output is locked, so the model knows the mark exists. */
const FLAG_RULE = 'Use only words from the story. If you truly need a word the story does not use, write it in angle brackets, like <word>.';

window.VocabGrammar = { wordSet, grammarOf, outsideOf, FLAG_RULE };
})();
