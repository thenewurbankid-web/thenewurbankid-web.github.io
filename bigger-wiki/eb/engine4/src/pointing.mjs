// block: Session
// in: a wiki (its world, where taught lines say what a pointing word calls), the name of who hears the line, and the line
// out: pointing: the line in Bigger's own words, with each swap it made ({ word, calls }), or the manyCalls error when a word
// could call more than one thing (Bigger asks; it never picks); speaking: a line Bigger says, with the pointing word it uses
// for itself put in for its name as an owner, or manyCalls when the taught lines give it more than one
// What a pointing word ("your") calls is not in the code: it comes from the taught lines, such as 'If a person tells Bigger a
// fact then "your" calls Bigger.' On a copy of the world, a person (EVENTS.heard.by) tells the hearer a fact (EVENTS.heard.what),
// the rules settle, and each word of the line that the copy says calls (EVENTS.calls.verb) one thing is swapped for its name;
// before a noun it is the owner, so the name gets EVENTS.calls.owns. A word in quotes (READING.quote) is named, not used, so it
// is never swapped. When Bigger speaks it is the other way round: Bigger tells a person a fact, and the word the copy then says
// calls Bigger ('If Bigger tells a person a fact then "my" calls Bigger.') stands for "Bigger's" before a noun; at the start of
// the line its first letter is written as READING.firstLetter says. Nothing is saved, and the real world is never changed.
import { A, copyWorld } from "./atoms.mjs"
import { fail } from "./errors.mjs"
import { ERRORS, READING, EVENTS, JS, RUN } from "./table.mjs"

// the segmenters: words and the marks and spaces between them, and single characters, by the language in the table
const segmenter = new Intl.Segmenter(READING.locale, { granularity: READING.granularity })
const characters = new Intl.Segmenter(READING.locale)

// a copy of the world in which a person has just told Bigger a fact (or, when Bigger speaks, Bigger has just told a person a
// fact), with the rules settled (null when it can't be said)
function hearing(W, self, speaks = false) {
  const S = copyWorld(W.world), H = EVENTS.heard
  if (!S.things.has(self) || !S.kinds.has(H.by) || !S.kinds.has(H.what)) return null
  A.create(S, H.by, RUN.fresh)
  A.create(S, H.what, RUN.other)
  if (speaks) A.heard(S, self, RUN.other, RUN.fresh)
  else A.heard(S, RUN.fresh, RUN.other, self)
  A.settle(S)
  return S
}
// a word with its first letter written as READING.firstLetter says
function first(word) {
  const [head, ...rest] = [...characters.segment(word)].map((c) => c.segment)
  return [head[READING.firstLetter](READING.locale), ...rest].join("")
}
// the word in quotes that a quoted value is ('"my"' is my)
function unquoted(value) {
  return [...segmenter.segment(value)].find((s) => s.isWordLike).segment
}
// is this segment a word of one of the EVENTS.calls.before types (so the pointing word before it is its owner)?
function owned(W, segment) {
  return segment !== undefined && EVENTS.calls.before.includes(W.lexicon.value.get(segment.segment)?.type)
}
// the line with each pointing word swapped for what it calls when a person tells the hearer a fact
export function pointing(W, self, line) {
  const S = hearing(W, self), swaps = []
  if (S === null) return { line, swaps }
  const parts = [...segmenter.segment(line)], wordsOnly = parts.filter((p) => p.isWordLike)
  let quoted = false
  const out = parts.map((p) => {
    if (p.segment === READING.quote) quoted = !quoted
    if (!p.isWordLike || quoted) return p.segment
    const calls = A.relatedTo(S, [JS.quote, p.segment.toLocaleLowerCase(READING.locale), JS.quote].join(""), EVENTS.calls.verb)
    if (calls.length === 0) return p.segment
    if (calls.length > 1) fail(ERRORS.manyCalls, { word: p.segment, list: calls.join(READING.listJoiner) })
    swaps.push({ word: p.segment, calls: calls[0] })
    return owned(W, wordsOnly[wordsOnly.indexOf(p) + 1]) ? [calls[0], EVENTS.calls.owns].join("") : calls[0]
  })
  return { line: out.join(""), swaps }
}
// a line Bigger says, with its own pointing word for its name as an owner ("Bigger's name" is "my name") when Bigger tells a person
export function speaking(W, self, line) {
  const S = hearing(W, self, true), swaps = []
  if (S === null) return { line, swaps }
  const mine = S.relations.filter((r) => r[1] === EVENTS.calls.verb && r[2] === self).map((r) => unquoted(r[0]))
  if (mine.length === 0) return { line, swaps }
  if (mine.length > 1) fail(ERRORS.manyCalls, { word: self, list: mine.join(READING.listJoiner) })
  const parts = [...segmenter.segment(line)], wordsOnly = parts.filter((p) => p.isWordLike), owner = [self, EVENTS.calls.owns].join("")
  const out = parts.map((p) => {
    if (p.segment !== owner || !owned(W, wordsOnly[wordsOnly.indexOf(p) + 1])) return p.segment
    swaps.push({ word: mine[0], calls: self })
    return p === wordsOnly[0] ? first(mine[0]) : mine[0]
  })
  return { line: out.join(""), swaps }
}
