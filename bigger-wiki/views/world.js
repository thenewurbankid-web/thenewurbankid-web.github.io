// block: Screen
// Middle: the World wiki. One page per word: what it is, what waits for you, its doubts, its facts, its links.
import { h } from "../h.js"
import { act } from "../actions.js"
import { isAbility, isAssignment, plainName } from "../store.js"
import { factCard, doubtCard } from "./cards.js"
const byLabel = { base: "built in", lesson: "lesson", confirmed: "you said yes", remembered: "remembered" }
// every word in a line that has a page becomes a link to it
function linked(line, s) {
  const forms = new Map()
  for (const p of s.pages) { forms.set(p.word.toLowerCase(), p.word); for (const r of p.roles || []) for (const f of [r.spelling, ...(r.forms || [])]) if (f) forms.set(f.toLowerCase(), p.word) }
  const known = [...forms.keys()].sort((a, b) => b.length - a.length)
  // cut the line into words and the marks and spaces between them (the browser's own word splitter)
  return [...new Intl.Segmenter("en", { granularity: "word" }).segment(line)].map(({ segment: t, isWordLike }) => {
    if (!isWordLike) return t
    // the whole word, else the longest page word it starts with (so "Bigger's" links "Bigger")
    const low = t.toLowerCase(), hit = forms.has(low) ? low : known.find((f) => low.startsWith(f))
    if (!hit) return t
    return [h("button.wl", { on: { click: () => act.openPage(forms.get(hit)) } }, t.slice(0, hit.length)), t.slice(hit.length)]
  })
}
// Change or Remove, only on facts the person said yes to. Both go through the engine and wait for Yes or No.
function editTools(page, line, s) {
  const to = h("input", { value: line, "aria-label": "The changed line", "data-test-id": "change-input" })
  const form = h("form.addline", { hidden: true, on: { submit: (e) => { e.preventDefault(); const v = to.value.trim(); if (v && v !== line) act.change(page, line, v) } } }, to, h("button.go", "Check"))
  return h("span.edit", h("button.link", { disabled: s.busy, "data-test-id": "change", on: { click: () => { form.hidden = !form.hidden; if (!form.hidden) to.focus() } } }, "Change"),
    h("button.link", { disabled: s.busy, "data-test-id": "remove", on: { click: () => act.remove(page, line) } }, "Remove"), form)
}
// draw the open word's page with its cards, facts, doubts and links
export function world(s) {
  const p = s.pages.find((x) => x.word === s.open) || s.pages[0]
  if (!p) return h("p.empty", "No pages yet.")
  const waiting = [...s.waiting.values()].filter((w) => w.page === p.word)
  const doubts = [...s.doubts.values()].filter((d) => d.page === p.word)
  const openDoubts = doubts.filter((d) => d.status === "open"), oldDoubts = doubts.filter((d) => d.status !== "open")
  const isProgram = isAbility(p) || isAssignment(p)
  const add = h("input", { placeholder: `Tell Bigger a line about ${plainName(p.word)}`, "aria-label": "A new line for this page", "data-test-id": "add-line" })
  return h("article", { "data-test-id": "word-page" },
    h("h1.wtitle", plainName(p.word)),
    h("p.roles", isAbility(p) ? "An ability: what Bigger can do. These lines are not facts."
      : isAssignment(p) ? "An assignment: steps given to Bigger. These lines are not facts."
      : (p.roles || []).map((r) => r.kind).join(", ") || "a word"),
    waiting.some((w) => w.status === "waiting") || openDoubts.length
      ? h("section.part", h("h2", "Needs your answer"), waiting.filter((w) => w.status === "waiting").map((w) => factCard(w, { showPage: false })), openDoubts.map((d) => doubtCard(d, { showPage: false })))
      : null,
    h("section.part", h("h2", isProgram ? "Lines" : "Facts", h("span.small", p.lines.length + "")),
      p.lines.length ? h("ul.facts", p.lines.map((l) => h("li", { "data-test-id": "fact-row" }, h("span.line", linked(l.line, s)), h(`span.by.${l.by}`, byLabel[l.by] || l.by),
        l.by === "confirmed" ? editTools(p.word, l.line, s) : null, l.js ? h("pre.js", l.js) : null)))
        : h("p.empty", "No lines on this page yet."),
      isProgram ? null : h("form.addline", { on: { submit: (e) => { e.preventDefault(); const v = add.value.trim(); if (v) { act.tell(v); add.value = "" } } } }, add, h("button", "Tell")),
      isProgram ? null : h("p.small", "A new line goes through the same checks as the chat, and waits for your Yes.")),
    doubts.length ? h("section.part", h("h2", "Doubts", h("span.small", openDoubts.length + " open, " + oldDoubts.length + " settled")), oldDoubts.map((d) => doubtCard(d, { showPage: false })), openDoubts.length ? h("p.small", "Open doubts are above.") : null) : null,
    waiting.some((w) => w.status !== "waiting") ? h("section.part", h("details", h("summary", h("h2", { style: "display:inline" }, "Asked before"), " ", h("span.small", waiting.filter((w) => w.status !== "waiting").length + "")), waiting.filter((w) => w.status !== "waiting").map((w) => factCard(w, { showPage: false })))) : null,
    p.links?.length ? h("section.part", h("h2", "Uses"), h("div.chips", p.links.map((w) => h("button", { on: { click: () => act.openPage(w) } }, plainName(w))))) : null,
    p.backlinks?.length ? h("section.part", h("h2", "Used by"), h("div.chips", p.backlinks.map((w) => h("button", { on: { click: () => act.openPage(w) } }, plainName(w))))) : null,
  )
}
