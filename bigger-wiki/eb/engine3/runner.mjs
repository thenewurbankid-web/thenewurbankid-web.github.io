// The step runner for assignments. An assignment is what a user gives Bigger, like a prompt or a small program.
// "X can V a K." lines give X an ability for this run: the built-in function behind the word V, in the sense that fits K.
// "X should V ..." lines are steps, run in order, each taking what the step before gave. The wiki is only read, never changed.
import { gate } from "../engine2/gate.mjs"
import { ATOMS as A, words, copyWorld } from "./atoms.mjs"
import { lexicon, isAssignment, offWiki, callLexicon, teach, dryTeach, page } from "./wiki.mjs"
import { partsOf, Facts, apply } from "../engine2/logic.mjs"
// An assignment page is a verb: the user calls it in a sentence, and its lines run with the input.
export function runCall(W, sentence, input) {
  const g = gate(sentence, callLexicon(W))
  if (!g.ok) return { trace: [`refused: ${g.why}`], words: null }
  const p = deep(conds(g.drs), (c) => c.f === "predicate"), verb = p?.args[1]
  if (!isAssignment(verb)) return { trace: [`${sentence}  -> "${verb}" is not an assignment: nothing runs`], words: null }
  const r = runGiven(W, verb, input)
  return { ...r, trace: [`${sentence}  -> call ${verb}(input)`, ...r.trace] }
}
// Run the assignment the user gives, by its page name. Nothing runs unless one is given.
export function runGiven(W, given, input) {
  if (!given) return { trace: ["no assignment given: nothing runs"], words: null }
  if (!isAssignment(given)) return { trace: [`"${given}" is not an assignment name (Bigger_assignment_<name>)`], words: null }
  const p = W.pages.get(given)
  if (!p) return { trace: [`no page "${given}"`], doubt: `What is "${given}"?` }
  return runAssignment(W, p.lines.map((l) => l.line), input)
}
const named = (t) => (t?.f === "named" ? t.args[0] : null)
const conds = (t) => (t?.f === "drs" ? t.args[1] : [])
function deep(cs, f) { for (const c of cs) { if (f(c)) return c; for (const a of c.args || []) { const r = a?.f === "drs" ? deep(a.args[1], f) : null; if (r) return r } } return null }
// the run's copy of the world. Actions are functions, which structuredClone can't copy, so they are set aside and copied by hand.
// the word a refusal stops at: after the parser's <> mark, else the first word it names, else the line's first word
const refusedWord = (g, line) => (g.why.split("<>")[1]?.trim().split(/\s+/)[0] || (g.words || []).find((w) => /[\p{L}]/u.test(w)) || String(line).trim().split(/\s+/)[0] || "").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
// Several assignments given together run one after another, each taking what the one before gave, on one shared run.
export function runCalls(W, sentences, input, opts = {}) {
  const S = copyWorld(W.S), trace = []
  let value = input
  for (const sentence of sentences) {
    const g = gate(sentence, callLexicon(W))
    if (!g.ok) { trace.push(`refused: ${g.why}`); return { trace, words: null } }
    const verb = deep(conds(g.drs), (c) => c.f === "predicate")?.args[1]
    if (!isAssignment(verb) || !W.pages.get(verb)) { trace.push(`${sentence}  -> "${verb}" is not a given assignment: nothing runs`); return { trace, words: null } }
    trace.push(`${sentence}  -> call ${verb}`)
    const r = runAssignment(W, W.pages.get(verb).lines.map((l) => l.line), value, S, opts)
    trace.push(...r.trace.map((t) => "   " + t))
    if (r.doubt) return { trace, doubt: r.doubt, words: null }
    value = r.words
  }
  return { trace, words: value }
}
// The wiki side of remember. Joins the words back into a line (a mark goes onto the word before it), lets the facts about
// pointing words decide what "your" and the like call, checks the line with the parser, checks that it is a fact (not a
// question) and is about the thing the step names, then teaches it on that thing's page, where the table runs it.
function env(W, S, { about, trace, mode = "keep", out = null, check = null }) {
  // the rules on fact pages (If ... then ...), read once per step
  const rules = () => {
    const rs = []
    for (const p of W.pages.values()) if (!offWiki(p)) for (const l of p.lines) {
      const g = gate(l.line, lexicon(W)), r = g.ok && g.drs.args[1].find((c) => c.f === "=>")
      if (r) rs.push({ text: l.line, if: partsOf(r.args[0].args[1]), then: partsOf(r.args[1].args[1]) })
    }
    return rs
  }
  // what the pointing words call, from the rules, given who tells whom (the hearing facts are still a stand-in)
  const callsWhen = (speaker, listener) => {
    const F = new Facts()
    F.add({ t: "obj", x: speaker.startsWith("name:") ? "s" : speaker, k: "person" }, "hearing")
    F.add({ t: "obj", x: listener.startsWith("name:") ? "l" : listener, k: "person" }, "hearing")
    F.add({ t: "obj", x: "line", k: "fact" }, "hearing")
    F.add({ t: "ev", e: "e0", verb: "tell", x: speaker, y: "line", z: listener }, "hearing")
    apply(F, rules())
    return F.list.filter((f) => f.t === "ev" && f.verb === "call" && f.x?.startsWith("str:") && f.y?.startsWith("name:")).map((f) => [f.x.slice(4), f.y.slice(5), F.keys.get(JSON.stringify(f))?.by])
  }
  const joinWords = (words) => words.reduce((o, w) => (/^[^\p{L}\p{N}]+$/u.test(w) && o ? o + w : o ? o + " " + w : w), "")
  const isNoun = (t) => [...W.pages.values()].some((p) => !offWiki(p) && p.roles.some((r) => r.kind === "noun" && (r.spelling === t || (r.forms || []).includes(t))))
  // the person's line in Bigger's strict words: each pointing word swapped for what it calls
  const strictOf = (words) => {
    const line = joinWords(words), calls = callsWhen("speaker", "name:Bigger")
    const toks = line.replace(/[.?!]$/, "").split(" "), mark = line.match(/[.?!]$/)?.[0] || ""
    return toks.map((t, i) => {
      const c = calls.find(([w]) => w === t.toLowerCase())
      if (!c) return t
      trace.push(`   "${t}" calls ${c[1]}, because: ${c[2]}`)
      return isNoun(toks[i + 1] || "") ? c[1] + "'s" : c[1]
    }).join(" ") + mark
  }
  const doubt = (d) => { out?.doubts.push(d); trace.push(`   doubt: ${d.text}`); return null }
  return {
    keepFact(words) {
      let strict = strictOf(words), checked = null
      trace.push(`   strict line: ${strict}`)
      // the before check (escape words) runs ahead of Bigger's own parser, when the run gives one
      if (check?.before) {
        checked = check.before(strict)
        if (!checked.ok) return doubt({ ...checked.doubt, page: about || null, line: strict })
        if (checked.strict !== strict) trace.push(`   before check: ${checked.note} -> ${checked.strict}`)
        strict = checked.strict
      }
      let g = gate(strict, lexicon(W)), newWord = null
      // one new word: the run may offer it a page (the kind that fits where it stands); it waits for the Yes with the fact
      if (!g.ok && check?.newWord) {
        const nw = check.newWord(strict, refusedWord(g, strict))
        if (nw?.doubt) return doubt({ ...nw.doubt, line: strict })
        if (nw?.ok) { newWord = nw.newWord; page(W, newWord.word, { kind: newWord.kind, forms: newWord.forms }, "waiting"); g = gate(strict, lexicon(W)); trace.push(`   new word: "${newWord.word}" as a ${newWord.kind} (${nw.note})`) }
      }
      try {
      if (!g.ok) { trace.push(`   refused: ${g.why}: nothing kept`); return null }
      if (g.drs.args[1].some((c) => c.f === "question")) { trace.push("   a question, not a fact: nothing kept"); return null }
      if (about && !JSON.stringify(g.drs).includes(`"named","args":["${about}"]`)) { trace.push(`   not about ${about}: nothing kept`); return null }
      // the page it goes on: the thing the step names, else the first word of the line that has a page (its subject)
      const owner = about || strict.replace(/[.?!]$/, "").split(" ").map((t) => t.replace(/'s$/, "")).find((t) => W.pages.has(t) && !offWiki(W.pages.get(t)) && W.pages.get(t).roles.some((r) => r.kind === "noun" || r.kind === "name")) || null
      if (!owner) { trace.push("   no page to keep it on: nothing kept"); return null }
      if (W.pages.get(owner)?.lines.some((l) => l.line === strict)) { trace.push(`   already on the ${owner} page: nothing new to keep`); out?.known.push({ page: owner, strict }); return strict }
      if (mode === "propose") {
        // a fact Bigger could not keep is never offered: try it on a copy of the world first
        const err = dryTeach(W, owner, strict)
        if (err) { trace.push(`   could not be kept: ${err}`); const w = err.match(/"([^"]+)" is not a kind/)?.[1]; return doubt(w ? { kind: "unknown-word", text: `What is a ${w}? I don't know it as a kind of thing yet.`, page: w, line: strict } : { kind: "unknown-word", text: `I can't keep "${strict}": ${err}`, page: owner, line: strict }) }
        // the after check (AceWiki reading and clashes), when the run gives one
        const a = check?.after ? check.after(strict, checked?.picks || []) : { ok: true, note: "no after check in this run" }
        if (!a.ok) return doubt({ ...a.doubt, page: owner, line: strict })
        // propose: the fact waits for the person's Yes. Nothing is in the wiki or the world yet.
        out?.proposals.push({ page: owner, strict, newWord, picks: checked?.picks || [], tried: checked?.tried || [], checks: { before: checked?.note || "no before check", after: a.note } })
        trace.push(`   waiting for your yes, for the ${owner} page: ${strict}`)
        return strict
      }
      if (!teach(W, owner, strict, "remembered")) { trace.push("   could not be kept"); return null }
      trace.push(`   kept on the ${owner} page: ${W.log.at(-1).js}`)
      return strict
      } finally { if (newWord && W.pages.get(newWord.word)?.by === "waiting") W.pages.delete(newWord.word) }
    },
    // answer: a question about a thing's property, answered from the world, said back with the words Bigger uses for itself
    answerQuestion(words) {
      const strict = strictOf(words)
      trace.push(`   strict line: ${strict}`)
      const g = gate(strict, lexicon(W))
      if (!g.ok) { trace.push(`   refused: ${g.why}`); if (!/\?$/.test(strict)) return null; return doubt({ kind: "unknown-word", text: `What is "${refusedWord(g, strict)}"?`, page: null }) }
      if (!g.drs.args[1].some((c) => c.f === "question")) { trace.push("   not a question: nothing to answer"); return null }
      const q = g.drs.args[1].find((c) => c.f === "question").args[0], cs = conds(q)
      const of = deep(cs, (c) => c.f === "relation" && c.args[1] === "of" && named(c.args[2]))
      if (!of) { trace.push("   no question about a thing's property: not answered"); return doubt({ kind: "no-answer", text: `I can't answer "${joinWords(words)}" yet.`, page: null }) }
      const x = named(of.args[2]), n = deep(cs, (c) => c.f === "object" && c.args[0]?.var === of.args[0]?.var)?.args[1]
      if (about && x !== about) { trace.push(`   not about ${about}: not answered`); return null }
      const value = A.get(S, x, n)
      trace.push(`   get(S, "${x}", "${n}") -> ${JSON.stringify(value ?? null)}`)
      // the words Bigger uses for itself when it tells a person something
      const mine = callsWhen("name:Bigger", "listener").find(([, to]) => to === x)
      if (mine) trace.push(`   "${mine[0]}" calls ${x} when Bigger tells, because: ${mine[2]}`)
      const own = mine ? mine[0][0].toUpperCase() + mine[0].slice(1) : `${x}'s`
      if (value === undefined || value === null) return doubt({ kind: "no-answer", text: `What is ${mine ? mine[0] : x + "'s"} ${n}?`, page: x })
      const reply = `${own} ${n} is ${value}.`
      out && (out.reply = reply)
      trace.push(`   reply: ${reply}`)
      return reply
    },
  }
}
// "X can V a K.": give X the built-in function behind V for this run, in the sense that fits K. Gives back a doubt or null.
function giveAbility(W, S, line, trace, pad = "") {
  const g = gate(line, lexicon(W))
  if (!g.ok) { const w = refusedWord(g, line); trace.push(`${pad}refused: ${g.why}`); return `What is "${w}"?` }
  const top = conds(g.drs), can = top.find((c) => c.f === "can")
  if (!can) { trace.push(`${pad}${line}  -> not an ability line: skipped`); return null }
  const p = deep(top, (c) => c.f === "predicate" && c.args[1] !== "be"), verb = p.args[1], who = named(p.args[2])
  const what = deep(conds(can.args[0]), (c) => c.f === "object" && c.args[0]?.var === p.args[3]?.var)?.args[1]
  const w = words.get(verb)
  if (!w) { trace.push(pad + line); return `How does ${who} ${verb}?` }
  const sense = w.senses.find((x) => x.when?.object === what) || w.senses.find((x) => x.when === "default")
  A.able(S, who, verb, (...a) => sense.run(S, ...a))
  trace.push(`${pad}${line}  -> able(S, "${who}", "${verb}", ${sense.when === "default" ? verb : `${verb}, sense for a ${what}`})`)
  return null
}
// the ability pages whose "can" lines give `who` the verb `verb`
function abilityPagesFor(W, who, verb) {
  return [...W.pages.values()].filter((p) => p.ability && p.lines.some((l) => {
    const g = gate(l.line, lexicon(W)); if (!g.ok) return false
    const q = deep(conds(g.drs), (c) => c.f === "predicate" && c.args[1] !== "be")
    return conds(g.drs).some((c) => c.f === "can") && q?.args[1] === verb && named(q.args[2]) === who
  }))
}
export function runAssignment(W, lines, input, S0, opts = {}) {
  const trace = [], S = S0 || copyWorld(W.S)          // the run works on a copy: the wiki's world is not changed by abilities
  const used = new Set()
  let value = input
  for (const line of lines) {
    const g = gate(line, lexicon(W))
    if (!g.ok) { const w = refusedWord(g, line); trace.push(`refused: ${g.why}`); return { trace, doubt: `What is "${w}"?` } }
    const top = conds(g.drs), can = top.find((c) => c.f === "can"), should = top.find((c) => c.f === "should")
    const p = deep(top, (c) => c.f === "predicate" && c.args[1] !== "be"), verb = p.args[1], who = named(p.args[2])
    const about = named(deep(top, (c) => c.f === "modifier_pp" && c.args[1] === "about")?.args[2])
    if (can) {
      const d = giveAbility(W, S, line, trace)
      if (d) return { trace, doubt: d }
    } else if (should) {
      // a step uses an ability: if X can't V yet on this run, the ability page that says "X can V ..." is used, all its lines
      if (!A.can(S, who, verb)) for (const ap of abilityPagesFor(W, who, verb)) if (!used.has(ap.word)) {
        used.add(ap.word); trace.push(`uses ${ap.word}`)
        for (const l of ap.lines) { const d = giveAbility(W, S, l.line, trace, "   "); if (d) return { trace, doubt: d } }
      }
      if (!A.can(S, who, verb)) { trace.push(line); return { trace, doubt: `Can ${who} ${verb}?` } }
      value = A.do(S, who, verb, value, env(W, S, { about, trace, ...opts }))
      trace.push(`${line}  -> ${JSON.stringify(value)}`)
    } else trace.push(`${line}  -> not a step or an ability: skipped`)
  }
  return { trace, words: value }
}
