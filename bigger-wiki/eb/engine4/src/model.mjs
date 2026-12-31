// block: Wiki store
// in: an id, a type and forms for a Word; an id, text, kind and code for a Statement
// out: Word, Article, Statement and Step shapes
// The data model, in AceWiki's own shape: a Word has an Article, and an Article is a list of Statements. Each Statement keeps
// the code its line was composed into: steps (one per sentence part: the part, its atom, its js) and the whole js.
// A Word's type (table WORD_TYPES) says what page it is; Bigger-only types are marked aceWiki: false.
// Two places are kept free and empty, not built yet: a Step's sentence (for an action, a plan of steps whose sentences are
// read off their code) and an Article's jobs (for a plan or to-do block: a goal, branches opened by unknown words, item states).
import { WORD_TYPES, STATEMENT_KINDS, ERRORS } from "./table.mjs"
import { fail } from "./errors.mjs"

// a Word: its id (the page name), its type, its forms in the type's order, whether AceWiki can check it, and its Article
export function word({ id, type, forms }) {
  const t = WORD_TYPES[type]
  if (t === undefined) fail(ERRORS.unknownType, { type })
  if (forms.length !== t.forms.length) fail(ERRORS.wrongForms, { type, want: t.forms.length, got: forms.length })
  return { id, type, forms: [...forms], aceWiki: t.aceWiki, article: { statements: [], jobs: [] } }
}
// a Statement: its id, its text, its kind (a declaration, a question or a comment), its code, and whether it is in the world yet
export function statement({ id, text, kind, code }) {
  if (STATEMENT_KINDS[kind] === undefined) fail(ERRORS.unknownStatementKind, { kind })
  return { id, text, kind, code: { steps: [...code.steps], js: code.js }, integrated: false }
}
// a Step of a Statement's code: the sentence part it comes from, the atom it calls, its js; its sentence is kept free
export function step({ part, atom, js }) {
  return { part, atom, js, sentence: null }
}
