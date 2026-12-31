// Bigger's base atoms. One class per word, all kept in one registry: the registry's keys are the base vocabulary.
// Each word class holds a list of senses. A sense is data: a condition and the function it runs.
// Every word starts with one "default" sense. Lessons can add more senses later without changing this file.

// ---- the things themselves ----
export class Thing {
  constructor(name, kind) { this.name = name; this.kind = kind; this.properties = new Map(); this.actions = new Map() }
}
export function newWorld() {
  const state = { things: new Map(), kinds: new Map([["thing", null]]) }
  const world = new Thing("world", "world")
  world.spaces = new Map()              // each space is one place in the world; it holds at most one thing
  state.things.set("world", world)
  state.kinds.set("world", "thing")
  return state
}

// a copy of the world. Actions are functions, which structuredClone can't copy, and a thing can be held in more than one
// place (a space holds its thing), so the actions are set aside on the things themselves while copying.
export function copyWorld(S0) {
  const saved = [...S0.things.values()].map((t) => [t, t.actions])
  for (const [t] of saved) t.actions = new Map()
  let S
  try { S = structuredClone(S0) } finally { for (const [t, a] of saved) t.actions = a }
  for (const [t, a] of saved) S.things.get(t.name).actions = new Map(a)
  return S
}
// ---- the atoms: each one small, each one real JavaScript ----
const need = (S, name) => { const t = S.things.get(name); if (!t) throw new Error(`"${name}" is not a thing yet`); return t }
export const ATOMS = {
  create: (S, kind, name) => {
    if (!S.kinds.has(kind)) throw new Error(`"${kind}" is not a kind yet`)
    if (S.things.has(name)) return S.things.get(name)
    const t = new Thing(name, kind); S.things.set(name, t); return t
  },
  kindOf: (S, kind, parent) => {
    if (!S.kinds.has(parent)) throw new Error(`"${parent}" is not a kind yet`)
    S.kinds.set(kind, parent); return true
  },
  isA: (S, name, kind) => { for (let k = need(S, name).kind; k; k = S.kinds.get(k)) if (k === kind) return true; return false },
  set: (S, name, property, value) => { need(S, name).properties.set(property, value); return value },
  get: (S, name, property) => need(S, name).properties.get(property),
  have: (S, name, property) => need(S, name).properties.has(property),
  able: (S, name, action, run) => { need(S, name).actions.set(action, run); return true },
  can: (S, name, action) => need(S, name).actions.has(action),
  do: (S, name, action, ...args) => {
    const run = need(S, name).actions.get(action)
    if (!run) throw new Error(`${name} cannot ${action}`)
    return run(...args)
  },
  takeSpace: (S, name) => {
    const t = need(S, name), world = S.things.get("world")
    for (const [space, holder] of world.spaces) if (holder === t) return space
    const space = "space " + (world.spaces.size + 1)
    world.spaces.set(space, t); return space
  },
  isIn: (S, name, place) => place === "world" && [...S.things.get("world").spaces.values()].includes(need(S, name)),
  physical: (S, name) => ATOMS.isIn(S, name, "world"),
  nonPhysical: (S, name) => !ATOMS.physical(S, name),
  not: (S, value) => !value,
  // separate is built in and frozen. A mark is any sign that is not a letter or a digit, at the start or the end of a word.
  // Needs: words. Gives back: the same words, with each such mark as an item of its own. Nothing inside a word is touched.
  separate: (S, words) => words.flatMap((w) => {
    const m = w.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u)
    return [...m[1], m[2], ...m[3]].filter(Boolean)
  }),
  // read is built in and frozen: its definition is exactly this code.
  // Needs: a sentence (text). Gives back: its words in order, split at spaces. Nothing is dropped: an end mark stays on its word until separate takes it off.
  read: (S, sentence) => String(sentence).split(/\s+/).filter(Boolean),
  // remember is built in. Needs: words, and the run's wiki side (env). Gives back: the fact it kept, or null.
  // The keeping itself (turning the words into a fact on a page) is env.keepFact, in runner.mjs.
  remember: (S, words, env) => env.keepFact(words),
  // answer is built in. Needs: words, and the run's wiki side (env). Gives back: the reply, or null (then env holds a doubt).
  // The looking up (a question about a thing's property, answered from the world) is env.answerQuestion, in runner.mjs.
  answer: (S, words, env) => env.answerQuestion(words),
}
Object.freeze(ATOMS)

// ---- one class per word ----
export class Word { static senses = [] }
export const words = new Map()
export function word(name, kind, run, seed) {
  const cls = { [name]: class extends Word {} }[name]
  cls.word = name; cls.kind = kind; cls.seed = seed
  cls.senses = [{ when: "default", run }]
  words.set(name, cls)
  return cls
}
export const addSense = (name, when, run) => words.get(name).senses.push({ when, run })
