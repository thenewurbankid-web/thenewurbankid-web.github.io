// block: Screen
// Where the engine's answers come from. live: the engine running on this computer (engine/serve.mjs).
// in-page: the same engine running in this page. replay: real engine runs recorded by engine/record.mjs; a step that was
// not recorded gets no answer, never a made-up one. Each backend's call is an Effect that gives the engine's own result,
// or fails with a typed error.
import { Effect } from "effect"
import { EngineStopped, NotRecorded } from "./errors.js"

// find the engine: on this computer, in this page, or recorded runs
export const openBackend = (say = () => {}) => Effect.gen(function* () {
  const replayAt = document.querySelector("meta[name=bigger-replay]")?.content
  const want = new URLSearchParams(location.search).get("engine")
  if (!replayAt && want !== "browser") {
    const first = yield* post("dump", {}).pipe(Effect.option)
    if (first._tag === "Some") return live(first.value)
  }
  if (!replayAt) {
    // no engine server: run the engine in the page itself
    const { E, ms } = yield* Effect.tryPromise({
      // load the engine files into this page and start the engine
      try: async () => (await import("./eb/boot.js")).boot(say), catch: stopped })
    return inPage(E, ms)
  }
  const rec = yield* Effect.tryPromise({
    // read the recorded runs
    try: async () => (await fetch(replayAt)).json(), catch: stopped })
  return replay(rec)
})
// the error an engine failure becomes
const stopped = (e) => new EngineStopped({ message: e?.message || String(e) })
// send one call to the engine server and give back its answer
const post = (name, args) => Effect.tryPromise({
  // send the call and read the answer
  try: async () => { const r = await fetch("api/" + name, { method: "POST", body: JSON.stringify(args) }); return r.json() },
  catch: stopped,
}).pipe(Effect.flatMap((out) => (out.error ? Effect.fail(new EngineStopped({ message: out.error })) : Effect.succeed(out))))

// answers from the engine running on this computer
function live(first) {
  return {
    mode: "live", engine: first.engine, wiki: first.wiki, pages: first.pages, tries: [], canTeach: !!first.canTeach, teach: !!first.teach,
    // ask the engine for the lines still to teach
    queue: post("queue", {}),
    // run one step, then fetch the pages and the lines still to teach
    call: (name, args) => Effect.gen(function* () {
      const result = yield* post(name, args), d = yield* post("dump", {}), queue = yield* post("queue", {})
      return { result, pages: d.pages, queue }
    }),
  }
}
// answers from recorded runs of the engine
function replay(rec) {
  const done = [] // the steps taken so far, as {call, args}
  // tell if two steps are the same call with the same input
  const same = (a, b) => a.call === b.call && JSON.stringify(a.args) === JSON.stringify(b.args)
  const firsts = [...new Set(rec.paths.map((p) => p[0].args.input))]
  return {
    mode: "replay", engine: rec.engine, pages: rec.start, recordedAt: rec.at, tries: firsts, queue: Effect.succeed([]),
    // a new line while nothing is open starts again from the start of the recordings
    call: (name, args) => Effect.suspend(() => {
      const step = { call: name, args }
      let path = rec.paths.find((p) => done.length < p.length && done.every((d, i) => same(d, p[i])) && same(step, p[done.length]))
      let restarted = false
      if (!path && name === "tell") { path = rec.paths.find((p) => same(step, p[0])); if (path) { done.length = 0; restarted = true } }
      if (!path) return Effect.fail(new NotRecorded({ name }))
      const hit = path[done.length]; done.push(step)
      return Effect.succeed({ result: hit.result, pages: hit.pages, restarted })
    }),
  }
}
// the engine running in this page (eb/boot.js): the same adapter and engine files as the server, called directly
function inPage(E, ms) {
  const calls = {
    // run Tell, Yes, No or a correction on the engine in this page
    tell: (a) => E.tell(a.input), yes: (a) => E.yes(a.id), no: (a) => E.no(a.id), correct: (a) => E.correct(a.doubtId, a.line),
    // run a pick, a removal or a change on the engine in this page
    pick: (a) => E.pick(a.doubtId, a.option), remove: (a) => E.remove(a.page, a.line), change: (a) => E.change(a.page, a.line, a.to),
    // turn teach mode on or off in the engine in this page
    teach: (a) => E.setTeach(!!a.on),
  }
  // the lines still to teach, from the engine in this page
  const queue = Effect.sync(() => structuredClone(E.queue?.() || []))
  return {
    mode: "in-page", engine: E.engine, wiki: E.wiki, pages: E.dump(), tries: [], startMs: ms, canTeach: !!E.canTeach, teach: !!E.teaching?.(), queue,
    // run one step on the engine in this page (after the screen has drawn) and give back its answer and pages; a quiet
    // step (bringing a kept wiki back) does not wait for the screen and leaves out the pages and the queue, which are
    // read once at the end
    call: (name, args, quiet = false) => (quiet ? Effect.void : Effect.yieldNow).pipe(
      Effect.andThen(Effect.try({
        // the step itself, on a copy so the screen never holds the engine's own objects
        try: () => structuredClone(calls[name](args)), catch: stopped })),
      Effect.flatMap((result) => quiet ? Effect.succeed({ result }) : Effect.map(queue, (q) => ({ result, pages: E.dump(), queue: q })))),
    // the wiki's pages and the queue as they are now
    now: Effect.map(queue, (q) => ({ pages: E.dump(), queue: q })),
    // the wiki as text, to keep (none where the engine can't save)
    save: Effect.try({ try: () => (E.save ? E.save() : null), catch: stopped }),
    // go on from a kept text in place of the fresh engine: gives what still waits for the person
    restore: (text) => Effect.tryPromise({ try: async () => structuredClone(await E.restore(text)), catch: stopped }),
  }
}
