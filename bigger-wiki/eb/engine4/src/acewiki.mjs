// block: AceWiki check
// in: a wiki (its Words that AceWiki can check, and its declarations in teaching order), a line, and an AceWiki client
// out: an Effect: { checked: true, by } when AceWiki takes the line, or aceClash (the lines it clashes with, and the options:
// "What I know is right" and one per clashing line, from escape.mjs) or aceRefused; aceForget: a removed line taken back out;
// aceRestore: a line taken out for a check put back; aceTellWiki: the wiki told to AceWiki in one call (before a check, and
// when a saved session is loaded); aceCannotHold: why AceWiki can't hold a line (then it is not checked there), with the form Bigger can ask for, or null;
// aceClient(ask): a client on any gate; aceClientOn(port): a client for Gate2 on a port
// AceWiki (unchanged) is reached through engine3's Gate2 and escape.mjs (unchanged): aceWiki(port) is its client, after() its
// check. The client is told each Word with all its forms and each kept line AceWiki took, once (op word, op tell); the check
// itself changes nothing it keeps.
import { aceWiki, after } from "../../engine3/escape.mjs"
import { attempt, fail, say } from "./errors.mjs"
import { split } from "./read.mjs"
import { nameOf } from "./model.mjs"
import { ERRORS, READING, ACEWIKI, WORD_TYPES, DRS } from "./table.mjs"

// an AceWiki client on any gate that answers ask(body) with a result (Gate2 on a port, or a gate in the page): it remembers
// what it has told AceWiki and the lines AceWiki took
export function aceClient(ask) {
  return { ask, told: new Set(), passed: new Set() }
}
// an AceWiki client for the Gate2 on this port
export function aceClientOn(port) {
  return aceClient(aceWiki(port))
}
// tell AceWiki something once (a Word or a kept line), by the key it is known by
function tellOnce(ace, key, body) {
  if (!ace.told.has(key)) ace.ask(body)
  ace.told.add(key)
}
// tell AceWiki the wiki, in one call: each Word of AceWiki's own types with all its forms, then each kept declaration it
// took, in teaching order; each only once (what the client told it already is not sent again). The kept lines it told
export function aceTellWiki(W, ace) {
  for (const w of W.words.value) if (w.aceWiki && !w.forms.includes(null)) tellOnce(ace, JSON.stringify(w.forms), { op: ACEWIKI.word, type: w.type, forms: [...w.forms, ...(ACEWIKI.forms[w.type]?.after ?? [])] })
  const kept = W.words.value.flatMap((w) => w.article.statements).filter((s) => s.kind === ACEWIKI.keeps && ace.passed.has(s.text)).sort((a, b) => a.order - b.order).map((s) => s.text)
  for (const s of kept) tellOnce(ace, s, { op: ACEWIKI.tell, line: s })
  return kept
}
// check a line with AceWiki, after telling it the wiki (aceTellWiki)
export function aceCheck(W, line, ace) {
  return attempt(() => {
    const kept = aceTellWiki(W, ace)
    const r = after(line, [], ace.ask, kept)
    if (r.ok) {
      ace.passed.add(line)
      return { checked: true, by: r.checkedBy }
    }
    if (r.doubt?.kind === ACEWIKI.clash) fail(ERRORS.aceClash, { list: r.doubt.clashesWith.join(READING.listJoiner), clashesWith: r.doubt.clashesWith, options: r.doubt.options })
    fail(ERRORS.aceRefused, { list: r.doubt.text })
  })
}
// take a removed line back out of AceWiki (op forget, the way AceWiki's own editor deletes a sentence), if it was told it
export function aceForget(ace, line) {
  if (ace.told.has(line)) ace.ask({ op: ACEWIKI.forget, line })
  ace.told.delete(line)
}
// put a line AceWiki took back in (op tell), after it was taken out for a check that did not keep its change
export function aceRestore(ace, line) {
  if (ace.passed.has(line)) tellOnce(ace, line, { op: ACEWIKI.tell, line })
}
// every part name in a DRS, at any depth
function partsIn(term) {
  if (Array.isArray(term)) return term.flatMap(partsIn)
  return term?.f === undefined ? [] : [term.f, ...partsIn(term.args)]
}
// why AceWiki can't hold a line on this page (it is then not checked there), or null when it can: { note, missing }. The
// page's type is Bigger-only, the DRS has a part AceWiki has not (ACEWIKI.holdsNo.parts), the line has a word that points
// back for AceWiki ("the"), or it uses a Word of a Bigger-only type; else a Word the line uses has a form not taught yet, and missing names that Word, the form's place and
// the spelling it is named by (Bigger can ask for that form; missing is null for the other reasons)
export function aceCannotHold(W, line, drs, page) {
  const H = ACEWIKI.holdsNo, type = W.words.value.find((w) => w.id === page).type
  if (!WORD_TYPES[type].aceWiki) return { note: say(H.page, { type }), missing: null }
  const parts = new Set(partsIn(drs)), part = Object.keys(H.parts).find((k) => parts.has(DRS[k]))
  if (part !== undefined) return { note: say(H.part, { part: H.parts[part] }), missing: null }
  const back = split(line).find((t) => H.back.words.includes(t.toLocaleLowerCase(READING.locale)))
  if (back !== undefined) return { note: say(H.back, { word: back }), missing: null }
  const used = split(line).map((t) => W.words.value.find((w) => w.id === W.lexicon.value.get(t)?.word)).filter((w) => w !== undefined)
  const other = used.find((w) => !w.aceWiki), partly = used.find((w) => w.forms.includes(null))
  if (other !== undefined) return { note: say(H.word, { word: nameOf(other) }), missing: null }
  if (partly === undefined) return null
  const missing = { word: partly.id, type: partly.type, place: partly.forms.indexOf(null), token: nameOf(partly) }
  return { note: say(H.forms, { word: missing.token }), missing }
}
