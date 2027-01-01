// block: Atoms
// in: a world (from world()) and the values a composed line passes
// out: the world changed or read, or a BiggerError from a table row; worldData and worldOf: a world as plain data and back
// The core atoms. Each is a small plain function that matches one ACE sentence pattern or part of one (table ATOMS rows).
// No atom knows a word: words reach an atom only as values. There is no root kind and no place made in advance: kinds come
// from noun pages, places are things that lines name. Where things are is kept in one store: the spaces each place holds,
// each with the thing in it and how (in, on or under, a value a line gives). A thing has one direct place (putAt takes it
// from where it was); it is also at every place that holds that place, all the way up (isAt).
import { ERRORS, READING, MADE, CHECKS, EVENTS, DRS, COMPARE, LESSON } from "./table.mjs"
import { fail } from "./errors.mjs"

// the world before any line: no kinds, no things, no rules, no plans
export function world() {
  return { things: new Map(), kinds: new Map(), rules: [], relations: [], wordKinds: new Map(), kindCan: [], made: new Map(), plans: [], lessons: [], canBy: [] }
}
// a copy of a world that shares nothing that can change with it (a list a thing has as a part is copied too; a rule's tests are shared: they never change, and they are
// given the world they run on; so are a lesson's). An action is kept by its atom's name, never as a function, so nothing in a copy points back
// at the world it was copied from.
export function copyWorld(S) {
  const things = new Map([...S.things].map(([n, t]) => [n, {
    ...t, kinds: new Set(t.kinds), notKinds: new Set(t.notKinds), properties: new Map([...t.properties].map(([k, v]) => [k, Array.isArray(v) ? [...v] : v])), adjectives: new Map(t.adjectives), actions: new Map(t.actions), spaces: new Map(t.spaces),
  }]))
  return {
    things, kinds: new Map(S.kinds), rules: S.rules.map((r) => ({ ...r })), relations: S.relations.map((r) => [...r]),
    wordKinds: new Map([...S.wordKinds].map(([w, ks]) => [w, new Set(ks)])), kindCan: S.kindCan.map((c) => ({ ...c })), made: new Map(S.made), plans: S.plans.map((p) => ({ ...p })),
    lessons: [...S.lessons], canBy: S.canBy.map((c) => ({ ...c })),
  }
}
// a world as plain data (a saved session): each Map as its [key, value] pairs and each Set as its list, in the order they
// came; a rule or a lesson without its code (when, then), which is not data: loading takes it from the kept lines' code
export function worldData(S) {
  return {
    things: [...S.things.values()].map((t) => ({ ...t, kinds: [...t.kinds], notKinds: [...t.notKinds], properties: [...t.properties], adjectives: [...t.adjectives], actions: [...t.actions], spaces: [...t.spaces] })),
    kinds: [...S.kinds], rules: S.rules.map((r) => ({ id: r.id, neg: r.neg, closed: r.closed })), relations: S.relations, wordKinds: [...S.wordKinds].map(([w, ks]) => [w, [...ks]]),
    kindCan: S.kindCan, made: [...S.made], plans: S.plans, lessons: S.lessons.map((l) => ({ id: l.id, doer: l.doer, verb: l.verb, gaps: l.gaps })), canBy: S.canBy,
  }
}
// a world from its plain data (worldData), each rule and lesson given its code (when, then) by its id from a world the
// kept lines' code made (code); a rule or lesson that world does not have is the savedWithoutCode error
export function worldOf(data, code) {
  // the rule or lesson with this id in the made world
  const made = (list, id) => {
    const found = list.find((x) => x.id === id)
    if (found === undefined) fail(ERRORS.savedWithoutCode, { line: id })
    return found
  }
  const things = new Map(data.things.map((t) => [t.name, {
    ...t, kinds: new Set(t.kinds), notKinds: new Set(t.notKinds), properties: new Map(t.properties), adjectives: new Map(t.adjectives), actions: new Map(t.actions), spaces: new Map(t.spaces),
  }]))
  return {
    things, kinds: new Map(data.kinds), rules: data.rules.map((r) => ({ id: r.id, when: made(code.rules, r.id).when, then: made(code.rules, r.id).then, neg: r.neg, closed: r.closed })),
    relations: data.relations, wordKinds: new Map(data.wordKinds.map(([w, ks]) => [w, new Set(ks)])), kindCan: data.kindCan, made: new Map(data.made), plans: data.plans,
    lessons: data.lessons.map((l) => ({ ...l, then: made(code.lessons, l.id).then })), canBy: data.canBy,
  }
}
// a new thing: its kinds, the kinds it is not, properties, adjectives, actions, and the spaces it holds for other things
// (each space: the thing in it, and how: in, on or under, a value a line gives)
function newThing(name) {
  return { name, kinds: new Set(), notKinds: new Set(), properties: new Map(), adjectives: new Map(), actions: new Map(), spaces: new Map() }
}
// the thing with this name, or the notAThing error
function need(S, name) {
  const t = S.things.get(name)
  if (t === undefined) fail(ERRORS.notAThing, { name })
  return t
}
// stop unless this kind is in the world
function needKind(S, kind) {
  if (!S.kinds.has(kind)) fail(ERRORS.notAKind, { kind })
}
// a kind and every kind above it, up to one with no parent
function above(S, kind) {
  const out = []
  for (let k = kind; k !== null; k = S.kinds.get(k)) out.push(k)
  return out
}
// a clash if a thing is of a kind (or under it) that a line said it is not
function notBoth(S, t) {
  const kind = [...t.kinds].flatMap((k) => above(S, k)).find((k) => t.notKinds.has(k))
  if (kind !== undefined) fail(ERRORS.bothKindAndNot, { name: t.name, kind })
}
// the set kept under a key in a map, made empty the first time
function bag(map, key) {
  if (!map.has(key)) map.set(key, new Set())
  return map.get(key)
}
// a wanted value fits a kept one when nothing is wanted, or when they are the same
function fits(want, got) {
  return want === undefined || want === got
}
// the world as one string, so settle can see when a round changed nothing
function sig(S) {
  return JSON.stringify([[...S.things.values()].map((t) => [t.name, [...t.kinds], [...t.adjectives], [...t.spaces]]), S.relations.length])
}
// every space that holds this thing: [the place, the space's number, the space]
function spacesOf(S, name) {
  return [...S.things.values()].flatMap((p) => [...p.spaces].filter(([, s]) => s.thing === name).map(([n, s]) => [p.name, n, s]))
}
// a new space in a place, numbered after the last one it holds (so no space a place holds is written over): its number
function nextSpace(p, space) {
  const n = Math.max(0, ...p.spaces.keys()) + 1
  p.spaces.set(n, space)
  return n
}
// the places a thing is at, through every place they are at in turn (to stop a thing being put in itself)
function placesAround(S, name, seen = new Set()) {
  for (const [place] of spacesOf(S, name)) if (!seen.has(place)) placesAround(S, place, seen.add(place))
  return seen
}
// one pass of the rules of one sort (with "not" in the if-part, or without), repeated until it changes nothing
function pass(S, neg) {
  for (let i = 0; i < MADE.rounds; i++) {
    const before = sig(S)
    for (const r of S.rules) if (r.neg === neg) for (const x of r.closed ? [null] : [...S.things.keys()]) if (r.when(S, x)) r.then(S, x)
    if (sig(S) === before) return true
  }
  return false
}
// every name a DRS (or any part of one) names
function names(term) {
  if (Array.isArray(term)) return term.flatMap(names)
  if (term?.f === DRS.named) return [term.args[0]]
  return term?.args === undefined ? [] : names(term.args)
}
// reading text: words and marks, by the language in the table
const segmenter = new Intl.Segmenter(READING.locale, { granularity: READING.granularity })

// The atoms. A composed line calls them as A.<atom>(S, ...).
export const A = Object.freeze({
  // a noun's page makes a kind, with no kind above it until a line says one
  newKind: (S, kind) => {
    if (!S.kinds.has(kind)) S.kinds.set(kind, null)
    return kind
  },
  // "Every X is a Y.": X becomes a kind of Y (never of itself, through any kinds); a clash if a thing said not to be a Y
  // (or a kind above it) is an X
  kindOf: (S, kind, parent) => {
    needKind(S, kind)
    needKind(S, parent)
    if (above(S, parent).includes(kind)) fail(ERRORS.kindLoop, { kind, parent })
    S.kinds.set(kind, parent)
    for (const t of S.things.values()) notBoth(S, t)
    return parent
  },
  // "N is a K.": the thing N, made if it is new, is a K (a thing may be of several kinds); a clash if N was said not to be
  // a K or a kind above it
  create: (S, kind, name) => {
    needKind(S, kind)
    const t = S.things.get(name) ?? newThing(name)
    t.kinds.add(kind)
    notBoth(S, t)
    S.things.set(name, t)
    return name
  },
  // a name that names a thing
  known: (S, name) => S.things.has(name),
  // "Is N a K?": one of N's kinds is K, or under K
  isKind: (S, name, kind) => {
    const t = S.things.get(name)
    return t !== undefined && [...t.kinds].some((k) => above(S, k).includes(kind))
  },
  // "No X is a Y.", for one X ("N is not a K."): it is not a Y; a clash if it is a Y (or of a kind under it)
  notA: (S, name, kind) => {
    const t = need(S, name)
    t.notKinds.add(kind)
    notBoth(S, t)
    return true
  },
  // is N said not to be a K?
  notKind: (S, name, kind) => {
    const t = S.things.get(name)
    return t !== undefined && t.notKinds.has(kind)
  },
  // "the K" ("the red K"): the one thing of that kind (that is known to be each of these adjectives); when there are several,
  // the one the person chose (a name the line was given), else the manyOnes question with the things it could be (never a
  // pick); with none, noOne, said with the adjectives
  theOne: (S, kind, chosen = null, adjectives = []) => {
    if (chosen !== null) return A.mustBe(S, chosen, kind)
    const all = [...S.things.keys()].filter((n) => A.isKind(S, n, kind) && adjectives.every((a) => A.is(S, n, a) === true))
    if (all.length === 0) fail(ERRORS.noOne, { kind: [...adjectives, kind].join(READING.wordJoiner) })
    if (all.length > 1) fail(ERRORS.manyOnes, { kind, things: all })
    return all[0]
  },
  // '"w" is a K.': a quoted word gets a kind
  wordIs: (S, word, kind) => {
    needKind(S, kind)
    bag(S.wordKinds, word).add(kind)
    return true
  },
  // 'Is "w" a K?'
  wordIsA: (S, word, kind) => [...(S.wordKinds.get(word) ?? [])].some((k) => above(S, k).includes(kind)),
  // "N's P is M.": a property of a thing
  set: (S, name, property, value) => {
    need(S, name).properties.set(property, value)
    return value
  },
  // "What is N's P?"
  get: (S, name, property) => need(S, name).properties.get(property),
  // "Does N have a P?"
  have: (S, name, property) => need(S, name).properties.has(property),
  // "N is ADJ." (or not ADJ): a clash if the thing is already said to be the other
  setIs: (S, name, adjective, value) => {
    const t = need(S, name)
    if (t.adjectives.has(adjective) && t.adjectives.get(adjective) !== value) fail(ERRORS.bothAndNot, { name, adjective })
    t.adjectives.set(adjective, value)
    return value
  },
  // "Is N ADJ?": true, false, or undefined when nothing says
  is: (S, name, adjective) => S.things.get(name)?.adjectives.get(adjective),
  // "N Vs M." (and "N Vs M a K." with a second object): a verb or an of-word between things, kept once
  relate: (S, subject, verb, object, object2) => {
    if (!A.related(S, subject, verb, object, object2)) S.relations.push([subject, verb, object, object2])
    return true
  },
  // "Does N V M?" (an object left out fits any)
  related: (S, subject, verb, object, object2) => S.relations.some((r) => r[0] === subject && r[1] === verb && fits(object, r[2]) && fits(object2, r[3])),
  // "What does N V?"
  relatedTo: (S, subject, verb) => S.relations.filter((r) => r[0] === subject && r[1] === verb).map((r) => r[2]),
  // "a K" with no name ("has a value"): one such thing for each owner and verb, made the first time
  someOf: (S, kind, owner, verb) => {
    const key = JSON.stringify([kind, owner, verb])
    if (!S.made.has(key)) S.made.set(key, A.create(S, kind, [kind, S.made.size + 1].join(MADE.joiner)))
    return S.made.get(key)
  },
  // "a K ..." in an if-part: some thing passes the test
  some: (S, test) => [...S.things.keys()].some(test),
  // "N can V a K.": N gets the action, kept as the name of the atom that does it
  able: (S, name, action, atom) => {
    need(S, name).actions.set(action, atom)
    return true
  },
  // "Can N V?" (an action of its own, or one its lessons do)
  can: (S, name, action) => S.things.get(name)?.actions.has(action) === true || S.canBy.some((c) => c.name === name && c.verb === action),
  // "N can V a K (in a K ...)." for a verb with no atom of its own: N can do it, and its lessons say how (what it is done to
  // and the ways it takes, kept as data)
  canBy: (S, name, verb, what) => {
    need(S, name)
    if (!S.canBy.some((c) => c.name === name && c.verb === verb && JSON.stringify(c.what) === JSON.stringify(what))) S.canBy.push({ name, verb, what })
    return true
  },
  // "If N Vs a K (in a K ...) then ... .": a lesson of the verb, kept once by its line (doer null: a lesson for any doer,
  // which is given the doer as a value, LESSON.doer). gaps: what each part is (the object,
  // and a kind for each preposition); then: what doing it does, given the values of the parts and the ways chosen
  lesson: (S, id, doer, verb, gaps, then) => {
    if (!S.lessons.some((l) => l.id === id)) S.lessons.push({ id, doer, verb, gaps, then })
    return S.lessons.length
  },
  // does N have a lesson for V (its own, or one for any doer)?
  hasLesson: (S, doer, verb) => S.lessons.some((l) => (l.doer === doer || l.doer === null) && l.verb === verb),
  // "N Vs X (in M ...).": every lesson of V (N's own and those for any doer) whose parts are the line's, each part of the kind its gap names; when none fits,
  // a preposition the person chose a way for is read as that way. With none still: when lessons take another preposition in
  // place of one the line has, the whichWay question with those ways (never a pick); when lessons take more parts than the
  // line has ("put the cup" with no place), the whereTo question; else noLesson
  does: (S, doer, verb, parts, ways = {}) => {
    const mine = S.lessons.filter((l) => (l.doer === doer || l.doer === null) && l.verb === verb)
    // the lessons whose gaps are just these parts
    const fitting = (ps) => mine.filter((l) => JSON.stringify(Object.keys(l.gaps).sort()) === JSON.stringify(Object.keys(ps).sort()))
    const chosen = Object.fromEntries(Object.entries(parts).map(([k, v]) => [ways[k] ?? k, v]))
    const named = fitting(parts).length > 0 ? parts : chosen, fit = fitting(named), keys = Object.keys(named)
    if (fit.length === 0) {
      const way = keys.find((k) => mine.some((l) => !(k in l.gaps)))
      const options = [...new Set(mine.filter((l) => !(way in l.gaps)).flatMap((l) => Object.keys(l.gaps).filter((g) => !keys.includes(g) && keys.every((k) => k === way || k in l.gaps))))]
      if (way !== undefined && options.length > 0) fail(ERRORS.whichWay, { doer, verb, way, options, list: options.join(READING.listJoiner) })
      const more = [...new Set(mine.filter((l) => keys.every((k) => k in l.gaps)).flatMap((l) => Object.keys(l.gaps).filter((g) => !keys.includes(g))))]
      if (more.length > 0) fail(ERRORS.whereTo, { doer, verb, options: more, list: more.join(READING.listJoiner) })
      fail(ERRORS.noLesson, { doer, verb })
    }
    for (const l of fit) {
      for (const [k, kind] of Object.entries(l.gaps)) A.mustBe(S, named[k], kind)
      l.then(S, { ...named, [LESSON.doer]: doer }, ways)
    }
    return fit.length
  },
  // the doing in "N should V X.": N's action (its atom) runs on this world, with the values
  do: (S, name, action, ...values) => {
    const atom = need(S, name).actions.get(action)
    if (atom === undefined) fail(ERRORS.cannot, { name, action })
    return A[atom](S, ...values)
  },
  // "N should V X.": one step of a plan, on a run R = { S, value, env }; what it gives is the run's new value
  step: (R, doer, verb, what) => {
    R.value = A.do(R.S, doer, verb, R.value, R.env(what))
    return R.value
  },
  // "N should V X.", kept: a step of N's plan, which a run will do (kept once)
  plan: (S, doer, verb, what) => {
    if (!A.hasPlan(S, doer, verb, what)) S.plans.push({ doer, verb, what })
    return S.plans.length
  },
  // does N's plan have a step that Vs (what it is done to left out fits any)?
  hasPlan: (S, doer, verb, what) => S.plans.some((p) => p.doer === doer && p.verb === verb && (what === undefined || JSON.stringify(p.what) === JSON.stringify(what))),
  // "Every X can V a Y.": a can for a whole kind
  canKind: (S, kind, verb, what) => {
    needKind(S, kind)
    S.kindCan.push({ kind, verb, what })
    return true
  },
  // "Can N V?", through one of N's kinds
  kindCan: (S, name, verb) => S.kindCan.some((c) => c.verb === verb && A.isKind(S, name, c.kind)),
  // "N takes a space in M." (the way, in, comes from its SENSES row): N is at M already, directly or through what holds
  // it; else a thing with no place yet is put at M directly; a thing at a place that is not at M is a clash (it is never moved)
  beAt: (S, thing, prep, place) => {
    need(S, thing)
    need(S, place)
    if (A.isAt(S, thing, prep, place)) return thing
    const [held] = spacesOf(S, thing)
    if (held !== undefined) fail(ERRORS.elsewhere, { thing, place, at: held[0] })
    return A.putAt(S, thing, prep, place)
  },
  // "N is in|on|under M." (and what a put or add lesson ends in): N is now at M that way, and at no other place, since a
  // thing is at one place at a time; never in itself, or in a thing that is at it
  putAt: (S, thing, prep, place) => {
    need(S, thing)
    const p = need(S, place)
    if (thing === place || placesAround(S, place).has(thing)) fail(ERRORS.placeLoop, { thing, place })
    for (const [at, n] of spacesOf(S, thing)) S.things.get(at).spaces.delete(n)
    nextSpace(p, { thing, prep })
    return thing
  },
  // "N is not in|on|under M." (what a remove lesson ends in): N is not at M that way, directly (nothing else changes)
  notAt: (S, thing, prep, place) => {
    need(S, thing)
    for (const [at, n, s] of spacesOf(S, thing)) if (at === place && s.prep === prep) S.things.get(at).spaces.delete(n)
    return true
  },
  // what a remove or take ... from M lesson ends in: N is no longer at M (an error if it was not there)
  unAt: (S, thing, place) => {
    const here = spacesOf(S, thing).filter(([at]) => at === place)
    if (here.length === 0) fail(ERRORS.notThere, { thing, place })
    for (const [, n] of here) S.things.get(place).spaces.delete(n)
    return thing
  },
  // "Is N in|on|under M?": M is N's direct place, or the place of what holds N, all the way up; the way (null fits any) is
  // the way of the last step, the one that reaches M
  isAt: (S, thing, prep, place) => spacesOf(S, thing).some(([at, , s]) => (at === place && fits(prep ?? undefined, s.prep)) || A.isAt(S, at, prep, place)),
  // "Where is N?": its direct place, as [[way, place]] (none, when nothing says)
  whereIs: (S, thing) => spacesOf(S, thing).map(([at, , s]) => [s.prep, at]),
  // "every K that is in|on|under M" / "What is on M?": the things at M that way, directly or through what holds them (a way of null: any way; a place of null: every
  // thing), of the kind K (null: of any kind)
  thingsAt: (S, prep, place, kind) => [...S.things.keys()].filter((t) => (place === null || A.isAt(S, t, prep, place)) && (kind === null || A.isKind(S, t, kind))),
  // "How many Ks are ...?"
  howMany: (S, things) => things.length,
  // "more than 3", "at most 3", "exactly 3", ...: APE's quantifier names, each a row of COMPARE (which way a is from b, and
  // whether the same counts)
  compare: (S, a, quantifier, b) => {
    const row = COMPARE[quantifier]
    if (row === undefined) fail(ERRORS.noQuantifier, { quantifier })
    return Math.sign(a - b) === row.sign || (row.same && a === b)
  },
  // "every ..." in a doing: the step for each thing, in order; how many were done
  each: (S, things, run) => {
    for (const t of things) run(t)
    return things.length
  },
  // "Is every K ...?"
  all: (S, things, test) => things.every(test),
  // "... or ...": either holds
  either: (S, a, b) => a || b,
  // the kind of a gap in a lesson ("a place"): the value is of that kind, else the wrongKind question
  mustBe: (S, name, kind) => {
    if (!A.isKind(S, name, kind)) fail(ERRORS.wrongKind, { name, kind })
    return name
  },
  // "not"
  not: (S, value) => !value,
  // "Every X ... ." / "If ... then ... .": a rule, kept once by its line; closed when its then-part names no X
  rule: (S, id, when, then, neg, closed) => {
    if (!S.rules.some((r) => r.id === id)) S.rules.push({ id, when, then, neg, closed })
    return S.rules.length
  },
  // every rule, for every thing, until nothing changes; rules with "not" in the if-part run after the others
  settle: (S) => {
    for (let round = 0; round < MADE.rounds; round++) {
      const before = sig(S)
      const done = pass(S, false) && pass(S, true)
      if (done && sig(S) === before) return true
    }
    return false
  },
  // "N reads a sentence.": its words in order, split where there is space; a mark stays on its word
  read: (S, sentence) => {
    const words = []
    let word = ""
    for (const s of segmenter.segment(String(sentence))) {
      if (s.segment.trim() === "") {
        if (word !== "") words.push(word)
        word = ""
      } else word += s.segment
    }
    if (word !== "") words.push(word)
    return words
  },
  // "N separates a mark from its word.": each mark at a word's start or end becomes an item of its own
  separate: (S, words) => words.flatMap((w) => {
    const parts = [...segmenter.segment(w)].map((s) => [s.segment, s.isWordLike])
    const first = parts.findIndex((p) => p[1]), last = parts.findLastIndex((p) => p[1])
    if (first < 0) return parts.map((p) => p[0])
    return [...parts.slice(0, first).map((p) => p[0]), parts.slice(first, last + 1).map((p) => p[0]).join(""), ...parts.slice(last + 1).map((p) => p[0])]
  }),
  // "N takes a word.": the word, as it is
  take: (S, value) => value,
  // is this read line a fact (a line of a kind in CHECKS.isFact)?
  isFact: (S, line) => CHECKS.isFact.lines.includes(line.kind),
  // is this read line a question?
  isQuestion: (S, line) => CHECKS.isQuestion.lines.includes(line.kind),
  // "a fact that is about N": the read line's DRS names N somewhere
  isAbout: (S, line, name) => names(line.drs).includes(name),
  // "A person tells Bigger a fact.": what Bigger hears, kept as a relation with the verb of EVENTS.heard
  heard: (S, person, fact, doer) => A.relate(S, person, EVENTS.heard.verb, fact, doer),
  // "N remembers a fact.": the words go to the wiki side (env), which keeps nothing without the person's Yes
  remember: (S, words, env) => env.keepFact(words),
  // "N answers a question.": the words go to the wiki side (env), which answers by running code
  answer: (S, words, env) => env.answerQuestion(words),
})
