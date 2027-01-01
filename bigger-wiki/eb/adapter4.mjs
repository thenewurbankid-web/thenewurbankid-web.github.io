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
  const ace = aw ? acewiki.aceClient(aw.ace) : null, S = sess.newSession(W, { ace, self: SELF })
  return session4(sess, wiki, W, S, aw, await openShapes(), { ace, reopen: openShapes })
}

// the word shapes (the word shapes thread's module, copied unchanged into shapes/): when a line has a word Bigger can't
// place, they ask one question with the dictionary's chain for it. None where their files can't be read (in Node).
async function openShapes() {
  // the module, its word file and its dictionary, next to this file
  const load = async () => { const m = await import("./shapes/shapes.js"); return m.makeBigger(await m.loadWords(), await m.loadDictionary(), new Map()) }
  // no word shapes here: the engine alone reads the line
  return load().catch(() => null)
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
// a waiting item as the screen draws it: the engine's item, with its page by name, its new Words, its clash check, the kept
// line it would replace (a change), and, on a removal, the line it would take out
const itemOut = (W, i) => ({ ...i, strict: i.line, page: pageName(W, i.page, i.newWords), replaces: replacedOut(W, i.replaces),
  ...(i.kind === "remove" ? { action: "remove", removes: i.line } : {}),
  newWords: (i.newWords || []).map((n) => ({ word: nameOf(n.forms), kind: n.type })), checks: { after: aceSaid(i.compose?.aceWiki) } })
// the kept line a change replaces, with its page by name (the engine gives it by the page's id)
const replacedOut = (W, r) => (r ? { page: pageName(W, r.page), line: r.line } : null)
// a question from Bigger as the screen draws it: its options as their texts, its page by name
const doubtOut = (W, d) => ({ ...d, options: (d.options || []).map((o) => o.text), page: d.onPage == null ? null : pageName(W, d.onPage) })

// engine4's session behind the screen's calls
function session4(sess, wiki, W, S, aw, shapes, { ace = null, reopen = async () => null } = {}) {
  let teach = true, n = 0
  let asked = new Map()   // the word shapes' questions: id -> the question, as the chat draws it, and the line it is about
  let told = []           // every call made to the word shapes, in order, so a saved wiki gives them back the same way
  // the word shapes read a line (kept in the list of calls)
  const shapesReply = (line) => { if (!shapes) return null; told.push({ reply: line }); return shapes.reply(line) }
  // the word shapes take a Yes or No (kept in the list of calls)
  const shapesTake = (yes) => { told.push({ answer: yes }); return shapes.answer(yes) }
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
      waiting: S.items.value.filter((x) => items.get(x.id) !== x).map((x) => itemOut(W, x)),
      doubts: S.doubts.value.filter((x) => doubts.get(x.id) !== x).map((x) => doubtOut(W, x)),
      trace: out?.compose?.steps ? out.compose.steps.map((s) => `${s.part} \u2192 ${s.js}`) : [],
    }
  }
  // a word shapes' question as the chat draws it: a question with Yes and No (the chain is in its words)
  const shapesAsk = (r, line) => {
    const d = { id: "shapes" + ++n, kind: "dictionary", status: "open", text: r.question, options: ["Yes", "No"], line, page: null, missing: r.missing }
    asked.set(d.id, d)
    return { reply: null, waiting: [], doubts: [{ ...d }], trace: ["word shapes: " + (r.missing ?? "") + " (from the dictionary)"] }
  }
  // the question is settled with this answer; what the answer made comes with it
  const settle = (id, answer, out) => {
    const d = { ...asked.get(id), status: "settled", answer }
    asked.set(id, d)
    return { ...out, doubts: [d, ...out.doubts] }
  }
  // the engine's hints from the word shapes: each word they hold as a thing is a noun (a name of many words gives its last
  // word), so the Yes on the chain also answers "what is this word?" for those words
  const thingHints = () => Object.fromEntries((shapes?.known() ?? []).filter((k) => k.senses.some((x) => x.kind === "thing"))
    .map((k) => [k.word.split(" ").at(-1), "noun"]))
  // the Yes or No on a word shapes' question. On a Yes every line of the chain goes through the engine like a taught
  // line: one the engine takes without a question is kept (the Yes was for the whole chain); one it asks about waits
  // for the person. Then the line itself is proposed and waits for its own Yes. A No may bring the next question.
  const shapesAnswer = (id, option) => {
    const a = shapesTake(option === "Yes"), line = asked.get(id).line
    if (a?.waiting) return settle(id, option, shapesAsk(a, line))
    if (!a?.ok) return settle(id, option, { reply: a?.question ?? null, waiting: [], doubts: [], trace: ["word shapes: nothing kept"] })
    const hints = thingHints(), outs = (a.kept || []).map((k) => {
      const o = press(sess.propose(S, k, { newWords: hints, yes: id })), w = o.waiting.find((x) => x.status === "waiting")
      return w && !o.doubts.some((d) => d.status === "open") ? press(sess.keep(S, w.id)) : o
    })
    const last = press(sess.propose(S, line, { newWords: hints, yes: id })), all = [...outs, last]
    return settle(id, option, { reply: null, waiting: all.flatMap((o) => o.waiting), doubts: all.flatMap((o) => o.doubts),
      trace: ["word shapes kept: " + (a.kept || []).join(" "), ...all.flatMap((o) => o.trace)] })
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
    // send what the person typed: taught in teach mode, asked otherwise. In teach mode the word shapes read it first:
    // when they ask about a word (with the dictionary's chain), that question is Bigger's answer, with Yes and No
    tell(input) {
      if (!teach) return press(sess.ask(S, input))
      const r = shapesReply(input)
      return r?.waiting ? shapesAsk(r, input) : press(sess.propose(S, input))
    },
    // the Yes button: the engine keeps a waiting line, makes a change (the new line in, the old one out in one step) or
    // takes out a line the person asked to remove
    // (each line it keeps is also read by the word shapes, so they know the words the wiki knows)
    yes(id) {
      const out = press(sess.keep(S, id))
      const it = S.items.value.find((x) => x.id === id)
      if (it?.status === "kept" && it.kind !== "remove") shapesReply(it.said ?? it.line)
      return out
    },
    // the No button: Bigger asks what is wrong
    no: (id) => press(sess.drop(S, id)),
    // answer a question with the person's own line (for a word shapes' question: the line is taught like any other)
    correct: (doubtId, line) => asked.has(doubtId) ? settle(doubtId, line, press(sess.propose(S, line))) : press(sess.correct(S, doubtId, line)),
    // press one option of a question, by its text (a word shapes' question: its Yes or No)
    pick: (doubtId, option) => asked.has(doubtId) ? shapesAnswer(doubtId, option) : press(sess.pick(S, doubtId, S.doubts.value.find((d) => d.id === doubtId)?.options.findIndex((o) => o.text === option) ?? -1)),
    // ask to take a kept line off a page: the engine's removal item, which waits for the Yes
    remove: (page, line) => press(sess.remove(S, pageId(page), line)),
    // ask to change a kept line: the engine checks the new line as if the old one were gone (questions, code, clash check)
    // and it waits for the Yes. A No keeps the old line as it is.
    change: (page, line, to) => press(sess.propose(S, to, { page: pageId(page) ?? null, replaces: { page: pageId(page), line } })),
    // the wiki as it is now, as text: the engine's own save, with what this adapter holds (teach mode, the word shapes'
    // questions and the calls made to them)
    save: () => JSON.stringify({ kind: "bigger-wiki-saved", version: 1, engine: sess.save(S), teach, n, asked: [...asked.values()], told }),
    // go on from a saved wiki in place of this one (right after opening, before any press): the engine loads its save and
    // tells AceWiki the wiki; the word shapes get their calls again. Gives back what still waits for the person.
    async restore(text) {
      const d = JSON.parse(text)
      if (d.kind !== "bigger-wiki-saved" || d.version !== 1) throw new Error("not a saved Bigger wiki")
      S = await Effect.runPromise(sess.load(d.engine, { ace, self: SELF })); W = S.W
      teach = d.teach; n = d.n; asked = new Map(d.asked.map((x) => [x.id, x])); told = []
      shapes = await reopen()
      for (const c of d.told) "reply" in c ? shapesReply(c.reply) : shapesTake(c.answer)
      return { teach,
        waiting: S.items.value.filter((x) => x.status === "waiting").map((x) => itemOut(W, x)),
        doubts: [...S.doubts.value.filter((x) => x.status === "open").map((x) => doubtOut(W, x)), ...[...asked.values()].filter((x) => x.status === "open")],
      }
    },
    // stop the AceWiki gate
    stop: () => aw?.stop(),
  }
}
