// The prompt layer: an assignment sits outside the wiki. The step runner reads it with the unchanged APE,
// finds who should do what, checks that the doer can do it, and runs that action on the user's input.
import { gate } from "../engine2/gate.mjs"
import { ATOMS as A, newWorld, words } from "./atoms.mjs"
import "./base.mjs"
const named = (t) => (t?.f === "named" ? t.args[0] : null)
const lexicon = () => {
  const out = { Bigger: { kind: "name" }, input: { kind: "noun" }, user: { kind: "noun" } }
  for (const [w, c] of words) if (c.kind !== "function word") out[w] = { kind: c.kind, forms: c.seedForms || [] }
  out.read.forms = ["reads"]
  return out
}
export function makeBigger({ canRead }) {
  const S = newWorld(), log = []
  A.create(S, "thing", "Bigger"); A.takeSpace(S, "Bigger"); log.push('create(S, "thing", "Bigger")', 'takeSpace(S, "Bigger")')
  if (canRead) {
    const line = "Bigger can read a sentence."
    const g = gate(line, lexicon())
    const can = g.ok && g.drs.args[1].find((c) => c.f === "can")
    const p = can && can.args[0].args[1].find((c) => c.f === "predicate")
    const verb = p.args[1], who = named(p.args[2])
    if (!words.get(verb)?.senses) throw new Error(`no word "${verb}"`)
    A.able(S, who, verb, (...args) => words.get(verb).senses[0].run(S, ...args))   // the word's default sense: the built-in atom
    log.push(`${line}  -> able(S, "${who}", "${verb}", read)`)
  }
  return { S, log }
}
export function runAssignment(S, assignment, input) {
  const steps = []
  if (!assignment) { steps.push("no assignment: Bigger does nothing"); return { steps, words: null } }
  const g = gate(assignment, lexicon())
  if (!g.ok) { steps.push("REFUSED by APE: " + g.why); return { steps, words: null } }
  const should = g.drs.args[1].find((c) => c.f === "should" || c.f === "must")
  const conds = should.args[0].args[1]
  const p = conds.find((c) => c.f === "predicate")
  const verb = p.args[1], who = named(p.args[2])
  const obj = conds.find((c) => c.f === "object" && c.args[0].var === p.args[3]?.var)?.args[1]
  steps.push(`assignment read: ${who} ${should.f} ${verb} the ${obj} (${assignment})`)
  if (!A.can(S, who, verb)) { const d = `Can ${who} ${verb}?`; steps.push("doubt: " + d); return { steps, words: null, doubt: d } }
  steps.push(`the ${obj} is: "${input}"`)
  const out = A.do(S, who, verb, input)
  steps.push(`do(S, "${who}", "${verb}", "${input}") -> ${JSON.stringify(out)}`)
  return { steps, words: out }
}
