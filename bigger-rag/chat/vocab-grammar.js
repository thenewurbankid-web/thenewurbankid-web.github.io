/* Copied from the Cockpit (construct-private packages/line-cockpit/server/vocab-grammar.mjs, line/cockpit-react 32db4dc95), unchanged but for
   the export lines: the small model may only say the session's and Bigger's words; a word outside comes out as <word>. */
(() => {
// @step check: the small model may only say words the session and Bigger know (owner 2026-12-07 02:48 "the neural network output
//   constrained to session and bigger vocab is the way", "we should be the pluggable symbolic model for a neuro"): an incomplete
//   sentence becomes a grammar whose fixed parts are the sentence's own words and whose "_" fills are runs of allowed words; a word
//   outside the set can only come out marked <like this>, and the mark comes back as a question for Bigger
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

/** The words the model marked as outside the set (<word>), and the sentence with the marks taken off. allowed: a marked word that
 *  is in the set after all (the model may mark one it did not need to) is not a question. */
function outsideOf(line, allowed = []) {
  const ok = new Set(wordSet(allowed));
  const outside = [...new Set([...String(line ?? '').matchAll(/<([a-z]+)>/g)].map((m) => m[1]))].filter((w) => !ok.has(w));
  return { line: String(line ?? '').replace(/<([a-z]+)>/g, '$1'), outside };
}

/** The one sentence the system prompt adds when the output is constrained, so the model knows the mark exists. */
const FLAG_RULE = 'Use only words from the story. If you truly need a word the story does not use, write it in angle brackets, like <word>.';

window.VocabGrammar = { wordSet, grammarOf, outsideOf, FLAG_RULE };
})();
