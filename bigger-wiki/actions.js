// block: Screen
// What the buttons and the chat box do. Each one is an Effect: it calls the engine (through the backend) and puts what
// comes back into the signals. Failures are typed (errors.js) and shown as notes, never as a reply from Bigger.
import { Effect } from "effect"
import { signal } from "@preact/signals-core"
import { S, set, say, apply, openItems } from "./store.js"
import { keepStep, stepsKept, keepPages, keepSaved, savedKept } from "./keep.js"
import { Busy } from "./errors.js"
const backend = signal(null)
// choose where the engine's answers come from
export const useBackend = (b) => { backend.value = b }
// tell if the steps must be kept in this browser (the engine in this page starts empty on each load)
const keeps = () => backend.value?.mode === "in-page" && backend.value.wiki === "new wiki"
// what each failure says in the chat
const failNote = {
  // a replay that has no recording of this step
  NotRecorded: () => "This copy has no engine, and this step was not recorded, so Bigger can't answer it here. Try one of the recorded lines below, or open the live page on your Mac.",
  // the engine stopped with its own error
  EngineStopped: (e) => "The engine stopped with an error: " + e.message,
  // this browser would not keep the step
  CannotKeep: (e) => "This browser would not keep the step: " + e.message,
}
// one step: send it to the engine and store what comes back (again: a kept step run once more, not kept twice, and
// quiet: a step brought back is not said again in the chat, and its items go into the bring-back's list, not the screen)
// (a step made away from the chat, on a phone, also shows Bigger's answer over the page: the same chat entry)
const step = (name, args, youSaid, again = false, back = null) => Effect.gen(function* () {
  if (S.busy.value && !again) return yield* Effect.fail(new Busy())
  if (!back) set({ busy: true }); if (youSaid && !again) say({ who: "you", text: youSaid })
  const out = yield* backend.value.call(name, args, again && !!backend.value.now)
  if (out.restarted) { set({ waiting: new Map(), doubts: new Map() }); say({ who: "status", text: "Replay started again from the beginning, as a new run of the engine." }) }
  if (back) { back.push(out.result); if (name === "teach") set({ teach: !!out.result.teach }); return }
  apply(out.result); if (out.pages) set({ pages: out.pages }); if (out.queue) set({ queue: out.queue })
  if (!again && keeps() && !out.result.error) { set({ kept: yield* keepStep({ name, args, youSaid }) }); yield* keepNow }
  if (name === "teach") set({ teach: !!out.result.teach })
  if (!again) say({ who: "bigger", call: name, result: out.result })
  if (!again && S.panel.value !== "chat") set({ peek: S.log.value.length - 1 })
}).pipe(
  Effect.catchTag("Busy", () => Effect.void),
  Effect.catch((e) => Effect.sync(() => say({ who: "status", text: failNote[e._tag]?.(e) || String(e) }))),
  Effect.catchDefect((d) => Effect.sync(() => say({ who: "status", text: "The screen stopped with an error: " + (d?.message || String(d)) }))),
  Effect.ensuring(Effect.sync(() => { if (!back) set({ busy: false }) })))
// keep the wiki as it is now: its pages, to show at once, and the engine's saved text, to open without running the steps
const keepNow = Effect.gen(function* () {
  yield* keepPages(S.pages.value, S.kept.value)
  if (backend.value.save) { const text = yield* backend.value.save.pipe(Effect.orElseSucceed(() => null)); if (text) yield* keepSaved(text, S.kept.value) }
})
// open the kept wiki from the engine's saved text, in place of running its steps again; false when there is none or the
// engine can't take it (then the steps run as before)
const openSaved = (n) => Effect.gen(function* () {
  const text = yield* savedKept
  if (!text || !backend.value.restore) return false
  const open = yield* backend.value.restore(text).pipe(Effect.option)
  if (open._tag === "None") return false
  apply(open.value)
  set({ ...(yield* backend.value.now), kept: n, teach: !!open.value.teach })
  return true
})
// run one step from a press or the chat box
const run = (name, args, youSaid) => Effect.runPromise(step(name, args, youSaid))
// run the kept steps again, one by one, on the fresh engine
export const runKept = (note) => Effect.gen(function* () {
  if (!keeps()) return 0
  const steps = yield* stepsKept, back = []
  if (steps.length && (yield* openSaved(steps.length))) { broughtBack(steps.length, true); return steps.length }
  set({ busy: true })
  for (const [i, k] of steps.entries()) { if (i % 25 === 0) { note(`Bringing back your wiki: step ${i + 1} of ${steps.length}`); yield* Effect.yieldNow } yield* step(k.name, k.args, k.youSaid, true, back) }
  // (the screen is given a turn, and the count moves, only every 25 steps: a turn for the screen after each step made a
  // full page wait on the browser every time)
  // every item the steps made or changed, in order (a later copy of an item wins), then the pages: the screen is drawn
  // once, at the end
  apply({ waiting: back.flatMap((r) => r.waiting || []), doubts: back.flatMap((r) => r.doubts || []) })
  if (backend.value.now) set(yield* backend.value.now)
  set({ busy: false })
  set({ kept: steps.length })
  if (steps.length) { yield* keepNow; broughtBack(steps.length) }
  return steps.length
})
// after a quiet bring-back: one note in the chat, and what still waits for the person (lines and questions left open),
// as the engine gave them
function broughtBack(n, saved = false) {
  say({ who: "status", text: saved ? `Your wiki is back: ${S.pages.value.length} pages, opened from where you left it (${n} steps).` : `Your wiki is back: ${S.pages.value.length} pages, from ${n} kept steps.` })
  const { waiting, doubts } = openItems.value
  if (waiting.length || doubts.length) say({ who: "bigger", call: "tell", result: { reply: null, waiting, doubts, trace: [] } })
}
export const act = {
  // tell Bigger a line
  tell: (text) => run("tell", { input: text }, text),
  // press Yes on a waiting fact
  yes: (id) => run("yes", { id }, null),
  // press No on a waiting fact
  no: (id) => run("no", { id }, null),
  // answer a doubt with the right line
  correct: (doubtId, line) => run("correct", { doubtId, line }, line),
  // ask to remove a line from a page
  remove: (page, line) => run("remove", { page, line }, `Remove \u201c${line}\u201d`),
  // ask to change a line on a page
  change: (page, line, to) => run("change", { page, line, to }, `Change \u201c${line}\u201d to: ${to}`),
  // turn teach mode on or off
  teach: (on) => run("teach", { on }, null),
  // pick one of the choices a doubt offers
  pick: (doubtId, option) => run("pick", { doubtId, option }, option),
  // add a note to the chat
  say: (text) => say({ who: "status", text }),
  // open a word's page in the middle panel
  openPage: (word) => set({ open: word, panel: "world", peek: null }),
  // show one of the three panels
  show: (panel) => set({ panel, peek: null }),
  // close Bigger's answer shown over the page
  closePeek: () => set({ peek: null }),
}
