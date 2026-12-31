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
import { ERRORS, APE_PAGES, JS, RUN, CASES, ACEWIKI } from "./table.mjs"

// the errors that are questions for the person ("Which cup do you mean?"): a try stops with them, so Bigger asks
const ASKS = Object.values(ERRORS).filter((row) => row.asks === true)
// the atoms by name, as composed text calls them
const AT = Object.freeze(Object.fromEntries(Object.keys(A).map((k) => [k, k])))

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
    return compile(js)(A, S, R)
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
    const values = composed.steps.map((s) => compile(s.js)(noting, S, undefined))
    return { js: composed.js, value: values.at(-1), calls }
  })
}
// run one step of an assignment page's should-line on a chat run R (its world R.S, its value, its wiki side): what it gives
export function runStep(R, step) {
  return attempt(() => runOn(R.S, step.js, R))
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
  const rows = CASES[atomOf(s)] ?? RUN.answer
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
