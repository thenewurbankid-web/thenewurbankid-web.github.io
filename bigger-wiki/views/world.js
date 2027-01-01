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
// Change, Remove and Code under a line. Change and Remove go through the engine like a typed line, wait for your Yes or
// No, and Bigger answers in the chat. Code shows the JavaScript the line runs as.
function lineTools(page, l, s) {
  const to = h("input", { value: l.line, "aria-label": "The changed line", "data-test-id": "change-input" })
  const form = h("form.addline", { hidden: true, on: { submit: (e) => { e.preventDefault(); const v = to.value.trim(); if (v && v !== l.line) act.change(page, l.line, v) } } }, to, h("button.go", "Check it"))
  const code = l.js ? h("pre.js", { hidden: true }, l.js) : null
  return [h("span.edit", s.canEdit ? [
      h("button.tool", { disabled: s.busy, "data-test-id": "change", on: { click: () => { form.hidden = !form.hidden; if (!form.hidden) to.focus() } } }, "Change"),
      h("button.tool", { disabled: s.busy, "data-test-id": "remove", on: { click: () => act.remove(page, l.line) } }, "Remove")] : null,
    code ? h("button.tool", { "aria-expanded": "false", on: { click: (e) => { code.hidden = !code.hidden; e.target.setAttribute("aria-expanded", String(!code.hidden)) } } }, "Code") : null),
    form, code]
}
// one line of a page: its words, each linked to its page, and its tools
const lineRow = (page, l, s) => h("li", { "data-test-id": "fact-row" }, h("span.line", linked(l.line, s)),
  l.by && byLabel[l.by] ? h(`span.by.${l.by}`, byLabel[l.by]) : null, lineTools(page, l, s))
// The parts of a page, as the engine sends them: a definition for each meaning, the instructions of the word (what they
// need, then the steps), and the facts. Only the parts the engine sends are drawn; engine4 sends the facts only.
function pageParts(p, s, isProgram) {
  const parts = []
  if (p.definitions?.length) parts.push(h("section.part", h("h2", "Definition"), h("ol.defs", p.definitions.map((d) => h("li", linked(d.line, s))))))
  if (p.instructions) parts.push(h("section.part", h("h2", "Instructions of " + plainName(p.word)),
    p.instructions.needs?.length ? [h("p.small", "It needs"), h("ul.facts", p.instructions.needs.map((l) => lineRow(p.word, l, s)))] : null,
    p.instructions.steps?.length ? [h("p.small", "Steps"), h("ol.facts.steps", p.instructions.steps.map((l) => lineRow(p.word, l, s)))] : null))
  parts.push(h("section.part", h("h2", isProgram ? "Lines" : "Facts", h("span.small", p.lines.length + "")),
    p.lines.length ? h("ul.facts", p.lines.map((l) => lineRow(p.word, l, s))) : h("p.empty", "No lines on this page yet.")))
  return parts
}
// draw the open word's page with its cards, facts, doubts and links
export function world(s) {
  const p = s.pages.find((x) => x.word === s.open) || s.pages[0]
  if (!p) return h("article.blank", h("h1.wtitle", "No pages yet"), h("p.roles", "Teach Bigger a line in the chat. Each new word gets its page here, after your Yes."),
    h("p.small", "Or open the taught wiki (72 lessons) from Words, under This wiki."))
  // a base word is built in: the engine refuses changes to it, so the page offers none
  s = { ...s, canEdit: s.mode === "in-page" && s.wiki === "new wiki" && !p.base }
  const waiting = [...s.waiting.values()].filter((w) => w.page === p.word)
  const doubts = [...s.doubts.values()].filter((d) => d.page === p.word)
  const openDoubts = doubts.filter((d) => d.status === "open"), oldDoubts = doubts.filter((d) => d.status !== "open")
  const isProgram = isAbility(p) || isAssignment(p)
  const add = h("input", { placeholder: `A new line about ${plainName(p.word)}`, "aria-label": "A new line for this page", "data-test-id": "add-line" })
  return h("article", { "data-test-id": "word-page" },
    h("h1.wtitle", plainName(p.word), p.base ? h("span.base", "base") : null),
    h("p.roles", isAbility(p) ? "An ability: what Bigger can do. These lines are not facts."
      : isAssignment(p) ? "An assignment: steps given to Bigger. These lines are not facts."
      : (p.roles || []).map((r) => r.kind).join(", ") || "a word"),
    waiting.some((w) => w.status === "waiting") || openDoubts.length
      ? h("section.part.needs", h("h2", "Needs your answer"), waiting.filter((w) => w.status === "waiting").map((w) => factCard(w, { showPage: false })), openDoubts.map((d) => doubtCard(d, { showPage: false })))
      : null,
    pageParts(p, s, isProgram),
    isProgram || !s.canEdit ? null : h("section.part.add", h("form.addline", { on: { submit: (e) => { e.preventDefault(); const v = add.value.trim(); if (v) { act.tell(v); add.value = "" } } } }, add, h("button.go", "Add")),
      h("p.small", "A new line, a change or a removal goes through the same checks as the chat, and waits for your Yes. Bigger answers in the chat.")),
    doubts.length ? h("section.part", h("details", h("summary", h("h2", { style: "display:inline" }, "Questions"), " ", h("span.small", openDoubts.length + " open, " + oldDoubts.length + " settled")), oldDoubts.map((d) => doubtCard(d, { showPage: false })))) : null,
    waiting.some((w) => w.status !== "waiting") ? h("section.part", h("details", h("summary", h("h2", { style: "display:inline" }, "Asked before"), " ", h("span.small", waiting.filter((w) => w.status !== "waiting").length + "")), waiting.filter((w) => w.status !== "waiting").map((w) => factCard(w, { showPage: false })))) : null,
    p.links?.length ? h("section.part", h("h2", "Uses"), h("div.chips", p.links.map((w) => h("button", { on: { click: () => act.openPage(w) } }, plainName(w))))) : null,
    p.backlinks?.length ? h("section.part", h("h2", "Used by"), h("div.chips", p.backlinks.map((w) => h("button", { on: { click: () => act.openPage(w) } }, plainName(w))))) : null,
  )
}
