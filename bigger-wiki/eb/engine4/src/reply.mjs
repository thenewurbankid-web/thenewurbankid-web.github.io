// block: Session
// in: a wiki (its Words, for the forms of verbs), a world (the copy a question ran on) and the atom calls the question made
// out: the reply line (for a question answered by base code, by the LISTS replies row its last step names, or no line when
// that row has none for its value), worded by the REPLIES row of the question's last call (the test it ends with), with that call's values
// (or, for a row with from, the values of the last call of that atom: "How many cups are in Boxy?" says thingsAt's) and what it gave, as { line, missing: null }; { line: null, missing: null } when that value is not known; { line: null, missing } when its line needs a form a Word lacks (the Word, its type, the form's place and the spelling it is named by); or null when that atom has no row (no reply can be worded)
// No reply text is written here: the wording is the visible REPLIES and PHRASES rows, filled in with the values the code
// really gave. Things a line made with no name are worded by how they were made (MADE), and a verb by its Word's third
// singular form, and the kind of many things by its plural; a Word that lacks that form is not said: the reply says which
// form is missing, so Bigger asks for it.
import { A } from "./atoms.mjs"
import { say } from "./errors.mjs"
import { REPLIES, PHRASES, PARTS, DRS, APE_PAGES, EVENTS, LISTS } from "./table.mjs"
import { nameOf } from "./model.mjs"

// a value as a reply words it: a thing made with no name by its kind (the one of its kind, or one of it), else as it is
export function phrase(S, v) {
  const made = [...S.made].find(([, name]) => name === v)
  if (made === undefined) return String(v)
  const [kind, owner] = JSON.parse(made[0])
  return say(owner === null ? PHRASES.theOne : PHRASES.someOf, { kind })
}
// the form a reply says a Word by (PHRASES.places: a verb by its third singular, a noun's many by its plural), for the Word
// of this part whose page form is this lemma: its spelling, and, when that Word lacks the form, what is missing (Bigger
// asks for it, never saying a form it was not taught); no spelling when no Word has this lemma
function formOf(W, part, lemma, place) {
  const w = W.words.value.find((x) => PARTS[part].types.includes(x.type) && x.forms[APE_PAGES[x.type].key] === lemma)
  if (w === undefined) return { spelling: undefined, missing: null }
  return { spelling: w.forms[place], missing: w.forms[place] === null ? { word: w.id, type: w.type, place, token: nameOf(w) } : null }
}
// the row's line for what the call gave: one (a count of 1, when the row has it), known, yes, or no (with its atom's word
// too, when the row asks for it); else null
function wording(S, row, c) {
  if (row.one !== undefined && c.got === 1) return row.one
  if (row.known !== undefined) return [c.got].flat().filter((x) => x !== undefined).length > 0 ? row.known : null
  if (c.got === true) return row.yes
  const denied = c.got === false && row.no !== undefined && (row.noBy === undefined || A[row.noBy](S, ...c.args) === true)
  return denied ? row.no : null
}
// the reply to a question, from the calls it made on this world: its line (null when the value is not known), and missing:
// the form of a Word its line needs and the Word lacks (then no line: Bigger asks for the form), else null
export function replyOf(W, S, calls, said = null) {
  if (said !== null) return listReply(W, S, said)
  const c = calls.at(-1)
  if (REPLIES[c.atom] === undefined) return null
  const parts = wording(S, REPLIES[c.atom], c)
  if (parts === null) return { line: null, missing: null }
  const from = REPLIES[c.atom].from === undefined ? c : calls.findLast((x) => x.atom === REPLIES[c.atom].from)
  const forms = { verb: formOf(W, DRS.predicate, from.args[1], PHRASES.places.verb), kinds: formOf(W, DRS.object, from.args[REPLIES[c.atom].kinds], PHRASES.places.kinds) }
  const missing = parts.filter((p) => Object.hasOwn(forms, p.arg)).map((p) => forms[p.arg].missing).find((m) => m !== null)
  if (missing !== undefined) return { line: null, missing }
  const args = { ...from.args.map((a) => phrase(S, a)), owns: EVENTS.calls.owns, verb: forms.verb.spelling, kinds: forms.kinds.spelling, value: [c.got].flat().map((v) => phrase(S, v)).join(PHRASES.and) }
  return { line: say({ says: parts }, args), missing: null }
}
// the row's line for a value of base code: a list by how many it holds (none, one, or known), a count (one, or known), else
// yes or no; undefined when the row has no line for it (a thing in no list, for whereIs)
function listWording(row, v) {
  if (Array.isArray(v)) return v.length === 0 ? row.none : v.length === 1 ? row.one : row.known
  if (Number.isInteger(v)) return v === 1 ? row.one : row.known
  return v ? row.yes : row.no
}
// the reply to a question answered by base code (the list model), from what its last step said (said: its row, its value,
// and its values by name): the row's line with them, the verb said by its third singular and the kind of many things by its
// plural. Each Word has the form: the sense line says its verb by the third singular, and a question says many things by
// their plural
function listReply(W, S, { says, value, args }) {
  const forms = { verb: formOf(W, DRS.predicate, args.way, PHRASES.places.verb), kinds: formOf(W, DRS.object, args.kind, PHRASES.places.kinds) }
  const parts = listWording(says, value)
  if (parts === undefined) return { line: null, missing: null }
  const named = { ...Object.fromEntries(Object.entries(args).map(([k, v]) => [k, phrase(S, v)])), verb: forms.verb.spelling, kinds: forms.kinds.spelling }
  return { line: say({ says: parts }, { ...named, value: [value].flat().map((v) => listed(S, v)).join(PHRASES.and) }), missing: null }
}
// one value of base code as a reply says it: a way and a place ("Where is N?") by LISTS.at, else the value itself
function listed(S, v) {
  return Array.isArray(v) ? say(LISTS.at, { way: v[0], place: phrase(S, v[1]) }) : phrase(S, v)
}
