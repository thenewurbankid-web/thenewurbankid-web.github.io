// Checks every base word: its seed sentences pass the unchanged APE, its true example runs true, its false example runs false.
// Then builds Bigger from the atoms, and checks the replacement lines (shown, not loaded).
import { gate } from "../engine2/gate.mjs"
import { BASE, exampleWorld } from "./base.mjs"
import { ATOMS as A, words, newWorld } from "./atoms.mjs"
import { writeFileSync } from "node:fs"
const lex = Object.fromEntries(BASE.filter((b) => b.kind !== "function word").map((b) => [b.w, { kind: b.kind, forms: b.forms || [] }]))
lex.Bigger = { kind: "name" }
const results = BASE.map((b) => {
  const seeds = b.seed.map((s) => { const g = gate(s, lex); return { s, ok: g.ok, why: g.why } })
  let yes, no
  try { yes = b.yes(exampleWorld()) } catch (e) { yes = "error: " + e.message }
  try { no = b.no(exampleWorld()) } catch (e) { no = "error: " + e.message }
  const wanted = b.wanted && { s: b.wanted, ok: gate(b.wanted, lex).ok, why: gate(b.wanted, lex).why }
  return { word: b.w, kind: b.kind, atom: b.atom, js: b.js, seeds, wanted, builtIn: !!b.builtIn, needs: b.needs, gives: b.gives, yes: { says: b.says[0], ran: yes }, no: { says: b.says[1], ran: no }, ok: seeds.every((x) => x.ok) && yes === true && no === false }
})
for (const r of results) console.log(`${r.ok ? "OK " : "BAD"} ${r.word.padEnd(13)} seed ${r.seeds.map((x) => x.ok ? "ok" : "REFUSED " + x.why).join(", ")}; true ${r.yes.ran}; false ${r.no.ran}`)
// Bigger, built only from the atoms
const S = newWorld(), steps = []
const run = (js, f) => { const v = f(); steps.push({ js, gives: v instanceof Object ? v.name : v }) }
run('create(S, "thing", "Bigger")', () => A.create(S, "thing", "Bigger"))
run('takeSpace(S, "Bigger")', () => A.takeSpace(S, "Bigger"))
run('physical(S, "Bigger")', () => A.physical(S, "Bigger"))
run('isIn(S, "Bigger", "world")', () => A.isIn(S, "Bigger", "world"))
run('able(S, "Bigger", "listen", () => "Bigger listens.")', () => A.able(S, "Bigger", "listen", () => "Bigger listens."))
run('do(S, "Bigger", "listen")', () => A.do(S, "Bigger", "listen"))
const biggerLines = ["Bigger is a thing.", "Bigger takes a space in the world.", "Bigger is physical.", "Bigger can read.", "Bigger can read a sentence."].map((s) => ({ s, ok: gate(s, lex).ok }))
console.log("Bigger:", steps.map((x) => `${x.js} -> ${x.gives}`).join(" | "), "|", biggerLines.map((x) => x.s + (x.ok ? " ok" : " REFUSED")).join(" "))
// replacements for the three wrong lines: checked, NOT loaded
const more = { ...lex, name: { kind: "noun" }, person: { kind: "noun" }, fact: { kind: "noun" }, noun: { kind: "noun" }, word: { kind: "noun" }, place: { kind: "noun" }, talk: { kind: "verb without object", forms: ["talks"] } }
const proposals = [
  { was: "Every person is a thing.", now: ["A person is a physical thing.", "A person can talk."] },
  { was: "Every fact is a thing.", now: ["A fact is a non-physical thing."] },
  { was: "Every name is a word that calls a thing.", now: ["A name is a noun."], then: { line: "A noun is a word that names a person or that names a place or that names a thing.", note: "the dictionary's own wording; it needs the verb 'name' too, and it loops back to name, so name and noun become one base pair Bigger points to" } },
].map((p) => ({ ...p, now: p.now.map((s) => ({ s, ok: gate(s, more).ok })), then: p.then && { ...p.then, ok: gate(p.then.line, { ...more, name: { kind: "verb", forms: ["names"] } }).ok } }))
for (const p of proposals) console.log("was:", p.was, "| now:", p.now.map((x) => x.s + (x.ok ? " ok" : " REFUSED")).join(" "), p.then ? "| then: " + p.then.line + (p.then.ok ? " ok" : " REFUSED") : "")
console.log("vocabulary (registry keys):", [...words.keys()].join(", "))
writeFileSync(new URL("atoms.json", import.meta.url), JSON.stringify({ results, bigger: { steps, lines: biggerLines, world: { things: [...S.things.values()].map((t) => ({ name: t.name, kind: t.kind, properties: Object.fromEntries(t.properties), actions: [...t.actions.keys()] })), spaces: Object.fromEntries([...S.things.get("world").spaces].map(([k, v]) => [k, v.name])) } }, proposals, vocabulary: [...words.keys()], atomsSource: Object.fromEntries(Object.entries(A).map(([k, f]) => [k, f.toString()])) }, null, 2))
