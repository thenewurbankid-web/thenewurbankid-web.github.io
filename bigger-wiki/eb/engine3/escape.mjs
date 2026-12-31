// The two ambiguity checks around AceWiki. AceWiki itself is unchanged: it only ever sees escaped spellings (read-noun).
//
// A stored role: { plain: "watch", kind: "noun", spelling: "watch-noun", forms: { watch: "watch-noun", watches: "watch-nouns" } }
//   plain = the word the person sees, spelling = the page name in AceWiki, forms = each plain form -> its spelled form.
// An escape word is a plain word with more than one stored role. The list comes from the stored roles, never from code.
import { gate } from "../engine2/gate.mjs"
import { execFileSync } from "node:child_process"

export const escapeWords = (roles) => {
  const by = new Map()
  for (const r of roles) for (const f of Object.keys(r.forms)) (by.get(f.toLowerCase()) || by.set(f.toLowerCase(), []).get(f.toLowerCase())).push(r)
  return new Map([...by].filter(([, rs]) => rs.length > 1))
}
// the lexicon Bigger's own parser copy reads: every spelled form, by kind (the tags Bigger already has)
export const ownLexicon = (roles) => Object.fromEntries(roles.map((r) => {
  const spelled = Object.values(r.forms)
  return [r.spelling, { kind: r.kind, forms: spelled.filter((f) => f !== r.spelling).slice(0, 1) }]
}))
const split = (line) => line.match(/[\p{L}\p{N}'_-]+|[^\s\p{L}\p{N}]/gu) || []
const join = (toks) => toks.reduce((o, t) => (/^[^\p{L}\p{N}]$/u.test(t) ? o + t : o ? o + " " + t : t), "")
const product = (lists) => lists.reduce((acc, l) => acc.flatMap((a) => l.map((x) => [...a, x])), [[]])
const say = (r) => `"${r.plain}" as ${r.sense || (/^[aeiou]/.test(r.kind) ? "an " : "a ") + r.kind}`

// BEFORE: only for lines with an escape word. Bigger tries every form of every escape word with its own parser copy.
// One way fits: that strict line goes on. Several or none: a doubt, and nothing goes on.
export function before(line, roles) {
  const esc = escapeWords(roles), toks = split(line)
  const spots = toks.map((t, i) => [i, esc.get(t.toLowerCase())]).filter(([, rs]) => rs)
  if (!spots.length) return { ok: true, strict: line, picks: [], note: "no escape word: goes to AceWiki as it is", tried: [] }
  const lex = ownLexicon(roles), tried = []
  for (const combo of product(spots.map(([, rs]) => rs))) {
    const t = [...toks]
    spots.forEach(([i], k) => { t[i] = combo[k].forms[Object.keys(combo[k].forms).find((f) => f.toLowerCase() === toks[i].toLowerCase())] })
    const strict = join(t), g = gate(strict, lex)
    tried.push({ strict, picks: spots.map(([i], k) => ({ at: i, word: toks[i], role: combo[k] })), fits: g.ok, why: g.ok ? "" : g.why })
  }
  const fits = tried.filter((x) => x.fits)
  if (fits.length === 1) return { ok: true, strict: fits[0].strict, picks: fits[0].picks, note: "one way fits: " + fits[0].picks.map((p) => say(p.role)).join(", "), tried }
  const words = [...new Set(spots.map(([i]) => toks[i]))].map((w) => `"${w}"`).join(" and ")
  if (!fits.length) return { ok: false, tried, doubt: { kind: "no-form", text: `How is ${words.toLowerCase()} meant here? It fits none of the ways I know it: ${esc.get(toks[spots[0][0]].toLowerCase()).map(say).join(" or ")}.`, options: [] } }
  return { ok: false, tried, doubt: { kind: "which-form", text: `Do you mean ${fits.map((f) => f.picks.map((p) => say(p.role)).join(" and ")).join(", or ")}?`, options: fits.map((f) => f.picks.map((p) => say(p.role)).join(" and ")), choices: fits.map((f) => f.strict) } }
}

// AceWiki through Gate2 (AceWiki unchanged, HermiT). A local client, 127.0.0.1 only.
export const aceWiki = (port) => (body) => JSON.parse(execFileSync("curl", ["-s", "--noproxy", "127.0.0.1", "-d", JSON.stringify(body), `http://127.0.0.1:${port}/gate`], { encoding: "utf8" }))

// AFTER: for every line, before anything is kept. (1) AceWiki read each picked word in the role Bigger picked.
// (2) The line does not clash with the stored facts (AceWiki's own consistency check, HermiT). On a clash Bigger finds the
// stored lines it clashes with by taking each one out in turn and checking again, then putting it back.
export function after(strict, picks, ace, stored, roles = []) {
  const r = ace({ op: "check", line: strict })
  if (r.verdict === "refused") return { ok: false, ace: r, doubt: { kind: "unknown-word", text: `I can't read "${r.doubt?.word || strict}" here. What do you mean by it?` } }
  if (r.verdict === "question") return { ok: false, ace: r, question: true }
  const drs = (r.sentences || []).map((s) => s.drs || "").join("\n"), mismatches = []
  for (const p of picks) {
    const asNoun = new RegExp(`object\\([A-Z0-9]+,${p.role.spelling.replace(/-/g, "\\-")},`).test(drs)
    const asVerb = new RegExp(`predicate\\([A-Z0-9]+,${p.role.spelling.replace(/-/g, "\\-")},`).test(drs)
    const read = asNoun ? "noun" : asVerb ? "verb" : "not found"
    if (read !== (p.role.kind === "noun" ? "noun" : "verb")) mismatches.push({ word: p.word, picked: p.role.kind, aceWikiRead: read })
  }
  if (mismatches.length) return { ok: false, ace: r, mismatches, doubt: { kind: "which-form", text: `I read "${mismatches[0].word}" as a ${mismatches[0].picked}, but the wiki read it differently. Which do you mean?` } }
  if (r.verdict === "contradiction") {
    const clashesWith = []
    for (const s of stored) {
      ace({ op: "forget", line: s })
      if (ace({ op: "check", line: strict }).verdict === "accepted") clashesWith.push(s)
      ace({ op: "tell", line: s })
    }
    return { ok: false, ace: r, clashesWith, doubt: { kind: "clash", text: clashesWith.length ? `This clashes with what I know: ${clashesWith.map((c) => `"${plain(c, roles)}"`).join(" and ")}. Which is right?` : "This clashes with what I know, but I can't find which line. Which is right?", clashesWith,
      // buttons: keep what is known, or say which known line is wrong (that line is then taken off, and the new line offered again)
      options: ["What I know is right", ...clashesWith.map((c) => `"${plain(c, roles)}" is wrong`)], new: strict } }
  }
  return { ok: true, ace: r, checkedBy: (r.sentences || []).map((s) => s.checkedBy).join("; ") }
}
// the person sees plain words: each escaped spelling back to its plain form
export const plain = (strict, roles) => { let s = strict; for (const r of roles) for (const [p, f] of Object.entries(r.forms)) if (p !== f) s = s.replace(new RegExp(`\\b${f}\\b`, "g"), p); return s }
