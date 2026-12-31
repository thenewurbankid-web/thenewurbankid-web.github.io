// block: Contract
// in: the screen's entry points and presses, from session.mjs
// out: CALLS, the calls a screen may make, and KINDS, the kinds of what they give back (from the visible table); the shapes
// below are what the calls give. Plain data and Effects only: the screen never writes a fact itself, it calls these and
// draws what comes back. Only the Yes (keep) keeps a line.
//
// Engine: openEngine({ fresh: true, ace: null }) (ace: an aceClient, or null) gives an Effect of
//   { W,                         the wiki: signals words, version, change, lexicon; dump(W) is its plain data
//     teach,                     a teach-mode Session on W
//     chat() }                   a new chat-mode Session on W, given W's assignment pages in teaching order
//   openEngine({ fresh: false }) fails with notFresh (nothing is saved between runs). emptyWiki() is an empty wiki alone.
// Session: { W, ace, self, assignments, items, doubts, replies, runs, version, change }; items, doubts, replies and runs are
//   signals of lists; each press that changes something fires each changed list once, in one batch.
// WaitingItem (a line waiting for the Yes):
//   { id, said, line, heard, page, onPage, newWords, newForms, kind, statement,
//     compose: { steps: [{ part, atom, js }], js, run: { cases: [{ what, got, ok }], ok }, aceWiki: { checked, by | note }, missing },
//     plan, status: waiting | kept | dropped, kept }  (kept: the Statement id, after the Yes)
// Doubt (a question Bigger asks): { id, kind, answers, text, status: open | settled, by, about, token, options, missing, ran: { js, value },
//   pending, onPage, line, said }. kind is one of KINDS.doubts. An option is { text, take } for a word, { text, wrong } for a
//   clash. missing: for a "not composed" doubt, the parts of the line no row uses ([] for the rest). answers: an answer line ('"has" is a form of "have".') may settle it. A "no line" doubt is Bigger's own open
//   question about a Word whose page has no line: it is never filled in; a line given for it is proposed on that page.
//   A "missing form" doubt (about: a waiting line) asks for a form AceWiki needs ('What is more than one "robot"?'); the line
//   waits all the same, not checked there. Its answer ('"robots" is a form of "robot".') offers the line again with it.
// Reply: { id, kind: reply, said, line, heard, worded, reply, replyJs: { js, value }, compose: { steps, js } }
// Run (chat mode): { id, kind: run, said, steps: [{ page, line, js, ability, value }], made: [ids of items, doubts, replies] }
// QueueItem: { id, page, line, why } and, on a line engine4 reworded, reworded and was (the line it replaces, not yet approved);
//   on a sense of a page, sense. lessonQueue(): the 34, then the 38, in teaching order, the opened engine's kept lines left out
// Removed: { id, page, line, broken: [Doubt] }
//
// Calls (each press gives an Effect; a press that can't be made fails with a typed BiggerError { row, args, message } and
// changes nothing):
//   openEngine({ fresh, ace })   Engine                       emptyWiki()          a wiki          lessonQueue()   [QueueItem]
//   propose(S, line, { page })   WaitingItem | Doubt | Run    keep(S, id)          WaitingItem (kept)
//   drop(S, id)                  Doubt ("What is wrong?")     correct(S, id, line) WaitingItem | Doubt | Run
//   pick(S, id, i)               WaitingItem | Doubt          remove(S, page, line) Removed
//   ask(S, line)                 Reply | Doubt
//   aceClient(ask)               an AceWiki client on any gate that answers ask(body) with a result (Gate2, or a gate in
//                                the page): give it to openEngine({ ace }) or newSession(W, { ace })
import { openEngine, emptyWiki, lessonQueue, propose, keep, drop, correct, pick, remove, ask } from "./session.mjs"
import { aceClient } from "./acewiki.mjs"
import { SESSION, DOUBTS } from "./table.mjs"

// the calls a screen may make
export const CALLS = Object.freeze({ openEngine, emptyWiki, lessonQueue, propose, keep, drop, correct, pick, remove, ask, aceClient })
// the kinds and states of what the calls give back
export const KINDS = Object.freeze({
  items: [SESSION.waiting, SESSION.kept, SESSION.dropped],
  doubts: Object.values(DOUBTS).map((d) => d.kind),
  states: [SESSION.open, SESSION.settled],
  replies: SESSION.reply,
  runs: SESSION.run,
})
