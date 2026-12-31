// block: Screen
// Everything the screen shows, as signals. A waiting fact or a doubt is ONE item, kept by its id:
// the chat and the word page draw the same item, so settling it in one place settles it in the other.
// Each panel listens only to the signals it reads, and draws again when one of them changes.
import { signal, computed, batch } from "@preact/signals-core"

export const S = {
  pages: signal([]), engine: signal(""), mode: signal(""), wiki: signal(""),   // pages: the engine's dump; mode: live, in-page or replay
  waiting: signal(new Map()), doubts: signal(new Map()),                         // id -> item, as the engine last gave it
  log: signal([]),                                                               // chat entries: {who:"you", text} | {who:"bigger", call, result} | {who:"status", text}
  queue: signal([]), tries: signal([]),                                          // the lines still to teach; recorded first lines (replay)
  canTeach: signal(false), teach: signal(false), kept: signal(0), startMs: signal(0), recordedAt: signal(""),
  open: signal("Bigger"), panel: signal("world"), busy: signal(false), note: signal(""),
  peek: signal(null),                                                            // the chat entry shown over the page on a phone, or null
  counts: signal({ mine: 0, taught: 0 }), slot: signal("mine"),                  // steps each wiki keeps in this browser; this tab's wiki
}
// change several signals at once, so each panel draws once
export const set = (changes) => batch(() => { for (const [k, v] of Object.entries(changes)) S[k].value = v })
// add one entry to the chat
export const say = (entry) => { S.log.value = [...S.log.value, entry] }
// take a result of any call: every item in it replaces the one with its id
export function apply(result) {
  const waiting = new Map(S.waiting.value), doubts = new Map(S.doubts.value)
  for (const w of result.waiting || []) waiting.set(w.id, w)
  for (const d of result.doubts || []) doubts.set(d.id, d)
  set({ waiting, doubts })
}
// a plain copy of the signals named, for a view to draw from (reading them makes the panel listen to them)
export const read = (...names) => Object.fromEntries(names.map((n) => [n, S[n].value]))
// the waiting facts and the open doubts that still need an answer
export const openItems = computed(() => ({
  waiting: [...S.waiting.value.values()].filter((w) => w.status === "waiting"),
  doubts: [...S.doubts.value.values()].filter((d) => d.status === "open"),
}))
// the queue lines not yet on a page of this wiki, in the engine's order
export const nextLines = computed(() => {
  const have = new Set(S.pages.value.flatMap((p) => p.lines.map((l) => l.line)))
  const sent = new Set(openItems.value.waiting.map((w) => w.strict))
  return S.queue.value.filter((q) => !have.has(q.line)).map((q) => ({ ...q, sent: sent.has(q.line) }))
})
// tell if a page is an ability
export const isAbility = (p) => !!p.ability
// tell if a page is an assignment
export const isAssignment = (p) => p.assignment
// show a page name with spaces in place of underscores
export const plainName = (w) => w.split("_").join(" ")
