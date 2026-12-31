// block: Screen
// The Docs page. It draws only what docs/build.mjs read from the code: the blocks and their arrows, the coverage it measured,
// the path of one real sentence, and every file and function with its description and source. It writes no text of its own
// about Bigger; its only words are headings and labels.
import { Effect } from "effect"
import { signal, effect } from "@preact/signals-core"
import { h } from "./h.js"
// find an element of the page by its id
const $ = (id) => document.getElementById(id)
const docs = signal(null)                                            // page/docs/data.json, once it is read
const openBlock = signal(new URLSearchParams(location.search).get("block"))   // the block whose details are shown

// the overview: the blocks in their rows, with an arrow for each real import between them
function diagram(d, open) {
  const W = 360, BH = 44, GAP = 26, place = new Map()
  // the top of row i
  const rowY = (i) => 10 + i * (BH + GAP)
  d.rows.forEach((row, i) => { const bw = Math.min(150, (W - 10 * (row.length + 1)) / row.length); row.forEach((b, j) => place.set(b, { x: 10 + j * (bw + 10) + (W - row.length * (bw + 10) - 10) / 2, y: rowY(i), w: bw })) })
  const H = rowY(d.rows.length) + 4, NS = "http://www.w3.org/2000/svg"
  // one SVG element with its attributes
  const el = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text) e.textContent = text; return e }
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Bigger's blocks and how they use each other", class: "arch" })
  const defs = el("defs", {}); const m = el("marker", { id: "ah", viewBox: "0 0 8 8", refX: "7", refY: "4", markerWidth: "6", markerHeight: "6", orient: "auto" }); m.append(el("path", { d: "M0,0 L8,4 L0,8 z", class: "ahead" })); defs.append(m); svg.append(defs)
  // the build and its checks use nearly every block; their arrows are listed when that block is opened
  for (const [a, b] of d.edges.filter(([a]) => a !== "Build and checks")) {
    const p = place.get(a), q = place.get(b); if (!p || !q) continue
    const down = q.y > p.y, x1 = p.x + p.w / 2, x2 = q.x + q.w / 2
    const y1 = q.y === p.y ? p.y + BH / 2 : down ? p.y + BH : p.y, y2 = q.y === p.y ? q.y + BH / 2 : down ? q.y : q.y + BH
    const sx = q.y === p.y ? (x2 > x1 ? p.x + p.w : p.x) : x1, ex = q.y === p.y ? (x2 > x1 ? q.x : q.x + q.w) : x2
    // next row or same row: a straight arrow; further: a curve along the side, so it doesn't cross the boxes between
    const far = Math.abs(q.y - p.y) > BH + GAP, side = (x1 + x2) / 2 > W / 2 ? W - 2 : 2
    svg.append(el("path", { d: far ? `M${sx},${y1} C${side},${y1} ${side},${y2} ${ex},${y2}` : `M${sx},${y1} L${ex},${y2}`, class: "edge", "marker-end": "url(#ah)" }))
  }
  for (const b of d.blocks) {
    const p = place.get(b.name); if (!p) continue
    const g = el("g", { class: "blk", tabindex: "0", role: "button", "data-test-id": "block-" + b.name })
    g.append(el("rect", { x: p.x, y: p.y, width: p.w, height: BH, rx: 9 }), el("text", { x: p.x + p.w / 2, y: p.y + 19, "text-anchor": "middle", class: b.name.length > 15 ? "bn long" : "bn" }, b.name),
      el("text", { x: p.x + p.w / 2, y: p.y + 35, "text-anchor": "middle", class: "bs" }, `${b.functions} functions · ${b.lines} lines`))
    g.addEventListener("click", () => open(b.name)); g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(b.name) } })
    svg.append(g)
  }
  return svg
}
// the coverage numbers the build measured, and any problem it found
function coverage(c) {
  // a share as a whole percent
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 100)
  return h("section.part", { "data-test-id": "coverage" }, h("h2", "Coverage"),
    h("ul.cov",
      h("li", h("b", `${c.described} of ${c.functions}`), " functions in our code have a description"),
      h("li", h("b", `${pct(c.linesShown, c.lines)}%`), ` of ${c.lines} lines belong to a block (${c.files} files)`),
      h("li", h("b", `${c.notEnforced.described} of ${c.notEnforced.functions}`), ` functions described in the frozen engine (${c.notEnforced.files} files, measured, not enforced)`)),
    c.problems.length ? h("ul.problems", c.problems.map((p) => h("li", p))) : null,
    h("details", h("summary", "The rule the build checks"), h("pre.rule", docs.value.rule)))
}
// the path of one sentence: a real run of the engine, call by call
function sentencePath(p) {
  return h("section.part", { "data-test-id": "path" }, h("h2", "One sentence, start to finish"), h("p.small", "A real run of ", p.engine, ", made when these docs were built."),
    h("ol.path", p.steps.map((s) => h("li",
      h("p", h("b", s.label), " ", h("code", s.call)),
      s.reply ? h("p", "Reply: ", h("span.say", s.reply)) : null,
      ...s.waiting.map((w) => h("p", `Fact (${w.status}): `, h("span.say", w.line), h("span.small", " · clash check: ", w.checks?.after || "-"), w.js ? h("pre.js", w.js) : null)),
      ...s.doubts.map((t) => h("p", "Question: ", h("span.say", t))),
      h("details.steps", h("summary", `Steps the engine ran (${s.trace.length})`), h("pre", s.trace.join("\n")))))))
}
// the outside parts used unchanged, each with the files of ours that connect it
function outside(o) {
  const rows = Object.entries(o).filter(([, fs]) => fs.length)
  return h("section.part", h("h2", "Outside parts, used unchanged"), h("p.small", "Shown through the code of ours that connects them, not line by line."),
    h("ul.cov", rows.map(([k, fs]) => h("li", h("b", k), " — ", fs.join(", ")))))
}
// one file: what it is for, its functions with their descriptions, and its source on tap
function fileView(f) {
  const lines = f.source.split("\n")
  // the source lines of one function, numbered
  const slice = (a, b) => lines.slice(a - 1, b).map((l, i) => String(a + i).padStart(4) + "  " + l).join("\n")
  return h("article.file", { "data-test-id": "file-" + f.path },
    h("h3", f.path, h("span.small", ` ${f.lines} lines`, f.enforced ? "" : " · frozen engine, not enforced", f.blockFrom === "map" ? " · block from docs/blocks.json" : "")),
    h("p.about", f.about || "(no description)"),
    f.functions.length ? h("ul.fns", f.functions.map((fn) => h("li", h("details", h("summary", h("code", fn.name), " ", h("span", fn.about || "(no description)"), h("span.small", ` line ${fn.line}`)), h("pre.src", slice(fn.line, fn.end)))))) : null,
    h("details", h("summary", "All the code of this file"), h("pre.src", slice(1, lines.length))))
}
// one block opened: what it is for, what goes in and out, and its files
function blockView(name) {
  const b = docs.value.blocks.find((x) => x.name === name)
  const uses = docs.value.edges.filter(([a]) => a === name).map(([, z]) => z), usedBy = docs.value.edges.filter(([, z]) => z === name).map(([a]) => a)
  return h("section.part.block", { id: "block", "data-test-id": "block-view" },
    h("h2", b.name), h("p.about", b.about),
    b.in.length ? h("p", h("b", "In: "), b.in.join("; ")) : null, b.out.length ? h("p", h("b", "Out: "), b.out.join("; ")) : null,
    uses.length ? h("p", h("b", "Uses: "), uses.join(", ")) : null, usedBy.length ? h("p", h("b", "Used by: "), usedBy.join(", ")) : null,
    h("p.small", b.effect ? "Uses Effect. " : "Does not use Effect. ", b.signals ? "Uses signals." : "Does not use signals."),
    ...docs.value.files.filter((f) => f.block === name).map(fileView))
}
// draw the page; with a block open, its details follow the overview
function draw(open) {
  if (!docs.value) return
  $("made").textContent = "Made from the code " + docs.value.builtAt.slice(0, 16).replace("T", " ") + " UTC"
  // open a block and scroll to it
  const pick = (n) => { openBlock.value = n; document.getElementById("block")?.scrollIntoView({ behavior: "smooth", block: "start" }) }
  $("docs").replaceChildren(
    h("section.part", h("h2", "How Bigger is built"), h("p.small", "Each box is a block of code; an arrow means it uses the other (the arrows of Build and checks are listed when you open it). Tap a box for its files, functions and code."), diagram(docs.value, pick)),
    ...(open ? [blockView(open)] : []),
    coverage(docs.value.coverage), sentencePath(docs.value.path), outside(docs.value.outside))
}
effect(() => draw(openBlock.value))
// read what the build wrote; if it can't be read, say so instead of showing anything
Effect.runFork(Effect.tryPromise(async () => (await fetch("docs/data.json")).json()).pipe(
  Effect.tap((d) => Effect.sync(() => { docs.value = d })),
  Effect.catch(() => Effect.sync(() => $("docs").replaceChildren(h("p.note", "The docs could not be read: run the build first.")))),
  Effect.catchDefect((d) => Effect.sync(() => $("docs").replaceChildren(h("p.note", "The docs page stopped with an error: " + (d?.message || String(d))))))))
