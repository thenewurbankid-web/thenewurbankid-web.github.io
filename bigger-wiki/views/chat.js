// block: Screen
// Right: the chat. Bigger's replies are exactly what the engine gave: its reply, its waiting facts, its doubts, its steps.
import { h } from "../h.js"
import { ranLine } from "./code.js"
import { factCard, doubtCard } from "./cards.js"
// draw every chat message, with Bigger's replies exactly as the engine gave them
export function chatLog(s) {
  if (!s.log.length) return [h("p.empty", "Tell Bigger a line. Every fact it wants to keep comes back here and on the word's page, with Yes and No.")]
  return s.log.map((m) => {
    if (m.who === "you") return h("div.msg.you", h("span.who", "You"), m.text)
    if (m.who === "status") return h("p.status", m.text)
    // a Yes or No press: the engine's own note on what happened, shown as a note, not as Bigger talking
    if (m.call === "teach") return h("p.status", (m.result.trace || []).join(" "))
    if (m.call === "yes" && !(m.result.doubts || []).some((d) => d.status === "open")) return h("p.status", "Yes pressed. ", (m.result.trace || []).join(" "))
    const r = m.result, waiting = (r.waiting || []).map((w) => s.waiting.get(w.id) || w), doubts = (r.doubts || []).map((d) => s.doubts.get(d.id) || d)
    const nothing = !r.reply && !waiting.length && !doubts.length
    return h("div.msg.bigger", h("span.who", "Bigger"),
      r.reply ? h("p", { "data-test-id": "reply" }, r.reply) : null,
      r.reply ? ranLine(r) : null,
      ["tell", "correct", "remove", "change", "pick"].includes(m.call) ? waiting.map((w) => factCard(w)) : null,
      m.call === "yes" ? null : doubts.filter((d) => !(m.call === "correct" && d.status !== "open")).map((d) => doubtCard(d)),
      m.call === "yes" || m.call === "no" ? h("p.status", (r.trace || []).join(" ")) : null,
      nothing && m.call !== "yes" && m.call !== "no" ? h("p.status", "Bigger kept nothing and asks nothing from this line. The steps say why.") : null,
      r.trace?.length && m.call !== "yes" && m.call !== "no" ? h("details.steps", h("summary", "Steps Bigger ran (" + r.trace.length + ")"), h("pre", r.trace.join("\n"))) : null)
  })
}
