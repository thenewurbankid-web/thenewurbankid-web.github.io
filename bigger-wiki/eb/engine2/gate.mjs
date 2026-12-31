// The gate: APE, unchanged (the parser AceWiki runs on). Words come from the wiki's pages (each page's kind and forms).
import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { parseTerm } from "./term.mjs"
const APE = process.env.APE_EXE || "/tmp/aw/ape/ape.exe"
const ULEX = "/tmp/bigger-engine2-ulex.pl"
const q = (w) => "'" + String(w).replace(/'/g, "\\'") + "'"
export function lexiconOf(pages) {
  const out = []
  for (const [w, p] of Object.entries(pages)) {
    const l = q(w.replace(/-/g, "_")), [a, b] = p.forms || []
    if (p.kind === "noun") out.push(`noun_sg(${q(w)}, ${l}, neutr).`, `noun_pl(${q(a || w + "s")}, ${l}, neutr).`)
    if (p.kind === "name") out.push(`pn_sg(${q(w)}, ${q(w)}, neutr).`)
    if (p.kind === "verb") out.push(`tv_finsg(${q(a)}, ${l}).`, `tv_infpl(${q(w)}, ${l}).`)
    if (p.kind === "verb without object") out.push(`iv_finsg(${q(a)}, ${l}).`, `iv_infpl(${q(w)}, ${l}).`)
    if (p.kind === "verb with two objects") out.push(`dv_finsg(${q(a)}, ${l}, '').`, `dv_infpl(${q(w)}, ${l}, '').`)
    if (p.kind === "adjective") out.push(`adj_itr(${q(w)}, ${l}).`)
    if (p.kind === "preposition") out.push(`prep(${q(w)}, ${l}).`)
  }
  return out.join("\n") + "\n"
}
export function gate(sentence, pages) {
  writeFileSync(ULEX, lexiconOf(pages))
  const out = execFileSync(APE, ["-noclex", "-ulexfile", ULEX, "-solo", "drs", "-text", sentence], { encoding: "utf8" })
  if (out.includes("<messages>")) {
    const vals = [...out.matchAll(/value="([^"]*)"/g)].map((m) => m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"'))
    return { ok: false, why: vals.find((v) => v.includes("<>")) || vals[0] || out.trim(), words: vals.filter((v) => !v.includes(" ")) }
  }
  return { ok: true, drs: parseTerm(out.trim()) }
}
