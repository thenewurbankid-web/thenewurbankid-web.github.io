// block: Screen
// What the buttons and the chat box do. Each one is an Effect: it calls the engine (through the backend) and puts what
// comes back into the signals. Failures are typed (errors.js) and shown as notes, never as a reply from Bigger.
import { Effect } from "effect"
import { signal } from "@preact/signals-core"
import { S, set, say, apply } from "./store.js"
import { keepStep, stepsKept } from "./keep.js"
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
// one step: send it to the engine and store what comes back (again: a kept step run once more, not kept twice)
// (a step made away from the chat, on a phone, also shows Bigger's answer over the page: the same chat entry)
const step = (name, args, youSaid, again = false) => Effect.gen(function* () {
  if (S.busy.value && !again) return yield* Effect.fail(new Busy())
  set({ busy: true }); if (youSaid) say({ who: "you", text: youSaid })
  const out = yield* backend.value.call(name, args, again && !!backend.value.now)
  if (out.restarted) { set({ waiting: new Map(), doubts: new Map() }); say({ who: "status", text: "Replay started again from the beginning, as a new run of the engine." }) }
  apply(out.result); if (out.pages) set({ pages: out.pages }); if (out.queue) set({ queue: out.queue })
  if (!again && keeps() && !out.result.error) set({ kept: yield* keepStep({ name, args, youSaid }) })
  if (name === "teach") set({ teach: !!out.result.teach })
  say({ who: "bigger", call: name, result: out.result })
  if (!again && S.panel.value !== "chat") set({ peek: S.log.value.length - 1 })
}).pipe(
  Effect.catchTag("Busy", () => Effect.void),
  Effect.catch((e) => Effect.sync(() => say({ who: "status", text: failNote[e._tag]?.(e) || String(e) }))),
  Effect.catchDefect((d) => Effect.sync(() => say({ who: "status", text: "The screen stopped with an error: " + (d?.message || String(d)) }))),
  Effect.ensuring(Effect.sync(() => set({ busy: false }))))
// run one step from a press or the chat box
const run = (name, args, youSaid) => Effect.runPromise(step(name, args, youSaid))
// run the kept steps again, one by one, on the fresh engine
export const runKept = (note) => Effect.gen(function* () {
  if (!keeps()) return 0
  const steps = yield* stepsKept
  for (const [i, k] of steps.entries()) { note(`Bringing back your wiki: step ${i + 1} of ${steps.length}`); yield* step(k.name, k.args, k.youSaid, true) }
  if (backend.value.now) set(yield* backend.value.now)
  set({ kept: steps.length })
  return steps.length
})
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
