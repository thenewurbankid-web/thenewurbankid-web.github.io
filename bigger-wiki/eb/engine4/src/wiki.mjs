// block: Wiki store
// in: Words to add (a type and forms), Statements to add to a Word's article (text, kind, code), Statement ids to remove
// out: Effects that change the store or fail with a typed BiggerError (its table row); signals words, version, change, lexicon; dump();
// preview(): the wiki as it would be with a waiting line's new Words and forms (read only); keepLine and removeLine: a Yes, or a
// line taken out, each as one change with the world the step runner made for it; learnWords: new Words and forms alone (the
// Yes on what a question or a request taught); baseWiki: a new wiki on the base layer (closed, with protected base Words);
// lineEnd: what a line on such a wiki ends in (the reading loop: answer, save or do, and the chain of Words to it); gateLine: the store's gate for a line on such a wiki (closed wiki, base Words, the circle of definitions); clearWiki;
// wikiData and wikiOf: a wiki as plain data and back (a saved session)
// The empty wiki and its store of Words, in the step-1 model (model.mjs). Every change is an Effect: it checks first, and
// only when every check holds it changes the store, all in one batch, so each signal fires once per real change and never
// on a failed one. Ids are given in order (1, 2, 3 ...) and never reused, so the same presses give the same ids.
// The world (atoms.mjs) starts empty. Putting lines into it is the step runner's job: keepLine and removeLine are given the
// world it made, and put it in place in the same change.
import { Option } from "effect"
import { signal, computed, batch } from "@preact/signals-core"
import { A, world } from "./atoms.mjs"
import { word, statement, nameOf } from "./model.mjs"
import { wordsOutsideQuotes } from "./read.mjs"
import { ERRORS, CHANGES, WORD_TYPES, READING, SESSION } from "./table.mjs"
import { fail, attempt, say } from "./errors.mjs"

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

// a new wiki on a base layer (the rows of base/base-words.json, in their order): each row with a type and forms is a base
// Word, a page whose meaning is its code (it needs no definition, and no line or form can change it); each row with mark
// is a word of APE's own grammar that a line may use with no page (a mark with a type, such as the preposition "from", is
// read by APE and said by the composer as a word of that type: typed). Such a wiki is closed (see gateLine and addWord). Every
// row says its code: entry, the jstranslator entry it stands for, and code, the text row its JavaScript is composed from
// (both null for a word the library has no entry for); a row without them, or with one and not the other, is noBaseCode.
// The wiki keeps each base Word's code by its id (base.code), with its JavaScript as it reads (js). A row with no word
// (word: null) is a code row only: no page and no mark. A Word's code may be such a row's, with some of its args filled in
// ({ row, args }: the thing row's code is the Map-keys row's, with its map the world's things). A row with action is a base
// Word a chain of definitions ends at (lineEnd), and lines names the page each kind of line starts at
export function baseWiki({ words: rows, lines }) {
  const bad = rows.find((r) => r.entry === undefined || (r.entry === null) !== (r.code === null))
  if (bad !== undefined) fail(ERRORS.noBaseCode, { word: bad.word })
  const W = emptyWiki(), pages = rows.filter((r) => r.mark === undefined && r.word !== null).map((r) => ({ ...r, code: codeRow(rows, r.code) }))
  W.words.value = pages.map((r, i) => word({ id: i + 1, type: r.type, forms: r.forms }))
  W.next.word = pages.length + 1
  W.base = {
    words: new Set(W.words.value.map((w) => w.id)),
    marks: new Set(rows.filter((r) => r.mark !== undefined).flatMap((r) => r.mark).map((m) => m.toLocaleLowerCase(READING.locale))),
    typed: rows.filter((r) => r.mark !== undefined && r.type !== undefined).map((r) => [r.mark[0], r.type]),
    code: new Map(pages.map((r, i) => [i + 1, { entry: r.entry, code: r.code, js: r.code === null ? null : codeText(r.code), ...(r.action === undefined ? {} : { action: r.action }) }])),
    lines,
  }
  return W
}
// a base row's code row: its own, or the code row it names with those args filled in (each by its parts)
function codeRow(rows, code) {
  if (code?.row === undefined) return code
  return rows.find((r) => r.n === code.row).code.flatMap((part) => code.args[part.arg] ?? [part])
}
// a base code row's JavaScript as it reads, composed by the text-row composer with each value named by its own name
// ("list.includes(item)")
function codeText(code) {
  return say({ says: code }, Object.fromEntries(code.filter((part) => part.arg !== undefined).map((part) => [part.arg, part.arg])))
}
// clear a wiki with a base: every taught Word and line goes, with the world and the deeds; the base Words stay (a wiki with
// no base has nothing it keeps: noBase). Ids go on from where they were, never reused
export function clearWiki(W) {
  return attempt(() => {
    if (W.base === null) fail(ERRORS.noBase, {})
    W.world = world()
    W.deeds = []
    return commit(W, W.words.value.filter((w) => W.base.words.has(w.id)), { type: CHANGES.cleared.says })
  })
}
// the store's gate for a line, on a wiki with a base (a wiki with none has no such gate, so old wikis and saved presses load
// and replay as before), with the line's new Words and forms: see gated. extra: words a line may use as well (the nouns of
// an answer about a word)
export function gateLine(W, line, extra = []) {
  return attempt(() => {
    if (W.base !== null) gated(W, line, extra)
  })
}
// no line goes on a base Word's page and no new form goes on one (baseWord); every word the line uses outside quotes has a
// page, is a base mark or is one of the extra words, else notInWiki names it; and a definition whose words lead back to its
// own Word is refused, with the circle (circle). A changed line is checked on the wiki without the kept line it replaces.
function gated(W, { text, page = null, definition = null, newWords = [], newForms = [], replaces = null }, extra) {
  const words = without(W, wordsWith(W, { newWords, newForms }), replaces), lexicon = lexiconOf(words)
  const touched = [page, ...newForms.map((f) => f.word)].find((id) => W.base.words.has(id))
  if (touched !== undefined) fail(ERRORS.baseWord, { word: nameOf(words.find((w) => w.id === touched)) })
  const loose = wordsOutsideQuotes(text).find((t) => !lexicon.has(t) && !W.base.marks.has(t.toLocaleLowerCase(READING.locale)) && !extra.includes(t))
  if (loose !== undefined) fail(ERRORS.notInWiki, { word: loose })
  if (definition !== null) circle(W, words, lexicon, definition, text)
}
// the Words a definition of this Word uses: each word outside quotes that has a page, but not the Word itself and no base
// Word (a base Word's meaning is its code, so every chain ends there)
function usesOf(W, lexicon, own, text) {
  return [...new Set(wordsOutsideQuotes(text).filter((t) => lexicon.has(t)).map((t) => lexicon.get(t).word))].filter((id) => id !== own && !W.base.words.has(id))
}
// The reading loop on a base wiki: what a read line of this kind ends in. The page its kind starts at (base lines) is
// opened, and its definitions are followed (each by its leads: the Words of its then-part, in the order the line says
// them), word by word, each Word once, down to a base Word with an action (answer, save or do). own: the line itself when
// it defines a Word ({ word, leads }), which counts as a definition of that Word (so the line that teaches "fact" is read
// by its own chain). It gives the action and the chain (the Words on the way, by name). A line
// whose chain reaches no action is a gap (noEnd): it names the first Word on the way that has no definition (the start
// page, when every way ends at a base Word with no action, or when no Word has that page yet), with the chain to it
export function lineEnd(W, kind, own = null) {
  return attempt(() => {
    const start = W.base.lines[kind], found = W.lexicon.value.get(start)
    if (found === undefined) fail(ERRORS.noEnd, { word: start, list: start })
    const seen = new Set(), gaps = []
    // these Words by name
    const named = (ids) => ids.map((id) => nameOf(W.words.value.find((w) => w.id === id)))
    // the way from this Word to a base Word with an action, after these Words: the Words on it, or null
    const walk = (id, way) => {
      const here = [...way, id]
      if (W.base.code.get(id)?.action !== undefined) return here
      if (seen.has(id)) return null
      seen.add(id)
      const leads = [...definitionsOf(W, id), ...(own?.word === id ? [own.leads] : [])]
      if (leads.length === 0 && !W.base.words.has(id)) gaps.push(here)
      return [...new Set(leads.flat())].filter((next) => next !== id).reduce((got, next) => got ?? walk(next, here), null)
    }
    const end = walk(found.word, [])
    if (end === null) {
      const at = gaps[0] ?? [found.word]
      fail(ERRORS.noEnd, { word: named(at).at(-1), list: named(at).join(READING.listJoiner) })
    }
    return { action: W.base.code.get(end.at(-1)).action, chain: named(end) }
  })
}
// the leads of the definitions kept on a Word's page, in the order of their meanings
function definitionsOf(W, id) {
  return W.words.value.find((w) => w.id === id).article.statements.filter((s) => s.meaning !== null).sort((a, b) => a.meaning - b.meaning).map((s) => s.leads)
}
// a definition of the Word own may not lead back to it through the definitions kept (only definitions are followed): the
// circle error says the Words on the way ("doubt, truth, doubt"). The kept definitions never make a circle, as each passed this
function circle(W, words, lexicon, own, text) {
  const uses = new Map(words.map((w) => [w.id, w.article.statements.filter((s) => s.meaning !== null).flatMap((s) => usesOf(W, lexicon, w.id, s.text))]))
  // the way from this Word back to own, after these Words: the Words on it, or null when there is none
  const back = (id, way) => (id === own ? [...way, id] : uses.get(id).map((next) => back(next, [...way, id])).find((p) => p !== null) ?? null)
  const found = usesOf(W, lexicon, own, text).map((id) => back(id, [own])).find((p) => p !== null)
  if (found !== undefined) fail(ERRORS.circle, { list: found.map((id) => nameOf(words.find((w) => w.id === id))).join(READING.listJoiner) })
}
// the empty wiki: the core atoms, an empty world, no Words and no Statements, no deeds (the code of the actions done, each
// after the Statement it came after, so a rebuilt world does them again), and its signals
export function emptyWiki() {
  const words = signal([])
  return {
    atoms: A,
    world: world(),
    next: { word: 1, statement: 1 },
    deeds: [],
    base: null,
    words,
    version: signal(0),
    change: signal(null),
    lexicon: computed(() => lexiconOf(words.value)),
  }
}
// a wiki as plain data (a saved session): its Words with their articles (each Statement with its id, code and order), the
// next ids, the deeds, its version, and its base (the base Word ids, the marks, each base Word's code by its id, and the start pages; null
// for a wiki with no base). The world is saved on its own (worldData)
export function wikiData(W) {
  const base = W.base === null ? null : { words: [...W.base.words], marks: [...W.base.marks], code: [...W.base.code], lines: W.base.lines, typed: W.base.typed }
  return { words: W.words.value, next: W.next, deeds: W.deeds, version: W.version.value, base }
}
// a wiki from its plain data (wikiData), with an empty world until the world is loaded; its change event is none yet
export function wikiOf(data) {
  const W = emptyWiki()
  W.words.value = data.words
  W.version.value = data.version
  W.next = { ...data.next }
  W.deeds = data.deeds
  W.base = data.base === null ? null : { words: new Set(data.base.words), marks: new Set(data.base.marks), code: new Map(data.base.code), lines: data.base.lines, typed: data.base.typed }
  return W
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
// add a Word: its forms must be new to the wiki (no form may belong to two Words), its type and forms must fit the table.
// A wiki with a base is closed: a Word gets in there only by ask-and-learn, never by addWord (closedWiki)
export function addWord(W, { type, forms }) {
  return attempt(() => {
    if (W.base !== null) fail(ERRORS.closedWiki, {})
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
// every page with its lines and their code, in the order they were taught. On a base wiki each page says whether it is a
// base word and shows its lines in three sections (sectioned)
export function dump(W) {
  return W.words.value.map((w) => (W.base === null ? { ...page(w), lines: w.article.statements.map(fact) } : { ...page(w), ...sectioned(W, w) }))
}
// a page as the dump shows it, without its lines
function page(w) {
  return { id: w.id, type: w.type, forms: w.forms, aceWiki: w.aceWiki }
}
// a kept line as the dump shows it: its text, kind and code, and whether it holds in the world
function fact(s) {
  return { id: s.id, text: s.text, kind: s.kind, code: s.code, integrated: s.integrated }
}
// a base wiki page's code (a base Word's entry and code row; null for a taught page) and its lines in three sections: its definitions (each with its meaning mark, in the order of their marks),
// its instructions (the lines on an ability page are what a run needs, the lines on an assignment page are its steps), then
// its other lines (facts and rules)
function sectioned(W, w) {
  const lines = w.article.statements, others = lines.filter((s) => s.meaning === null)
  // the page's other lines as one section when the page is of this type, else none
  const of = (type) => (w.type === type ? others.map((s) => ({ line: s.text })) : [])
  return {
    base: W.base.words.has(w.id),
    code: W.base.code.get(w.id) ?? null,
    definitions: lines.filter((s) => s.meaning !== null).map((s) => ({ meaning: s.meaning, line: s.text, id: s.id })).sort((a, b) => a.meaning - b.meaning),
    instructions: { needs: of(SESSION.abilities), steps: of(SESSION.assignments) },
    facts: SESSION.offWorld.includes(w.type) ? [] : others.map(fact),
  }
}
// the Words with a waiting line's new forms put in and its new Words added (each new Word gets the id it will have when kept)
function wordsWith(W, { newWords, newForms }) {
  const filled = W.words.value.map((w) => {
    const mine = newForms.filter((f) => f.word === w.id)
    return mine.length === 0 ? w : { ...w, forms: w.forms.map((x, i) => mine.find((f) => f.place === i)?.spelling ?? x) }
  })
  return [...filled, ...newWords.map((n, i) => word({ id: W.next.word + i, type: n.type, forms: n.forms }))]
}
// the wiki as it would be with these new Words and forms: the same world, atoms and base, read only (nothing is saved)
export function preview(W, pending) {
  const words = signal(wordsWith(W, pending))
  return { atoms: W.atoms, world: W.world, next: W.next, base: W.base, words, version: W.version, change: W.change, lexicon: computed(() => lexiconOf(words.value)) }
}
// the Words with these new forms and new Words, once every check holds: a new form goes in a place its Word has empty, and
// no spelling may belong to two Words (else noSuchWord, formTaken or duplicateWord)
function claimed(W, newWords, newForms) {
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
  return wordsWith(W, { newWords, newForms })
}
// learn new Words and forms (the Yes on what a question or a request taught, which is never kept as a line): the Words
// with their forms, in one change; no Statement and no world changes
export function learnWords(W, { newWords, newForms }) {
  return attempt(() => {
    const base = W.base === null ? undefined : newForms.find((f) => W.base.words.has(f.word))
    if (base !== undefined) fail(ERRORS.baseWord, { word: nameOf(W.words.value.find((w) => w.id === base.word)) })
    const words = claimed(W, newWords, newForms)
    W.next.word = W.next.word + newWords.length
    return commit(W, words, { type: CHANGES.wordsLearned.says, words: words.slice(W.words.value.length), forms: newForms })
  })
}
// keep a line (the Yes): its new forms and new Words, and the line as a Statement with its code on its page's article, with
// the world the step runner made by running that code, all in one change. Every check comes first: nothing is half kept.
// A line whose code is not run into the world (world null: a line on an ability or assignment page) leaves the world as it is.
// A changed line takes the teaching place (order) of the line it replaces, and stands there on its page.
// A spelling may stand in more than one place of one Word ("set" is its infinitive and its past participle), never in two Words.
// replacing (a changed line): the kept line it takes the place of (its Statement id), which of the other kept lines hold in
// the world rebuilt without it (holding), all in the same one change: the old line goes out and the new one comes in.
export function keepLine(W, { newWords, newForms, page, text, kind, code, definition = null, leads = [] }, world, replacing = null) {
  return attempt(() => {
    if (W.base !== null) gated(W, { text, page, definition, newWords, newForms, replaces: replacing }, [])
    const words = without(W, claimed(W, newWords, newForms), replacing)
    if (!words.some((w) => w.id === page)) fail(ERRORS.noSuchWord, { id: page })
    const meaning = definition === null ? null : meaningOf(W, words, page, replacing)
    const order = replacing === null ? W.next.statement : keptStatement(W, replacing.id).order
    const s = { ...statement({ id: W.next.statement, text, kind, code, meaning, order }), integrated: world !== null, ...(definition === null ? {} : { leads }) }
    W.next.word = W.next.word + newWords.length
    W.next.statement = W.next.statement + 1
    W.world = world ?? (replacing === null ? W.world : replacing.world)
    const added = words.slice(W.words.value.length)
    const type = replacing === null ? CHANGES.lineKept.says : CHANGES.lineReplaced.says
    return commit(W, words.map((w) => (w.id === page ? withStatements(w, (list) => [...list, s].sort((a, b) => a.order - b.order)) : w)), { type, words: added, word: page, statement: s, ...(replacing === null ? {} : { replaced: replacing.id }) })
  })
}
// the Words as they would be with this kept line (by its Statement id) taken out, the other lines as they are: what a
// changed line is read and checked on
export function wordsWithout(W, id) {
  return without(W, W.words.value, { id })
}
// the kept Statement with this id, or the unknownStatement error
function keptStatement(W, id) {
  const s = W.words.value.flatMap((w) => w.article.statements).find((x) => x.id === id)
  if (s === undefined) fail(ERRORS.unknownStatement, { id })
  return s
}
// the meaning mark of a new definition on this page: the mark of the definition it replaces there, else one more than the
// page's highest mark (so no two definitions of a Word ever share a mark, even after one is taken out)
function meaningOf(W, words, page, replacing) {
  const marks = words.find((w) => w.id === page).article.statements.map((s) => s.meaning ?? 0)
  const old = replacing === null ? [] : W.words.value.filter((w) => w.id === page).flatMap((w) => w.article.statements).filter((s) => s.id === replacing.id && s.meaning !== null)
  return old.length > 0 ? old[0].meaning : Math.max(0, ...marks) + 1
}
// the Words with the kept line a changed line replaces taken out, and each other kept line marked by whether it holds in
// the world rebuilt without it (holding). The gate checks a waiting line before there is a rebuilt world, so then each line
// keeps its mark. Nothing replaced: the Words as they are
function without(W, words, replacing) {
  if (replacing === null) return words
  keptStatement(W, replacing.id)
  // whether a kept line holds: in the rebuilt world when there is one, else as it was marked
  const holds = (x) => (replacing.holding === undefined ? x.integrated : replacing.holding.has(x.id))
  return words.map((w) => withStatements(w, (list) => list.filter((x) => x.id !== replacing.id).map((x) => ({ ...x, integrated: holds(x) }))))
}
// an action done (after the Yes): the world its steps made, and its steps' code kept as deeds after the last Statement, in
// one change. No Word and no Statement changes: an action is never a line
export function actOn(W, world, steps) {
  W.world = world
  W.deeds = [...W.deeds, ...steps.map((js) => ({ after: W.next.statement - 1, js }))]
  return commit(W, W.words.value, { type: CHANGES.acted.says, steps })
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
