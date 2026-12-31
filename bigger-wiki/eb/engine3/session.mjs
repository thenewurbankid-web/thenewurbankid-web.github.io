// A session: Bigger with the person. The shape is in contract.mjs. Facts only ever wait; a press of Yes keeps them.
// Every turn is written to the turn log (outside the wiki, never a fact), for the subconscious layer to learn from later.
import { runCalls } from "./runner.mjs"
import { teach, offWiki, lexicon, removeLine, page } from "./wiki.mjs"
import { before, after, plain } from "./escape.mjs"
import { gate } from "../engine2/gate.mjs"
import { createHash } from "node:crypto"
export const READ = "Bigger Bigger_assignment_reads the input of the user."
export const REMEMBER = "Bigger Bigger_assignment_remembers the input of the user."
export const ANSWER = "Bigger Bigger_assignment_answers the input of the user."
// teach mode: learn keeps facts about anything, each on the page of its subject (remember keeps only facts about Bigger)
export const LEARN = "Bigger Bigger_assignment_learns the input of the user."

// the stored roles, in the shape the checks read: plain word, kind, spelled page name, plain form -> spelled form
export function rolesOf(W) {
  const out = []
  for (const p of W.pages.values()) if (!offWiki(p)) for (const r of p.roles) {
    const forms = { [p.word]: r.spelling }
    for (const f of r.forms || []) forms[f.startsWith(r.spelling) && r.spelling !== p.word ? p.word + f.slice(r.spelling.length) : f] = f
    if (r.kind === "noun" && !(r.forms || []).length) forms[p.word + "s"] = r.spelling + "s"
    out.push({ plain: p.word, kind: r.kind, spelling: r.spelling, forms })
  }
  return out
}
const hashOf = (W) => createHash("sha256").update(JSON.stringify([...W.pages.values()].map((p) => [p.word, p.lines.map((l) => l.line)]))).digest("hex").slice(0, 12)

export function newSession(W, { ace = null, given = [READ, REMEMBER, ANSWER], name = "s1" } = {}) {
  const S = { W, ace, given, name, waiting: [], doubts: [], turns: [], thoughts: [], n: 0, aceStored: [] }
  if (ace) mirror(S)
  return S
}
// AceWiki mirror: every word Bigger has, and every fact line AceWiki can read. Lines it can't read are listed, not reworded.
function mirror(S) {
  const type = { noun: (r) => ["noun", [r.spelling, r.forms[r.plain + "s"] || r.spelling + "s"]], name: (r) => ["propername", [r.spelling, false, "", false]], verb: (r) => ["trverb", [Object.values(r.forms).find((f) => f !== r.spelling) || r.spelling + "s", r.spelling, r.spelling + "ed"]] }
  S.mirror = { words: [], lines: [], cannotRead: [] }
  for (const r of rolesOf(S.W)) if (type[r.kind]) { const [t, f] = type[r.kind](r); S.mirror.words.push({ word: r.spelling, ...S.ace({ op: "word", type: t, forms: f }) }) }
  for (const p of S.W.pages.values()) if (!offWiki(p)) for (const l of p.lines) tellAce(S, l.line, p.word)
}
function tellAce(S, line, page) {
  const r = S.ace({ op: "tell", line })
  if (r.verdict === "accepted") { S.aceStored.push(line); S.mirror?.lines.push({ page, line }); return "stored in AceWiki" }
  S.mirror?.cannotRead.push({ page, line, why: r.verdict === "refused" ? `AceWiki can't read it at "${r.doubt?.word || "the end"}"` : r.verdict })
  return r.verdict === "refused" ? `AceWiki can't read it at "${r.doubt?.word || "the end"}", so it is not checked for clashes` : r.verdict
}
// the kinds a new word may get, as Bigger's parser knows them; each is tried where the word stands in the line
const NEW_WORD_KINDS = ["noun", "name", "verb", "adjective"]
const checksFor = (S) => {
  const roles = rolesOf(S.W)
  return {
    newWord: (line, w) => {
      if (!w || S.W.pages.has(w)) return null
      const fits = NEW_WORD_KINDS.map((kind) => ({ word: w, kind, forms: kind === "noun" || kind === "verb" ? [w + "s"] : [] }))
        .filter((nw) => gate(line, { ...lexicon(S.W), [w]: { kind: nw.kind, forms: nw.forms } }).ok)
      if (fits.length === 1) return { ok: true, newWord: fits[0], note: "the only kind that fits here" }
      if (!fits.length) return { doubt: { kind: "unknown-word", text: `What is "${w}"?`, page: null } }
      return { doubt: { kind: "unknown-word", text: `What is "${w}"? Is it ${fits.map((f) => (f.kind === "adjective" ? "an " : "a ") + f.kind).join(" or ")} here?`, page: null } }
    },
    before: (line) => before(line, roles),
    after: (strict, picks) => {
      if (!S.ace) return { ok: true, note: "AceWiki is not running here: not checked for clashes" }
      const a = after(strict, picks, S.ace, S.aceStored, roles)
      if (!a.ok && a.doubt?.kind === "unknown-word") return { ok: true, note: `AceWiki can't read this line ("${a.ace.doubt?.word}"), so it is not checked for clashes` }
      return a.ok ? { ok: true, note: "AceWiki read every picked word as picked; no clash with stored facts (" + a.checkedBy + ")" } : a
    },
  }
}
// a thought: one question Bigger settled (or could not), its answer, and who gave it. Kept for the subconscious layer.
const think = (S, turn, q, a, by, extra = {}) => { const same = S.thoughts.find((x) => x.turn === (turn?.n ?? null) && x.q === q && x.a === a && !extra.open); if (same) return same; const t = { id: "t" + (S.thoughts.length + 1), turn: turn?.n ?? null, q, a, by, confirmed: by === "the person", ...extra }; S.thoughts.push(t); return t }
const addDoubt = (S, d, turn) => { const same = S.doubts.find((o) => o.status === "open" && o.text === d.text && o.page === (d.page ?? null)); if (same) { turn?.doubts.push(same.id); return same }
  const x = { id: "d" + ++S.n, status: "open", page: null, about: null, clashesWith: [], options: [], ...d }; S.doubts.push(x); turn?.doubts.push(x.id); x.thought = think(S, turn, x.text, null, "the person", { open: true, doubt: x.id }).id; return x }
const settle = (S, d, answer) => { d.status = "settled"; d.answer = answer; const t = S.thoughts.find((x) => x.id === d.thought); if (t) { t.a = answer; t.open = false } }
const result = (S, turn, extra = {}) => ({ waiting: S.waiting.filter((w) => w.status === "waiting"), doubts: S.doubts.filter((d) => d.status === "open"), reply: turn?.reply ?? null, trace: turn?.trace || [], turn: turn?.n, ...extra })

// tell / propose: run the given assignments on the person's line. Facts come back waiting; nothing is kept.
export function propose(S, input, from = "person") {
  const before0 = hashOf(S.W)
  const turn = { v: 2, n: S.turns.length, session: S.name, ts: new Date().toISOString(), input: { from, text: input }, words: null, picks: [], doubts: [], waiting: [], reply: null, person: null, changed: [], confirmed: false, before: before0, after: before0, trace: [] }
  S.turns.push(turn)
  const check = checksFor(S)
  for (const call of S.given.filter((c) => c !== READ)) {
    const out = { proposals: [], doubts: [], reply: null, known: [] }
    const r = runCalls(S.W, S.given.includes(READ) ? [READ, call] : [call], input, { mode: "propose", out, check })
    turn.trace.push(...r.trace)
    turn.words ??= wordsRead(r.trace)
    if (r.doubt) addDoubt(S, { kind: "no-ability", text: r.doubt }, turn)
    for (const t of r.trace) {
      let m
      if ((m = t.match(/"([^"]+)" calls (\S+), because: (.*)$/))) think(S, turn, `In "${input}", what does "${m[1]}" call?`, `${m[2]}.`, "the wiki", { because: m[3] })
      if ((m = t.match(/a question, not a fact: nothing kept/))) think(S, turn, `Is "${input}" a fact to keep?`, "No, it is a question.", "Bigger's checks")
      if ((m = t.match(/get\(S, "([^"]+)", "([^"]+)"\) -> (.*)$/))) think(S, turn, `What is ${m[1]}'s ${m[2]}?`, m[3] === "null" ? "I don't know." : `${m[1]}'s ${m[2]} is ${JSON.parse(m[3])}.`, "the wiki")
    }
    for (const d of out.doubts) addDoubt(S, { ...d, options: d.options || [], choices: d.choices || [] }, turn)
    for (const p of out.proposals) {
      // the same fact already waiting: no second card
      const again = S.waiting.find((x) => x.status === "waiting" && x.strict === p.strict && x.page === p.page)
      if (again) { turn.waiting.push(again.id); continue }
      const w = { id: "w" + ++S.n, line: plain(p.strict, rolesOf(S.W)), strict: p.strict, page: p.page, newWord: p.newWord || null, from: { assignment: call.split(" ")[1], input }, checks: p.checks, status: "waiting", turn: turn.n }
      S.waiting.push(w); turn.waiting.push(w.id)
      for (const k of p.picks) think(S, turn, `In "${input}", is "${k.word}" ${p.tried.filter((x) => x.picks.some((y) => y.at === k.at)).map((x) => x.picks.find((y) => y.at === k.at).role.kind).filter((v, i, a) => a.indexOf(v) === i).map((v) => "a " + v).join(" or ")}?`, `A ${k.role.kind}.`, "Bigger's checks")
      think(S, turn, `Does "${w.line}" clash with what I know?`, w.checks.after.startsWith("AceWiki read") ? "No." : "Not checked: " + w.checks.after, "the wiki")
      w.thought = think(S, turn, `Is "${w.line}" right?`, null, "the person", { open: true, waiting: w.id }).id
      turn.picks.push(...p.picks.map((k) => ({ word: k.word, picked: k.role.spelling, possible: rolesOf(S.W).filter((r) => r.plain.toLowerCase() === k.word.toLowerCase()).map((r) => r.spelling) })))
    }
    for (const k of out.known) { think(S, turn, `Do I know "${plain(k.strict, rolesOf(S.W))}" already?`, `Yes, it is on the ${k.page} page.`, "the wiki"); (turn.known ||= []).push(k) }
    if (out.reply) {
      turn.reply = out.reply
      // an earlier doubt this reply now answers (asked before the fact was kept) is settled by the wiki
      for (const d of S.doubts.filter((x) => x.status === "open" && x.kind === "no-answer" && !turn.doubts.includes(x.id))) if (S.thoughts.find((t) => t.id === d.thought)) { settle(S, d, out.reply); const t = S.thoughts.find((x) => x.id === d.thought); t.by = "the wiki"; t.confirmed = false }
    }
  }
  return result(S, turn)
}
const wordsRead = (trace) => { const l = trace.find((t) => t.includes("should separate every mark")); try { return JSON.parse(l.split("  -> ")[1]) } catch { return null } }
const logPerson = (S, w, answer, changed = []) => { const th = S.thoughts.find((x) => x.id === w.thought); if (th) { th.a = answer === "yes" ? "Yes." : "No."; th.open = false }
  const t = S.turns[w.turn]; if (t) { t.person = answer; t.changed.push(...changed); t.confirmed = answer === "yes"; t.after = hashOf(S.W) } }

// keep: the Yes button. The fact goes on its page (the world runs it) and into AceWiki.
export function keep(S, id) {
  const w = S.waiting.find((x) => x.id === id && x.status === "waiting")
  if (!w) return result(S, null, { error: `no waiting fact ${id}` })
  // the same fact waiting twice: the second Yes keeps nothing new
  if (S.W.pages.get(w.page)?.lines.some((l) => l.line === w.strict)) { w.status = "kept"; w.kept = { js: "already on the page", aceWiki: "already sent" }; logPerson(S, w, "yes"); return result(S, null, { kept: w }) }
  if (w.newWord && !S.W.pages.has(w.newWord.word)) {
    page(S.W, w.newWord.word, { kind: w.newWord.kind, forms: w.newWord.forms }, "confirmed")
    // the open "What is ...?" doubts about this word are answered by the Yes
    for (const d of S.doubts.filter((d) => d.status === "open" && d.text.startsWith(`What is "${w.newWord.word}"?`))) settle(S, d, `"${w.newWord.word}" is a ${w.newWord.kind}.`)
    if (S.ace && ["noun", "name", "verb"].includes(w.newWord.kind)) { const r = rolesOf(S.W).find((x) => x.spelling === w.newWord.word); const t = { noun: ["noun", [r.spelling, r.spelling + "s"]], name: ["propername", [r.spelling, false, "", false]], verb: ["trverb", [r.spelling + "s", r.spelling, r.spelling + "ed"]] }[w.newWord.kind]; S.ace({ op: "word", type: t[0], forms: t[1] }) }
  }
  if (!teach(S.W, w.page, w.strict, "confirmed")) return result(S, null, { error: S.W.log.at(-1).refused || S.W.log.at(-1).failed })
  w.status = "kept"; w.kept = { js: S.W.log.at(-1).js, aceWiki: S.ace ? tellAce(S, w.strict, w.page) : "AceWiki is not running here" }
  logPerson(S, w, "yes", [{ page: w.page, line: w.strict }])
  return result(S, null, { kept: w })
}
// drop: the No button. Nothing is kept, and Bigger asks what is wrong.
export function drop(S, id) {
  const w = S.waiting.find((x) => x.id === id && x.status === "waiting")
  if (!w) return result(S, null, { error: `no waiting fact ${id}` })
  w.status = "dropped"
  const d = addDoubt(S, { kind: "what-is-wrong", text: "What is wrong?", page: w.page, about: w.id })
  logPerson(S, w, "no")
  return result(S, null, { asked: d })
}
// correct: the person's typed answer to a doubt. It goes through the same assignments and checks as any line.
export function correct(S, doubtId, line) {
  const d = S.doubts.find((x) => x.id === doubtId); if (d) settle(S, d, line)
  const about = d?.about && S.waiting.find((w) => w.id === d.about)
  if (about && S.turns[about.turn]) S.turns[about.turn].person = "correction: " + line
  return { ...propose(S, line, "correction"), settled: d || null }
}
// pick: the person presses one option of a which-form doubt; that form goes on through the after check.
export function pick(S, doubtId, i) {
  const c = S.doubts.find((x) => x.id === doubtId && x.kind === "clash" && x.options?.length)
  if (c) {
    if (!c.options[i]) return result(S, null, { error: `no option ${i} on ${doubtId}` })
    settle(S, c, c.options[i])
    if (i === 0) return result(S, null, { settled: c })                        // what Bigger knows stays; the new line is not kept
    const wrong = c.clashesWith[i - 1], owner = [...S.W.pages.values()].find((p) => p.lines.some((l) => l.line === wrong))?.word
    const r = remove(S, owner, wrong)
    // the new line goes through the checks again, now without the line said to be wrong
    const a = checksFor(S).after(c.new, [])
    if (!a.ok) return { ...r, asked: addDoubt(S, { ...a.doubt, page: c.page }) }
    const w = { id: "w" + ++S.n, line: plain(c.new, rolesOf(S.W)), strict: c.new, page: c.page, from: { assignment: "pick", input: c.line }, checks: { before: "the person said which line was wrong", after: a.note }, status: "waiting", turn: S.turns.length - 1 }
    S.waiting.push(w)
    return { ...result(S, null, { settled: c, waitingNew: w }), removed: r.removed, broken: r.broken }
  }
  const d = S.doubts.find((x) => x.id === doubtId && x.kind === "which-form")
  if (!d?.choices?.[i]) return result(S, null, { error: `no option ${i} on ${doubtId}` })
  settle(S, d, d.options[i])
  const strict = d.choices[i], a = checksFor(S).after(strict, [])
  if (!a.ok) return result(S, null, { asked: addDoubt(S, { ...a.doubt, page: d.page }) })
  const w = { id: "w" + ++S.n, line: plain(strict, rolesOf(S.W)), strict, page: d.page, from: { assignment: "pick", input: d.line }, checks: { before: "picked by the person: " + d.options[i], after: a.note }, status: "waiting", turn: S.turns.length - 1 }
  S.waiting.push(w)
  return result(S, null, { waitingNew: w })
}
// remove: the person takes a kept line off a page. The world is built again without it, and AceWiki forgets it.
export function remove(S, pageName, line) {
  const known = S.W.pages.get(pageName)?.lines.find((l) => l.line === line || plain(l.line, rolesOf(S.W)) === line)
  const gone = known && removeLine(S.W, pageName, known.line)
  if (!gone) return result(S, null, { error: `"${line}" is not on the ${pageName} page` })
  if (S.ace) { S.ace({ op: "forget", line: known.line }); S.aceStored = S.aceStored.filter((x) => x !== known.line) }
  const turn = { v: 2, n: S.turns.length, session: S.name, ts: new Date().toISOString(), input: { from: "person", text: `remove: ${line}` }, words: null, picks: [], doubts: [], waiting: [], reply: null, person: "remove", changed: [{ page: pageName, removed: known.line }], confirmed: true, before: null, after: hashOf(S.W), trace: [] }
  S.turns.push(turn)
  think(S, turn, `Is "${plain(known.line, rolesOf(S.W))}" still right?`, "No, take it off.", "the person")
  // lines that leaned on the removed one (a kind it made) no longer run: each one gets a doubt on its page
  for (const b of gone.broken) addDoubt(S, { kind: "clash", text: `"${plain(b.line, rolesOf(S.W))}" no longer works without "${plain(known.line, rolesOf(S.W))}" (${b.why}). Is it still right?`, page: b.page, line: b.line }, turn)
  return result(S, null, { removed: { page: pageName, line: known.line }, broken: gone.broken })
}
export const tell = propose, yes = keep, no = drop, ask = propose
// the turn log, one JSON row per line: outside the wiki, never a fact. Only rows with the person's yes are confirmed.
// the thought log: one question and answer per row, with who answered. Only rows answered by the person are confirmed.
export const thoughtLog = (S) => S.thoughts.map((t) => JSON.stringify(t)).join("\n") + "\n"
export const turnLog = (S) => S.turns.map((t) => JSON.stringify({ ...t, trace: undefined })).join("\n") + "\n"
