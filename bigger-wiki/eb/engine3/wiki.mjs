// Bigger's wiki: one page per word. Each line is stored once, on the page that owns it (the page it was taught on).
// Other pages only link to it. A word's roles (verb, noun...) are facts on its own page. Words in a line link to their pages.
import { readFileSync } from "node:fs"
import { gate } from "../engine2/gate.mjs"
import { ATOMS as A, newWorld, words, copyWorld } from "./atoms.mjs"
import { BASE } from "./base.mjs"
// A page is an assignment only through its name. (AceWiki names: letters, digits, _ and -, starting with a letter.)
export const ASSIGNMENT_NAME = /^Bigger_assignment_[A-Za-z0-9][A-Za-z0-9_-]*$/
export const isAssignment = (name) => ASSIGNMENT_NAME.test(name)
// An ability page says what Bigger can do: its "can" lines. It is named Bigger_ability_<name> and is a verb, like an assignment.
// It is never read as facts or counted as a word, and it does nothing until an assignment step uses it.
export const ABILITY_NAME = /^Bigger_ability_[A-Za-z0-9][A-Za-z0-9_-]*$/
export const isAbility = (name) => ABILITY_NAME.test(name)
// pages that are not facts: assignments and abilities
export const offWiki = (p) => !!(p.assignment || p.ability)
const named = (t) => (t?.f === "named" ? t.args[0] : null)

export function baseWiki() {
  const W = { pages: new Map(), S: newWorld(), log: [] }
  // read is taught by the read lesson, not loaded with the base (its atom is built in either way)
  for (const b of BASE.filter((b) => !b.lessonPage)) page(W, b.w, b.kind === "function word" ? null : { kind: b.kind, forms: b.forms || [] }, "base", { atom: b.atom, builtIn: !!b.builtIn, needs: b.needs, gives: b.gives })
  const owned = new Set()
  for (const b of BASE) for (const s of b.seed) if (!owned.has(s) && !/\breads\b/.test(s)) { owned.add(s); teach(W, b.w, s, "base") }
  page(W, "Bigger", { kind: "name" }, "base")
  for (const s of ["Bigger is a thing.", "Bigger takes a space in the world."]) teach(W, "Bigger", s, "base")
  return W
}
export function page(W, word, role, by, extra = {}) {
  let p = W.pages.get(word)
  if (!p) { p = { word, roles: [], lines: [], by, ...extra }; W.pages.set(word, p) }
  if (role && !p.roles.some((r) => r.kind === role.kind)) {
    // AceWiki allows one spelling per word: a second role gets an escaped spelling, shown as the word itself
    const spelling = p.roles.length ? `${word}-${role.kind.split(" ")[0]}` : word
    p.roles.push({ ...role, spelling, by })
  }
  return p
}
export const lexicon = (W) => {
  const out = {}
  for (const p of W.pages.values()) if (!offWiki(p)) for (const r of p.roles) out[r.spelling] = { kind: r.kind, forms: r.forms || [] }
  return out
}
// the fixed table: a parsed line -> the calls it runs
function translate(W, drs) {
  const cs = drs.args[1], obj = (v) => cs.find((c) => c.f === "object" && c.args[0]?.var === v)?.args[1]
  const rule = cs.find((c) => c.f === "=>")
  if (rule) {
    // "If X reads a sentence then ..." on X's own page: links X's ability to the built-in atom of that verb, if there is one
    const p = rule.args[0].args[1].find((c) => c.f === "predicate"), who = named(p?.args[2]), w = p && words.get(p.args[1])
    if (who && w?.senses?.[0]) return { calls: [[`how ${who} ${p.args[1]}s = built-in ${p.args[1]}(S, sentence)`, () => ((W.how ||= {})[`${who} ${p.args[1]}`] = p.args[1])]], note: "rule, kept on its page" }
    // "Every X is a Y.": X becomes a kind of Y, when Y is already a kind. It makes no X a thing of its own.
    const ifs = rule.args[0].args[1], thens = rule.args[1].args[1]
    const be = thens.find((c) => c.f === "predicate" && c.args[1] === "be")
    if (ifs.length === 1 && ifs[0].f === "object" && be && be.args[2]?.var === ifs[0].args[0]?.var && thens.every((c) => c === be || (c.f === "object" && c.args[0]?.var === be.args[3]?.var) || (c.f === "property" && c.args[0]?.var === be.args[3]?.var))) {
      const x = ifs[0].args[1], y = thens.find((c) => c.f === "object" && c.args[0]?.var === be.args[3]?.var)?.args[1]
      if (y) {
        if (!W.S.kinds.has(y)) return { calls: [], note: `rule, kept on its page; "${y}" is not a kind yet, so "${x}" is not made a kind`, doubt: `"${y}" is not a kind yet` }
        if (W.S.kinds.has(x) && W.S.kinds.get(x) !== y) return { calls: [], note: `rule, kept on its page; "${x}" is already a kind of ${W.S.kinds.get(x)}` }
        return { calls: [[`kindOf(S, "${x}", "${y}")`, () => A.kindOf(W.S, x, y)]], note: "rule, kept on its page" }
      }
    }
    return { calls: [], note: "rule, kept on its page" }
    return { calls: [], note: "rule, kept on its page" }
  }
  const can = cs.find((c) => c.f === "can")
  if (can) {
    const inner = can.args[0].args[1], p = inner.find((c) => c.f === "predicate"), verb = p.args[1], who = named(p.args[2])
    const what = inner.find((c) => c.f === "object" && c.args[0]?.var === p.args[3]?.var)?.args[1]
    if (!who) return { calls: [], note: "says what any such thing can do: stored, runs nothing" }
    const w = words.get(verb)
    if (!w) return { error: `"${verb}" has no built-in action` }
    // pick the sense whose condition fits what the action is done to; else the default sense
    const sense = w.senses.find((x) => x.when?.object === what) || w.senses.find((x) => x.when === "default")
    const name = sense.when === "default" ? verb : `${verb} (sense: object is a ${what})`
    return { calls: [[`able(S, "${who}", "${verb}", ${name})`, () => A.able(W.S, who, verb, (...a) => sense.run(W.S, ...a))]] }
  }
  const be = cs.find((c) => c.f === "predicate" && c.args[1] === "be" && c.args.length === 4)
  if (be && be.args[2]?.f === "string") { const wd = be.args[2].args[0], k = obj(be.args[3].var); return { calls: [[`role("${wd}", "${k}")`, () => (W.pages.get(wd).roleFacts ||= []).push(k)]] } }
  if (be && named(be.args[2])) { const x = named(be.args[2]), k = obj(be.args[3].var); return { calls: [[`create(S, "${k}", "${x}")`, () => A.create(W.S, k, x)]] } }
  // X's N is Y: set a property of a thing
  const of = cs.find((c) => c.f === "relation" && c.args[1] === "of" && named(c.args[2]))
  if (of && be && be.args[2]?.var === of.args[0].var && named(be.args[3])) {
    const x = named(of.args[2]), n = obj(of.args[0].var), y = named(be.args[3])
    return { calls: [[`set(S, "${x}", "${n}", "${y}")`, () => A.set(W.S, x, n, y)]] }
  }
  const take = cs.find((c) => c.f === "predicate" && c.args[1] === "take" && named(c.args[2]))
  if (take && obj(take.args[3]?.var) === "space") { const x = named(take.args[2]); return { calls: [[`takeSpace(S, "${x}")`, () => A.takeSpace(W.S, x)]] } }
  return { calls: [], note: "no table row: stored, runs nothing" }
}
// remove a line from its page, then build the world again from every line still kept, in the order they were taught
export function removeLine(W, owner, line) {
  const p = W.pages.get(owner), i = p ? p.lines.findIndex((l) => l.line === line) : -1
  if (i < 0) return false
  const already = new Set(rebuildWorld(W).map((b) => b.page + "\n" + b.line))   // lines that did not run before either
  p.lines.splice(i, 1)
  W.log.push({ page: owner, line, removed: true })
  return { broken: rebuildWorld(W).filter((b) => !already.has(b.page + "\n" + b.line)) }
}
export function rebuildWorld(W) {
  const broken = []
  W.S = newWorld()
  for (const p of W.pages.values()) p.roleFacts = []
  const left = new Map([...W.pages.values()].map((p) => [p.word, p.lines.map((l) => l.line)]))
  for (const e of W.log) {
    if (!e.page || e.refused || e.failed || e.removed || offWiki(W.pages.get(e.page) || {})) continue
    const rest = left.get(e.page), k = rest ? rest.indexOf(e.line) : -1
    if (k < 0) continue
    rest.splice(k, 1)
    const g = gate(e.line, lexicon(W)); if (!g.ok) continue
    const t = translate(W, g.drs)
    if (t.error || t.doubt) { if (t.doubt) broken.push({ page: e.page, line: e.line, why: t.doubt }); continue }
    try { for (const [, f] of t.calls) f() } catch (err) { broken.push({ page: e.page, line: e.line, why: err.message }) }
  }
  return broken
}
// would teaching this line work? Runs its calls on a copy of the world (word-role facts are left out). Gives back the error, or null.
export function dryTeach(W, owner, line) {
  const g = gate(line, lexicon(W)); if (!g.ok) return g.why
  const real = W.S; W.S = copyWorld(real)
  try { const t = translate(W, g.drs); if (t.error) return t.error; if (t.doubt) return t.doubt; for (const [js, f] of t.calls) if (!js.startsWith("role(")) f(); return null }
  catch (e) { return e.message } finally { W.S = real }
}
export function teach(W, owner, line, by) {
  if (offWiki(W.pages.get(owner) || {})) {
    // stored as written; checked by the parser, but never run or read as a fact here
    const g = gate(line, lexicon(W))
    W.pages.get(owner).lines.push({ line, by, parser: g.ok ? "passes" : "refused: " + g.why })
    W.log.push({ page: owner, line, js: `stored on the ${W.pages.get(owner).ability ? "ability" : "assignment"} page` })
    return true
  }
  const g = gate(line, lexicon(W))
  if (!g.ok) { W.log.push({ page: owner, line, refused: g.why }); return false }
  const t = translate(W, g.drs)
  if (t.error) { W.log.push({ page: owner, line, failed: t.error }); return false }
  let ran
  try { ran = t.calls.map(([js, f]) => { f(); return js }) } catch (e) { W.log.push({ page: owner, line, failed: e.message }); return false }
  W.pages.get(owner).lines.push({ line, by, js: ran.join("\n") || "", note: t.note })
  W.log.push({ page: owner, line, js: ran.join("; ") || t.note })
  return true
}
// a lesson file: "page: X (kind: form)" lines, then the lines that page owns. All pages are made first, then lines are taught.
export function teachFile(W, file, by = "lesson", skip = []) {
  let rows = readFileSync(file, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))
  // skip: pages left out of this load (for the checks that run without a page), with all their lines
  if (skip.length) { let on = true; rows = rows.filter((r) => { const m = r.match(/^page: (\S+)/); if (m) on = !skip.includes(m[1]); return on }) }
  const head = /^page: (\S+)(?: \(([^:)]+)(?:: ([^)]+))?\))?$/
  for (const r of rows) { const m = r.match(head); if (m) { const p = page(W, m[1], m[2] ? { kind: m[2], forms: m[3] ? [m[3]] : [] } : null, by); if (isAssignment(m[1])) p.assignment = true; if (isAbility(m[1])) p.ability = true } }
  let owner = null
  for (const r of rows) { const m = r.match(head); if (m) owner = m[1]; else teach(W, owner, r, by) }
}
// for parsing a call of an assignment ("Bigger Bigger_assignment_reads the input of the user."): the facts' words plus the assignment verbs
export const callLexicon = (W) => {
  const out = lexicon(W)
  for (const p of W.pages.values()) if (p.assignment) for (const r of p.roles) out[r.spelling] = { kind: r.kind, forms: r.forms || [] }
  return out
}
export const vocabulary = (W) => [...W.pages.values()].filter((p) => !offWiki(p)).map((p) => p.word)
export function linksOf(W, p) {
  const out = new Set()
  for (const l of p.lines) for (const q of W.pages.values()) if (q !== p && !offWiki(q) && q.roles.concat([{ spelling: q.word, forms: [] }]).some((r) =>
    [r.spelling, ...(r.forms || [])].some((f) => new RegExp(`(^|[^A-Za-z-])"?${f.replace(/[-]/g, "\\-")}"?(s|'s)?([^A-Za-z-]|$)`, "i").test(l.line)))) out.add(q.word)
  return [...out]
}
export const backlinks = (W, p) => [...W.pages.values()].filter((q) => q !== p && linksOf(W, q).includes(p.word)).map((q) => q.word)
export const dump = (W) => [...W.pages.values()].map((p) => ({ word: p.word, assignment: !!p.assignment, ability: !!p.ability, by: p.by, roles: p.roles, roleFacts: p.roleFacts || [], lines: p.lines, links: linksOf(W, p), backlinks: backlinks(W, p), builtIn: p.builtIn, atom: p.atom, needs: p.needs, gives: p.gives }))
