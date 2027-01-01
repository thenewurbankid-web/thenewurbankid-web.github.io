// block: Session
// in: a wiki, an AceWiki client (or null), the name of who hears the lines, the assignment pages it is given (chat mode), and
// the person's presses: a line (propose, on a page the teacher names or the line's own), Yes (keep), No (drop), an answer to a
// question (correct), an option (pick), a kept line taken out (remove), and a question (ask)
// out: Effects. A press that can be made gives the waiting line, question, reply or chat run it made (or the line kept or
// taken out); a press that can't be made fails with a typed BiggerError and changes nothing. Signals items, doubts, replies,
// runs, version and change: each press that changes something fires each once, in one batch. save and load: a session as
// JSON text, and a session again from it that goes on as the saved one would (openEngine opens one with saved). A line
// proposed with the screen's word types (newWords) takes each hint that names exactly one option of a word question (hinted).
// Teach mode. A line is read, composed and tried on a scratch copy, and then waits for the person's Yes: nothing is saved
// before it, not a Word, a form, or a line. The Yes saves the line with its code on its page's article, makes its new
// Words, and runs its code on the real world through the step runner. Each question (doubt) carries what ran (ran: js and
// value) and the options Bigger offers. An answer to Bigger's own question about a word is a line too ('"has" is a form of
// "have".'): it settles the question and the line is read again from its first word. A verb known only by "holds" is asked
// its infinitive first: no line is composed without it. A question (ask) or a request is never kept as a line, so what an
// answer taught it waits for a Yes of its own (a learn item); then Bigger carries on with that line: the question is
// answered, the request planned. The No on an action only says Bigger will not do it. Ids are counters, so the same presses
// give the same wiki. A command done by kept lessons waits as an action: its plan (ordered steps, each a sentence said off its code) and asks.
// Lines on an ability or assignment page (SESSION.offWorld) are kept with their code but never run into the real world.
// A question (ask) is read, composed and run on a copy of the real world; its reply is read off the calls it made (reply.mjs)
// and carries replyJs: { js, value }. A value not known, or a reply that can't be worded, is a question back, with ran.
// Chat mode: a session given assignment pages runs them on each line the person types, in order, on one run on a copy of the
// real world (READ, then REMEMBER and ANSWER). A step's ability comes only from an ability page; with none, the question is
// "Can Bigger read?". REMEMBER's wiki side proposes the facts its checks let through; ANSWER's answers the questions.
// A wiki made on the base layer (openEngine or emptyWiki with base: true) is closed: every word a line uses has a page or is
// a base mark, a word gets in only by ask-and-learn, the base Words can't be changed, and a definition (a line whose form
// defines its page's Word, definitionOf) may not go round in a circle; clear keeps only the base. On such a wiki what a line
// ends in (answer, save or do) is read from its kind's page by following the taught definitions (the reading loop, ending
// and lineEnd), and a line whose chain reaches no action opens a gap question naming the word where it stopped. A wiki
// with no base works as before (LINE_KINDS). The screen's entry points: openEngine (a fresh wiki with a teach session and chat sessions), emptyWiki, and lessonQueue
// (the reworded queue, each line placed by the words it uses, with its page; the lines the opened engine kept left out).
// After a Yes, each noun or name the line uses whose page has no line yet becomes Bigger's own open question ("What is
// "noun"? No line says it yet."), never filled in. A line AceWiki can't hold (a Bigger-only page, part or Word, or a Word
// with a form not taught) is not sent there, and says why in compose.aceWiki.note.
import { Effect } from "effect"
import { signal, batch } from "@preact/signals-core"
import { world, copyWorld, worldData, worldOf } from "./atoms.mjs"
import { say, fail, attempt } from "./errors.mjs"
import { readFileSync } from "node:fs"
import { preview, keepLine, removeLine, actOn, learnWords, gateLine, baseWiki, clearWiki, wordsWithout, wikiData, wikiOf, lineEnd, emptyWiki as freshWiki } from "./wiki.mjs"
import { split, readLine, readAnswer, formsOf, wordsOutsideQuotes, joinWords } from "./read.mjs"
import { composeLine, isAction, doingOf, definitionOf, leadsOf, askedBy } from "./compose.mjs"
import { tryLine, runCode, answerOn, runStep, planOf, planText } from "./run.mjs"
import { aceForget, aceRestore, aceCannotHold, aceTellWiki } from "./acewiki.mjs"
import { pointing, speaking } from "./pointing.mjs"
import { replyOf, phrase } from "./reply.mjs"
import { A } from "./atoms.mjs"
import { nameOf } from "./model.mjs"
import { ERRORS, READING, WORD_TYPES, APE_PAGES, DRS, SESSION, DOUBTS, OPTIONS, ANSWERS, PRESSES, LESSONS, ACEWIKI, PHRASES, ACTION, LEARN, BASE, CHANGE, SAVE, ENDS, LINE_KINDS } from "./table.mjs"

// which question each error opens (an unknown word opens a question of its own, by what Bigger can offer)
const OPENS = new Map([
  [ERRORS.refused, DOUBTS.refused], [ERRORS.aceRefused, DOUBTS.refused], [ERRORS.manyCalls, DOUBTS.refused], [ERRORS.notAStatement, DOUBTS.refused], [ERRORS.noPage, DOUBTS.refused], [ERRORS.notAQuestion, DOUBTS.refused],
  [ERRORS.notComposed, DOUBTS.notComposed], [ERRORS.clash, DOUBTS.clash], [ERRORS.aceClash, DOUBTS.clash], [ERRORS.notJavaScript, DOUBTS.notJavaScript],
  [ERRORS.wrongKind, DOUBTS.wrongKind], [ERRORS.whereTo, DOUBTS.whereTo], [ERRORS.cannotSay, DOUBTS.cannotSay], [ERRORS.cannotSayDoing, DOUBTS.cannotSay],
  [ERRORS.noOne, DOUBTS.refused], [ERRORS.noDoing, DOUBTS.noLesson],
  [ERRORS.circle, DOUBTS.circle], [ERRORS.notInWiki, DOUBTS.notInWiki], [ERRORS.baseWord, DOUBTS.refused], [ERRORS.notACommand, DOUBTS.refused],
])
// the atoms of a should-line's step and of a can-line's step, by name
const AT_STEP = Object.keys(A).find((k) => A[k] === A.step), AT_ABLE = Object.keys(A).find((k) => A[k] === A.able)
// nothing ran
const NOTHING_RAN = Object.freeze({ js: null, value: null })
// no new Words and no new forms
const NOTHING_NEW = Object.freeze({ newWords: [], newForms: [] })
// the words an answer about a word may use with no page of their own, in a wiki with a base (ANSWERS)
const ANSWER_WORDS = [ANSWERS.form, ANSWERS.objects, ...Object.values(ANSWERS.kinds)].flatMap((r) => r.forms).concat(ANSWERS.objects.preposition.forms, ANSWERS.objects.counts)

// a new session on a wiki: no waiting lines, questions, replies or runs, and its signals; chat mode when given assignment pages
export function newSession(W, { ace = null, self, assignments = [] }) {
  return { W, ace, self, assignments, next: { id: 1 }, items: signal([]), doubts: signal([]), replies: signal([]), runs: signal([]), version: signal(0), change: signal(null) }
}
// a draft of the session's lists and its next id: a press makes new lists in the draft (it never changes the session's own),
// and only a press that is made commits them; a list a press did not change is the same list, so its signal does not fire
// (hints: the screen's word types for the line, while a press carries them; none by default)
function draft(S) {
  return { n: S.next.id, items: S.items.value, doubts: S.doubts.value, replies: S.replies.value, runs: S.runs.value, hints: null }
}
// the next id, from the draft
function nextId(D) {
  D.n = D.n + 1
  return D.n - 1
}
// commit a press: the lists, one more version, and the change event, all at once
function commit(S, D, press, value) {
  S.next.id = D.n
  batch(() => {
    S.items.value = D.items
    S.doubts.value = D.doubts
    S.replies.value = D.replies
    S.runs.value = D.runs
    S.version.value = S.version.value + 1
    S.change.value = { type: press.says, id: value.id, version: S.version.value }
  })
  return value
}
// make a press: its work on a draft, then the commit, as an Effect (a BiggerError on the way fails it, with nothing changed)
function press(S, row, work) {
  return attempt(() => {
    const D = draft(S)
    return commit(S, D, row, work(D))
  })
}
// an Effect's value, or its error thrown
function must(effect) {
  const r = Effect.runSync(Effect.result(effect))
  if (r.failure !== undefined) throw r.failure
  return r.success
}
// two sets of new Words and forms as one
function both(a, b) {
  const ca = choicesOf(a), cb = choicesOf(b)
  const many = Object.fromEntries([...new Set([...Object.keys(ca.many ?? {}), ...Object.keys(cb.many ?? {})])].map((k) => [k, [...(ca.many?.[k] ?? []), ...(cb.many?.[k] ?? [])]]))
  return { newWords: [...a.newWords, ...b.newWords], newForms: [...a.newForms, ...b.newForms], choices: { ways: { ...ca.ways, ...cb.ways }, ones: { ...ca.ones, ...cb.ones }, many }, replaces: a.replaces ?? b.replaces ?? null }
}
// what the person chose for a line so far (a way for a preposition, the thing "the K" is), none when nothing was asked
function choicesOf(pending) {
  return pending.choices ?? {}
}
// a list of options as a question says it: "in, on or under"
function either(texts) {
  return texts.length === 1 ? texts[0] : [texts.slice(0, -1).join(READING.listJoiner), texts.at(-1)].join(PHRASES.or)
}
// the options of a question that the run asked (ERRORS rows with asks): which thing "the K" is, or which way a preposition
// means; each option is what the person would choose
function askOptions(S, e) {
  if (e.row === ERRORS.manyOnes) return e.args.things.map((name) => ({ text: phrase(S.W.world, name), choose: { ones: { [e.args.kind]: name } } }))
  return e.args.options.map((way) => ({ text: way, choose: { ways: { [e.args.way]: way } } }))
}

// every name in a DRS, at any depth
function namesIn(term) {
  if (Array.isArray(term)) return term.flatMap(namesIn)
  if (term?.f === DRS.named) return [term.args[0]]
  return term?.args === undefined ? [] : namesIn(term.args)
}
// the names a line reads that no Word has yet, as new name Words (saved only with the Yes)
function newNames(V, drs) {
  const fresh = [...new Set(namesIn(drs))].filter((n) => !V.lexicon.value.has(n))
  return { newWords: fresh.map((n) => ({ type: SESSION.names, forms: [n] })), newForms: [] }
}
// the page of a line: by the types in SESSION.pageTypes, the Word of its first word (or name) of the first type that has
// one, or the noPage error
function pageOf(V, line, drs) {
  const found = [...split(line), ...namesIn(drs)].map((t) => V.lexicon.value.get(t)).filter((e) => e !== undefined)
  for (const type of SESSION.pageTypes) for (const e of found) if (e.type === type) return e.word
  fail(ERRORS.noPage, { line })
}

// the page the teacher named: by its Word's id (or the noSuchWord error), or by its spelling (or unknownPage: Bigger asks)
function pageIn(V, page) {
  if (Number.isInteger(page)) {
    if (!V.words.value.some((w) => w.id === page)) fail(ERRORS.noSuchWord, { id: page })
    return page
  }
  const found = V.lexicon.value.get(page)
  if (found === undefined) fail(ERRORS.unknownPage, { page })
  return found.word
}
// the options for a page no Word has yet: a new Word of each type, with the page's spelling as the form that names it
function pageOptions(page) {
  return Object.keys(WORD_TYPES).map((type) => {
    const place = APE_PAGES[type].key, form = WORD_TYPES[type].forms[place]
    return { text: say(OPTIONS.newWord, { token: page, type, form }), type, reach: 0, take: { newWords: [{ type, forms: WORD_TYPES[type].forms.map((f, i) => (i === place ? page : null)) }], newForms: [] } }
  })
}
// read, compose and try a line (in Bigger's own words) on the wiki as it would be with these new Words and forms, for the
// page the teacher named (null: the line's own page); the screen's hints (each new word's type) are how far a word's
// options are measured with
function attemptLine(S, said, pending, onPage, hints = null) {
  const P = preview(S.W, pending), heard = pointing(P, S.self, said)
  const reading = must(readLine(P, heard.line, hints)), acting = isAction(P, reading)
  const all = both(pending, newNames(P, reading.drs)), R = all.replaces === null ? S.W : inPlaceOf(S.W, all.replaces.id)
  const V = preview(R, all), defines = S.W.base === null ? null : definitionOf(V, reading), end = ending(S, V, reading)
  const doing = end.statement === null && !acting ? doingOf(P, reading) : null
  if (doing !== null) fail(ERRORS.noDoing, doing)
  if (end.statement === null && !acting) fail(ERRORS.notAStatement, { kind: reading.kind })
  const page = onPage === null ? (defines ?? pageOf(V, heard.line, reading.drs)) : pageIn(V, onPage), definition = defines === page ? defines : null
  must(gateLine(S.W, { text: heard.line, page, definition, ...all }))
  const composed = must(composeLine(V, reading, all.choices))
  const cannot = acting ? { note: ACEWIKI.action, missing: null } : S.ace === null ? { note: ACEWIKI.notChecked, missing: null } : aceCannotHold(V, heard.line, reading.drs, page)
  const tried = must(tryLine(V, composed, cannot === null ? { ace: S.ace } : { note: cannot.note }))
  const plan = acting ? must(planOf(V, composed)) : []
  return { heard, reading, end, all, page, definition, composed, tried, plan, missing: cannot?.missing ?? null }
}
// what a read line ends in (the reading loop): on a wiki with no base, its statement kind by LINE_KINDS; on a base wiki,
// the action its kind's page leads to through the taught definitions (lineEnd; the line itself counts when it defines a
// Word, by its leads: the Words of its then-part, kept with it), that action's statement kind (ENDS), and the chain of
// Words to it. A chain that reaches no action is a gap; a line that is no command but whose chain ends in doing is
// notACommand (Bigger never does a fact or a question)
function ending(S, V, reading) {
  if (S.W.base === null) return { statement: reading.statement }
  const defines = definitionOf(V, reading), own = defines === null ? null : { word: defines, leads: leadsOf(V, reading) }
  const by = askedBy(reading), loop = must(lineEnd(V, Object.hasOwn(V.base.lines, by) ? by : reading.kind, own))
  if (ENDS[loop.action] === ENDS.do && LINE_KINDS[reading.kind].drs !== DRS.command) fail(ERRORS.notACommand, { kind: reading.kind, list: loop.chain.join(READING.listJoiner) })
  return { statement: ENDS[loop.action].statement, loop, leads: own?.leads }
}
// what the reading loop found for an item or a reply: its action and its chain (none on a wiki with no base)
function chained({ loop }) {
  return loop === undefined ? {} : { ends: loop }
}
// a question: its kind and text, what it is about, the line and the person's own words, what ran, and its options
function doubt(D, row, text, more) {
  const d = { id: nextId(D), kind: row.kind, answers: row.answers === true, text, status: SESSION.open, about: null, token: null, options: [], missing: [], ran: NOTHING_RAN, pending: NOTHING_NEW, onPage: null, carry: null, ...more, ...(D.hints === null ? {} : { hints: D.hints }) }
  D.doubts = [...D.doubts, d]
  return d
}
// the options for a word with no Word: each proposal from the parser, as a form of a Word or as a new Word
function wordOptions(V, proposals) {
  return proposals.map((p) => {
    const place = WORD_TYPES[p.type].forms.indexOf(p.form)
    if (p.word === null) return { text: say(OPTIONS.newWord, p), type: p.type, reach: p.reach, naming: place === APE_PAGES[p.type].key, take: { newWords: [{ type: p.type, forms: WORD_TYPES[p.type].forms.map((f, i) => (i === place ? p.token : null)) }], newForms: [] } }
    const w = V.words.value.find((x) => x.id === p.word)
    return { text: say(OPTIONS.form, { ...p, word: nameOf(w) }), forms: w.forms, reach: p.reach, take: { newWords: [], newForms: [{ word: p.word, place, spelling: p.token }] } }
  })
}
// the options for a clash: keep what is known, or one of the known lines it clashes with is wrong
function clashOptions(e) {
  return [{ text: say(OPTIONS.knowIsRight, {}), wrong: null }, ...(e.args.clashesWith ?? []).map((line) => ({ text: say(OPTIONS.isWrong, { line }), wrong: line }))]
}
// a question about a word that the screen's hints answer (newWords: each new word's type, sent after the owner's Yes on a
// dictionary chain): when exactly one of its options is of that type (a new Word of that type, or a form of a Word of it),
// that option is taken and the question is kept as answered by the hint (hint: the type, and the Yes the screen names);
// when none or several are, it is asked as ever. An option is matched by its word type only, never by its text
function hinted(S, D, d) {
  if (D.hints === null || !Object.hasOwn(D.hints.words, d.token)) return d
  const type = D.hints.words[d.token], V = preview(S.W, d.pending)
  // the word type of an option: its new Word's, or that of the Word it is a form of
  const typeOf = (o) => o.type ?? V.words.value.find((w) => w.id === o.take.newForms[0].word).type
  const fits = d.options.filter((o) => typeOf(o) === type)
  if (fits.length !== 1) return d
  D.doubts = change(D.doubts, d.id, { hint: { type, yes: D.hints.yes } })
  return takeOption(S, D, d, fits[0])
}
// the question a line that can't wait opens: by its error, with what ran and the options. For a word, Bigger asks whether
// it is a form of a Word only when that reads the line as far as any option does; else it asks what the word is. A Word
// the line uses without the form that names its page (noPageForm) asks for that form first. carry: what the line does once
// its words are known (SESSION.ask: it is a question to answer; null: it is offered)
function doubtFrom(S, D, e, said, pending, onPage, carry = null) {
  const base = { line: said, said, pending, onPage, carry }
  if (e.row === ERRORS.unknownWord) {
    const most = Math.max(...e.args.proposals.map((p) => p.reach))
    // with the screen's hints, an option that reads less far than one that reads the whole line is not offered
    const whole = D.hints !== null && e.args.proposals.some((p) => p.reads), shown = e.args.proposals.filter((p) => p.reads || !whole)
    const options = wordOptions(preview(S.W, pending), shown), asking = shown.filter((p) => p.asks !== null && p.reach === most)
    const row = asking.length > 0 ? DOUBTS.unknownForm : DOUBTS.unknownWord
    return hinted(S, D, doubt(D, row, asking.length > 0 ? asking[0].asks : say(row, e.args), { ...base, token: e.args.token, options }))
  }
  if (e.row === ERRORS.noPageForm) {
    const { missing } = e.args
    return doubt(D, DOUBTS.missingForm, say(ACEWIKI.asksForm[missing.type][missing.place], { word: missing.token }), { ...base, token: missing.token, missing })
  }
  if (e.row === ERRORS.manyOnes || e.row === ERRORS.whichWay) {
    const options = askOptions(S, e), row = e.row === ERRORS.manyOnes ? DOUBTS.whichOne : DOUBTS.whichWay
    return doubt(D, row, say(row, { ...e.args, options: either(options.map((o) => o.text)) }), { ...base, options })
  }
  if (e.row === ERRORS.whichThings) return whichThings(S, D, e, said, pending, onPage)
  if (e.row === ERRORS.noEnd) return doubt(D, DOUBTS.noEnd, e.message, { ...base, token: e.args.word })
  if (e.row === ERRORS.unknownPage) return doubt(D, DOUBTS.unknownPage, say(DOUBTS.unknownPage, { token: e.args.page }), { ...base, token: e.args.page, options: pageOptions(e.args.page) })
  const row = OPENS.get(e.row)
  if (row === undefined) throw e
  return doubt(D, row, e.message, { ...base, ran: e.args.ran ?? NOTHING_RAN, missing: e.args.missing ?? [], options: row === DOUBTS.clash ? clashOptions(e) : [] })
}
// the things an action is done to, when the line says how many ("two cups") and fewer are chosen: of the things of that
// kind in the world not chosen yet, too few is a refusal with the reason (Bigger never makes one up); just as many as still
// needed are taken, as there is no choice; more than that asks which, one at a time, as a choice (Bigger never picks)
function whichThings(S, D, e, said, pending, onPage) {
  const { kind, count, chosen } = e.args, left = A.thingsAt(S.W.world, null, null, kind).filter((t) => !chosen.includes(t)), more = { line: said, said, pending, onPage }
  if (left.length < count - chosen.length) return doubt(D, DOUBTS.tooFew, say(DOUBTS.tooFew, { ...e.args, have: chosen.length + left.length }), more)
  if (left.length === count - chosen.length) return offer(S, D, said, both(pending, { newWords: [], newForms: [], choices: { many: { [kind]: left } } }), onPage)
  const options = left.map((name) => ({ text: phrase(S.W.world, name), choose: { many: { [kind]: [name] } } }))
  return doubt(D, DOUBTS.whichThing, say(DOUBTS.whichThing, { ...e.args, options: either(options.map((o) => o.text)) }), { ...more, options })
}
// offer a line: a waiting line when it reads, composes and passes its cases, else the question it opens
// A changed line is checked by AceWiki without the line it changes: that line is taken out of AceWiki first, and put back
// when the change does not wait for the Yes (a question instead); it stays out while the change waits (see drop and keep).
function offer(S, D, said, pending, onPage = null) {
  const old = S.ace === null ? null : pending.replaces ?? null
  if (old !== null) aceForget(S.ace, old.line)
  const out = offered(S, D, said, pending, onPage)
  if (old !== null && out.status !== SESSION.waiting) aceRestore(S.ace, old.line)
  return out
}
// the line offered: a waiting item, or the question it opens instead
function offered(S, D, said, pending, onPage) {
  let a
  try {
    a = attemptLine(S, said, pending, onPage, D.hints?.words ?? null)
  } catch (e) {
    return doubtFrom(S, D, e, said, pending, onPage)
  }
  const { heard, reading, end, all, page, definition, composed, tried, plan } = a
  const failing = tried.run.cases.filter((c) => !c.ok)
  if (failing.length > 0) return doubt(D, DOUBTS.failed, say(DOUBTS.failed, { list: failing.map((c) => c.what).join(READING.listJoiner) }), { line: heard.line, said, pending, onPage, ran: { js: composed.js, value: failing } })
  const item = {
    id: nextId(D), said, line: heard.line, heard: heard.swaps, page, onPage, definition, replaces: all.replaces, newWords: all.newWords, newForms: all.newForms, choices: all.choices, kind: composed.action === null ? reading.kind : SESSION.action, statement: end.statement, ...chained(end), ...(definition === null ? {} : { leads: end.leads }),
    compose: { steps: composed.steps, js: composed.js, run: tried.run, aceWiki: tried.aceWiki, missing: composed.missing }, plan, status: SESSION.waiting,
    asks: composed.action === null ? null : planText(composed.action.doer, composed.action.verb, plan), action: composed.action,
  }
  D.items = [...D.items, item]
  if (a.missing !== null) askForm(S.W, D, item, a.missing)
  return item
}
// Bigger's own question for the form AceWiki needs before a waiting line can go there (ACEWIKI.asksForm), one at a time:
// asked only when no such question is open, and for a Word already in the wiki only when it was never asked before (kept
// without it, "has" is not asked its participle again). The line waits all the same, not checked there, and its note says why.
function askForm(W, D, item, missing) {
  if (D.doubts.some((d) => d.kind === DOUBTS.missingForm.kind && d.status === SESSION.open)) return
  if (missing.word < W.next.word && D.doubts.some((d) => d.kind === DOUBTS.missingForm.kind && d.missing.word === missing.word && d.missing.place === missing.place)) return
  const text = say(ACEWIKI.asksForm[missing.type][missing.place], { word: missing.token })
  doubt(D, DOUBTS.missingForm, text, { about: item.id, line: item.line, said: item.said, pending: { newWords: item.newWords, newForms: item.newForms, choices: item.choices }, onPage: item.onPage, token: missing.token, missing })
}
// the form questions about a line, settled once the line is kept or dropped (Bigger asks again with the next line)
function settleAsks(D, id, by) {
  for (const d of D.doubts.filter((x) => x.kind === DOUBTS.missingForm.kind && x.status === SESSION.open && x.about === id)) settle(D, d, by)
}
// the pending Words and forms with the form an answer gave: a form of a Word already kept, or a form of a new Word
function withForm(W, pending, missing, spelling) {
  if (missing.word < W.next.word) return both(pending, { newWords: [], newForms: [{ word: missing.word, place: missing.place, spelling }] })
  const i = missing.word - W.next.word
  return { newWords: pending.newWords.map((n, j) => (j === i ? { ...n, forms: n.forms.map((f, k) => (k === missing.place ? spelling : f)) } : n)), newForms: pending.newForms }
}
// the answer to a form question ('"robots" is a form of "robot".', naming the Word by any form it has): the line is offered again with that form, in place of
// the line that waited (this question is settled first, so the next form can be asked); a spelling another Word has is no
// option; any other line is proposed instead, and settles it
function answerForm(S, D, d, line) {
  const V = preview(S.W, d.pending), drs = readAnswer(V, line), cs = drs === null ? [] : drs.args[1]
  if (drs !== null) must(gateLine(S.W, { text: line, ...d.pending }, ANSWER_WORDS))
  const be = cs.find((c) => c.f === DRS.predicate && c.args[1] === DRS.be && c.args[2].f === DRS.string)
  const noun = be === undefined ? undefined : cs.find((c) => c.f === DRS.object && c.args[0].var === be.args[3].var && c.args[1] === ANSWERS.form.forms[0])
  const of = noun === undefined ? [] : cs.filter((c) => c.f === DRS.relation && c.args[0].var === noun.args[0].var).map((c) => c.args[2].args[0])
  const forms = V.words.value.find((w) => w.id === d.missing.word).forms
  if (!of.some((f) => forms.includes(f))) return settle(D, d, take(S, D, line, d.onPage))
  const spelling = be.args[2].args[0], held = V.lexicon.value.get(spelling)
  if (held !== undefined && held.word !== d.missing.word) fail(ERRORS.noOption, { id: d.id, option: line })
  D.items = change(D.items, d.about, { status: SESSION.dropped })
  D.doubts = change(D.doubts, d.id, { status: SESSION.settled })
  return settle(D, d, goOn(S, D, d, withForm(S.W, d.pending, d.missing, spelling)))
}
// carry on with a line once Bigger's question about one of its words is answered: a word it still can't read opens the next
// question; a question that was asked (carry), or a request, is never kept as a line, so what it taught waits for a Yes of
// its own (learning) and then the line goes on; any other line is offered again with the new Words and forms
function goOn(S, D, d, pending) {
  let end
  try {
    const P = preview(S.W, pending)
    end = ending(S, P, must(readLine(P, pointing(P, S.self, d.said).line)))
  } catch (e) {
    return doubtFrom(S, D, e, d.said, pending, d.onPage, d.carry)
  }
  if (d.carry === null && end.statement !== null) return offer(S, D, d.said, pending, d.onPage)
  return learning(S, D, d, pending)
}
// what a question or a request taught, as Bigger says it before the Yes: each new Word by the form that names it and its
// other forms, and each new form of a Word already kept, as their options say them
function taught(S, V, pending) {
  // one form of a Word, as its option says it: the form that names a new Word, or a form of a Word
  const said = (w, place, isNew) => {
    const p = { token: w.forms[place], type: w.type, form: WORD_TYPES[w.type].forms[place], word: nameOf(w) }
    return say(isNew && p.token === p.word ? OPTIONS.newWord : OPTIONS.form, p)
  }
  const fresh = V.words.value.filter((w) => w.id >= S.W.next.word).flatMap((w) => w.forms.flatMap((f, i) => (f === null ? [] : [said(w, i, true)])))
  const forms = pending.newForms.map((f) => said(V.words.value.find((w) => w.id === f.word), f.place, false))
  return [...fresh, ...forms].join(LEARN.joiner)
}
// a waiting item of kind learn: the new Words and forms a question or a request taught, which Bigger learns only with the
// Yes, and then carries on with the line (carry)
function learning(S, D, d, pending) {
  const V = preview(S.W, pending)
  const item = { id: nextId(D), kind: SESSION.learn, said: d.said, line: d.line, onPage: d.onPage, newWords: pending.newWords, newForms: pending.newForms, choices: choicesOf(pending), carry: d.carry, plan: [], replaces: null, status: SESSION.waiting, asks: say(LEARN.asks, { self: S.self, list: taught(S, V, pending) }) }
  D.items = [...D.items, item]
  return item
}

// the waiting line with this id, or the noItem error
function waitingItem(D, id) {
  const item = D.items.find((x) => x.id === id && x.status === SESSION.waiting)
  if (item === undefined) fail(ERRORS.noItem, { id })
  return item
}
// the open question with this id, or the noDoubt error
function openDoubt(D, id) {
  const d = D.doubts.find((x) => x.id === id && x.status === SESSION.open)
  if (d === undefined) fail(ERRORS.noDoubt, { id })
  return d
}
// a waiting line or question in the draft, changed
function change(list, id, more) {
  return list.map((x) => (x.id === id ? { ...x, ...more } : x))
}
// settle a question, by what came of it
function settle(D, d, by) {
  D.doubts = change(D.doubts, d.id, { status: SESSION.settled, by: by.id })
  return by
}

// a line the person types: in chat mode, a run of the given assignments on it; else (teach mode) a line offered for the Yes
function take(S, D, line, onPage) {
  return S.assignments.length > 0 ? hear(S, D, line) : offer(S, D, line, NOTHING_NEW, onPage)
}
// propose: a line, read, composed and tried on a scratch copy, for its own page or the one the teacher names. It waits for
// the Yes, or opens a question. Nothing is saved. In chat mode the given assignments run on it instead. newWords: the
// screen's hints, each new word's type ({ dog: "noun" }), with yes, the owner's Yes that gave them (see hinted); they go on
// with the line's questions, so an answer to one of them carries them to the next word
export function propose(S, line, { page = null, replaces = null, newWords = null, yes = null } = {}) {
  return press(S, PRESSES.propose, (D) => {
    D.hints = newWords === null ? null : { words: newWords, yes }
    if (replaces === null) return take(S, D, line, page)
    const at = pageIn(S.W, replaces.page), old = keptLine(S.W, at, replaces.line)
    return offer(S, D, line, { ...NOTHING_NEW, replaces: { page: at, line: replaces.line, id: old.id } }, page)
  })
}
// keep (the Yes): the line and its code are saved together on its page's article, with its new Words and forms, and its
// code is run on the real world (on a copy, put in place in the same change); a line that no longer runs is not kept
export function keep(S, id) {
  return press(S, PRESSES.keep, (D) => {
    const item = waitingItem(D, id)
    if (item.kind === SESSION.action) return act(S, D, item)
    if (item.kind === SESSION.learn) return learn(S, D, item)
    if (item.kind === SESSION.removal) return removed(S, D, item)
    const V = preview(S.W, item), r = item.replaces === null ? null : rebuild(S.W, item.replaces.id, { instead: { words: V.words.value, code: item.compose } })
    const offWorld = SESSION.offWorld.includes(V.words.value.find((w) => w.id === item.page).type)
    const real = offWorld ? null : r === null ? must(runCode(copyWorld(S.W.world), V.words.value, item.compose)) : r.world
    const kept = must(keepLine(S.W, { ...item, text: item.line, kind: item.statement, code: item.compose }, real, r === null ? null : { id: item.replaces.id, holding: r.holding, world: r.world }))
    if (r !== null && S.ace !== null) aceForget(S.ace, item.replaces.line)
    if (r !== null) brokenOf(D, r)
    D.items = change(D.items, id, { status: SESSION.kept, kept: kept.statement.id })
    settleAsks(D, id, item)
    ownQuestions(S, D, item)
    return { ...item, status: SESSION.kept, kept: kept.statement.id }
  })
}
// the Yes on an action: its plan read again on the world as it is now must be the plan Bigger said (else planChanged, and
// nothing is done); then its steps run in order on a copy of the real world, put in place with their code as deeds in one
// change, each step marked done. Nothing is kept as a line: the action is done, not kept
function act(S, D, item) {
  const now = must(planOf(preview(S.W, item), item.compose))
  if (JSON.stringify(now) !== JSON.stringify(item.plan)) fail(ERRORS.planChanged, {})
  const real = must(runCode(copyWorld(S.W.world), [], { steps: item.plan }))
  actOn(S.W, real, item.plan.map((p) => p.js))
  const done = { status: SESSION.done, plan: item.plan.map((p) => ({ ...p, done: true })) }
  D.items = change(D.items, item.id, done)
  return { ...item, ...done }
}
// the Yes on a line to take out: it is taken out (Removed), and the item is kept
function removed(S, D, item) {
  const out = takeOut(S, D, item.page, item.line)
  D.items = change(D.items, item.id, { status: SESSION.kept, removed: out })
  return { ...item, status: SESSION.kept, removed: out }
}
// the Yes on what a question or a request taught: its new Words and forms are learned, and Bigger carries on with the line
// it came from: a question is answered (its reply, or a question back), a request is offered (its plan waits for the Yes)
function learn(S, D, item) {
  must(learnWords(S.W, item))
  const goes = item.carry === SESSION.ask ? answerLine(S, D, item.said) : offer(S, D, item.said, { ...NOTHING_NEW, choices: item.choices }, item.onPage)
  D.items = change(D.items, item.id, { status: SESSION.kept, then: goes.id })
  return goes
}
// Bigger's own questions after a Yes: a question on the line's page is settled by it, and each Word of a page type
// (SESSION.pageTypes) that the line uses and whose page has no line yet opens "What is X?" on that page. They are never
// filled in: a line the teacher gives for one is proposed on its page.
function ownQuestions(S, D, item) {
  for (const d of D.doubts.filter((x) => x.kind === DOUBTS.noLine.kind && x.status === SESSION.open && x.onPage === item.page)) settle(D, d, item)
  const asked = new Set(D.doubts.filter((x) => x.kind === DOUBTS.noLine.kind && x.status === SESSION.open).map((x) => x.onPage))
  const used = new Set(wordsOutsideQuotes(item.line).map((t) => S.W.lexicon.value.get(t)).filter((e) => e !== undefined).map((e) => e.word))
  for (const w of S.W.words.value.filter((x) => used.has(x.id) && SESSION.pageTypes.includes(x.type) && x.article.statements.length === 0 && !asked.has(x.id))) {
    const token = nameOf(w)
    doubt(D, DOUBTS.noLine, say(DOUBTS.noLine, { token }), { token, onPage: w.id })
  }
}
// drop (the No): nothing is saved, and the question "What is wrong?" opens on the line; on an action, Bigger only says it
// will not do it (ACTION no), and asks nothing
export function drop(S, id) {
  return press(S, PRESSES.drop, (D) => {
    const item = waitingItem(D, id)
    D.items = change(D.items, id, { status: SESSION.dropped })
    if (S.ace !== null && item.replaces !== null) aceRestore(S.ace, item.replaces.line)
    if (item.kind === SESSION.action) return { ...item, status: SESSION.dropped, reply: say(ACTION.no, item.action) }
    const wrong = doubt(D, DOUBTS.whatIsWrong, say(DOUBTS.whatIsWrong, {}), { about: id, line: item.line, said: item.said, onPage: item.onPage })
    settleAsks(D, id, wrong)
    return wrong
  })
}

// of these options, the ones with which APE reads the line furthest (APE decides between them, never Bigger); of those, when
// one makes the word the form that names its page (APE_PAGES key), that one
function furthest(options) {
  const most = Math.max(...options.map((o) => o.reach)), far = options.filter((o) => o.reach === most)
  const naming = far.filter((o) => o.naming)
  return naming.length === 1 ? naming : far
}
// the types an answer's kind names: its own, or, when it says how many objects ("with two objects"), those of that many
function typesOf(cs, be, kinds) {
  const counts = cs.filter((c) => c.f === DRS.modifier && c.args[0].var === be.args[0].var && c.args[1] === ANSWERS.objects.preposition.forms[0])
    .map((m) => cs.find((c) => c.f === DRS.object && c.args[0].var === m.args[2].var && c.args[1] === ANSWERS.objects.forms[0])?.args[5])
  return counts.length === 0 ? kinds.types : kinds.objects?.[counts[0]] ?? []
}
// what an answer line says about the question's word: the options it fits, of them the ones APE reads furthest with (null
// when it is not an answer to this question). A form of a Word the question did not offer (it offers at most PROPOSE.forms)
// is tried as each form that Word does not have yet
function fitting(S, d, line) {
  const V = preview(S.W, d.pending), drs = readAnswer(V, line)
  const cs = drs === null ? [] : drs.args[1]
  const be = cs.find((c) => c.f === DRS.predicate && c.args[1] === DRS.be && c.args[2].f === DRS.string && c.args[2].args[0] === d.token)
  const noun = be === undefined ? undefined : cs.find((c) => c.f === DRS.object && c.args[0].var === be.args[3].var)
  if (noun === undefined) return null
  if (noun.args[1] === ANSWERS.form.forms[0]) {
    const of = cs.filter((c) => c.f === DRS.relation && c.args[0].var === noun.args[0].var).map((c) => c.args[2].args[0])
    const known = d.options.filter((o) => o.forms?.some((f) => of.includes(f))), named = V.words.value.find((w) => w.forms.some((f) => of.includes(f)))
    if (known.length > 0) return furthest(known)
    if (named !== undefined) return furthest(wordOptions(V, formsOf(d.said, V, d.token, named.id)))
    return d.options.filter((o) => o.forms === undefined && !o.naming).map((o) => namedBy(o, of[0]))
  }
  const kinds = Object.values(ANSWERS.kinds).find((k) => k.forms[0] === noun.args[1])
  return kinds === undefined ? null : furthest(d.options.filter((o) => typesOf(cs, be, kinds).includes(o.type)))
}
// a new-Word option with the form an answer names ('"takes" is a form of "take".', when no Word has "take") as the form that
// names its page (APE_PAGES key). Such an answer names no type, so when more than one type fits, Bigger asks which.
function namedBy(option, form) {
  const [w] = option.take.newWords
  return { ...option, naming: true, take: { newWords: [{ ...w, forms: w.forms.map((f, i) => (i === APE_PAGES[w.type].key ? form : f)) }], newForms: [] } }
}
// take an option of a question about a word: its new Word or form joins the line's, and the line is read again from its
// first word
function takeOption(S, D, d, option) {
  return settle(D, d, goOn(S, D, d, both(d.pending, option.take)))
}
// correct: the person's answer to a question. An answer line to a question about a word settles it (or, when it fits more
// than one option, asks which); any other line is proposed in its place, and settles the question.
export function correct(S, id, line) {
  return press(S, PRESSES.correct, (D) => {
    const d = openDoubt(D, id)
    D.hints = d.hints ?? null
    if (d.kind === DOUBTS.missingForm.kind) return answerForm(S, D, d, line)
    const fits = d.answers ? fitting(S, d, line) : null
    if (fits === null) return settle(D, d, take(S, D, line, d.onPage))
    must(gateLine(S.W, { text: line, ...d.pending }, ANSWER_WORDS))
    if (fits.length === 0) fail(ERRORS.noOption, { id, option: line })
    if (fits.length === 1) return takeOption(S, D, d, fits[0])
    return settle(D, d, doubt(D, DOUBTS.whichForm, say(DOUBTS.whichForm, d), { line: d.line, said: d.said, pending: d.pending, onPage: d.onPage, token: d.token, options: fits, carry: d.carry }))
  })
}

// rebuild the world from the kept lines in teaching order, each by running its saved code, with each deed (an action's step)
// done again after the line it came after: which lines hold, which now fail, and the deeds that no longer run (undone).
// The line without is left out; with before, the rebuild stops where it stood (the world a changed line is tried on); with
// instead ({ words, code }), a changed line's code runs in its place (a line that no longer runs there is not kept)
function rebuild(W, without, { before = false, instead = null } = {}) {
  let S = world()
  must(runCode(S, W.words.value, { steps: [] }))
  const holding = new Set(), broken = [], undone = []
  const kept = W.words.value.filter((w) => !SESSION.offWorld.includes(w.type)).flatMap((w) => w.article.statements.map((s) => ({ s, page: w.id })))
  const all = [...kept.map((k) => ({ at: k.s.order, k })), ...W.deeds.map((d, i) => ({ at: d.after + (i + 1) / (W.deeds.length + 1), d }))].sort((a, b) => a.at - b.at)
  for (const { k, d } of all) {
    if (k?.s.id === without) {
      if (before) break
      if (instead !== null) S = must(runCode(copyWorld(S), instead.words, instead.code))
      continue
    }
    const r = Effect.runSync(Effect.result(runCode(copyWorld(S), [], d === undefined ? k.s.code : { steps: [d] })))
    if (r.failure === undefined) S = r.success
    if (r.failure === undefined && d === undefined) holding.add(k.s.id)
    if (r.failure !== undefined && d === undefined) broken.push({ ...k, error: r.failure })
    if (r.failure !== undefined && d !== undefined) undone.push(d.js)
  }
  return { world: S, holding, broken, undone }
}
// the wiki a changed line is read, checked and tried on: its Words without the line it changes, and the world rebuilt from
// the kept lines (and deeds) before that line's place in teaching order
function inPlaceOf(W, id) {
  return { ...W, words: { value: wordsWithout(W, id) }, world: rebuild(W, id, { before: true }).world }
}
// the kept line with this text on this page (by its Word's id), or the noLine error
function keptLine(W, page, line) {
  const s = W.words.value.find((w) => w.id === page)?.article.statements.find((x) => x.text === line)
  if (s === undefined) fail(ERRORS.noLine, { page, line })
  return s
}
// the broken questions for the kept lines that fail on a rebuilt world
function brokenOf(D, r) {
  return r.broken.map((b) => doubt(D, DOUBTS.broken, say(ERRORS.broken, { list: b.error.message }), { line: b.s.text, said: b.s.text, page: b.page, ran: { js: b.s.code.js, value: b.error.message } }))
}
// take a kept line out of its page and rebuild the world; each line that now fails opens a broken question
function takeOut(S, D, page, line) {
  const s = keptLine(S.W, page, line)
  const r = rebuild(S.W, s.id)
  const gone = must(removeLine(S.W, s.id, r.world, r.holding))
  if (S.ace !== null) aceForget(S.ace, line)
  return { id: gone.statement.id, page, line, broken: brokenOf(D, r), undone: r.undone }
}
// remove: a kept line to take out of its page (by its Word's id), waiting for the Yes like a proposed line (kind remove,
// with what Bigger asks); nothing changes before it. Its Yes (keep) takes it out and rebuilds the world from the other
// kept lines; lines that then fail come back as broken questions
export function remove(S, page, line) {
  return press(S, PRESSES.remove, (D) => {
    keptLine(S.W, page, line)
    const item = { id: nextId(D), kind: SESSION.removal, said: line, line, page, plan: [], replaces: null, status: SESSION.waiting, asks: say(CHANGE.remove, { self: S.self, line }) }
    D.items = [...D.items, item]
    return item
  })
}
// pick: an option of a question. For a word: its Word or form is taken and the line read again. For a clash: "What I know
// is right" keeps all that is known and drops the line; a known line said to be wrong is taken out, and the line tried again.
export function pick(S, id, i) {
  return press(S, PRESSES.pick, (D) => {
    const d = openDoubt(D, id), option = d.options[i]
    D.hints = d.hints ?? null
    if (option === undefined) fail(ERRORS.noOption, { id, option: i })
    if (option.take !== undefined) return takeOption(S, D, d, option)
    if (option.choose !== undefined) return settle(D, d, offer(S, D, d.said, both(d.pending, { newWords: [], newForms: [], choices: option.choose }), d.onPage))
    if (option.wrong === null) return settle(D, d, { ...d, status: SESSION.settled, by: d.id })
    const page = S.W.words.value.find((w) => w.article.statements.some((x) => x.text === option.wrong)).id
    takeOut(S, D, page, option.wrong)
    return settle(D, d, offer(S, D, d.said, d.pending, d.onPage))
  })
}

// read, compose and run a question (in Bigger's own words) on a copy of the real world: what it called, and the copy
function attemptQuestion(S, said) {
  const heard = pointing(S.W, S.self, said), reading = must(readLine(S.W, heard.line)), end = ending(S, S.W, reading)
  if (end.statement !== ENDS.answer.statement) fail(ERRORS.notAQuestion, { line: heard.line })
  must(gateLine(S.W, { text: heard.line }))
  const composed = must(composeLine(S.W, reading)), T = copyWorld(S.W.world), ran = must(answerOn(T, composed))
  return { heard, end, composed, ran, reply: replyOf(S.W, T, ran.calls, ran.said) }
}
// the reply to a question that ran, or the question back: a value not known (asked in Bigger's own words), a reply it
// can't word, or the form a reply needs that a Word lacks (asked, and the question answered after the Yes); each with what ran
function answered(S, D, said, { heard, end, composed, ran, reply }) {
  const replyJs = { js: ran.js, value: ran.value ?? null }, back = { line: heard.line, said, ran: replyJs }
  if (reply === null) return doubt(D, DOUBTS.cannotWord, say(DOUBTS.cannotWord, heard), back)
  const m = reply.missing
  if (m !== null) return doubt(D, DOUBTS.missingForm, say(ACEWIKI.asksForm[m.type][m.place], { word: m.token }), { ...back, token: m.token, missing: m, carry: SESSION.ask })
  if (reply.line === null) return doubt(D, DOUBTS.noAnswer, speaking(S.W, S.self, heard.line).line, back)
  const spoken = speaking(S.W, S.self, reply.line).line
  const r = { id: nextId(D), kind: SESSION.reply, said, line: heard.line, heard: heard.swaps, worded: reply.line, reply: spoken, replyJs, compose: { steps: composed.steps, js: composed.js }, ...chained(end) }
  D.replies = [...D.replies, r]
  return r
}
// answer a question: the reply Bigger says, with replyJs, or a question back
function answerLine(S, D, said) {
  try {
    return answered(S, D, said, attemptQuestion(S, said))
  } catch (e) {
    return doubtFrom(S, D, e, said, NOTHING_NEW, null, SESSION.ask)
  }
}
// ask: a question, answered from the real world (on a copy): the reply with replyJs, or a question back. Nothing is saved.
export function ask(S, line) {
  return press(S, PRESSES.ask, (D) => answerLine(S, D, line))
}

// the wiki side of a run's remember and answer steps, for what a step is done to ("every fact that is about Bigger"): the
// line the words make is read, and the step's checks (CHECKS atoms) decide whether it is proposed (keepFact) or answered
// (answerQuestion). A line that can't be read is proposed, so Bigger asks about it. Each gives the words back unchanged.
function sides(S, D, run, T, what) {
  // the line the words make, read in Bigger's own words, and whether the step's checks let it through
  const checked = (words) => {
    const line = joinWords([words].flat()), r = Effect.runSync(Effect.result(readLine(S.W, pointing(S.W, S.self, line).line)))
    return { line, read: r.failure === undefined, through: r.failure === undefined && what.every.checks.every((c) => A[c](T, r.success, what.every.about)) }
  }
  return {
    // remember: a fact the checks let through (or a line that can't be read) is proposed for the Yes
    keepFact: (words) => {
      const c = checked(words)
      if (c.through || !c.read) run.made.push(offer(S, D, c.line, NOTHING_NEW).id)
      return words
    },
    // answer: a question the checks let through is answered
    answerQuestion: (words) => {
      const c = checked(words)
      if (c.through) run.made.push(answerLine(S, D, c.line).id)
      return words
    },
  }
}
// the steps of an assignment page's should-lines, in teaching order
function stepsOf(W, page) {
  return W.words.value.find((w) => w.id === page).article.statements.flatMap((s) => s.code.steps.filter((st) => st.atom === AT_STEP).map((st) => ({ line: s.text, step: st })))
}
// give the doer of a step its ability on the run, from an ability page whose can-line gives it (all that page's lines); the
// ability page used, or null when no page gives it
function ability(S, T, doer, verb) {
  if (A.can(T, doer, verb)) return null
  const page = S.W.words.value.find((w) => w.type === SESSION.abilities && w.article.statements.some((s) => s.code.steps.some((st) => st.atom === AT_ABLE && JSON.parse(st.args[0]) === doer && JSON.parse(st.args[1]) === verb)))
  if (page === undefined) return undefined
  for (const s of page.article.statements) must(runCode(T, [], s.code))
  return page.id
}
// a chat run: the given assignment pages, in order, on the line the person typed, on a copy of the real world. Each step
// takes what the step before gave. A step whose doer can't do its verb, with no ability page for it, asks "Can N V?".
function hear(S, D, said) {
  const run = { id: nextId(D), kind: SESSION.run, said, steps: [], made: [] }, T = copyWorld(S.W.world)
  // the wiki side of each step, for what the step is done to
  const env = (what) => sides(S, D, run, T, what)
  const R = { S: T, value: said, env }
  const steps = S.assignments.flatMap((page) => stepsOf(S.W, page).map((s) => ({ page, ...s })))
  try {
    for (const { page, line, step } of steps) {
      const doer = JSON.parse(step.args[0]), verb = JSON.parse(step.args[1]), used = ability(S, T, doer, verb)
      if (used === undefined) {
        const ran = { js: step.js, value: say(ERRORS.cannot, { name: doer, action: verb }) }
        run.made.push(doubt(D, DOUBTS.cannot, say(DOUBTS.cannot, { name: doer, action: verb }), { line, said, ran }).id)
        break
      }
      run.steps.push({ page, line, js: step.js, ability: used, value: must(runStep(R, step)) })
    }
  } catch (e) {
    run.made.push(doubtFrom(S, D, e, said, NOTHING_NEW, null).id)
  }
  D.runs = [...D.runs, run]
  return run
}

// clear: on a wiki with a base, every taught Word and line goes (with the world and the deeds) and the base stays; what was
// waiting is dropped and the open questions are settled, as they were about what is gone
export function clear(S) {
  return press(S, PRESSES.clear, (D) => {
    const cleared = must(clearWiki(S.W))
    D.items = D.items.map((x) => (x.status === SESSION.waiting ? { ...x, status: SESSION.dropped } : x))
    D.doubts = D.doubts.map((x) => (x.status === SESSION.open ? { ...x, status: SESSION.settled, by: null } : x))
    return cleared
  })
}
// the empty wiki, for a screen that makes its own sessions
// (base: true makes it on the base layer, BASE: a closed wiki whose base Words stay when it is cleared)
export function emptyWiki({ base = false } = {}) {
  return base ? baseWiki(JSON.parse(readFileSync(new URL(BASE.path, import.meta.url)))) : freshWiki()
}
// save: a session as JSON text (SAVE version): its wiki (wikiData), its world (worldData), its own lists, ids and version,
// and the lines AceWiki took (null with no AceWiki). Nothing in it is made up for the save: the same session always saves
// to the same text, each key in the order the session made it
export function save(S) {
  const session = { assignments: S.assignments, next: S.next, items: S.items.value, doubts: S.doubts.value, replies: S.replies.value, runs: S.runs.value, version: S.version.value }
  return JSON.stringify({ version: SAVE.version, wiki: wikiData(S.W), world: worldData(S.W.world), session, ace: S.ace === null ? null : { passed: [...S.ace.passed] } })
}
// load: a saved session (save's text) as a session that goes on as the saved one would: the same press gives the same
// result. A version it does not know is the unknownSave error. The world's rules and lessons get their code from the kept
// lines' code, run again as a rebuild does (a rule or lesson no kept line makes is savedWithoutCode). Given an AceWiki
// client (a fresh gate), it learns the lines AceWiki took and is told the wiki in one call (aceTellWiki). No change event
// fires: the session and its wiki start where they were saved
export function load(saved, { ace = null, self }) {
  return attempt(() => {
    const data = JSON.parse(saved)
    if (data?.version !== SAVE.version) fail(ERRORS.unknownSave, { version: data?.version, known: SAVE.version })
    const W = wikiOf(data.wiki), D = data.session
    W.world = worldOf(data.world, rebuild(W, null).world)
    const S = newSession(W, { ace, self, assignments: D.assignments })
    S.next.id = D.next.id
    batch(() => {
      S.items.value = D.items
      S.doubts.value = D.doubts
      S.replies.value = D.replies
      S.runs.value = D.runs
      S.version.value = D.version
    })
    if (ace !== null) for (const line of data.ace?.passed ?? []) ace.passed.add(line)
    if (ace !== null) aceTellWiki(W, ace)
    return S
  })
}
// the opened engine (openEngine), whose kept lines the lesson queue leaves out
let opened = null

// open the engine for a screen: a fresh empty wiki (or, given saved, the wiki of a saved session), a teach session on it
// (the loaded session), and chat sessions given its assignment pages; one that is neither fresh nor saved is notFresh
export function openEngine({ fresh = true, ace = null, base = false, saved = null } = {}) {
  return attempt(() => {
    if (!fresh && saved === null) fail(ERRORS.notFresh, {})
    const teach = saved === null ? newSession(emptyWiki({ base }), { ace, self: SESSION.self }) : must(load(saved, { ace, self: SESSION.self })), W = teach.W
    // a chat session on the wiki, given its assignment pages in teaching order
    const chat = () => newSession(W, { ace, self: SESSION.self, assignments: W.words.value.filter((w) => w.type === SESSION.assignments).map((w) => w.id) })
    opened = { W, teach, chat }
    return opened
  })
}
// why a line is where it is in the queue: its page is a word of its own, a word or the page of an earlier line, or new
function placed(e, own, taughtBy, pageBy) {
  if (own.has(e.page)) return say(LESSONS.why.own, e)
  if (taughtBy.has(e.page)) return say(LESSONS.why.after, { page: e.page, id: taughtBy.get(e.page) })
  if (pageBy.has(e.page)) return say(LESSONS.why.page, { page: e.page, id: pageBy.get(e.page) })
  return say(LESSONS.why.asked, e)
}
// the lesson queue: the 34 reworded lines, each after the first line that has its page as a word (unless it has it itself,
// or no line has it), in the queue's order otherwise, with its page and why; then the 38 lesson lines as their file orders
// them; the opened engine's kept lines left out. It reads the two files of LESSONS (engine4/queue/) and nothing else
export function lessonQueue() {
  const file = JSON.parse(readFileSync(new URL(LESSONS.path, import.meta.url)))
  const lines = file.map((e, i) => ({ id: i + 1, page: e.page, line: e[LESSONS.line] })).filter((e) => e.line !== null)
  const words = new Map(lines.map((e) => [e.id, new Set(wordsOutsideQuotes(e.line))]))
  const used = new Set(lines.flatMap((e) => [...words.get(e.id)]))
  const taughtBy = new Map(), pageBy = new Map(), out = [], left = [...lines]
  while (left.length > 0) {
    const [e] = left.splice(Math.max(left.findIndex((x) => words.get(x.id).has(x.page) || taughtBy.has(x.page) || !used.has(x.page)), 0), 1)
    out.push({ ...e, why: placed(e, words.get(e.id), taughtBy, pageBy) })
    for (const w of words.get(e.id)) if (!taughtBy.has(w)) taughtBy.set(w, e.id)
    if (!pageBy.has(e.page)) pageBy.set(e.page, e.id)
  }
  const next = JSON.parse(readFileSync(new URL(LESSONS.next, import.meta.url))).items
  const kept = new Set(opened === null ? [] : opened.W.words.value.flatMap((w) => w.article.statements.map((s) => s.text)))
  return [...out, ...next].filter((e) => !kept.has(e.line))
}
