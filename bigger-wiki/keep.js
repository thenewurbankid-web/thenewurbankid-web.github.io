// block: Screen
// Keeping the person's wiki in this browser. What is kept is the list of the person's own presses and lines, in order.
// On a reload they are run again through the same engine, so every card, page and reply comes back from the engine itself.
// Save writes that list to a file; Open reads one back. Nothing is sent anywhere. Every step here is an Effect.
import { Effect } from "effect"
import { NotAWikiFile, CannotKeep } from "./errors.js"
const KEY = "bigger-wiki-steps-v1"
// read the kept steps from this browser (none when there are none or they can't be read)
export const stepsKept = Effect.try(() => JSON.parse(localStorage.getItem(KEY) || "[]")).pipe(Effect.orElseSucceed(() => []))
// write this list of steps in place of the kept one
const write = (steps) => Effect.try({ try: () => localStorage.setItem(KEY, JSON.stringify(steps)), catch: (e) => new CannotKeep({ message: String(e) }) })
// add one step to the kept list and give back how many are kept
export const keepStep = (step) => Effect.gen(function* () { const all = [...(yield* stepsKept), step]; yield* write(all); return all.length })
// forget every kept step
export const forgetAll = Effect.sync(() => localStorage.removeItem(KEY))
// keep these steps in place of the old ones
export const useSteps = write
// save the kept steps to a file
export const saveFile = (engine) => Effect.gen(function* () {
  const body = JSON.stringify({ kind: "bigger-wiki-steps", version: 1, engine, savedAt: new Date().toISOString(), steps: yield* stepsKept }, null, 1)
  const a = document.createElement("a")
  a.href = URL.createObjectURL(new Blob([body], { type: "application/json" }))
  a.download = "bigger-wiki-" + new Date().toISOString().slice(0, 10) + ".json"
  document.body.append(a); a.click(); a.remove()
  yield* Effect.sleep("1 second"); URL.revokeObjectURL(a.href)
})
// read kept steps back from a saved file
export const readFile = (file) => Effect.gen(function* () {
  const d = yield* Effect.tryPromise({
    // read the file as text and then as data
    try: async () => JSON.parse(await file.text()),
    // a file that can't be read that way is not a saved wiki
    catch: () => new NotAWikiFile({ message: "it can't be read as a saved Bigger wiki" }) })
  if (d.kind !== "bigger-wiki-steps" || !Array.isArray(d.steps)) return yield* Effect.fail(new NotAWikiFile({ message: "this file is not a saved Bigger wiki" }))
  return d.steps
})
