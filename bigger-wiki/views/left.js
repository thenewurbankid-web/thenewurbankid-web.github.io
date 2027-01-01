// block: Screen
// Left: what needs you, then the word pages, then abilities and assignments (kept apart: they are not facts).
import { h } from "../h.js"
import { act } from "../actions.js"
import { saveFile, readFile, useSteps, forgetAll } from "../keep.js"
import { Effect } from "effect"
import { signal } from "@preact/signals-core"
const findText = signal("")   // what is typed in Find a word; read with peek, so typing never redraws the panel
import { openItems, isAbility, isAssignment, plainName, nextLines } from "../store.js"
// draw the left panel: what needs you, the words, abilities and assignments
export function left(s) {
  const { waiting, doubts } = openItems.value
  const needs = new Map()
  for (const x of [...waiting, ...doubts]) if (x.page) needs.set(x.page, (needs.get(x.page) || 0) + 1)
  // draw one page button in a list
  const item = (p, label, kind) => h("li", h("button", { "aria-current": s.open === p.word ? "page" : false, "data-test-id": "page-" + p.word, on: { click: () => act.openPage(p.word) } },
    needs.has(p.word) ? h("span.dot", { title: "needs you" }) : null, label, h("span.kind", kind)))
  const words = s.pages.filter((p) => !isAbility(p) && !isAssignment(p))
  const search = h("input", { type: "search", placeholder: "Find a word", "aria-label": "Find a word", value: findText.peek(), "data-test-id": "find",
    on: { input: (e) => { findText.value = e.target.value; for (const li of e.target.closest("nav").querySelectorAll("ul.words li")) li.hidden = !shows(li.textContent) } } })
  // tell if a word's row matches what is typed in Find a word
  const shows = (text) => text.toLowerCase().includes(findText.peek().toLowerCase())
  return h("nav", { "aria-label": "Pages" },
    wikiBox(s),
    h("h3", "Needs you"),
    needs.size || doubts.some((d) => !d.page)
      ? h("ul", [...needs].map(([w, n]) => h("li", h("button.need", { on: { click: () => act.openPage(w) } }, h("span.dot"), w, h("span.kind", n + (n > 1 ? " items" : " item"))))),
          doubts.filter((d) => !d.page).length ? h("li", h("button.need", { on: { click: () => act.show("chat") } }, h("span.dot"), "In the chat", h("span.kind", doubts.filter((d) => !d.page).length + ""))) : null)
      : h("p.note", "Nothing is waiting for you."),
    h("h3", "Words ", h("span.kind", words.length + "")), search,
    h("ul.words", words.map((p) => { const li = item(p, p.word, (p.roles?.[0]?.kind || "") + (p.base ? " · base" : "")); li.hidden = !shows(li.textContent); return li })),
    s.pages.some(isAbility) ? [h("h3", "Abilities"), h("p.note", "What Bigger can do. Not facts."),
      h("ul", s.pages.filter(isAbility).map((p) => item(p, plainName(p.word), "ability")))] : null,
    s.pages.some(isAssignment) ? [h("h3", "Assignments"), h("p.note", "Given to Bigger for this chat: read, remember. Not facts."),
      h("ul", s.pages.filter(isAssignment).map((p) => item(p, plainName(p.word), "given")))] : null,
    queueBox(s),
  )
}

// this wiki: which of the two wikis this tab shows (yours, or the 72 lessons Claude taught), each kept apart in this
// browser; save it to a file, open one, or start yours again. Switching opens the other wiki; nothing is overwritten.
function wikiBox(s) {
  if (s.mode !== "in-page" || s.wiki !== "new wiki") return h("section.wikibox", h("h3", "This wiki"), h("p.note", s.mode === "live" ? "Kept by the engine on this computer while it runs." : s.mode === "in-page" ? "This is the current wiki. It starts again on each load." : "This copy only replays recorded runs, so it keeps nothing."))
  const file = h("input", { type: "file", accept: ".json,application/json", hidden: true, "data-test-id": "open-file",
    on: { change: (e) => { const f = e.target.files[0]; if (f) Effect.runFork(openFile(f)) } } })
  const fresh = h("button", { "data-test-id": "new-wiki", disabled: s.busy, on: { click: (e) => {
    if (e.target.dataset.sure) { Effect.runSync(forgetAll.pipe(Effect.andThen(() => location.reload()))) } else { e.target.dataset.sure = "1"; e.target.textContent = "Press again to clear it" } } } },
    s.slot === "taught" ? "Start the taught wiki again" : "Start a new wiki")
  const here = s.slot === "taught" ? "taught" : "mine", other = here === "taught" ? "mine" : "taught"
  const label = { mine: "My wiki", taught: "Taught wiki (72 lessons)" }
  // say how many steps a wiki keeps in this browser
  const steps = (n) => n ? `${n} step${n > 1 ? "s" : ""} kept in this browser` : "nothing kept yet"
  return h("section.wikibox", h("h3", "This wiki"),
    h("div.switch", { role: "group", "aria-label": "Which wiki" },
      ["mine", "taught"].map((k) => h("a", { href: k === "taught" ? "?slot=taught" : "./", "aria-current": k === here ? "page" : false, "data-test-id": "slot-" + k }, label[k]))),
    h("p.note", label[here] + ": " + (s.kept ? steps(s.kept) : here === "taught" ? "the 72 lessons, as Claude taught them on Dec 31" : "new and empty") + ". "
      + label[other] + ": " + (other === "taught" && !s.counts?.taught ? "not opened in this browser yet" : steps(s.counts?.[other] || 0)) + "."),
    h("div.acts", h("button", { "data-test-id": "save-file", disabled: !s.kept, on: { click: () => Effect.runFork(saveFile(s.engine)) } }, "Save to file"),
      h("button", { "data-test-id": "open-btn", on: { click: () => file.click() } }, "Open file"), fresh, file),
    h("p.note", "Save to file and Open file carry a wiki between your phone and your computer. Nothing is sent anywhere."))
}

// open a saved wiki: keep its steps in place of these, then load the page again so the engine runs them
const openFile = (f) => readFile(f).pipe(Effect.flatMap(useSteps), Effect.andThen(() => location.reload()),
  Effect.catch((err) => Effect.sync(() => act.say("Could not open it: " + err.message))))

// the current wiki's lines, still to be taught here, one at a time
function queueBox(s) {
  const next = nextLines.value
  if (!s.queue?.length) return null
  return h("details.queue", h("summary", h("h3", "Next to teach ", h("span.kind", next.length + " left"))),
    next.length ? h("ol.queue", { "data-test-id": "queue" }, next.slice(0, 40).map((q, i) => h("li", { class: i === 0 ? "first" : "" }, q.line, q.page ? h("span.kind", q.page) : null)))
      : h("p.note", "Everything from the current wiki is taught here."))
}
