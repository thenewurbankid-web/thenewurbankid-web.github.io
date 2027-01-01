// block: Screen
// Keeping the person's wiki in this browser. What is kept is the list of the person's own presses and lines, in order.
// On a reload they are run again through the same engine, so every card, page and reply comes back from the engine itself.
// Save writes that list to a file; Open reads one back. Nothing is sent anywhere. Every step here is an Effect.
import { Effect } from "effect"
import { NotAWikiFile, CannotKeep } from "./errors.js"
// Two wikis can live side by side in one browser, each in its own place: your own (the old place, so nothing kept before
// moves) and the taught one (?slot=taught), which starts from the file this site ships with the 72 lessons Claude taught.
const KEY = "bigger-wiki-steps-v1"
// which wiki this tab shows, from its address: "taught", or "mine" for any other address
export const SLOT = new URLSearchParams(location.search).get("slot") === "taught" ? "taught" : "mine"
// the place in this browser that holds a wiki's steps
const keyOf = (slot) => (slot === "taught" ? KEY + ":taught" : KEY)
// read a wiki's kept steps from this browser (none when there are none or they can't be read)
const stepsOf = (slot) => Effect.try(() => JSON.parse(localStorage.getItem(keyOf(slot)) || "[]")).pipe(Effect.orElseSucceed(() => []))
// read the kept steps of this tab's wiki
export const stepsKept = stepsOf(SLOT)
// how many steps each wiki keeps in this browser, so the screen can say so before you switch
export const countsKept = Effect.all({ mine: stepsOf("mine"), taught: stepsOf("taught") }).pipe(Effect.map((c) => ({ mine: c.mine.length, taught: c.taught.length })))
// write this list of steps in place of the kept one
const write = (steps) => Effect.try({ try: () => localStorage.setItem(keyOf(SLOT), JSON.stringify(steps)), catch: (e) => new CannotKeep({ message: String(e) }) })
// the taught wiki the first time it opens in this browser: its steps come from the file the site ships (taught.json)
export const seedTaught = Effect.gen(function* () {
  if (SLOT !== "taught" || (yield* stepsKept).length) return 0
  const d = yield* Effect.tryPromise({
    // fetch the site's own taught-wiki file
    try: async () => (await fetch("taught.json")).json(),
    // a missing or broken file is not a saved wiki
    catch: () => new NotAWikiFile({ message: "the taught wiki could not be read from this site" }) })
  if (d.kind !== "bigger-wiki-steps" || !Array.isArray(d.steps)) return yield* Effect.fail(new NotAWikiFile({ message: "the taught wiki file is not a saved Bigger wiki" }))
  yield* write(d.steps)
  yield* seedSaved(d.steps.length)
  return d.steps.length
})
// the taught wiki's saved copy, shipped with the site, so its first opening needs no replay either (kept only when it was
// made by the same number of steps; if the engine can't load it, the steps run as before)
const seedSaved = (n) => Effect.tryPromise({
  // fetch the site's saved copy of the taught wiki
  try: async () => (await fetch("taught-saved.json")).json(),
  // no copy: the steps run
  catch: () => null }).pipe(
  Effect.flatMap((c) => (c?.kind === "bigger-wiki-saved-copy" && c.steps === n ? keepSaved(c.text, n) : Effect.void)),
  Effect.ignore)
// the pages of this tab's wiki as they last were, with the number of steps that made them, so the wiki shows at once
// while the engine brings it back (a stand-in only until the engine can load a saved copy: see the engine thread)
const pagesKey = () => keyOf(SLOT) + ":pages"
// keep the pages the engine last gave, with how many steps made them
export const keepPages = (pages, steps) => Effect.try(() => localStorage.setItem(pagesKey(), JSON.stringify({ steps, pages }))).pipe(Effect.ignore)
// the kept pages, only when they were made by exactly the steps kept now (else none)
export const pagesKept = Effect.gen(function* () {
  const n = (yield* stepsKept).length
  const d = yield* Effect.try(() => JSON.parse(localStorage.getItem(pagesKey()) || "null")).pipe(Effect.orElseSucceed(() => null))
  return n && d && d.steps === n && Array.isArray(d.pages) ? d.pages : null
})
// the wiki itself as the engine saved it, with the number of steps that made it, so it opens without running them again
const savedKey = () => keyOf(SLOT) + ":saved"
// keep the engine's saved text, made by this many steps (a browser that can't hold it just runs the steps next time)
export const keepSaved = (text, steps) => Effect.try(() => localStorage.setItem(savedKey(), JSON.stringify({ steps, text }))).pipe(Effect.ignore)
// the kept saved text, only when it was made by exactly the steps kept now (else none)
export const savedKept = Effect.gen(function* () {
  const n = (yield* stepsKept).length
  const d = yield* Effect.try(() => JSON.parse(localStorage.getItem(savedKey()) || "null")).pipe(Effect.orElseSucceed(() => null))
  return n && d && d.steps === n && typeof d.text === "string" ? d.text : null
})
// add one step to the kept list and give back how many are kept
export const keepStep = (step) => Effect.gen(function* () { const all = [...(yield* stepsKept), step]; yield* write(all); return all.length })
// forget every kept step
export const forgetAll = Effect.sync(() => { localStorage.removeItem(keyOf(SLOT)); localStorage.removeItem(pagesKey()); localStorage.removeItem(savedKey()) })
// keep these steps in place of the old ones
export const useSteps = write
// save the kept steps to a file
export const saveFile = (engine) => Effect.gen(function* () {
  const body = JSON.stringify({ kind: "bigger-wiki-steps", version: 1, engine, savedAt: new Date().toISOString(), steps: yield* stepsKept }, null, 1)
  const a = document.createElement("a")
  a.href = URL.createObjectURL(new Blob([body], { type: "application/json" }))
  a.download = "bigger-wiki-" + (SLOT === "taught" ? "taught-" : "") + new Date().toISOString().slice(0, 10) + ".json"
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
