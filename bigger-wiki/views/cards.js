// block: Screen
// The two cards used everywhere: a waiting fact (Yes / No) and a doubt (answer it). Same item, same card, both places.
import { h } from "../h.js"
import { composeBlock, ranLine } from "./code.js"
import { act } from "../actions.js"
import { S } from "../store.js"
const stateWord = { waiting: "", kept: "Kept. You said yes.", dropped: "Not kept. You said no." }
const removeWord = { waiting: "", kept: "Removed. You said yes.", dropped: "Not removed. You said no." }
// what the clash check said, always in sight and in the engine's own words (a line AceWiki can't read says so there)
function clashNote(w) {
  const a = w.checks?.after || ""
  if (w.action === "remove" || !a) return null
  return h("p.check", "Clash check: ", a)
}
// draw one fact card with its Yes and No buttons
export function factCard(w, { showPage = true } = {}) {
  const busy = S.busy.value
  const doubt = [...S.doubts.value.values()].find((d) => d.about === w.id && d.kind === "what-is-wrong")
  return h(`div.card.fact.${w.status}`, { "data-test-id": "fact-" + w.id },
    h("p.q", w.action === "remove" ? (w.status === "waiting" ? "Bigger will take this fact out. Is that right?" : "Bigger asked to take this fact out")
      : w.status === "waiting" ? "Bigger wants to keep this. Is it right?" : "Bigger asked to keep this"),
    h("p.say", w.action === "remove" ? w.removes : w.line),
    w.replaces ? h("div.small", "In place of: ", w.replaces.line) : null,
    w.newWord ? h("div.small.newword", "New word: Yes also makes a page for \u201c", w.newWord.word, "\u201d (", w.newWord.kind, ").") : null,
    ...(w.newWords || []).map((n) => h("div.small.newword", "New word: Yes also makes a page for \u201c", n.word, "\u201d (", n.kind, ").")),
    clashNote(w),
    w.action === "remove" ? null : composeBlock(w),
    w.status === "waiting"
      ? h("div.acts", h("button.yes", { disabled: busy, "data-test-id": "yes-" + w.id, on: { click: () => act.yes(w.id) } }, "Yes"),
          h("button.no", { disabled: busy, "data-test-id": "no-" + w.id, on: { click: () => act.no(w.id) } }, "No"))
      : h("div.acts", h("span.state", (w.action === "remove" ? removeWord : stateWord)[w.status] || w.status), doubt && doubt.status === "open" ? h("span.small", "Bigger asks what is wrong, below.") : null),
    showPage ? h("div.where", w.action === "remove" ? "From the page " : "Goes on the page ", h("button.link", { on: { click: () => act.openPage(w.page) } }, w.page)) : null,
    h("details", h("summary", "Strict line and checks"),
      h("div.small", "Strict line: ", w.strict), h("div.small", "Check before: ", w.checks?.before || "-"), h("div.small", "Check after: ", w.checks?.after || "-"),
      w.js ? h("pre.js", w.js) : null),
  )
}
// draw one doubt card with a box for the answer
export function doubtCard(d, { showPage = true } = {}) {
  const busy = S.busy.value, about = d.about && S.waiting.value.get(d.about)
  const input = h("input", { placeholder: "Type the right line", "aria-label": "Your answer", "data-test-id": "answer-" + d.id })
  return h(`div.card.doubt.${d.status}`, { "data-test-id": "doubt-" + d.id },
    h("p.q", d.status === "open" ? "Bigger asks" : "Bigger asked"),
    h("p.say", d.text),
    d.kind === "not-composed" ? composeBlock(d) : null,
    d.ran ? ranLine(d) : null,
    about ? h("div.small", "About: ", about.line) : null,
    d.clashesWith?.length ? h("div.small", "Clashes with: ", d.clashesWith.join(" ")) : null,
    d.status === "open"
      ? [d.options?.length ? h("div.acts", d.options.map((o) => h("button", { disabled: busy, on: { click: () => act.pick(d.id, o) } }, o))) : null,
         h("form", { on: { submit: (e) => { e.preventDefault(); if (input.value.trim()) act.correct(d.id, input.value.trim()) } } }, input, h("button.go", { disabled: busy }, "Send"))]
      : h("div.small", "Settled", d.answer ? ": you said \u201c" + d.answer + "\u201d" : "."),
    showPage && d.page ? h("div.where", "Logged on the page ", h("button.link", { on: { click: () => act.openPage(d.page) } }, d.page)) : null,
  )
}
