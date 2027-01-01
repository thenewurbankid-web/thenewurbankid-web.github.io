// block: Composer
// in: a wiki (its Words, to turn APE's lemmas back into words, and its kept lessons), a read line (its text and DRS, from
// readLine), and what the person chose (choices: ways for a preposition, ones for "the K")
// out: an Effect: { steps: [{ part, atom, js }], js, missing: [] }, or the notComposed error listing every part no step used;
// listSenses: the list senses a wiki's kept lines teach; askedBy: the kind of question a line asks (its query), where the reading
// loop starts it
// A line's DRS becomes atom calls by the composer's table (src/table.mjs: DRS, PARTS, NOUN_TERMS, SENSES, ACTIONS, CHECKS, JS).
// Each step names the parts of the DRS it used. Every part of the DRS must be used by some step: the parts none used are
// listed in missing, and then the line is not composed. Nothing is guessed: a part with no row is missing, never picked.
// The composed JavaScript is data (text). Running it is the step runner's job; nothing here changes the world.
// On a base wiki with the list model (LISTS), a taught list sense makes lines and questions about a place's lists compose
// from the base Words' code rows (listSenses, and the list model below), not from the place atoms.
// On a base wiki, needs, lists a kind has and the text said for a need not met are taught lines, kept as data on their
// steps; a how-question is answered from them (needs and how-questions below), never from a word in the code.
import { A } from "./atoms.mjs"
import { attempt, fail, say } from "./errors.mjs"
import { ERRORS, READING, APE_PAGES, DRS, PARTS, NOUN_TERMS, ONE, SENSES, ACTIONS, CHECKS, JS, RUN, LESSON, LISTS, PHRASES } from "./table.mjs"
import { split, joinWords } from "./read.mjs"

// the atoms by name, as the composed JavaScript calls them
const AT = Object.freeze(Object.fromEntries(Object.keys(A).map((k) => [k, k])))
// the segmenters: words, and the single characters of a text
const words = new Intl.Segmenter(READING.locale, { granularity: READING.granularity })
const characters = new Intl.Segmenter(READING.locale)

// a text's letters and digits only, so APE's lemma ("non_physical") meets its Word's form ("non-physical")
function letters(text) {
  return [...characters.segment(String(text))].filter((c) => [...words.segment(c.segment)].some((s) => s.isWordLike)).map((c) => c.segment).join("")
}
// the conditions of a DRS box
function conds(box) {
  return box.args[1]
}
// is this term a variable, and the same one as that?
function same(a, b) {
  return a?.var !== undefined && a.var === b?.var
}
// every condition and every name or quoted word in a DRS, at any depth: the parts that must all be used
function partsOf(term) {
  if (Array.isArray(term)) return term.flatMap(partsOf)
  if (term?.args === undefined) return []
  const own = term.f === DRS.drs ? [] : [term]
  return [...own, ...partsOf(term.args)]
}
// JavaScript: a call of an atom, on the world S (or on a run R), with these values
function call(atom, values, on = JS.world) {
  return say(JS.call, { atom, on, args: values.map((value) => say(JS.arg, { value })).join("") })
}
// JavaScript: a text or any value, as it is written
function value(v) {
  return JSON.stringify(v)
}

// one line's composing: what it used, its steps, and its notes on parts it could not use
function start(W, reading, choices) {
  const byLetters = new Map()
  for (const w of W.words.value) {
    const row = APE_PAGES[w.type], key = w.forms[row.key]
    if (row.gate !== null && key !== null) byLetters.set(letters(key), [...(byLetters.get(letters(key)) ?? []), { key, type: w.type }])
  }
  // a typed mark of the base (a grammar word with no page, such as "from") is said as a word of its type
  for (const [key, type] of W.base?.typed ?? []) byLetters.set(letters(key), [{ key, type }])
  return { W, reading, choices, byLetters, all: partsOf(conds(reading.drs)), used: new Set(), pending: [], steps: [], n: 0, neg: false, lesson: false, doer: null, action: null, base: [], senses: listSenses(W), said: null }
}
// the word a part of the DRS says: the one Word of the part's types (PARTS) whose form has the same letters as APE's lemma
// (null when there is none, or more than one: then the part stays unused)
function word(C, part) {
  const row = PARTS[part.f], found = (C.byLetters.get(letters(part.args[row.word])) ?? []).filter((w) => row.types.includes(w.type))
  return found.length === 1 ? found[0].key : null
}
// use a part: no step may leave it out now, and the next step names it
function use(C, part) {
  C.used.add(part)
  C.pending.push(part)
  return part
}
// what a part is called in a step: its row's name and its word
function partName(C, part) {
  const row = PARTS[part.f]
  if (row === undefined) return part.f
  if (row.word === null) return row.says
  const w = part.args[row.word]
  return [row.says, row.types.length === 0 ? w : word(C, part) ?? w].join(JS.space)
}
// add a step that tests (a question): its atom, its JavaScript, and the parts used since the last step
function stepTest(C, atom, js, args = [], more = {}) {
  const base = C.base.length === 0 ? {} : { base: [...new Set(C.base)] }
  C.steps.push({ part: C.pending.map((p) => partName(C, p)).join(JS.plus), atom, js, args, ...more, ...base })
  C.pending = []
  C.base = []
}
// a piece of a box that says something, as JavaScript: an atom call ([atom, values]), or base code ([null, js])
function codeOf([atom, values]) {
  return atom === null ? values : call(atom, values)
}
// add a step for a piece: an atom call, or a step of base code (no atom)
function stepOf(C, piece) {
  if (piece[0] === null) return stepTest(C, null, piece[1])
  step(C, ...piece)
}
// add a step that calls an atom with these values (its args, kept with it so a run can check what the line says)
function step(C, atom, values, more = {}, on = JS.world) {
  stepTest(C, atom, call(atom, values, on), values, more)
}
// the object condition that says what noun a variable is
function objectOf(C, v) {
  return C.all.find((c) => c.f === DRS.object && same(c.args[0], v))
}
// the conditions of a box about a variable, of one kind (property, relation ...), and the relation to it
function about(cs, f, v, at = 0) {
  return cs.filter((c) => c.f === f && same(c.args[at], v))
}
// the noun a variable is, as its Word's word (null when no single Word has it)
function kindOf(C, v) {
  const o = objectOf(C, v)
  return o === undefined ? null : word(C, o)
}

// a term as a value in a line that says something: a name, a quoted word, a bound thing, or a noun by the NOUN_TERMS atom
// (theOne only for a noun opened by a ONE word, "the X"; else none), with the adjectives the line gives it ("the red X")
function term(C, t, env, atom, owner = null, verb = null) {
  if (t.f === DRS.named) return value(use(C, t).args[0])
  if (t.f === DRS.string) return value([JS.quote, use(C, t).args[0], JS.quote].join(""))
  if (env.has(t.var)) return env.get(t.var)
  const k = kindOf(C, t)
  if (k === null || (atom === AT.theOne && !ONE.words.includes(opener(C, t)))) return null
  use(C, objectOf(C, t))
  if (atom === AT.someOf) return call(atom, [value(k), owner, value(verb)])
  const chosen = C.choices.ones?.[k], adjectives = about(C.all, DRS.property, t).map((p) => word(C, use(C, p)))
  if (adjectives.length > 0) return call(atom, [value(k), value(chosen ?? null), value(adjectives)])
  return call(atom, chosen === undefined ? [value(k)] : [value(k), value(chosen)])
}
// the word that opens a noun's phrase, in lower case: the nearest token before the noun that is no Word's form (the
// adjectives between are skipped)
function opener(C, t) {
  const at = objectOf(C, t).at, n = Number(at.slice(at.indexOf(ONE.at) + ONE.at.length)) - 1
  return C.reading.tokens.slice(0, n).findLast((w) => !C.W.lexicon.value.has(w))?.toLocaleLowerCase(READING.locale)
}
// the sense row for a verb (its predicate), the noun of its object, and its preposition (or for a preposition alone: null)
function senseOf(C, predicate, object, preposition) {
  return Object.values(SENSES).find((r) => (predicate === null ? r.verb === null : r.verb === word(C, predicate) && r.object === kindOf(C, object)) && r.preposition === preposition)
}
// the preposition part on an event (its modifier), if the box has one
function modifierOf(cs, event) {
  return about(cs, DRS.modifier, event)[0]
}

// what "subject is B" says, as pieces: B's noun (or none, when kindAlready), its adjectives, and its of-part (of "the K":
// the one; of "a K": some K of the subject's own, by the of-part's noun)
function isPieces(C, cs, subject, B, kindAlready) {
  const pieces = [], o = objectOf(C, B)
  if (o !== undefined && !kindAlready) {
    use(C, o)
    pieces.push([AT.create, [value(word(C, o)), subject]])
  }
  for (const p of about(cs, DRS.property, B)) pieces.push([AT.setIs, [subject, value(word(C, use(C, p))), JS.yes]])
  for (const r of about(cs, DRS.relation, B)) {
    const t = use(C, r).args[2], place = term(C, t, new Map(), NOUN_TERMS.place) ?? term(C, t, new Map(), NOUN_TERMS.object, subject, word(C, o))
    pieces.push([AT.relate, [subject, value(word(C, o)), place]])
  }
  return pieces
}
// a box that says something, as pieces [atom, values]: "N's P is M" (set), "is" lines, "is not" lines, verbs (by a sense
// row, else a relation)
function says(C, cs, env, kindDone = null) {
  const pieces = []
  for (const c of cs) {
    if (c.f === DRS.not) pieces.push(...saysNot(C, c, env))
    if (c.f !== DRS.predicate) continue
    const [event, verb, s, o, o2] = c.args
    if (verb === DRS.be && o === undefined) {
      pieces.push(...saysAt(C, cs, c, env, false))
      continue
    }
    const owner = s.var === undefined ? undefined : about(cs, DRS.relation, s)[0]
    if (verb === DRS.be && owner !== undefined && objectOf(C, s) !== undefined) {
      use(C, c)
      use(C, owner)
      use(C, objectOf(C, s))
      pieces.push([AT.set, [term(C, owner.args[2], env, NOUN_TERMS.place), value(kindOf(C, s)), term(C, o, env, NOUN_TERMS.place)]])
      continue
    }
    const subject = s.f === DRS.string && verb === DRS.be ? null : term(C, s, env, NOUN_TERMS.subject)
    if (verb === DRS.be && s.f === DRS.string && objectOf(C, o) !== undefined) {
      use(C, c)
      use(C, objectOf(C, o))
      pieces.push([AT.wordIs, [value(use(C, s).args[0]), value(kindOf(C, o))]])
      continue
    }
    if (subject === null) continue
    if (verb === DRS.be) {
      use(C, c)
      pieces.push(...isPieces(C, cs, subject, o, kindDone === c))
      continue
    }
    const m = modifierOf(cs, event), sense = m === undefined ? undefined : senseOf(C, c, o, m.args[1])
    if (sense !== undefined) {
      use(C, c)
      use(C, objectOf(C, o))
      use(C, m)
      pieces.push([sense.does, [subject, value(sense.preposition), term(C, m.args[2], env, NOUN_TERMS.place)]])
      continue
    }
    if ((s.f === DRS.named && (C.lesson || hasLessons(C, word(C, c)))) || same(s, C.doer)) {
      pieces.push(doing(C, cs, c, env))
      continue
    }
    const objects = [o, o2].filter((t) => t !== undefined).map((t) => term(C, t, env, NOUN_TERMS.object, subject, word(C, c)))
    if (objects.includes(null)) continue
    use(C, c)
    pieces.push([AT.relate, [subject, value(word(C, c)), ...objects]])
  }
  return pieces
}
// "N is in|on|under M." / "N is not in|on|under M." (not): the does or not atom of the SENSES row for the preposition, with
// the preposition as a value (none: a "be" whose prepositions have no row, or whose place is "a K", says nothing here)
function saysAt(C, cs, be, env, not) {
  const listed = byWay(C, about(cs, DRS.modifier, be.args[0]))
  if (listed !== undefined) return saysInList(C, be, listed, env, not)
  const m = about(cs, DRS.modifier, be.args[0]).find((x) => senseOf(C, null, undefined, x.args[1]) !== undefined)
  if (m === undefined) return []
  const sense = senseOf(C, null, undefined, m.args[1])
  const subject = term(C, be.args[2], env, NOUN_TERMS.subject), place = term(C, m.args[2], env, NOUN_TERMS.place)
  if (place === null) return []
  use(C, be)
  use(C, m)
  return [[not ? sense.not : sense.does, [subject, value(sense.preposition), place]]]
}
// ---- Needs and how-questions, on a base wiki: what a doing needs is taught, never coded ----

// is this part's verb one the kept lines teach as a need ("If X needs a thing Y then X has Y.")?
function isNeed(C, part) {
  return taughtBy(C.W.words.value, (st) => st.need).includes(word(C, part))
}
// the only doing (a verb, not "is") among these conditions, or undefined
function doingIn(cs) {
  const found = cs.filter((x) => x.f === DRS.predicate && x.args[1] !== DRS.be)
  return found.length === 1 ? found[0] : undefined
}
// use every part of a line's box: a form read whole, whose parts each say what its step keeps
function useAll(C, c) {
  for (const part of [c, ...partsOf(c.args)]) use(C, part)
}
// "If X needs a thing Y then X has Y.": a need. The if-part is one doing of X to Y; the then-part is X has Y, by the base
// Word of includes. Its step is "X has Y" as code, and keeps the verb as a need for the lines composed after it. false:
// not one
function needLine(C, c, ifs, thens) {
  const p = doingIn(ifs), has = doingIn(thens)
  if (p === undefined || has === undefined || thens.length !== 1 || !isBase(C, has, LISTS.code.includes) || !same(p.args[2], has.args[2]) || !same(p.args[3], has.args[3])) return false
  useAll(C, c)
  const js = say(JS.each, { thing: JS.thing, body: say(JS.each, { thing: JS.other, body: baseJs(C, LISTS.code.includes, { list: JS.thing, item: JS.other }) }) })
  stepTest(C, null, js, [], { need: word(C, p) })
  return true
}
// "If X cooks a food then X needs the recipe of the food.": what a doing needs. The if-part is one doing of X to a K; the
// then-part is X's need (a taught need verb) of a list of that K (the of-part's noun). Its step is that list as code, and
// keeps { verb, list, of } for the how-questions composed after it. false: not one
function needsLine(C, c, ifs, thens) {
  const p = doingIn(ifs), n = doingIn(thens)
  const needs = p !== undefined && n !== undefined && p.args[3] !== undefined && isNeed(C, n) && same(p.args[2], n.args[2])
  const of = needs && about(thens, DRS.relation, n.args[3]).find((r) => same(r.args[2], p.args[3])), list = of && kindOf(C, n.args[3]), kind = list && kindOf(C, p.args[3])
  if (!kind) return false
  useAll(C, c)
  stepTest(C, null, say(JS.each, { thing: JS.thing, body: listOf(C, JS.thing, list) }), [], { needs: { verb: word(C, p), list, of: kind } })
  return true
}
// 'If an action X needs a thing Y and Bigger does not have Y then Bigger says "... X ... Y ...".': a text Bigger says
// when a need is not met. The if-part has a taught need of a doing (X) for a thing (Y); the then-part is one saying of a
// quoted text, by the base Word of say. X and Y are the words of the line just after their nouns: in the text they stand
// for the doing and the thing. Its step is the saying as code, and keeps { text, doing, thing }. false: not one
function saysLine(C, c, ifs, thens) {
  const n = doingIn(ifs), s = doingIn(thens)
  const doing = n && objectOf(C, n.args[2]), thing = n && objectOf(C, n.args[3])
  if (!doing || !thing || s === undefined || !isNeed(C, n) || !isBase(C, s, LISTS.code.say) || s.args[3]?.f !== DRS.string) return false
  // the word the line names a noun's variable by: the one just after the noun
  const after = (o) => C.reading.tokens[placeOf(o)]
  useAll(C, c)
  const text = s.args[3].args[0]
  stepTest(C, null, say(JS.each, { thing: JS.thing, body: baseJs(C, LISTS.code.say, { value: value(text) }) }), [], { says: { text, doing: after(doing), thing: after(thing) } })
  return true
}
// 'The recipe of every burger has "Grill a patty.".': a text in a list a kind has (its of-part: every K). The line is an
// "every K" box whose then-part is the of-part, and the list has the quoted text, by the base Word of includes. Its step
// adds the text to that list of a K, as code, and keeps { kind, list, item }. false: not one
function kindListLine(C, top) {
  const every = top.find((x) => x.f === DRS.rule), has = doingIn(top)
  const k = every && conds(every.args[0])[0], of = every && conds(every.args[1])[0]
  const kind = k?.f === DRS.object && word(C, k)
  const list = kind && has?.args[3]?.f === DRS.string && isBase(C, has, LISTS.code.includes) && of?.f === DRS.relation && same(of.args[0], has.args[2]) && same(of.args[2], k.args[0]) && kindOf(C, has.args[2])
  if (!list) return false
  const item = has.args[3].args[0]
  for (const part of top) useAll(C, part)
  stepTest(C, null, say(JS.each, { thing: JS.thing, body: baseJs(C, LISTS.code.push, { list: listOf(C, JS.thing, list), item: value(item) }) }), [], { kindList: { kind, list, item } })
  return true
}
// is this kind the other kind, or under it, in the world?
function kindUnder(W, kind, parent) {
  for (let k = kind; k !== null && k !== undefined; k = W.world.kinds.get(k)) if (k === parent) return true
  return false
}
// "How does Bigger cook a burger?": the texts of the list the verb's taught need names, of the K (or a kind above it);
// when the list has none, the text the how page teaches for a need not met (saysLine), with its doing ("cook a burger",
// the words of the line from the verb to its object) and its thing ("burger recipe") put in. Worded by howTo; a verb with
// no taught need, or a how page with no text, uses nothing (so it is missing)
function howIn(C, cs, q) {
  const p = cs.find((x) => x.f === DRS.predicate && same(x.args[0], q.args[0]) && x.args[3] !== undefined), kind = p !== undefined && kindOf(C, p.args[3])
  const need = kind && taughtBy(C.W.words.value, (st) => st.needs).findLast((n) => n.verb === word(C, p) && kindUnder(C.W, kind, n.of))
  const how = C.W.lexicon.value.get(C.W.base.lines[DRS.how]), [text] = taughtBy(C.W.words.value.filter((w) => w.id === how?.word), (st) => st.says)
  if (!need || text === undefined) return
  for (const part of [q, ...partsOf([p]), objectOf(C, p.args[3])]) use(C, part)
  const items = taughtBy(C.W.words.value, (st) => st.kindList).filter((x) => x.kind === kind && x.list === need.list).map((x) => x.item)
  const filled = new Map([[text.doing, joinWords(C.reading.tokens.slice(placeOf(p) - 1, placeOf(objectOf(C, p.args[3]))))], [text.thing, say(PHRASES.partOf, { owner: kind, part: need.list })]])
  const gap = joinWords(split(text.text).map((t) => filled.get(t) ?? t))
  stepTest(C, null, value(items.join(JS.space)), [], { reply: { says: LISTS.replies.howTo, args: { gap: value(gap) } } })
}
// "A domestic animal is an animal.": a fact that is only "a K is a K", with adjectives before a noun, is such a kind line
// too (its parts are the if-part's thing and the rest); false: not one
function kindFact(C, top) {
  const be = top.find((t) => t.f === DRS.predicate && t.args[1] === DRS.be && t.args[3] !== undefined), x = be && objectOf(C, be.args[2])
  return x !== undefined && adjectiveKinds(C, top, top.filter((t) => same(t.args[0], x.args[0])), top.filter((t) => !same(t.args[0], x.args[0])), x)
}
// "Every dog is a domestic animal." / "Every living thing is a thing.": a kind line whose nouns have adjectives before them
// (by their place in the line). Each such noun with its adjectives (in the order APE gives them) is a kind of its own ("domestic animal"), under the
// noun, and the if-part's kind is under the then-part's. false: no adjective stands before its noun, or the line is not
// only "every K is a K" with adjectives
function adjectiveKinds(C, parts, ifs, thens, x) {
  const be = thens.find((t) => t.f === DRS.predicate && t.args[1] === DRS.be && same(t.args[2], x?.args[0]) && objectOf(C, t.args[3]) !== undefined)
  const sides = [[x, ifs], [be && objectOf(C, be.args[3]), thens.filter((t) => t !== be)]]
  // a side's adjectives, when each stands before its noun and the side says nothing else (none: the line is not "is a K")
  const before = ([o, cs]) => {
    const props = cs.filter((t) => t !== o)
    return o !== undefined && props.every((t) => t.f === DRS.property && same(t.args[0], o.args[0]) && placeOf(t) < placeOf(o) && word(C, t) !== null) ? props : null
  }
  const adjs = sides.map(before)
  if (adjs.includes(null) || adjs.every((a) => a.length === 0) || word(C, x) === null || kindOf(C, be.args[3]) === null) return false
  for (const part of parts) useAll(C, part)
  const kinds = sides.map(([o], i) => [...adjs[i].map((t) => word(C, t)), word(C, o)].join(JS.space))
  const made = kinds.map((kind, i) => [kind, word(C, sides[i][0])]).filter((pair, i) => adjs[i].length > 0)
  for (const [kind] of made) step(C, AT.newKind, [value(kind)])
  const under = [...made, [kinds[0], kinds[1]]].filter(([kind, parent], i, all) => kind !== parent && all.findIndex((other) => other[0] === kind && other[1] === parent) === i)
  for (const [kind, parent] of under) step(C, AT.kindOf, [value(kind), value(parent)])
  return true
}

// ---- The list model, on a base wiki (LISTS): a place's things are in its named lists, which a taught list sense names ----

// what the kept lines of these Words teach, in teaching order, by one field of their steps (field gives it, or undefined for
// a step with none): a taught list sense, need, kind list, or said text
function taughtBy(words, field) {
  return words.flatMap((w) => w.article.statements).sort((a, b) => a.order - b.order).flatMap((s) => s.code.steps.map(field).filter((x) => x !== undefined))
}
// the list senses the kept lines teach, in teaching order: [{ way, verb, list }] (way: the preposition by which a "be" line
// reaches the list, or null; verb: the verb that reaches it, or null; list: the noun of the place's list)
export function listSenses(W) {
  return taughtBy(W.words.value, (st) => st.sense)
}
// does this wiki have the list model: a base with a Word for each code row LISTS names?
function listModel(W) {
  return W.base !== null && Object.values(LISTS.code).every((entry) => [...W.base.code.values()].some((c) => c.entry === entry))
}
// is this part's Word the base Word with this jstranslator entry?
function isBase(C, part, entry) {
  const found = C.W.lexicon.value.get(word(C, part))
  return found !== undefined && C.W.base?.code.get(found.word)?.entry === entry
}
// JavaScript of the base Word with this jstranslator entry: its code row with these values by their args (the entry is
// noted in the step's base)
function baseJs(C, entry, args) {
  C.base.push(entry)
  return say({ says: [...C.W.base.code.values()].find((c) => c.entry === entry).code }, args)
}
// a place's list as JavaScript: the place's part by the list's noun when it has it, else a new empty list set as that part
function listOf(C, place, list) {
  const args = { owner: place, part: value(list) }
  return say(JS.choose, { test: baseJs(C, LISTS.code.own, args), yes: baseJs(C, LISTS.code.member, args), no: baseJs(C, LISTS.code.assign, { ...args, value: baseJs(C, LISTS.code.empty, {}) }) })
}
// does a place's list have a thing, as JavaScript
function listHas(C, place, list, thing) {
  return baseJs(C, LISTS.code.includes, { list: listOf(C, place, list), item: thing })
}
// a thing put in a place's list (it has it already, or it is added), or taken out of it (not), as JavaScript
function listChange(C, place, list, thing, not) {
  if (not) return baseJs(C, LISTS.code.filter, { list: listOf(C, place, list), item: thing })
  return [listHas(C, place, list, thing), baseJs(C, LISTS.code.push, { list: listOf(C, place, list), item: thing })].join(JS.or)
}
// of these modifiers of a "be", the first whose preposition has a list sense: [the modifier, the sense], or undefined
function byWay(C, mods) {
  return mods.map((m) => [m, C.senses.find((x) => x.way === m.args[1])]).find(([, x]) => x !== undefined)
}
// the list sense of a verb: [null, the sense], or undefined
function byVerb(C, predicate) {
  const sense = C.senses.find((x) => x.verb !== null && x.verb === word(C, predicate))
  return sense === undefined ? undefined : [null, sense]
}
// "If a thing is in a place then the inside of the place has the thing." / "If X contains a thing then the inside of X has
// the thing.", on a base wiki with the list model: a list sense. The if-part is a thing at a place by a preposition (or a
// verb from the place to the thing); the then-part is that the place's list (the of-part's noun) has the thing, by the base
// Word of includes. Its step is that test as code, and keeps the sense for the lines composed after it. false: not one
function listSense(C, c, ifs, thens) {
  if (!listModel(C.W)) return false
  const have = thens.find((t) => t.f === DRS.predicate && t.args[3] !== undefined && isBase(C, t, LISTS.code.includes))
  const of = have === undefined ? undefined : about(thens, DRS.relation, have.args[2])[0], list = of === undefined ? null : kindOf(C, have.args[2])
  if (list === null) return false
  const owner = of.args[2], item = have.args[3]
  const be = ifs.find((x) => x.f === DRS.predicate && x.args[1] === DRS.be && same(x.args[2], item) && x.args[3] === undefined)
  const m = be === undefined ? undefined : about(ifs, DRS.modifier, be.args[0]).find((x) => same(x.args[2], owner))
  const verb = ifs.find((x) => x.f === DRS.predicate && x.args[1] !== DRS.be && same(x.args[2], owner) && same(x.args[3], item))
  if (m === undefined && verb === undefined) return false
  for (const part of [c, have, of, objectOf(C, have.args[2]), objectOf(C, item), objectOf(C, owner), m === undefined ? verb : be, m]) if (part !== undefined) use(C, part)
  const js = say(JS.each, { thing: JS.thing, body: say(JS.each, { thing: JS.other, body: listHas(C, JS.other, list, JS.thing) }) })
  stepTest(C, null, js, [], { sense: { way: m?.args[1] ?? null, verb: m === undefined ? word(C, verb) : null, list } })
  return true
}
// "N is in M" (a "be" by a list sense), or "M contains N" (a verb by one), in a box that is tested: the place's list has the
// thing; the reply a question that is only this test is worded by (isIn, or holds for a verb). Every noun of a tested box
// is bound before (tests), so N and M each have a value
function listTest(C, c, [m, sense], env) {
  const thing = term(C, m === null ? c.args[3] : c.args[2], env, NOUN_TERMS.place), place = term(C, m === null ? c.args[2] : m.args[2], env, NOUN_TERMS.place)
  use(C, c)
  if (m !== null) use(C, m)
  const js = listHas(C, place, sense.list, thing)
  C.said = { js, reply: { says: m === null ? LISTS.replies.holds : LISTS.replies.isIn, args: { thing, place, way: value(m === null ? sense.verb : sense.way) } } }
  return js
}
// "What is in M?", by a list sense: the place's list, worded by whatIn
function whatIn(C, q, be, [m, sense]) {
  const place = term(C, m.args[2], new Map(), NOUN_TERMS.place)
  if (place === null) return
  for (const part of [q, be, m]) use(C, part)
  stepTest(C, null, listOf(C, place, sense.list), [], { reply: { says: LISTS.replies.whatIn, args: { place, way: value(sense.way) } } })
}
// "How many Ks are in M?", by a list sense: how many of the things in the place's list are Ks, worded by countIn ("a M" is
// no place: then nothing is used)
function countIn(C, q, [be, m, sense]) {
  const place = term(C, m.args[2], new Map(), NOUN_TERMS.place), kind = kindOf(C, q.args[0])
  if (place === null) return
  for (const part of [q, be, m, objectOf(C, q.args[0])]) use(C, part)
  const those = say(JS.filter, { list: listOf(C, place, sense.list), thing: JS.other, body: baseJs(C, LISTS.code.instance, { thing: JS.other, kind: value(kind) }) })
  stepTest(C, null, baseJs(C, LISTS.code.length, { list: those }), [], { reply: { says: LISTS.replies.countIn, args: { place, way: value(sense.way), kind: value(kind) } } })
}

// "Where is N?", by the list senses with a way: every thing whose list holds N, each with that way (the things of the
// world, by their base code), worded by whereIs ("a M" is no thing: then nothing is used)
function whereIn(C, q, be) {
  const thing = term(C, be.args[2], new Map(), NOUN_TERMS.place)
  if (thing === null) return
  for (const part of [q, be]) use(C, part)
  const lists = C.senses.filter((x) => x.way !== null).map((x) => {
    const holding = say(JS.filter, { list: allThings(C), thing: JS.other, body: listHas(C, JS.other, x.list, thing) })
    return say(JS.spreadOne, { list: say(JS.pairs, { list: holding, thing: JS.other, way: value(x.way) }) })
  })
  stepTest(C, null, say(JS.spread, { lists: lists.join(JS.comma) }), [], { reply: { says: LISTS.replies.whereIs, args: { thing } } })
}
// every thing of the world, as JavaScript: on a base wiki with the list model, the thing Word's code (the world's things,
// by the base row that lists a Map's keys); else thingsAt with no way, place or kind
function allThings(C) {
  if (listModel(C.W)) return baseJs(C, LISTS.code.things, { world: JS.world })
  return call(AT.thingsAt, [String(null), String(null), String(null)])
}

// "N is in M." / "N is not in M." by a list sense: base code that puts N in M's list, or takes it out (none when N or M is
// no value)
function saysInList(C, be, [m, sense], env, not) {
  const subject = term(C, be.args[2], env, NOUN_TERMS.subject), place = term(C, m.args[2], env, NOUN_TERMS.place)
  if (subject === null || place === null) return []
  use(C, be)
  use(C, m)
  return [[null, listChange(C, place, sense.list, subject, not)]]
}
// is there a kept lesson of this verb (the verb is then done by its lessons)?
function hasLessons(C, verb) {
  return C.W.words.value.some((w) => w.article.statements.some((s) => s.code.steps.some((st) => st.atom === AT.lesson && JSON.parse(st.args[2]) === verb)))
}
// "N Vs X in M ...": N does the verb by its lessons, with the parts as data: the object (LESSON.object) and each preposition's
// place; in a lesson's then-part the ways come from the lesson's own (LESSON.ways), else from what the person chose
function doing(C, cs, c, env) {
  const [event, , s, o] = c.args, entries = []
  use(C, c)
  if (o !== undefined) entries.push([LESSON.object, term(C, o, env, NOUN_TERMS.place)])
  for (const m of about(cs, DRS.modifier, event)) entries.push([word(C, use(C, m)), term(C, m.args[2], env, NOUN_TERMS.place)])
  const parts = say(JS.block, { body: entries.map(([key, v]) => say(JS.entry, { key: value(key), value: v })).join(JS.comma) })
  return [AT.does, [term(C, s, env, NOUN_TERMS.place), value(word(C, c)), parts, C.lesson ? LESSON.ways : value(C.choices.ways ?? {})]]
}
// "... is not ADJ." / "... is not a K." / "... is not in M.": the adjective set to false, or not that kind, or not at M
function saysNot(C, c, env) {
  const inner = conds(c.args[0]), be = inner.find((x) => x.f === DRS.predicate && x.args[1] === DRS.be)
  if (be !== undefined && be.args[3] === undefined) {
    const at = saysAt(C, inner, be, env, true)
    if (at.length > 0) use(C, c)
    return at
  }
  const subject = be === undefined ? null : term(C, be.args[2], env, NOUN_TERMS.subject)
  if (subject === null) return []
  const p = about(inner, DRS.property, be.args[3])[0], o = objectOf(C, be.args[3])
  use(C, c)
  use(C, be)
  if (p !== undefined) return [[AT.setIs, [subject, value(word(C, use(C, p))), String(false)]]]
  use(C, o)
  return [[AT.notA, [subject, value(kindOf(C, be.args[3]))]]]
}

// a box that is tested (an if-part, a question), as one JavaScript test: each noun not bound yet is "some thing that ..."
function tests(C, cs, env) {
  for (const c of cs) if (c.f === DRS.predicate && c.args[1] === DRS.be && c.args[3] !== undefined && !env.has(c.args[3].var)) {
    const s = term(C, c.args[2], env, NOUN_TERMS.place)
    if (s === null) continue
    env.set(c.args[3].var, s)
    use(C, c)
  }
  const sensed = new Set(cs.filter((c) => c.f === DRS.predicate && c.args[1] !== DRS.be && senseOf(C, c, c.args[3], modifierOf(cs, c.args[0])?.args[1]) !== undefined).map((c) => c.args[3].var))
  const open = cs.find((c) => c.f === DRS.object && !env.has(c.args[0].var) && !sensed.has(c.args[0].var))
  if (open !== undefined) {
    C.n = C.n + 1
    const name = [JS.other, C.n].join("")
    return call(AT.some, [say(JS.each, { thing: name, body: tests(C, cs, new Map([...env, [open.args[0].var, name]])) })])
  }
  const out = []
  for (const c of cs) {
    const [a0, a1, a2, a3, a4] = c.args
    if (c.f === DRS.object && env.has(a0.var) && use(C, c).args[1] !== DRS.something) out.push(call(AT.isKind, [env.get(a0.var), value(word(C, c))]))
    if (c.f === DRS.property && env.has(a0.var)) out.push(say(JS.isTrue, { value: call(AT.is, [env.get(a0.var), value(word(C, use(C, c)))]) }))
    if (c.f === DRS.relation) out.push(call(AT.related, [env.get(use(C, c).args[0].var), value(kindOf(C, a0)), env.get(a2.var)]))
    if (c.f === DRS.not) {
      C.neg = true
      out.push(call(AT.not, [tests(C, conds(use(C, c).args[0]), new Map(env))]))
    }
    if (c.f === DRS.rule) out.push(everyTest(C, use(C, c), env))
    if (c.f !== DRS.predicate || (a1 === DRS.be && a3 !== undefined)) continue
    const listed = a1 === DRS.be ? byWay(C, about(cs, DRS.modifier, a0)) : byVerb(C, c)
    if (listed !== undefined) {
      out.push(listTest(C, c, listed, env))
      continue
    }
    const m = modifierOf(cs, a0), sense = m === undefined ? undefined : senseOf(C, a1 === DRS.be ? null : c, a3, m.args[1])
    const subject = term(C, a2, env, NOUN_TERMS.place)
    if (sense !== undefined) {
      use(C, c)
      use(C, m)
      if (a1 !== DRS.be) use(C, objectOf(C, a3))
      out.push(call(sense.asks, [subject, value(sense.preposition), term(C, m.args[2], env, NOUN_TERMS.place)]))
      continue
    }
    if (a1 === DRS.be) continue
    use(C, c)
    out.push(call(AT.related, [subject, value(word(C, c)), ...[a3, a4].filter((t) => t !== undefined).map((t) => term(C, t, env, NOUN_TERMS.place))]))
  }
  return out.join(JS.and) || JS.yes
}

// "every K ..." or "no K" inside a box that is tested ("If a place contains no thing then ..."): for all things y, the
// if-part's K is not y, or the then-part holds for y (a "no" is a then-part with "not")
function everyTest(C, c, env) {
  const ifs = conds(c.args[0]), o = ifs.find((x) => x.f === DRS.object)
  C.n = C.n + 1
  const name = [JS.other, C.n].join(""), inner = new Map([...env, [o.args[0].var, name]])
  const body = call(AT.either, [call(AT.not, [tests(C, ifs, inner)]), tests(C, conds(c.args[1]), inner)])
  return call(AT.all, [allThings(C), say(JS.each, { thing: name, body })])
}
// is a command's doing done by a name whose verb has kept lessons?
function byLessons(C, c) {
  const p = conds(c.args[0]).find((x) => x.f === DRS.predicate)
  return p !== undefined && p.args[2].f === DRS.named && hasLessons(C, word(C, p))
}
// "Bigger, put two cups in the box!": an action. One doing (does) for each thing it is done to, each by its name (thingsOf),
// with the places as in a doing and the ways the person chose; Bigger does it only after the Yes. The line's action is its
// doer and verb (null for a line that is no action)
function action(C, c) {
  const cs = conds(use(C, c).args[0]), p = cs.find((x) => x.f === DRS.predicate), [event, , s, o] = use(C, p).args
  const places = about(cs, DRS.modifier, event).map((m) => [word(C, use(C, m)), term(C, m.args[2], new Map(), NOUN_TERMS.place)])
  for (const thing of thingsOf(C, o, s.args[0], word(C, p))) {
    const parts = say(JS.block, { body: [[LESSON.object, thing], ...places].map(([key, v]) => say(JS.entry, { key: value(key), value: v })).join(JS.comma) })
    step(C, AT.does, [value(use(C, s).args[0]), value(word(C, p)), parts, value({ ...C.choices.ways })])
  }
  C.action = { doer: s.args[0], verb: word(C, p) }
}
// the things an action is done to, as values: the one the line names, "the K" (theOne), or as many as the line says
// ("two cups", "a cup": APE's count) of the things the person chose (choices.many); while fewer are chosen, whichThings
// asks for them (Bigger never picks); a count that is not exact ("some cups", "at least two cups") is not used, so it is
// missing: Bigger does not choose how many
function thingsOf(C, o, doer, verb) {
  if (o.f === DRS.named) return [value(use(C, o).args[0])]
  const one = term(C, o, new Map(), NOUN_TERMS.place)
  if (one !== null) return [one]
  const ob = objectOf(C, o), kind = kindOf(C, o), count = ob.args[5], chosen = C.choices.many?.[kind] ?? []
  if (ob.args[4] !== DRS.exactly) return []
  if (chosen.length < count) fail(ERRORS.whichThings, { doer, verb, kind, count, chosen, have: chosen.length })
  use(C, ob)
  return chosen.map(value)
}
// a thing a plan or a command speaks of, as data: its noun, its checks (CHECKS), its of-part and its preposition parts
function describe(C, cs, t, seen) {
  if (t.f === DRS.named) return use(C, t).args[0]
  const k = kindOf(C, t), d = { kind: k, checks: Object.keys(CHECKS).filter((c) => CHECKS[c].noun === k) }
  if (seen.has(t.var)) return d
  seen.add(t.var)
  use(C, objectOf(C, t))
  for (const r of about(cs, DRS.relation, t)) d.of = describe(C, cs, use(C, r).args[2], seen)
  for (const be of cs.filter((c) => c.f === DRS.predicate && c.args[1] === DRS.be && c.args[3] === undefined && same(c.args[2], t))) {
    use(C, be)
    for (const m of about(cs, DRS.modifier, be.args[0])) {
      const prep = word(C, use(C, m))
      d[prep] = describe(C, cs, m.args[2], seen)
      if (CHECKS.isAbout.preposition === prep) d.checks.push(AT.isAbout)
    }
  }
  return d
}
// "N should V ..." / "N, V ...!": one step of a plan, on a run R, with what it is done to as data
function plan(C, c) {
  const cs = conds(c.args[0]), rule = cs.find((c) => c.f === DRS.rule)
  const all = rule === undefined ? cs : [...conds(rule.args[0]), ...conds(rule.args[1])]
  const p = all.find((c) => c.f === DRS.predicate && c.args[2].f === DRS.named)
  if (p === undefined) return
  use(C, c)
  if (rule !== undefined) use(C, rule)
  use(C, p)
  const doer = use(C, p.args[2]).args[0], what = describe(C, all, p.args[3], new Set())
  const shape = rule === undefined ? what : { every: what }
  for (const m of about(all, DRS.modifier, p.args[0])) shape[word(C, use(C, m))] = describe(C, all, m.args[2], new Set([p.args[3].var]))
  step(C, AT.step, [value(doer), value(word(C, p)), value(shape)], {}, JS.run)
}
// "N can V a K.": N gets the action of the ACTIONS row for that verb and noun
function ability(C, c) {
  const cs = conds(c.args[0]), p = cs.find((c) => c.f === DRS.predicate)
  if (p === undefined) return abilityOverEvery(C, c, cs)
  const row = Object.values(ACTIONS).find((r) => r.verb === word(C, p) && r.object === kindOf(C, p.args[3]))
  if (row === undefined) return abilityByLessons(C, c, cs, p)
  if (p.args[2].f !== DRS.named) return
  use(C, c)
  use(C, p)
  use(C, objectOf(C, p.args[3]))
  step(C, AT.able, [value(use(C, p.args[2]).args[0]), value(row.verb), value(row.atom)])
}
// the gaps of a doing: the noun of its object (under this key: LESSON.object, or LESSON.every) with its own parts
// (partsOfThing), and of each preposition's place, all used; null when a noun or a preposition has no single Word
function gapsOf(C, cs, p, key = LESSON.object) {
  const mods = about(cs, DRS.modifier, p.args[0]).map((m) => [word(C, m), m.args[2], [m]])
  const object = p.args[3] === undefined ? [] : [[key, p.args[3], []], ...partsOfThing(C, cs, p.args[3])]
  const all = [...object, ...mods]
  if (all.some(([k, t]) => k === null || kindOf(C, t) === null)) return null
  for (const [, , parts] of [...mods, ...object]) for (const part of parts) use(C, part)
  for (const [, t] of all) use(C, objectOf(C, t))
  return Object.fromEntries(all.map(([k, t]) => [k, kindOf(C, t)]))
}
// the parts a thing has in a box, each as [its key, the other thing, the parts of the DRS that say it]: its of-part ("a pass
// of a loop": the relation's own word) and where it is ("every thing that is in a place": the preposition's word)
function partsOfThing(C, cs, t) {
  const ofs = about(cs, DRS.relation, t).map((r) => [r.args[1], r.args[2], [r]])
  const bes = cs.filter((c) => c.f === DRS.predicate && c.args[1] === DRS.be && c.args[3] === undefined && same(c.args[2], t))
  return [...ofs, ...bes.flatMap((be) => about(cs, DRS.modifier, be.args[0]).map((m) => [word(C, m), m.args[2], [be, m]]))]
}
// "N can V a K in a K." for a verb with no ACTIONS row: N can do it, by the verb's lessons (canBy), with its gaps as data
function abilityByLessons(C, c, cs, p) {
  if (p.args[2].f !== DRS.named) return
  const gaps = gapsOf(C, cs, p)
  if (gaps === null) return
  use(C, c)
  use(C, p)
  step(C, AT.canBy, [value(use(C, p.args[2]).args[0]), value(word(C, p)), value(gaps)])
}
// "N can V every K (that is in a K | of a K).": the can-box has an "every" box whose then-part is N's doing of that K, for a
// verb with no ACTIONS row (any other part of the box is left unused, so it is missing). N can do it by the verb's lessons (canBy); its gaps say every K (LESSON.every) and the K's parts
function abilityOverEvery(C, c, cs) {
  const [found] = cs.filter((x) => x.f === DRS.rule).flatMap((every) => conds(every.args[1])
    .filter((x) => x.f === DRS.predicate && word(C, x) !== null && x.args[2].f === DRS.named && conds(every.args[0]).some((o) => o.f === DRS.object && same(o.args[0], x.args[3])))
    .map((p) => [every, p]))
  if (found === undefined || Object.values(ACTIONS).some((r) => r.verb === word(C, found[1]))) return
  const [every, p] = found, gaps = gapsOf(C, [...conds(every.args[0]), ...conds(every.args[1])], p, LESSON.every)
  if (gaps === null) return
  use(C, c)
  use(C, every)
  use(C, p)
  step(C, AT.canBy, [value(use(C, p.args[2]).args[0]), value(word(C, p)), value(gaps)])
}
// "If N Vs a K in a K then ... .": a lesson of the verb. Its gaps are the doing's object and prepositions; the then-part
// (states and other doings) is composed with each gap's value by its part's name (LESSON.values), and the ways chosen passed
// on. "If X Vs ..." (X a variable, or "something") is a lesson for any doer (null): its doer is a value of its own
// (LESSON.doer), so the then-part can say what X does
function lesson(C, c, ifs, thens, p) {
  const gaps = gapsOf(C, ifs, p)
  if (gaps === null) return
  const anyone = p.args[2].f !== DRS.named
  if (anyone) C.doer = p.args[2]
  const vars = new Map([[p.args[3].var, LESSON.object], ...(anyone ? [[p.args[2].var, LESSON.doer]] : []), ...about(ifs, DRS.modifier, p.args[0]).map((m) => [m.args[2].var, word(C, m)])])
  const env = new Map([...vars].map(([v, key]) => [v, say(JS.part, { values: LESSON.values, key: value(key) })]))
  C.lesson = true
  const pieces = says(C, thens, env)
  if (pieces.length === 0) return
  use(C, c)
  use(C, p)
  const then = say(JS.lesson, { values: LESSON.values, ways: LESSON.ways, body: pieces.map(codeOf).join(JS.then) })
  step(C, AT.lesson, [value(C.reading.line), anyone ? value(null) : value(use(C, p.args[2]).args[0]), value(word(C, p)), value(gaps), then])
  if (anyone) use(C, objectOf(C, p.args[2]))
}
// "Every X ... ." / "If ... then ... .": a kind under a kind (kindOf), a kind's can (canKind), and a rule for the rest.
// An if-part that is a doing by a name (or by X, anyone), whose then-part speaks of what is done, is a lesson instead. A rule has one thing x;
// a then-part that names one more thing of the if-part is a rule of two things (pairRule); more than that has no row, so
// nothing of it is used.
function rule(C, c) {
  const ifs = conds(c.args[0]), thens = conds(c.args[1])
  if (listSense(C, c, ifs, thens)) return
  if (C.W.base !== null && (needLine(C, c, ifs, thens) || needsLine(C, c, ifs, thens) || saysLine(C, c, ifs, thens))) return
  const doer = ifs.find((p) => p.f === DRS.predicate && p.args[1] !== DRS.be && (p.args[2].f === DRS.named || objectOf(C, p.args[2])?.args[1] === DRS.something) && p.args[3] !== undefined && JSON.stringify(thens).includes(JSON.stringify(p.args[3])))
  if (doer !== undefined) return lesson(C, c, ifs, thens, doer)
  const x = ifs.find((o) => o.f === DRS.object && JSON.stringify(thens).includes(JSON.stringify(o.args[0])))
  const env = new Map(x === undefined ? [] : [[x.args[0].var, JS.thing]])
  const simple = ifs.length === 1 && x !== undefined
  const others = ifs.filter((o) => o.f === DRS.object && o !== x && JSON.stringify(thens).includes(JSON.stringify(o.args[0])))
  if (others.length === 1) return pairRule(C, c, ifs, thens, x, others[0])
  if (others.length > 0) return
  if (C.W.base !== null && adjectiveKinds(C, [c], ifs, thens, x)) return
  use(C, c)
  const be = thens.find((t) => t.f === DRS.predicate && t.args[1] === DRS.be && same(t.args[2], x?.args[0]) && objectOf(C, t.args[3]) !== undefined)
  if (simple && be !== undefined) {
    use(C, x)
    use(C, objectOf(C, be.args[3]))
    step(C, AT.kindOf, [value(word(C, x)), value(kindOf(C, be.args[3]))])
  }
  // "Every K can V a K.": the doing in the can-box is the thing's, done to something (one done to nothing is not)
  const can = simple ? thens.find((t) => t.f === DRS.can) : undefined, inner = can === undefined ? [] : conds(can.args[0])
  const p = inner.find((t) => t.f === DRS.predicate && same(t.args[2], x.args[0]) && t.args[3] !== undefined)
  if (p !== undefined) {
    use(C, can)
    use(C, x)
    use(C, p)
    step(C, AT.canKind, [value(word(C, x)), value(word(C, p)), value(describe(C, inner, p.args[3], new Set()))])
  }
  const pieces = says(C, thens, env, be)
  if (pieces.length === 0) return
  const when = tests(C, ifs, new Map(env))
  const then = say(JS.block, { body: pieces.map(codeOf).join(JS.then) })
  const values = [value(C.reading.line), say(JS.test, { thing: JS.thing, body: when }), say(JS.test, { thing: JS.thing, body: then }), String(C.neg), String(x === undefined)]
  step(C, AT.rule, values, setups(C, ifs, x))
}
// "If a thing is in a place then the place contains the thing.": a rule of two things. It is a rule of x (the first thing)
// whose if-part holds for x with some other thing; its then-part, for each thing y (JS.other) that the if-part holds for
// with x, is the then-part said of x and y. The cases are a rule's own (setups)
function pairRule(C, c, ifs, thens, x, y) {
  const env = new Map([[x.args[0].var, JS.thing], [y.args[0].var, JS.other]])
  const pieces = says(C, thens, env)
  if (pieces.length === 0) return
  use(C, c)
  const when = tests(C, ifs, new Map([[x.args[0].var, JS.thing]])), pair = tests(C, ifs, new Map(env))
  const body = pieces.map(codeOf).join(JS.then), all = allThings(C)
  const then = say(JS.test, { thing: JS.thing, body: call(AT.each, [all, say(JS.pair, { thing: JS.other, test: pair, body })]) })
  step(C, AT.rule, [value(C.reading.line), say(JS.test, { thing: JS.thing, body: when }), then, String(C.neg), String(false)], setups(C, ifs, x))
}
// the two cases of a rule, as JavaScript that sets them up on a copy of the world: a new thing x that meets the if-part,
// and one that misses it (it does what a "not" says it does not; else it lacks the if-part's last part; else it is of
// another kind; a rule with no x misses with nothing set up). An x that is "something" (a variable) is made of a kind no
// line names. The if-part's other things are the one of their kind,
// made the first time (NOUN_TERMS.subject). Composing the cases uses no part of the line, so the parts used are put back.
function setups(C, ifs, x) {
  const kept = [new Set(C.used), C.pending, C.n]
  const fresh = value(RUN.fresh), env = new Map(), other = [call(AT.newKind, [value(RUN.other)]), call(AT.create, [value(RUN.other), fresh])]
  for (const o of partsOf(ifs).filter((c) => c.f === DRS.object)) env.set(o.args[0].var, o === x ? fresh : call(NOUN_TERMS.subject, [value(word(C, o)), String(null), String(null)]))
  // the JavaScript that makes these if-parts true for x and the other things
  const make = (cs) => {
    const own = x === undefined || !cs.includes(x) ? [] : x.args[1] === DRS.something ? other : [call(AT.create, [value(word(C, x)), fresh])]
    const props = cs.filter((c) => c.f === DRS.property).map((p) => call(AT.setIs, [env.get(p.args[0].var), value(word(C, p)), JS.yes]))
    const rels = cs.filter((c) => c.f === DRS.relation).map((r) => call(AT.relate, [env.get(r.args[0].var), value(kindOf(C, r.args[0])), env.get(r.args[2].var)]))
    return [...own, ...props, ...rels, ...says(C, cs.filter((c) => c.f !== DRS.not), env).map(codeOf)]
  }
  const not = ifs.find((c) => c.f === DRS.not), last = ifs.findLast((c) => c.f === DRS.property || c.f === DRS.predicate)
  const meets = make(ifs)
  const lacking = last === undefined ? null : ifs.filter((c) => c !== last && !(c.f === DRS.modifier && same(c.args[0], last.args[0])))
  const misses = x === undefined ? [] : not !== undefined ? [...meets, ...make(conds(not.args[0]))] : lacking !== null ? make(lacking) : other
  ;[C.used, C.pending, C.n] = kept
  return { meets, misses }
}
// "Is N ...?" / "What does N V?" / "What is N's P?" / "Where is N?": settle the rules, then the test (or the things N Vs, or N's P)
function question(C, box) {
  const cs = conds(box), q = cs.find((c) => c.f === DRS.query), p = cs.find((c) => c.f === DRS.predicate && same(c.args[3], q?.args[0]))
  const be = cs.find((c) => c.f === DRS.predicate && c.args[1] === DRS.be && same(c.args[2], q?.args[0]))
  const owner = be === undefined ? undefined : about(cs, DRS.relation, be.args[3])[0]
  step(C, AT.settle, [])
  if (q?.args[1] === DRS.how && C.W.base !== null) return howIn(C, cs, q)
  if (q?.args[1] === DRS.howMany) return count(C, cs, q)
  const listed = be === undefined || be.args[3] !== undefined ? undefined : byWay(C, about(cs, DRS.modifier, be.args[0]))
  if (listed !== undefined && q.args[1] === DRS.what) return whatIn(C, q, be, listed)
  // "Where is N?": the query is the "be" itself (its event), which has no object
  const at = cs.find((c) => c.f === DRS.predicate && c.args[1] === DRS.be && same(c.args[0], q?.args[0]) && c.args[3] === undefined)
  if (at !== undefined && q.args[1] === DRS.where && listModel(C.W)) return whereIn(C, q, at)
  if (owner !== undefined) {
    use(C, q)
    use(C, be)
    use(C, owner)
    use(C, objectOf(C, be.args[3]))
    step(C, AT.get, [term(C, owner.args[2], new Map(), NOUN_TERMS.place), value(kindOf(C, be.args[3]))])
    return
  }
  if (p !== undefined) {
    use(C, q)
    use(C, p)
    step(C, AT.relatedTo, [term(C, p.args[2], new Map(), NOUN_TERMS.place), value(word(C, p))])
    return
  }
  const test = tests(C, cs, new Map())
  if (C.said?.js === test) return stepTest(C, null, test, [], { reply: C.said.reply })
  stepTest(C, Object.keys(AT).find((k) => test.startsWith(call(k, [], JS.world).slice(0, -2))), test)
}

// "How many Ks are in|on|under M?": how many of the things that way at M (thingsAt, by the SENSES row of the preposition)
// are Ks (howMany). A count asked some other way, or of "a M", is not used, so it is missing
function count(C, cs, q) {
  const found = cs.filter((c) => c.f === DRS.predicate && c.args[1] === DRS.be && c.args[3] === undefined && same(c.args[2], q.args[0]))
    .flatMap((be) => about(cs, DRS.modifier, be.args[0]).map((x) => [be, x]))
  const listed = found.map(([be, x]) => [be, x, C.senses.find((s) => s.way === x.args[1])]).find(([, , s]) => s !== undefined)
  if (listed !== undefined) return countIn(C, q, listed)
  const m = found.find(([, x]) => senseOf(C, null, undefined, x.args[1]) !== undefined)
  const place = m === undefined ? null : term(C, m[1].args[2], new Map(), NOUN_TERMS.place)
  if (place === null) return
  for (const part of [q, ...m, objectOf(C, q.args[0])]) use(C, part)
  step(C, AT.howMany, [call(AT.thingsAt, [value(senseOf(C, null, undefined, m[1].args[1]).preposition), place, value(kindOf(C, q.args[0]))])])
}
// compose a read line on this wiki: its steps and its JavaScript, or notComposed with every part that no step used
export function composeLine(W, reading, choices = {}) {
  return attempt(() => {
    const C = start(W, reading, choices), top = conds(reading.drs)
    const facts = [], listed = (W.base !== null && kindListLine(C, top)) || kindFact(C, top)
    for (const c of listed ? [] : top) {
      if (c.f === DRS.rule) rule(C, c)
      if (c.f === DRS.can) ability(C, c)
      if (c.f === DRS.command && byLessons(C, c)) action(C, c)
      else if (c.f === DRS.should || c.f === DRS.command) plan(C, c)
      if (c.f === DRS.question) question(C, use(C, c).args[0])
      if (![DRS.rule, DRS.can, DRS.should, DRS.command, DRS.question].includes(c.f)) facts.push(c)
    }
    for (const piece of says(C, facts, new Map())) stepOf(C, piece)
    const missing = C.all.filter((p) => !C.used.has(p)).map((p) => partName(C, p))
    if (missing.length > 0) fail(ERRORS.notComposed, { list: missing.join(READING.listJoiner), missing, steps: C.steps })
    return { line: reading.line, steps: C.steps, js: C.steps.map((s) => s.js).join(JS.line), missing, action: C.action }
  })
}
// the Word a line defines, by the line's form, or null when it is a fact or a rule: "Every X is ..." (an if-part of one noun)
// defines the noun X, "Every A thing is ..." (one noun and one adjective) the adjective A, and "If X Vs ... then ..." (one
// verb in the if-part, other than "is", whose subject is a variable or "something") the verb V. Any other if-then line is
// a rule ("If a thing is in a place then the place contains the thing." stays a rule, as its if-verb is "is"); a form
// whose part has no Word ("Everything is ...": APE's own "something") defines nothing
export function definitionOf(W, reading) {
  const top = conds(reading.drs)
  if (top.length !== 1 || top[0].f !== DRS.rule) return null
  const C = start(W, reading, {}), cs = conds(top[0].args[0])
  // the if-part's conditions of one kind
  const of = (f) => cs.filter((c) => c.f === f)
  const [p] = of(DRS.predicate), verb = of(DRS.predicate).length === 1 && p.args[1] !== DRS.be && objectOf(C, p.args[2])?.args[1] === DRS.something
  const adjective = cs.length === 2 && of(DRS.property).length === 1 && of(DRS.object).length === 1
  const part = verb ? p : adjective ? of(DRS.property)[0] : cs.length === 1 ? cs[0] : null, defined = part === null ? null : word(C, part)
  return defined === null ? null : W.lexicon.value.get(defined).word
}
// a part's place in the line: the word APE read it at (counted from 1)
function placeOf(p) {
  return Number(p.at.slice(p.at.indexOf(DRS.at) + DRS.at.length))
}
// the Words a definition's then-part uses, in the order the line says them (by the place APE gives each part): what the
// reading loop follows from the Word it defines. A part with no Word (a name, APE's own word) leads nowhere
export function leadsOf(W, reading) {
  const C = start(W, reading, {}), then = conds(reading.drs)[0].args[1]
  const parts = partsOf(conds(then)).filter((p) => PARTS[p.f]?.types.length > 0).sort((a, b) => placeOf(a) - placeOf(b))
  return [...new Set(parts.map((p) => word(C, p)).filter((w) => W.lexicon.value.has(w)).map((w) => W.lexicon.value.get(w).word))]
}
// the kind of question a read line asks, by its query ("how", "what" ...), or the line's kind when it asks none: a base wiki
// whose lines name a page for it starts a question of that kind there (the reading loop)
export function askedBy(reading) {
  const q = partsOf(conds(reading.drs)).find((c) => c.f === DRS.query)
  return q === undefined ? reading.kind : q.args[1]
}
// the doing a command asks of a named doer ("Bigger, drop Cuppy!"): its doer and verb, or null when the command has none
export function doingOf(W, reading) {
  const C = start(W, reading, {}), c = conds(reading.drs).find((x) => x.f === DRS.command)
  const p = conds(c.args[0]).find((x) => x.f === DRS.predicate)
  return p !== undefined && p.args[2].f === DRS.named ? { doer: p.args[2].args[0], verb: word(C, p) } : null
}
// is this read line an action: a command whose doing has kept lessons ("Bigger, put two cups in the box!")?
export function isAction(W, reading) {
  const C = start(W, reading, {})
  return conds(reading.drs).some((c) => c.f === DRS.command && byLessons(C, c))
}
