// block: Adapter
// The adapter in front of Bigger's engine (engine3, used unchanged). The screen talks only to this.
// Contract: every call gives back { reply, waiting, doubts, trace } (see engine3/contract.mjs).
// It uses the engine's own session (propose / keep / drop / correct / pick / remove); there is no stand-in engine.
// Nothing reaches the wiki before a Yes press.
import { pathToFileURL } from "node:url"
import { existsSync } from "node:fs"

export const ENGINE_DIR = globalThis.BIGGER_ENGINE_DIR || globalThis.process?.env?.BIGGER_ENGINE || "../bigger-questions/engine3/"
// load one engine file by name
const load = (f) => import(pathToFileURL(ENGINE_DIR + f).href)
// an answer with nothing in it
const empty = () => ({ reply: null, waiting: [], doubts: [], trace: [] })

// fresh: true = the person's NEW wiki, core atoms only, taught line by line from the queue (when engine3 offers it)
export async function openEngine({ fresh: wantFresh = false } = {}) {
  const wiki = await load("wiki.mjs")
  const sess = existsSync(ENGINE_DIR + "session.mjs") ? await load("session.mjs") : null
  const empty = sess?.emptyWiki || wiki.emptyWiki
  if (wantFresh && empty && sess?.newSession) return engineSession(sess, wiki, () => empty(), await startAceWiki(), "new wiki")
  // build the starting wiki: the base wiki plus the lessons
  const fresh = () => {
    const W = wiki.baseWiki()
    wiki.teachFile(W, ENGINE_DIR + "lessons/read.txt")
    wiki.teachFile(W, ENGINE_DIR + "lessons/remember.txt")
    if (existsSync(ENGINE_DIR + "lessons/answer.txt")) wiki.teachFile(W, ENGINE_DIR + "lessons/answer.txt")
    if (existsSync(ENGINE_DIR + "lessons/learn.txt")) wiki.teachFile(W, ENGINE_DIR + "lessons/learn.txt")
    return W
  }
  if (sess?.newSession && sess.propose && sess.keep && sess.drop && sess.correct) return engineSession(sess, wiki, fresh, await startAceWiki(), wantFresh ? "current wiki (this engine has no empty wiki yet)" : "current wiki")
  throw new Error("this engine has no session (propose, keep, drop, correct), so the screen can't use it")
}

// engine3's own session: its calls give back every open item; the screen wants what this call made or changed.
// So the adapter compares the session's items before and after each call and passes on only those. Nothing else is changed.
// AceWiki (unchanged, HermiT) as the clash check: engine3's Gate2 on 127.0.0.1, one fresh wiki per session.
// Only on a computer that has it built (BIGGER_ACEWIKI=1, see README); in the page there is none yet.
let acePort = 9300 + ((globalThis.process?.pid || 0) % 500) * 2
// start AceWiki as the clash check, in the page or on this computer; nothing if there is none
export async function startAceWiki() {
  // in the page: the TeaVM build of Gate2, called directly
  if (globalThis.BIGGER_ACEWIKI_IN_PAGE && globalThis.gateCall) return { ace: (body) => JSON.parse(globalThis.gateCall(JSON.stringify(body))), stop() {}, where: "in the page" }
  const env = globalThis.process?.env || {}
  if (!env.BIGGER_ACEWIKI) return null
  const { spawn } = await import("node:child_process"), { mkdtempSync } = await import("node:fs")
  const port = ++acePort, dir = mkdtempSync("/tmp/bigger-acewiki-")
  const child = spawn("sh", [ENGINE_DIR + "acewiki/gate2.sh", dir + "/data", "bigger", String(port)], { stdio: ["ignore", "pipe", "pipe"] })
  await new Promise((ok, no) => { child.stdout.on("data", (d) => String(d).includes("gate ready") && ok()); child.on("exit", (c) => no(new Error("AceWiki gate stopped: " + c))) })
  globalThis.process.on?.("exit", () => child.kill())
  const esc = await load("escape.mjs")
  // give back the clash check, and stop, which ends the AceWiki gate
  return { ace: esc.aceWiki(port), port, stop: () => child.kill() }
}

// wrap engine3's own session so each call gives back only what it made or changed
function engineSession(s, wiki, fresh, aw, which = "current wiki") {
  const S = s.newSession(fresh(), aw ? { ace: aw.ace } : {})
  // changing and removing a kept fact goes through the engine's own remove
  const confirmed = [], changes = new Map()   // changes: id -> { id, kind: "remove" | "change", page, line, status }
  let c = 0, lastRemove = null
  // note the status of every waiting fact and doubt, by id
  const snap = () => new Map([...S.waiting, ...S.doubts].map((x) => [x.id, x.status]))
  // run one engine call and give back only the facts and doubts it changed, with its steps
  const call = (f, extra = {}) => {
    const was = snap()
    let r
    try { r = f() || {} } catch (e) { r = { error: "the engine stopped on this step: " + (e.message || e) } }
    // the items whose status moved during this call
    const changed = (xs) => xs.filter((x) => was.get(x.id) !== x.status).map((x) => ({ ...x }))
    const trace = [...(r.trace || [])]
    if (r.error) trace.push("refused: " + r.error)
    if (r.kept) { confirmed.push({ page: r.kept.page, strict: r.kept.strict }); trace.push(`kept on the ${r.kept.page} page: ${r.kept.kept?.js || r.kept.strict}` + (r.kept.kept?.aceWiki ? ` (${r.kept.kept.aceWiki})` : "")) }
    const waiting = changed(S.waiting).map((w) => (extra.replaces && w.status === "waiting" ? { ...w, replaces: extra.replaces } : w))
    for (const w of waiting) if (w.replaces) changes.set(w.id, { kind: "change", ...w.replaces })
    return { reply: r.reply ?? null, waiting, doubts: changed(S.doubts), trace }
  }
  // take a kept fact out and build the wiki again without it; gives back why not, if it can't
  function rebuild(without) {
    const i = confirmed.findIndex((k) => k.page === without.page && k.strict === without.line)
    if (i < 0) return `"${without.line}" is not a fact you said yes to, so it can't be removed here`
    confirmed.splice(i, 1)
    // engine3's own remove, when it has one: it takes the line off and builds the world again
    if (!s.remove) return "this engine has no remove"
    let why = null
    lastRemove = call(() => { const r = s.remove(S, without.page, without.line); why = r.error || null; return r })
    return why
  }
  // an answer with nothing in it
  const empty = () => ({ reply: null, waiting: [], doubts: [], trace: [] })
  // teach mode, switched by hand: the learn assignment keeps facts about anything; use mode keeps only facts about Bigger
  const USE = S.given, TEACH = s.LEARN ? [s.READ, s.LEARN, s.ANSWER].filter(Boolean) : null
  return {
    canTeach: !!TEACH,
    // say whether teach mode is on
    teaching: () => S.given === TEACH,
    // switch teach mode on or off
    setTeach(on) {
      if (on && !TEACH) return { ...empty(), teach: false, trace: ["this engine has no learn assignment, so teach mode can't be switched on"] }
      S.given = on ? TEACH : USE
      return { ...empty(), teach: !!on, trace: [on ? "teach mode on: Bigger keeps facts about anything, after your Yes" : "teach mode off: Bigger keeps only facts about itself, after your Yes"] }
    },
    wiki: which,
    // the lines of the current wiki, in teaching order, for the person to send one at a time
    queue: () => (s.queue ? s.queue(S) : s.lessonQueue ? s.lessonQueue() : []).map((q, i) => ({ id: q.id ?? "q" + (q.n ?? i + 1), page: q.page, line: q.line, why: q.why || "", newWords: q.newWords || [] })),
    engine: "engine3 session" + (aw ? " + AceWiki (HermiT) clash check" : ", no AceWiki here: lines are not checked for clashes"),
    // stop the AceWiki gate
    stop: () => aw?.stop(),
    // send what the person typed to the engine
    tell: (input) => call(() => s.propose(S, input)),
    // the Yes button: keep a waiting fact, or carry out a waiting removal
    yes(id) {
      const ch = changes.get(id)
      if (ch?.kind === "remove") {
        if (ch.status !== "waiting") return { ...empty(), trace: [`no waiting removal ${id}`] }
        const why = rebuild({ page: ch.page, line: ch.strict }); if (why) return { ...empty(), trace: ["refused: " + why] }
        ch.status = "kept"
        return { ...empty(), doubts: lastRemove?.doubts || [], waiting: [{ ...ch }], trace: [`removed from the ${ch.page} page: ${ch.line} (the engine's remove)`] }
      }
      const r = call(() => s.keep(S, id))
      if (ch?.kind === "change" && r.waiting.some((w) => w.id === id && w.status === "kept")) {
        const why = rebuild(ch)
        r.trace.push(why ? "the old line stays: " + why : `replaced on the ${ch.page} page: ${ch.line}`)
      }
      return r
    },
    // the No button: drop a waiting fact, or call off a waiting removal
    no(id) {
      const ch = changes.get(id)
      if (ch?.kind === "remove") { if (ch.status === "waiting") ch.status = "dropped"; return { ...empty(), waiting: [{ ...ch }], trace: ["nothing removed"] } }
      return call(() => s.drop(S, id))
    },
    // answer a doubt with the person's own line
    correct: (doubtId, line) => call(() => s.correct(S, doubtId, line)),
    // a clash doubt: option 0 keeps what Bigger knows; another option says that stored line is wrong, and the engine removes it
    pick(doubtId, option) {
      const d = S.doubts.find((x) => x.id === doubtId), i = d?.options?.indexOf(option) ?? -1
      const wrong = d?.kind === "clash" && i > 0 ? d.clashesWith?.[i - 1] : null
      const r = call(() => s.pick(S, doubtId, i))
      if (wrong && !r.trace.some((t) => t.startsWith("refused"))) {
        const k = confirmed.findIndex((x) => x.strict === wrong); if (k >= 0) confirmed.splice(k, 1)
        r.trace.push(`removed: ${wrong} (you said it is wrong)`)
      }
      return r
    },
    // the person asks to remove a fact: it comes back as a waiting removal, with its own Yes and No
    remove(page, line) {
      if (!confirmed.some((k) => k.page === page && k.strict === line)) return { ...empty(), trace: [`only facts you said yes to can be removed; "${line}" came from a lesson`] }
      const ch = { id: "r" + ++c, kind: "remove", action: "remove", page, line: `Remove "${line}"`, strict: line, removes: line, checks: { before: "removal of a fact you said yes to", after: "the wiki is rebuilt without it" }, status: "waiting" }
      changes.set(ch.id, ch)
      return { ...empty(), waiting: [{ ...ch }], trace: [] }
    },
    // the person changes a fact: the new line goes through the same checks; its Yes keeps it and takes the old one out
    change: (page, line, to) => call(() => s.propose(S, to), { replaces: { page, line } }),
    // all pages of the wiki, line by line
    dump: () => wiki.dump(S.W),
    // the lines APE could not read
    cannotRead: () => S.mirror?.cannotRead || [],
  }
}
