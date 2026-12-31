// block: Engine in the page
// Starts Bigger's engine inside the page, with no server: APE (unchanged Prolog sources) in swipl-wasm,
// and the engine (unchanged files) through the same adapters the server uses: engine4 on its empty wiki (the new wiki),
// or engine3 on the current wiki (?wiki=current). node:* imports go to ./shims/ by the import map.
import { files } from "./shims/fs.js"
globalThis.process ||= { env: {} }
// turn a file name into its full address next to this file
const here = (f) => new URL(f, import.meta.url).href
// put a value in single quotes the way Prolog reads it
const q = (s) => "'" + String(s).replaceAll("\\", "\\\\").replaceAll("'", "\\'").replaceAll("\n", "\\n") + "'"
// load a script file into the page; done once it has loaded
const script = (src) => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("could not load " + src)); document.head.append(s) })
// start Prolog, APE, AceWiki if there, and Bigger's engine in the page; gives back the engine and the time it took
export async function boot(say = () => {}) {
  const t0 = performance.now()
  say("Starting Prolog")
  await script(here("swipl/swipl-web.js"))
  // start Prolog quietly, finding its files next to this one
  const swipl = await globalThis.SWIPL({ arguments: ["-q"], locateFile: (f) => here("swipl/" + f), print: () => {}, printErr: () => {} })
  say("Loading APE")
  const list = (await (await fetch(here("ape/files.txt"))).text()).split("\n").filter(Boolean)
  await Promise.all(list.map(async (f) => {
    const buf = new Uint8Array(await (await fetch(here("ape/" + f))).arrayBuffer())
    swipl.FS.mkdirTree("/ape/" + f.split("/").slice(0, -1).join("/")); swipl.FS.writeFile("/ape/" + f, buf)
  }))
  const P = swipl.prolog
  if (!P.call("working_directory(_, '/ape/prolog/parser/'), consult(fit_to_plp)")) throw new Error("APE grammar build failed")
  if (!P.call("working_directory(_, '/ape/'), consult('/ape/get_ape_results.pl')")) throw new Error("APE load failed")
  // the same call the ape.exe command line makes: get_ape_results(Options, Content), then the content is printed
  globalThis.apeRun = (opts) => {
    const r = P.query(`get_ape_results:get_ape_results([${opts.map(([k, v]) => `${k}=${q(v)}`).join(", ")}], C), (atom(C) -> A = C ; atom_codes(A, C))`).once()
    if (!r || r.error) throw new Error("APE failed: " + JSON.stringify(r))
    return String(r.A)
  }
  // AceWiki's engine with HermiT (unchanged jars, TeaVM, no async), if this copy has it: window.gateCall(json) answers at once
  let aceWiki = false
  if ((await fetch(here("acewiki/acewiki-teavm.js"), { method: "HEAD" }).catch(() => null))?.ok) {
    say("Loading AceWiki")
    P.call("clex:set_clex_switch(off)")
    globalThis.apeQuery = (opts) => {
      const r = P.query(`term_string(L, ${JSON.stringify(opts)}), get_ape_results:get_ape_results(L, _CT, C), (atom(C) -> A = C ; atom_codes(A, C))`).once()
      return r && !r.error ? String(r.A) : "<error>" + JSON.stringify(r) + "</error>"
    }
    await script(here("acewiki/acewiki-teavm.js"))
    const ready = new Promise((ok) => { globalThis.gateOut = (s) => { if (s.includes("ready")) ok() } })
    globalThis.main([]); await Promise.race([ready, new Promise((ok) => setTimeout(ok, 20000))])
    aceWiki = typeof globalThis.gateCall === "function"
  }
  globalThis.BIGGER_ACEWIKI_IN_PAGE = aceWiki
  say("Loading Bigger's engine")
  const dir = here("engine3/"), manifest = await (await fetch(here("files.json"))).json()
  for (const f of manifest.text) files.set(here(f), await (await fetch(here(f))).text())
  for (const f of manifest.modules) files.set(here(f), "(module)")
  for (const f of manifest.engine4 || []) files.set(here(f), "(module)")
  globalThis.BIGGER_ENGINE_DIR = dir
  globalThis.BIGGER_ENGINE4_DIR = here("engine4/")
  const current = new URLSearchParams(globalThis.location?.search || "").get("wiki") === "current"
  say("Building the wiki")
  if (!current && manifest.engine4?.length) { const { openEngine4 } = await import("./adapter4.mjs"); return { E: await openEngine4(), ms: Math.round(performance.now() - t0) } }
  const { openEngine } = await import("./adapter.mjs")
  const E = await openEngine({ fresh: !current })
  return { E, ms: Math.round(performance.now() - t0) }
}
