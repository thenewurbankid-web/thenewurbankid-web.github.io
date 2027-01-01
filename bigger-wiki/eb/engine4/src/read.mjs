// block: Parser (APE)
// in: a line, and a wiki (its Words, through its lexicon)
// out: an Effect: the reading (tokens, the DRS, what kind of line it is, and on a wiki with no base its statement kind), or a typed BiggerError: refused (the word APE stopped at)
// or unknownWord (the tokens with no Word, and for the first of them only, one question at a time: the Words it could be so that
// APE reads past it, new Words to propose, or questions such as whether it is a form a Word page does not have yet), or
// noPageForm (a Word the line uses lacks the form that names its page, such as a verb's infinitive: asked before composing);
// joinWords: tokens as a line; readAnswer: a line read as an answer to Bigger's question about a word, with the answer nouns (ANSWERS) as well: its DRS or null
// The line is split by the atoms read and separate (Intl.Segmenter). APE reads it through engine2's gate.mjs, unchanged, with a
// lexicon made from the wiki's Words by the table row APE_PAGES. Nothing is saved here: a proposal waits for the person's Yes.
import { A } from "./atoms.mjs"
import { attempt, fail, say } from "./errors.mjs"
import { ERRORS, READING, APE, APE_PAGES, PROPOSE, LINE_KINDS, QUESTIONS, WORD_TYPES, ANSWERS, JS } from "./table.mjs"
import { gate } from "../../engine2/gate.mjs"
import { nameOf } from "./model.mjs"

// the line's tokens: its words, and each mark as a token of its own
export function split(line) {
  return A.separate(null, A.read(null, line))
}
// the tokens that are words, not marks (Intl.Segmenter finds a word in them)
function wordsOf(line) {
  return split(line).filter((t) => [...segmenter.segment(t)].some((s) => s.isWordLike))
}
// the words of a line outside quotes (a quoted word is named, not used), as read and separate split them
export function wordsOutsideQuotes(line) {
  let quoted = false
  return split(line).filter((t) => {
    if (t === READING.quote) quoted = !quoted
    return !quoted && wordsOf(t).length > 0
  })
}
// the segmenter, by the language in the table
const segmenter = new Intl.Segmenter(READING.locale, { granularity: READING.granularity })
// is this token a mark (no word in it)?
function isMark(token) {
  return ![...segmenter.segment(token)].some((s) => s.isWordLike)
}
// tokens as a line (a line given as it is is one token): a mark goes onto the word before it, other words have a space
// between them
export function joinWords(tokens) {
  return tokens.reduce((line, t) => (line === null ? t : isMark(t) ? line + t : [line, t].join(JS.space)), null)
}

// how a form not known yet is spelled for APE: the unseen mark, the Word, the form's place (no line can hold it)
function unseen(id, i) {
  return [APE.unseen, id, i].join("")
}
// gate.mjs pages for these Words: each type's page kind, the form that names the page, and its other forms (table APE_PAGES)
function pagesOf(words) {
  const pages = {}
  for (const w of words) {
    const row = APE_PAGES[w.type]
    if (row.gate === null) continue
    // the form in this place, or how it is spelled while it is not known
    const form = (i) => w.forms[i] ?? unseen(w.id, i)
    pages[form(row.key)] = { kind: row.gate, forms: row.forms.map(form) }
  }
  return pages
}
// the Words APE reads a line of this wiki with: these, and on a base wiki each typed mark (a grammar word such as "from",
// with no page) as a Word of its type for APE only, never saved
function apeWords(W, words) {
  return W.base === null ? words : [...words, ...W.base.typed.map(([spelling, type]) => ({ id: unseen(spelling, type), type, forms: [spelling] }))]
}
// read the line with APE, with these Words; where it stopped is counted in words (all of them when it read the line), and
// the word it stopped at is the one after its stop mark (or, when it stopped at the end, the last word before it)
function ape(line, words) {
  const g = gate(line, pagesOf(words))
  if (g.ok) return { ok: true, drs: g.drs }
  const at = g.why.indexOf(APE.stop), before = wordsOf(g.why.slice(0, at))
  return { ok: false, stop: before.length, word: split(g.why.slice(at + APE.stop.length))[0] ?? before.at(-1), unknown: g.words }
}
// what kind of line this DRS is: the first LINE_KINDS row whose condition stands at its top, else the row with none
function kindOf(drs) {
  const top = drs.args[1].map((c) => c.f)
  const rows = Object.entries(LINE_KINDS)
  const [name, row] = rows.find(([, r]) => r.drs !== null && top.includes(r.drs)) ?? rows.find(([, r]) => r.drs === null)
  return { kind: name, statement: row.statement }
}
// the ways a token with no Word could be read: first as a form a Word does not have yet (a question for the person),
// then as each form of each type in PROPOSE, as a new Word
function candidates(token, W) {
  const out = []
  for (const w of W.words.value) w.forms.forEach((f, i) => {
    if (f !== null || APE_PAGES[w.type].gate === null) return
    out.push({ token, word: w.id, type: w.type, form: WORD_TYPES[w.type].forms[i], asks: say(QUESTIONS.form, { token, word: nameOf(w) }), as: { ...w, forms: w.forms.map((x, j) => (j === i ? token : x)) } })
  })
  for (const type of PROPOSE.kinds) WORD_TYPES[type].forms.forEach((form, i) => {
    out.push({ token, word: null, type, form, asks: null, as: { id: unseen(token, form), type, forms: WORD_TYPES[type].forms.map((x, j) => (j === i ? token : null)) } })
  })
  return out
}
// the token to ask about: the first in the line that no Word has and that APE named as undefined or stopped at
function firstToken(lineWords, W, result) {
  return lineWords.find((t, i) => !W.lexicon.value.has(t) && (result.unknown.includes(t) || i === result.stop))
}
// the other words of the line with no Word that the screen's hints give a type ({ animal: "noun" }), as new Words of that
// type for APE only, named by the form that names a page of it: so a token's options are measured as if the owner's types
// were known ("domestic" then reads the line as an adjective, not as a form of a verb)
function hintedWords(line, W, token, hints) {
  if (hints === null) return []
  return [...new Set(wordsOf(line))].filter((t) => t !== token && !W.lexicon.value.has(t) && Object.hasOwn(hints, t) && Object.hasOwn(WORD_TYPES, hints[t]))
    .map((t) => ({ id: unseen(t, hints[t]), type: hints[t], forms: WORD_TYPES[hints[t]].forms.map((f, i) => (i === APE_PAGES[hints[t]].key ? t : null)) }))
}
// the proposals for one token: each candidate with which APE reads the line, or reads past the token (at most PROPOSE.forms
// forms of Words, and PROPOSE.most new Words), with how far APE then reads (reach: the words it read, or one more than the
// line has when it read it all), the hinted words known as their types
function proposals(line, W, token, index, hints) {
  const out = [], hinted = hintedWords(line, W, token, hints)
  for (const c of candidates(token, W)) {
    const isNew = c.word === null
    if (out.filter((o) => (o.word === null) === isNew).length === (isNew ? PROPOSE.most : PROPOSE.forms)) continue
    const p = tried(line, W, c, index, hinted)
    if (p !== null) out.push(p)
  }
  return out
}
// one candidate tried with APE (with these hinted words too): the proposal with how far APE then reads, or null when it
// stops before the token
function tried(line, W, c, index, hinted = []) {
  const words = [...W.words.value.map((w) => (w.id === c.word ? c.as : w)), ...hinted]
  if (c.word === null) words.push(c.as)
  const r = ape(line, apeWords(W, words)), { as, ...p } = c
  return r.ok || r.stop > index ? { ...p, reads: r.ok, reach: r.ok ? wordsOf(line).length + 1 : r.stop } : null
}
// the proposals for a token as a form of the one Word the person named ('"puts" is a form of "put".'): each form that
// Word does not have yet, with which APE reads the line or reads past the token. No cap: the person said which Word it is
export function formsOf(line, W, token, word) {
  return candidates(token, W).filter((c) => c.word === word).map((c) => tried(line, W, c, wordsOf(line).indexOf(token))).filter((p) => p !== null)
}
// every leaf of a DRS (a lemma, a name, a number ...), at any depth
function leavesIn(term) {
  if (Array.isArray(term)) return term.flatMap(leavesIn)
  return term?.args === undefined ? [term] : leavesIn(term.args)
}
// a read line must not use a Word by a form not taught yet in the place that names its page (APE_PAGES key: a verb known
// only by "holds" has no infinitive, so APE gives it a spelling no line can hold): Bigger asks for that form first
// (noPageForm, with missing: the Word, its type, the form's place and the spelling it is named by), never composing without it
function pageFormsOf(W, drs) {
  const lacking = new Map(W.words.value.filter((w) => APE_PAGES[w.type].gate !== null && w.forms[APE_PAGES[w.type].key] === null).map((w) => [unseen(w.id, APE_PAGES[w.type].key), w]))
  const w = leavesIn(drs).map((x) => lacking.get(x)).find((x) => x !== undefined)
  if (w === undefined) return
  const place = APE_PAGES[w.type].key, missing = { word: w.id, type: w.type, place, token: nameOf(w) }
  fail(ERRORS.noPageForm, { token: missing.token, form: WORD_TYPES[w.type].forms[place], missing })
}
// read a line on this wiki: its tokens, its DRS and its kind, or why it can't be read yet
export function readLine(W, line, hints = null) {
  return attempt(() => {
    const tokens = split(line)
    const first = ape(line, apeWords(W, W.words.value))
    if (first.ok) pageFormsOf(W, first.drs)
    if (first.ok) return { line, tokens, drs: first.drs, ...(W.base === null ? kindOf(first.drs) : { kind: kindOf(first.drs).kind }) }
    const lineWords = wordsOf(line), token = firstToken(lineWords, W, first)
    if (token === undefined) fail(ERRORS.refused, { word: first.word })
    const unknown = lineWords.filter((t) => first.unknown.includes(t) || t === token)
    const offered = proposals(line, W, token, lineWords.indexOf(token), hints)
    fail(ERRORS.unknownWord, { list: unknown.join(READING.listJoiner), token, tokens: unknown, stoppedAt: first.word, proposals: offered })
  })
}
// the answer nouns as Words for APE only (never saved): the form noun, and the noun of each kind a new word may be
const answerWords = [ANSWERS.form, ANSWERS.objects, ...Object.values(ANSWERS.kinds)].map((row) => ({ id: unseen(row.forms[0], ANSWERS.type), type: ANSWERS.type, forms: row.forms }))
  .concat([{ id: unseen(ANSWERS.objects.preposition.forms[0], ANSWERS.objects.preposition.type), ...ANSWERS.objects.preposition }])
// read a line as an answer to Bigger's question about a word: with the wiki's Words and the answer nouns, its DRS, or null
export function readAnswer(W, line) {
  const r = ape(line, apeWords(W, [...W.words.value, ...answerWords]))
  return r.ok ? r.drs : null
}
