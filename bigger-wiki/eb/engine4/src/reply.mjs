// block: Session
// in: a wiki (its Words, for the forms of verbs), a world (the copy a question ran on) and the atom calls the question made
// out: the reply line, worded by the REPLIES row of the question's last call (the test it ends with), with that call's values
// and what it gave; { line: null } when that value is not known; or null when that atom has no row (no reply can be worded)
// No reply text is written here: the wording is the visible REPLIES and PHRASES rows, filled in with the values the code
// really gave. Things a line made with no name are worded by how they were made (MADE), and a verb by its Word's third
// singular form.
import { A } from "./atoms.mjs"
import { say } from "./errors.mjs"
import { REPLIES, PHRASES, PARTS, DRS, APE_PAGES, EVENTS } from "./table.mjs"

// a value as a reply words it: a thing made with no name by its kind (the one of its kind, or one of it), else as it is
export function phrase(S, v) {
  const made = [...S.made].find(([, name]) => name === v)
  if (made === undefined) return String(v)
  const [kind, owner] = JSON.parse(made[0])
  return say(owner === null ? PHRASES.theOne : PHRASES.someOf, { kind })
}
// the third singular forms of the verb Words whose page form is this lemma
function thirdOf(W, lemma) {
  return W.words.value.filter((w) => PARTS[DRS.predicate].types.includes(w.type) && w.forms[APE_PAGES[w.type].key] === lemma).map((w) => w.forms[0])[0]
}
// the row's line for what the call gave: known, yes, or no (with its atom's word too, when the row asks for it); else null
function wording(S, row, c) {
  if (row.known !== undefined) return [c.got].flat().filter((x) => x !== undefined).length > 0 ? row.known : null
  if (c.got === true) return row.yes
  const denied = c.got === false && row.no !== undefined && (row.noBy === undefined || A[row.noBy](S, ...c.args) === true)
  return denied ? row.no : null
}
// the reply to a question, from the calls it made on this world
export function replyOf(W, S, calls) {
  const c = calls.at(-1)
  if (REPLIES[c.atom] === undefined) return null
  const parts = wording(S, REPLIES[c.atom], c)
  if (parts === null) return { line: null }
  const args = { ...c.args.map((a) => phrase(S, a)), owns: EVENTS.calls.owns, verb: thirdOf(W, c.args[1]), value: [c.got].flat().map((v) => phrase(S, v)).join(PHRASES.and) }
  return { line: say({ says: parts }, args) }
}
