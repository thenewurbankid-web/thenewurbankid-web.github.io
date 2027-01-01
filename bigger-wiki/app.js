// block: Screen
// The page: three panels, each drawn from the signals it reads. Left = words, middle = World, right = chat.
// Each panel is a signals effect: it draws again only when a signal it read changes. Starting up is one Effect.
import { Effect } from "effect"
import { effect, signal } from "@preact/signals-core"
import { h } from "./h.js"
import { S, set, read, openItems, nextLines } from "./store.js"
import { act, useBackend, runKept } from "./actions.js"
import { openBackend } from "./backend.js"
import { left } from "./views/left.js"
import { world } from "./views/world.js"
import { chatLog } from "./views/chat.js"
import { todo } from "./views/todo.js"
import { peekSheet } from "./views/peek.js"
import { countsKept, seedTaught, pagesKept, SLOT } from "./keep.js"
// find an element on the page by its id
const $ = (id) => document.getElementById(id)
const seenLog = signal(0)   // how many chat entries were on screen at the last draw, to scroll only when one is added

// the left panel: what needs you, the words, abilities, assignments, this wiki and its queue
effect(() => { $("left").replaceChildren(left(read("pages", "open", "mode", "wiki", "kept", "busy", "engine", "queue", "counts", "slot"))) })
// on a phone, Bigger's newest answer over the page after a step made away from the chat (hidden on a wide screen by style)
effect(() => {
  const list = peekSheet(read("peek", "log", "panel", "waiting", "doubts", "busy"))
  $("peek").replaceChildren(...list); $("peek").hidden = !list.length
})
// the middle panel: the open word's page, keeping its scroll while the same word stays open
effect(() => {
  const s = read("pages", "open", "waiting", "doubts", "busy", "mode", "wiki"), w = $("world")
  const keep = w.scrollTop, sameWord = w.dataset.word === s.open
  w.replaceChildren(world(s)); w.dataset.word = s.open
  if (sameWord) w.scrollTop = keep
})
// the chat: every entry, scrolled to the end when one is added
effect(() => {
  const s = read("log", "waiting", "doubts", "busy")
  $("log").replaceChildren(...chatLog(s))
  if (s.log.length !== seenLog.peek()) { $("log").scrollTop = $("log").scrollHeight; seenLog.value = s.log.length }
})
// the panel shown on a phone, and the count of what needs you on the chat tab
effect(() => {
  // the count is what waits for a press: lines to keep, and questions with a line or a choice ("no line says it yet" is a note)
  const panel = S.panel.value, { waiting, doubts } = openItems.value, n = waiting.length + doubts.filter((d) => d.line || d.options?.length).length
  for (const id of ["left", "world", "chat"]) $(id).classList.toggle("shown", panel === id)
  for (const b of document.querySelectorAll(".tabs button")) {
    b.setAttribute("aria-selected", b.dataset.panel === panel)
    const c = b.querySelector(".count"); if (c) { c.textContent = n; c.hidden = !n || b.dataset.panel !== "chat" }
  }
})
// the top bar: where the engine runs, the note, and the teach switch
effect(() => {
  const s = read("mode", "note", "busy", "canTeach", "teach")
  $("sendbtn").disabled = s.busy
  $("mode").textContent = { live: "Live engine", "in-page": "Engine in this page", replay: "Replay of real runs" }[s.mode] || "Starting"
  $("mode").className = "badge " + (s.mode === "replay" ? "replay" : s.mode ? "live" : "")
  $("notice").textContent = s.note
  $("teach").hidden = !s.canTeach
  $("teach").disabled = s.busy
  $("teach").setAttribute("aria-pressed", String(!!s.teach))
  $("teach").textContent = s.teach ? "Teach: on" : "Teach: off"
  $("input").placeholder = s.teach ? "Teach Bigger a line (it waits for your Yes)" : "Ask Bigger"
})
// Bigger's to-do for the line it is working on, from the engine's own item
effect(() => {
  const { waiting, doubts } = openItems.value, list = todo(waiting, doubts)
  $("todo").replaceChildren(...list); $("todo").hidden = !list.length
})
// the next line to teach, with its button, and the recorded first lines of a replay
effect(() => {
  const next = nextLines.value, first = next[0], busy = S.busy.value, waiting = openItems.value.waiting.length + openItems.value.doubts.filter((d) => d.line).length
  $("next").replaceChildren(...(first ? [h("span.small", `Next to teach (${next.length} left)`), h("p.say", first.line),
    h("button", { disabled: busy || first.sent || waiting > 0, "data-test-id": "teach-next", on: { click: () => act.tell(first.line) } }, first.sent ? "Waiting for your Yes or No" : "Teach this line")] : []))
  $("next").hidden = !first
  $("tries").replaceChildren(...S.tries.value.map((t) => h("button", { disabled: busy, on: { click: () => act.tell(t) } }, t)))
})
$("say").addEventListener("submit", (e) => { e.preventDefault(); const v = $("input").value.trim(); if (v) { act.tell(v); $("input").value = "" } })
$("teach").addEventListener("click", () => act.teach(!S.teach.value))
$("notice").addEventListener("click", () => $("notice").classList.toggle("full"))
for (const b of document.querySelectorAll(".tabs button")) b.addEventListener("click", () => act.show(b.dataset.panel))

// the note that says where the engine runs and what is kept
const noteFor = (B) => B.mode === "live" ? `Engine: ${B.engine}. Nothing is kept until you press Yes.`
  : B.mode === "in-page" ? `The engine runs in this page (${B.engine}, started in ${(B.startMs / 1000).toFixed(1)} s). Nothing is kept until you press Yes.`
  : `This copy has no engine. It replays real engine runs recorded ${B.recordedAt?.slice(0, 16).replace("T", " ")} UTC (${B.engine}). Lines that were not recorded get no answer.`
// start: find the engine, show its pages and queue, then bring back the steps kept in this browser
const start = Effect.gen(function* () {
  set({ slot: SLOT, counts: yield* countsKept })
  const seeded = yield* seedTaught
  if (seeded) set({ counts: yield* countsKept })
  const B = yield* openBackend((t) => set({ note: t + "\u2026" }))
  useBackend(B)
  // the wiki as it last was shows at once; the engine brings it back behind it
  const saved = yield* pagesKept
  set({ pages: saved || B.pages, engine: B.engine, mode: B.mode, tries: B.tries, canTeach: !!B.canTeach, teach: !!B.teach, wiki: B.wiki || "", note: noteFor(B) })
  set({ queue: yield* B.queue })
  yield* runKept((t) => set({ note: saved ? "Your wiki is shown as it was kept. Bigger is getting it ready for changes: " + t.slice(t.indexOf("step")) : t }))
  set({ note: noteFor(B) })
}).pipe(Effect.catch((e) => Effect.sync(() => set({ note: "The engine could not start: " + (e.message || e._tag) }))),
  Effect.catchDefect((d) => Effect.sync(() => set({ note: "The screen stopped with an error: " + (d?.message || String(d)) }))))
Effect.runFork(start)
