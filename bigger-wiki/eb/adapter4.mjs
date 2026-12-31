// block: Adapter
// in: engine4 (its src/wiki.mjs and src/session.mjs, used unchanged) and an AceWiki clash check or none
// out: the screen's calls (tell, yes, no, correct, pick, remove, teach, dump, queue), each giving { reply, replyJs, waiting,
// doubts, trace } with only the items that call made or changed, and the wiki's pages in the screen's shape
// The adapter in front of engine4. The session starts on engine4's empty wiki ("new wiki"): no Words, no lines. Every
// press is the engine's own Effect, run here; a press the engine refuses changes nothing and says why in the engine's words.
// Teach mode on: a line is proposed (it waits for Yes). Teach mode off: a line is asked (a reply from code, with replyJs).
import { Effect } from "effect"
import { readFileSync } from "node:fs"
import { pagesOf } from "./wiki4.mjs"
import { startAceWiki } from "./adapter.mjs"

const SELF = JSON.parse(readFileSync(new URL("./self.json", import.meta.url), "utf8")).self
export const ENGINE4_DIR = globalThis.BIGGER_ENGINE4_DIR || globalThis.process?.env?.BIGGER_ENGINE4 || "../bigger-questions/engine4/"

// open engine4 on an empty wiki, with AceWiki as the clash check when this computer or page has it
export async function openEngine4() {
  const wiki = await import(ENGINE4_DIR + "src/wiki.mjs"), sess = await import(ENGINE4_DIR + "src/session.mjs"), acewiki = await import(ENGINE4_DIR + "src/acewiki.mjs")
  const aw = await startAceWiki()
  const W = wiki.emptyWiki()
  // engine4's own AceWiki client, around the plain ask (the TeaVM gate in the page, or a Gate2 on this computer)
  const S = sess.newSession(W, { ace: aw ? acewiki.aceClient(aw.ace) : null, self: SELF })
  return session4(sess, wiki, W, S, aw)
}

// a Word's name: its first form that is known (a verb taught by its infinitive has no third singular yet)
const nameOf = (forms) => forms.find((f) => f) ?? ""
// the page a line goes on, by name: a Word the wiki has, or one of the line's new Words (they get the next ids, in order)
function pageName(W, id, newWords = []) {
  const w = W.words.value.find((x) => x.id === id)
  if (w) return nameOf(w.forms)
  const n = newWords[id - W.next.word]
  return n ? nameOf(n.forms) : null
}
// what AceWiki said about a line, in the engine's own words
const aceSaid = (a) => (!a ? "" : a.checked ? "no clash with stored facts (" + a.by + ")" : a.note)
// a waiting line as the screen draws it: the engine's item, with its page by name, its new Words, its clash check, and the
// kept line it would replace when the person asked for a change
const itemOut = (W, i, changes = new Map()) => ({ ...i, strict: i.line, page: pageName(W, i.page, i.newWords), replaces: changes.get(i.said) ?? null,
  newWords: i.newWords.map((n) => ({ word: nameOf(n.forms), kind: n.type })), checks: { after: aceSaid(i.compose?.aceWiki) } })
// a question from Bigger as the screen draws it: its options as their texts, its page by name
const doubtOut = (W, d) => ({ ...d, options: (d.options || []).map((o) => o.text), page: d.onPage == null ? null : pageName(W, d.onPage) })

// engine4's session behind the screen's calls
function session4(sess, wiki, W, S, aw) {
  let teach = true, n = 0
  const removals = new Map()   // a removal the person asked for waits for their Yes: id -> { id, action, page, removes, status }
  const changes = new Map()    // a change the person asked for: the new line, as said -> the kept line it replaces { page, line }
  // the id of the Word whose page has this name
  const pageId = (name) => W.words.value.find((w) => nameOf(w.forms) === name)?.id
  // run one press: give back only the items and questions it made or changed, and its reply; a refusal changes nothing
  const press = (effect) => {
    const items = new Map(S.items.value.map((x) => [x.id, x])), doubts = new Map(S.doubts.value.map((x) => [x.id, x]))
    const r = Effect.runSync(Effect.result(effect))
    if (r.failure !== undefined) return { reply: null, waiting: [], doubts: [], trace: ["refused: " + r.failure.message] }
    const out = r.success
    return {
      reply: out?.reply ?? null, replyJs: out?.replyJs,
      waiting: S.items.value.filter((x) => items.get(x.id) !== x).map((x) => itemOut(W, x, changes)),
      doubts: S.doubts.value.filter((x) => doubts.get(x.id) !== x).map((x) => doubtOut(W, x)),
      trace: out?.compose?.steps ? out.compose.steps.map((s) => `${s.part} \u2192 ${s.js}`) : [],
    }
  }
  // the Yes on a taught line: keep it, and when it is a change, take out the line it replaces (both are the engine's own presses)
  const keepAndReplace = (id) => {
    const out = press(sess.keep(S, id)), item = S.items.value.find((x) => x.id === id), old = item && changes.get(item.said)
    if (!old || item.status === "waiting" || out.trace[0]?.startsWith("refused")) return out
    changes.delete(item.said)
    const gone = press(sess.remove(S, pageId(old.page), old.line))
    return { ...out, trace: [...out.trace, ...(gone.trace.length ? gone.trace : ["took out: " + old.line])] }
  }
  return {
    engine: "engine4 session" + (aw ? " + AceWiki (HermiT) clash check" : ", no AceWiki here: lines are not checked for clashes"),
    wiki: "new wiki", canTeach: true,
    // tell if lines are taught (proposed) or asked
    teaching: () => teach,
    // switch between teaching lines and asking them
    setTeach(on) {
      teach = !!on
      return { reply: null, waiting: [], doubts: [], teach, trace: [teach ? "teach mode on: each line waits for your Yes" : "teach mode off: each line is asked, and answered from the wiki"] }
    },
    // the lines to teach next (engine4 has no lesson queue yet)
    queue: () => (sess.lessonQueue ? sess.lessonQueue() : []),
    // the wiki's pages with their lines and code
    dump: () => pagesOf(wiki.dump, W),
    // send what the person typed: taught in teach mode, asked otherwise
    tell: (input) => press(teach ? sess.propose(S, input) : sess.ask(S, input)),
    // the Yes button: keep a waiting line, or take out a line the person asked to remove (the engine's own remove)
    yes(id) {
      const r = removals.get(id)
      if (!r) return keepAndReplace(id)
      const out = press(sess.remove(S, pageId(r.page), r.removes))
      if (!out.trace.length) r.status = "kept"
      return { ...out, waiting: [{ ...r }, ...out.waiting] }
    },
    // the No button: Bigger asks what is wrong, or a removal is called off
    no(id) {
      const r = removals.get(id)
      if (!r) return press(sess.drop(S, id))
      r.status = "dropped"
      return { reply: null, waiting: [{ ...r }], doubts: [], trace: ["nothing removed"] }
    },
    // answer a question with the person's own line
    correct: (doubtId, line) => press(sess.correct(S, doubtId, line)),
    // press one option of a question, by its text
    pick: (doubtId, option) => press(sess.pick(S, doubtId, S.doubts.value.find((d) => d.id === doubtId)?.options.findIndex((o) => o.text === option) ?? -1)),
    // ask to take a kept line off a page: it waits for the Yes, and only then the engine takes it out
    remove(page, line) {
      const r = { id: "r" + ++n, action: "remove", page, removes: line, line, status: "waiting" }
      removals.set(r.id, r)
      return { reply: null, waiting: [{ ...r }], doubts: [], trace: [] }
    },
    // ask to change a kept line: the new line is taught like any other (questions, code, clash check) and waits for the
    // Yes; that Yes keeps the new line and then the engine takes the old one out. A No keeps the old line as it is.
    change(page, line, to) {
      changes.set(to, { page, line })
      return press(sess.propose(S, to, { page: pageId(page) ?? null }))
    },
    // stop the AceWiki gate
    stop: () => aw?.stop(),
  }
}
