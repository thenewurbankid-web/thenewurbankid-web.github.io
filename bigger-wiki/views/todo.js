// block: Screen
// Bigger's to-do list in the chat, for the line it is working on now. Every item comes from the engine's own item: its
// action plan when it has one, each composed step (one per piece of code), each case of the scratch run, the AceWiki check,
// and last the person's Yes. A question Bigger has open is an item that needs the person. The page adds no item of its own.
import { h } from "../h.js"

// one item of the list: done, not met, or waiting for the person
const row = (state, ...text) => h(`li.${state}`, { "data-state": state }, h("span.mark", { "aria-hidden": "true" }, state === "done" ? "\u2713" : state === "bad" ? "\u2717" : "\u25cf"), ...text)
// the items of a waiting line, in the order the engine made them
function lineItems(w) {
  const c = w.compose || {}, ace = c.aceWiki
  return [
    ...(w.plan || []).map((p) => row("done", p.sentence || p.line || p.part || "", p.js ? h("code", " ", p.js) : null)),
    ...(c.steps || []).map((s) => row("done", "\u201c", s.part, "\u201d ", h("code", s.js))),
    ...(c.run?.cases || []).map((k) => row(k.ok ? "done" : "bad", k.what)),
    ace ? row(ace.checked ? "done" : "bad", ace.checked ? "AceWiki: " + ace.by : ace.note) : null,
    row("you", "Your Yes or No"),
  ]
}
// the to-do list of what Bigger is working on: the newest waiting line, then its open questions
export function todo(waiting, doubts) {
  const w = waiting.at(-1)
  if (!w && !doubts.length) return []
  return [h("p.small", "Bigger's to-do", w ? [": ", h("b", w.line)] : null),
    h("ol.todo", { "data-test-id": "todo" }, w ? lineItems(w) : null, doubts.map((d) => row("you", d.text)))]
}
