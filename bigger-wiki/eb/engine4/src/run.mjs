// block: Step runner
// in: a wiki, a composed line (from composeLine), the lines that come before it (composed), and an AceWiki client or null
// out: an Effect: { line, run: { cases: [{ what, got, ok }], ok }, aceWiki }, or a typed clash (Bigger's own world: clash with
// ran: { js, value }; AceWiki: aceClash with its options), or aceRefused, or notJavaScript (before anything runs); and for a
// kept line, runCode: its saved code run on a world (the real one, or one being rebuilt), the same way
// Composed text that is not JavaScript is refused before the scratch run (notJavaScript, with ran: { js, value }).
// answerOn: a question's code run on a world (a copy of the real one), with each atom call it makes noted (its atom, its
// values, what it gave), so a reply can be read off it. runStep: one step of an assignment page, run on a chat run R.
// A line is tried on a COPY of the wiki's world, never on the world itself. The copy gets a kind for each noun page (RUN.pages)
// and the lines before it, then the line. Only composed text is made into code (RUN.params, RUN.body). Each step's cases come
// from its atom's CASES rows and the step's own args (what the line says), so wrong code fails them. A plan step is kept on
// the copy (RUN.instead), and an ability is given on the copy only: neither is run in the world.
import { Effect } from "effect"
import { A, copyWorld } from "./atoms.mjs"
import { attempt, fail, say } from "./errors.mjs"
import { aceCheck } from "./acewiki.mjs"
import { ERRORS, APE_PAGES, JS, RUN, CASES, ACEWIKI, ATOMS, ACTION, DRS, ONE, LESSON, LISTS } from "./table.mjs"
import { listSenses } from "./compose.mjs"
import { phrase } from "./reply.mjs"
import { readLine } from "./read.mjs"

// the errors that are questions for the person ("Which cup do you mean?"): a try stops with them, so Bigger asks
const ASKS = Object.values(ERRORS).filter((row) => row.asks === true)
// the atoms by name, as composed text calls them
const AT = Object.freeze(Object.fromEntries(Object.keys(A).map((k) => [k, k])))

// the atoms the code that runs is given: each calls the atoms in use now (the atoms themselves, or while a plan is read, the
// same atoms noting each call), so a lesson kept earlier calls them too
const inUse = { atoms: A }
const live = Object.freeze(Object.fromEntries(Object.keys(A).map((k) => [k, (...v) => inUse.atoms[k](...v)])))
// composed text as code: a function of A, S and R that gives the text's value
function compile(js) {
  return new Function(...RUN.params, say(RUN.body, { js }))
}
// JavaScript: a call of an atom on the world with these values (the same JS rows the composer uses)
function call(atom, values) {
  return say(JS.call, { atom, on: JS.world, args: values.map((value) => say(JS.arg, { value })).join("") })
}
// run composed text on a world; a clash there stops the try with the clash error, naming the text and what it ran into
function runOn(S, js, R = undefined) {
  try {
    return compile(js)(live, S, R)
  } catch (e) {
    if (e.clash === true && e.row !== ERRORS.clash) fail(ERRORS.clash, { list: e.message, ran: { js, value: e.message } })
    throw e
  }
}
// the atom a step's cases and run go by: the step's own, or the RUN.instead atom (a plan step is kept, not run)
function atomOf(s) {
  return RUN.instead[s.atom] ?? s.atom
}
// the text a step runs on the copy: the step itself, or the RUN.instead atom with the step's args
function stepText(s) {
  return atomOf(s) === s.atom ? s.js : call(atomOf(s), s.args)
}
// give a world a kind for each of these Words whose type's page makes one (RUN.pages), when it has none yet
function pagesOn(S, words) {
  for (const w of words) {
    const atom = RUN.pages[w.type], key = w.forms[APE_PAGES[w.type].key]
    if (atom !== undefined && key !== null && !S.kinds.has(key)) A[atom](S, key)
  }
}
// a copy of the wiki's world with a kind for each noun page (RUN.pages) and the lines before this one run on it
function scratch(W, earlier) {
  const S = copyWorld(W.world)
  pagesOn(S, W.words.value)
  for (const c of earlier) for (const s of c.steps) runOn(S, stepText(s))
  return S
}
// stop with notJavaScript unless the text of each step can be made into code (nothing is run)
function compiles(composed) {
  for (const js of composed.steps.map(stepText)) {
    try {
      compile(js)
    } catch (e) {
      fail(ERRORS.notJavaScript, { list: e.message, ran: { js, value: e.message } })
    }
  }
}
// run a question's composed steps on a world, noting each atom call they make: its atom, its values and what it gave; the
// value is the last step's (replyJs: the code and its value)
export function answerOn(S, composed) {
  return attempt(() => {
    compiles(composed)
    const calls = []
    // the atoms, each noting its call and what it gave
    const noting = Object.fromEntries(Object.keys(A).map((k) => [k, (...v) => {
      const c = { atom: k, args: v.slice(1), got: undefined }
      calls.push(c)
      c.got = A[k](...v)
      return c.got
    }]))
    const values = composed.steps.map((s) => compile(s.js)(noting, S, undefined)), reply = composed.steps.at(-1).reply
    // what a reply of base code says, each of its values by its code, on the world the question ran on
    const said = reply === undefined ? null : { says: reply.says, value: values.at(-1), args: Object.fromEntries(Object.entries(reply.args).map(([k, js]) => [k, compile(js)(A, S, undefined)])) }
    return { js: composed.js, value: values.at(-1), calls, said }
  })
}
// run one step of an assignment page's should-line on a chat run R (its world R.S, its value, its wiki side): what it gives
export function runStep(R, step) {
  return attempt(() => runOn(R.S, step.js, R))
}
// an action's plan, read off its code: its steps run on a copy of the world, each lesson that runs on the copy noted with the
// values of its parts, and each change it makes itself (a call of an atom with CASES rows, its lessons' calls too, through
// the atoms in use). Each lesson run that makes changes is a step, in order: n; sentence, the doing said from the lesson's
// own line with the values filled in (sentenceOf); result, each change said by its atom's ATOMS says row; js, the changes'
// code, which the Yes runs; done (false). What can't be said that way is cannotSay: Bigger does not do what it can't say.
// A lesson made of base code (the list model) changes a place's lists: each list it changed is a change too, made by a set
// call with the list's new items and said by each thing it put in or took out (listChanges)
export function planOf(W, composed) {
  return attempt(() => {
    const runs = [], open = [], S = copyWorld(W.world)
    pagesOn(S, W.words.value)
    // the lists as they were when the last lesson run began or ended
    let lists = listsOn(S)
    // note each change to a list since then as the open run's, and look again
    const noted = () => {
      const now = listsOn(S)
      if (open.length > 0) open.at(-1).changes.push(...listChanges(W, lists, now))
      lists = now
    }
    // each lesson on the copy, noting its run while it runs
    S.lessons = S.lessons.map((l) => ({ ...l, then: (T, v, w) => {
      const run = { lesson: l, values: v, changes: [] }
      noted()
      runs.push(run)
      open.push(run)
      l.then(T, v, w)
      noted()
      open.pop()
    } }))
    inUse.atoms = Object.fromEntries(Object.keys(A).map((k) => [k, (...v) => {
      if (CASES[k]?.length > 0 && !(k === AT.set && Array.isArray(v[3]))) open.at(-1).changes.push([k, v.slice(1)])
      return A[k](...v)
    }]))
    try {
      for (const s of composed.steps) runOn(S, s.js)
    } finally {
      inUse.atoms = A
    }
    return runs.filter((r) => r.changes.length > 0).map((r, i) => ({
      n: i + 1, sentence: sentenceOf(W, r), result: r.changes.map(([atom, values, said]) => said ?? resultOf(atom, values)).join(ACTION.joiner),
      js: r.changes.map(([atom, values]) => call(atom, values.map((v) => JSON.stringify(v)))).join(JS.then), done: false,
    }))
  })
}
// every list a thing has on a world (a part whose value is a list): [the thing, the part, its items], the items copied
function listsOn(S) {
  return [...S.things.values()].flatMap((t) => [...t.properties].filter(([, v]) => Array.isArray(v)).map(([part, v]) => [t.name, part, [...v]]))
}
// the changes to the lists between two looks (listsOn): for each list whose items changed, the set call that makes it so
// (what the Yes runs), said by each thing now in it or no longer in it (LISTS into and outOf, with the preposition of the
// list's sense: a lesson changes a list only through one, saysInList)
function listChanges(W, before, now) {
  const senses = listSenses(W)
  return now.flatMap(([place, part, items]) => {
    const was = before.find((b) => b[0] === place && b[1] === part)?.[2] ?? []
    const into = items.filter((x) => !was.includes(x)), out = was.filter((x) => !items.includes(x))
    if (into.length + out.length === 0) return []
    const way = senses.find((x) => x.list === part && x.way !== null).way
    const said = [...into.map((x) => say(LISTS.into, { thing: phrase(W.world, x), way, place: phrase(W.world, place) })), ...out.map((x) => say(LISTS.outOf, { thing: phrase(W.world, x), way, place: phrase(W.world, place) }))]
    return [[AT.set, [place, part, items], said.join(ACTION.joiner)]]
  })
}
// a change said in words: by its atom's ATOMS says row, with the change's values by place
function resultOf(atom, values) {
  if (ATOMS[atom].says === undefined) fail(ERRORS.cannotSay, { atom })
  return say(ATOMS[atom], values)
}
// APE's place of a part in the line ("1/3": the third token)
function placeOf(part) {
  return Number(part.at.slice(part.at.indexOf(ONE.at) + ONE.at.length))
}
// the token of the line at a part's place
function tokenAt(reading, part) {
  return reading.tokens[placeOf(part) - 1]
}
// a lesson run's doing said from the lesson's own line ("If Bigger puts a thing in a place then ..."): its doer (the one given to
// the lesson, so a lesson for any doer says who does it), its verb
// as the line spells it, the value of its object, and each preposition as the line has it with the value of its place, in
// the line's order, through the does atom's says row ("Bigger puts Cuppy in Boxy."). A lesson with a part said some other
// way (an of-part, every K) can't be said so: cannotSayDoing
function sentenceOf(W, run) {
  const reading = Effect.runSync(readLine(W, run.lesson.id)), rule = reading.drs.args[1][0], ifs = rule.args[0].args[1]
  const p = ifs.find((c) => c.f === DRS.predicate && c.args[1] !== DRS.be)
  // its prepositions in the line's order (an object's whole-number keys come in order)
  const mods = Object.values(Object.fromEntries(ifs.filter((c) => c.f === DRS.modifier && c.args[0].var === p.args[0].var).map((m) => [placeOf(m), m])))
  const keys = [LESSON.object, LESSON.doer, ...mods.map((m) => m.args[1])]
  if (Object.keys(run.values).some((k) => !keys.includes(k))) fail(ERRORS.cannotSayDoing, { line: run.lesson.id })
  const parts = mods.map((m) => say(ACTION.part, { way: tokenAt(reading, m), place: run.values[m.args[1]] })).join("")
  return say(ATOMS[AT.does], { doer: run.values[LESSON.doer], verb: tokenAt(reading, p), object: run.values[LESSON.object], parts })
}
// what Bigger says before an action: what it will do, and its plan's steps in order
export function planText(doer, verb, plan) {
  return say(ACTION.asks, { doer, verb, list: plan.map((p) => say(ACTION.step, p)).join(ACTION.joiner) })
}
// run a kept line's saved code (its steps) on this world, after a kind for each of these Words' pages: the world is changed
export function runCode(S, words, code) {
  return attempt(() => {
    pagesOn(S, words)
    for (const s of code.steps) runOn(S, stepText(s))
    return S
  })
}
// a copy of a world with this composed set-up run on it, then the rules settled, as one run of composed text
function setUp(S, setup) {
  const T = copyWorld(S)
  runOn(T, [...setup, call(AT.settle, [])].join(JS.arg.says[0]))
  return T
}
// a probe, run: the row's atom on the step's args (by place) or RUN names, compared with an arg when the row says so
function probeOn(S, row, args) {
  const values = row.probe.args.map((a) => args[a] ?? JSON.stringify(RUN[a])).filter((v) => v !== undefined)
  const got = runOn(S, call(row.probe.atom, values))
  return row.probe.equals === undefined ? got : got === JSON.parse(args[row.probe.equals])
}
// does a rule's then-part hold for thing x on this world? Each atom the then-part calls (noted on a copy) is probed on the
// world by its first CASES row (the "after" one)
function holds(S, thenJs, x) {
  const calls = [], probe = copyWorld(S)
  // the atoms, each noting the call (its atom and values) and then making it, on the probe's copy
  const noting = Object.fromEntries(Object.keys(A).map((k) => [k, (...v) => (calls.push([k, v]), A[k](...v))]))
  compile(thenJs)(noting, probe, undefined)(probe, x)
  const probed = calls.filter(([k]) => CASES[k] !== undefined && CASES[k].length > 0)
  return probed.length > 0 && probed.every(([k, v]) => probeOn(S, CASES[k][0], v.slice(1).map((a) => JSON.stringify(a))) === CASES[k][0].want)
}
// a step's cases, each on a world of its own, from its atom's CASES rows (an atom with no row is a question's: the answer row)
function casesOf(W, s, worlds) {
  const rows = CASES[atomOf(s)] ?? (s.base === undefined ? RUN.answer : RUN.base)
  const fresh = JSON.stringify(RUN.fresh), other = JSON.stringify(RUN.other)
  // where each kind of case runs: a fresh copy, set up as the row says (the real world is only read by a probe)
  const places = {
    // the world before the line
    before: () => copyWorld(worlds.before),
    // the world after the line
    after: () => copyWorld(worlds.after),
    // the real world, only read
    real: () => W.world,
    // after the line, with a new member of the kind in the row's arg "of"
    member: (row) => setUp(worlds.after, [call(AT.create, [s.args[row.of], fresh])]),
    // after the line, with a new thing of a kind no line names
    other: () => setUp(worlds.after, [call(AT.newKind, [other]), call(AT.create, [other, fresh])]),
    // after the line, with a new thing that meets the rule's if-part
    meets: () => setUp(worlds.after, s.meets),
    // after the line, with a new thing that misses it
    misses: () => setUp(worlds.after, s.misses),
  }
  return rows.map((row) => {
    const what = say({ says: row.what }, s.args)
    try {
      const S = places[row.on](row)
      if (row.answer === true) return { what, got: runOn(S, s.js), ok: true }
      const got = row.holds === undefined ? probeOn(S, row, s.args) : holds(S, s.args[row.holds], RUN.fresh)
      return { what, got, ok: got === row.want }
    } catch (e) {
      if (e.row === ERRORS.clash) throw e
      return { what, got: e.message, ok: false }
    }
  })
}

// try a composed line on a copy of the wiki's world: its cases, then AceWiki's check (or a note that it was not checked)
export function tryLine(W, composed, { earlier = [], ace = null, note = ACEWIKI.notChecked } = {}) {
  const own = attempt(() => {
    compiles(composed)
    const before = scratch(W, earlier), after = copyWorld(before)
    try {
      for (const s of composed.steps) runOn(after, stepText(s))
    } catch (e) {
      if (e.row === ERRORS.clash || ASKS.includes(e.row)) throw e
      return { line: composed.line, run: { cases: [{ what: say(RUN.ranInto, { error: e.message }), got: e.message, ok: false }], ok: false } }
    }
    const cases = composed.steps.flatMap((s) => casesOf(W, s, { before, after }))
    return { line: composed.line, run: { cases, ok: cases.every((c) => c.ok) } }
  })
  return Effect.flatMap(own, (r) => (ace === null
    ? Effect.succeed({ ...r, aceWiki: { checked: false, note } })
    : Effect.map(aceCheck(W, r.line, ace), (aceWiki) => ({ ...r, aceWiki }))))
}
