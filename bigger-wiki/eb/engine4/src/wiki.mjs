// block: Wiki store
// in: Words to add (a type and forms), Statements to add to a Word's article (text, kind, code), Statement ids to remove
// out: Effects that change the store or fail with a typed BiggerError (its table row); signals words, version, change, lexicon; dump();
// preview(): the wiki as it would be with a waiting line's new Words and forms (read only); keepLine and removeLine: a Yes, or a
// line taken out, each as one change with the world the step runner made for it
// The empty wiki and its store of Words, in the step-1 model (model.mjs). Every change is an Effect: it checks first, and
// only when every check holds it changes the store, all in one batch, so each signal fires once per real change and never
// on a failed one. Ids are given in order (1, 2, 3 ...) and never reused, so the same presses give the same ids.
// The world (atoms.mjs) starts empty. Putting lines into it is the step runner's job: keepLine and removeLine are given the
// world it made, and put it in place in the same change.
import { Option } from "effect"
import { signal, computed, batch } from "@preact/signals-core"
import { A, world } from "./atoms.mjs"
import { word, statement } from "./model.mjs"
import { ERRORS, CHANGES, WORD_TYPES } from "./table.mjs"
import { fail, attempt } from "./errors.mjs"

// the lexicon the parser reads: every known form of every Word (a form not known yet is null), with its Word, its type and the form's name in the type
function lexiconOf(words) {
  const out = new Map()
  for (const w of words) w.forms.forEach((spelling, i) => spelling !== null && out.set(spelling, { spelling, word: w.id, type: w.type, form: WORD_TYPES[w.type].forms[i], aceWiki: w.aceWiki }))
  return out
}
// the same Word with its article's statements made new by this change
function withStatements(w, change) {
  return { ...w, article: { ...w.article, statements: change(w.article.statements) } }
}

// the empty wiki: the core atoms, an empty world, no Words and no Statements, and its signals
export function emptyWiki() {
  const words = signal([])
  return {
    atoms: A,
    world: world(),
    next: { word: 1, statement: 1 },
    words,
    version: signal(0),
    change: signal(null),
    lexicon: computed(() => lexiconOf(words.value)),
  }
}
// make one real change: the new Words, one more version, and the change event, all at once
function commit(W, words, event) {
  batch(() => {
    W.words.value = words
    W.version.value = W.version.value + 1
    W.change.value = { ...event, version: W.version.value }
  })
  return event
}
// add a Word: its forms must be new to the wiki (no form may belong to two Words), its type and forms must fit the table
export function addWord(W, { type, forms }) {
  return attempt(() => {
    for (const form of forms) if (W.lexicon.value.has(form)) fail(ERRORS.duplicateWord, { form })
    const w = word({ id: W.next.word, type, forms })
    W.next.word = W.next.word + 1
    return commit(W, [...W.words.value, w], { type: CHANGES.wordAdded.says, word: w })
  })
}
// add a Statement to the article of the Word with this id
export function addStatement(W, wordId, { text, kind, code }) {
  return attempt(() => {
    if (!W.words.value.some((w) => w.id === wordId)) fail(ERRORS.noSuchWord, { id: wordId })
    const s = statement({ id: W.next.statement, text, kind, code })
    W.next.statement = W.next.statement + 1
    const words = W.words.value.map((w) => (w.id === wordId ? withStatements(w, (list) => [...list, s]) : w))
    return commit(W, words, { type: CHANGES.statementAdded.says, word: wordId, statement: s })
  })
}
// remove the Statement with this id from whichever article holds it
export function removeStatement(W, statementId) {
  return attempt(() => {
    const holder = W.words.value.find((w) => w.article.statements.some((s) => s.id === statementId))
    if (holder === undefined) fail(ERRORS.unknownStatement, { id: statementId })
    const s = holder.article.statements.find((x) => x.id === statementId)
    const words = W.words.value.map((w) => (w === holder ? withStatements(w, (list) => list.filter((x) => x !== s)) : w))
    return commit(W, words, { type: CHANGES.statementRemoved.says, word: holder.id, statement: s })
  })
}
// look a spelling up: the Word it is a form of, with the form's name, or none
export function lookup(W, spelling) {
  return Option.fromUndefinedOr(W.lexicon.value.get(spelling))
}
// every page with its lines and their code, in the order they were taught
export function dump(W) {
  return W.words.value.map((w) => ({ id: w.id, type: w.type, forms: w.forms, aceWiki: w.aceWiki, lines: w.article.statements.map((s) => ({ id: s.id, text: s.text, kind: s.kind, code: s.code, integrated: s.integrated })) }))
}
// the Words with a waiting line's new forms put in and its new Words added (each new Word gets the id it will have when kept)
function wordsWith(W, { newWords, newForms }) {
  const filled = W.words.value.map((w) => {
    const mine = newForms.filter((f) => f.word === w.id)
    return mine.length === 0 ? w : { ...w, forms: w.forms.map((x, i) => mine.find((f) => f.place === i)?.spelling ?? x) }
  })
  return [...filled, ...newWords.map((n, i) => word({ id: W.next.word + i, type: n.type, forms: n.forms }))]
}
// the wiki as it would be with these new Words and forms: the same world and atoms, read only (nothing is saved)
export function preview(W, pending) {
  const words = signal(wordsWith(W, pending))
  return { atoms: W.atoms, world: W.world, next: W.next, words, version: W.version, change: W.change, lexicon: computed(() => lexiconOf(words.value)) }
}
// keep a line (the Yes): its new forms and new Words, and the line as a Statement with its code on its page's article, with
// the world the step runner made by running that code, all in one change. Every check comes first: nothing is half kept.
// A line whose code is not run into the world (world null: a line on an ability or assignment page) leaves the world as it is.
// A spelling may stand in more than one place of one Word ("set" is its infinitive and its past participle), never in two Words.
export function keepLine(W, { newWords, newForms, page, text, kind, code }, world) {
  return attempt(() => {
    const seen = new Map()
    for (const f of newForms) {
      const w = W.words.value.find((x) => x.id === f.word)
      if (w === undefined) fail(ERRORS.noSuchWord, { id: f.word })
      if (w.forms[f.place] !== null) fail(ERRORS.formTaken, { word: f.word, form: WORD_TYPES[w.type].forms[f.place] })
    }
    const claims = [...newForms.map((f) => ({ form: f.spelling, word: f.word })), ...newWords.flatMap((n, i) => [...new Set(n.forms)].map((form) => ({ form, word: W.next.word + i })))]
    for (const { form, word } of claims.filter((c) => c.form !== null)) {
      const holder = W.lexicon.value.get(form)?.word ?? seen.get(form)
      if (holder !== undefined && holder !== word) fail(ERRORS.duplicateWord, { form })
      seen.set(form, word)
    }
    const words = wordsWith(W, { newWords, newForms })
    if (!words.some((w) => w.id === page)) fail(ERRORS.noSuchWord, { id: page })
    const s = { ...statement({ id: W.next.statement, text, kind, code }), integrated: world !== null }
    W.next.word = W.next.word + newWords.length
    W.next.statement = W.next.statement + 1
    W.world = world ?? W.world
    const added = words.slice(W.words.value.length)
    return commit(W, words.map((w) => (w.id === page ? withStatements(w, (list) => [...list, s]) : w)), { type: CHANGES.lineKept.says, words: added, word: page, statement: s })
  })
}
// take a line out of its page (by its Statement id), with the world rebuilt from the other kept lines and which of them now
// hold (in the world) and which do not, all in one change
export function removeLine(W, statementId, world, holding) {
  return attempt(() => {
    const holder = W.words.value.find((w) => w.article.statements.some((s) => s.id === statementId))
    if (holder === undefined) fail(ERRORS.unknownStatement, { id: statementId })
    const s = holder.article.statements.find((x) => x.id === statementId)
    const words = W.words.value.map((w) => withStatements(w, (list) => list.filter((x) => x !== s).map((x) => ({ ...x, integrated: holding.has(x.id) }))))
    W.world = world
    return commit(W, words, { type: CHANGES.lineRemoved.says, word: holder.id, statement: s })
  })
}
