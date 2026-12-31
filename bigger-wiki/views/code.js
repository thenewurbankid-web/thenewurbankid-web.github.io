// block: Screen
// The JavaScript behind a line or a reply, exactly as the engine gave it. Nothing here is made up by the page:
// a field the engine did not send is shown as missing, never filled in.
import { h } from "../h.js"
// turn a value into text, showing a missing one as undefined
const show = (v) => (v === undefined ? "undefined" : typeof v === "string" ? JSON.stringify(v) : JSON.stringify(v))
const seen = new Set()   // the steps play out once, the first time a line's code is drawn
// how a waiting line became code: each part, the atom it uses, the call; then the scratch run
export function composeBlock(x) {
  const c = x.compose || x.code
  if (!c) return h("div.code.none", { "data-test-id": "compose-none" }, "Code: this engine sent none for this line yet.")
  const steps = c.steps || [], cases = c.run?.cases || (c.run && ["true", "false"].filter((k) => c.run[k]).map((k) => ({ what: c.run[k].what, got: c.run[k].ran, ok: k === "true" ? !!c.run[k].ran : !c.run[k].ran }))) || []
  const js = c.js || (c.calls || []).map((k) => k.js).join("\n")
  const first = x.id && !seen.has(x.id); if (x.id) seen.add(x.id)
  return h(first ? "div.code.fresh" : "div.code", { "data-test-id": "compose" },
    h("p.small", "How Bigger composed the code"),
    steps.length ? h("ol.steps", steps.map((st, i) => h("li", { style: `--i:${i}` }, h("span.part", "\u201c", st.part, "\u201d"), h("span.arrow", " \u2192 "), h("code", st.js || st.atom || st.row || "")))) : null,
    js ? h("pre.js", { "data-test-id": "compose-js" }, js) : null,
    c.missing?.length ? h("p.missing", { "data-test-id": "compose-missing" }, "Can't be composed yet. Missing: ", c.missing.join(", ")) : null,
    cases.length ? h("div.run", h("p.small", "Run on a scratch copy"),
      h("ul", cases.map((k) => h(`li.${k.ok ? "ok" : "bad"}`, k.ok ? "\u2713 " : "\u2717 ", k.what, h("code", " \u2192 ", show(k.got)))))) : null,
  )
}
// which call made a reply or a question
export function ranLine(r) {
  const ran = r.replyJs || r.ran
  if (!ran) return h("p.ran.none", { "data-test-id": "ran-none" }, "Not from code: the engine sent no call for this.")
  if (ran.js == null) return h("p.ran.none", { "data-test-id": "ran-nothing" }, "No code ran for this.")
  return h("p.ran", { "data-test-id": "ran" }, "From code: ", h("code", ran.js), " \u2192 ", h("code", show(ran.value ?? ran.result)))
}
