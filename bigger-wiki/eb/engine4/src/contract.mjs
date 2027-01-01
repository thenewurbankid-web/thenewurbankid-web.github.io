// block: Contract
// in: the screen's entry points and presses, from session.mjs
// out: CALLS, the calls a screen may make, and KINDS, the kinds of what they give back (from the visible table); the shapes
// below are what the calls give. Plain data and Effects only: the screen never writes a fact itself, it calls these and
// draws what comes back. Only the Yes (keep) keeps a line.
//
// Engine: openEngine({ fresh: true, ace: null }) (ace: an aceClient, or null) gives an Effect of
//   { W,                         the wiki: signals words, version, change, lexicon; dump(W) is its plain data (Dump)
//     teach,                     a teach-mode Session on W
//     chat() }                   a new chat-mode Session on W, given W's assignment pages in teaching order
//   openEngine({ saved }) opens the engine from a saved session (save's text): W is its wiki, teach the loaded session,
//   and the lesson queue leaves out the lines it kept; openEngine({ fresh: false }) with no saved fails with notFresh.
//   emptyWiki() is an empty wiki alone.
//   With base: true (openEngine({ base: true }), emptyWiki({ base: true })) the wiki is made on the base layer
//   (base/base-words.json, a draft): its base Words are pages that need no definition and can't be changed (baseWord), its
//   marks are grammar words a line may use with no page (a typed mark, such as the preposition "from", is read by APE
//   and said by the composer as a word of its type, with no page and no code), and it is closed: addWord fails (closedWiki), and a line, question
//   or answer using a word with no page and no mark opens a "not in wiki" doubt naming it (an answer may also use Bigger's
//   answer nouns). A line whose form defines its page's Word ("Every X is ...", "Every A thing is ...", "If X Vs ... then
//   ..." with X a variable or "something", on that Word's own page) is a definition: kept with meaning 1, 2 ... (a fact or
//   rule has meaning null); one whose words lead back to its Word opens a "circle" doubt ("doubt, truth, doubt").
//   clear(S) keeps only the base Words (taught Words, lines, world and deeds go; waiting items are dropped, open questions
//   settled). A wiki with no base has none of these gates, so old wikis and saved presses work as before.
//   The list model (a base wiki whose base has every code row LISTS names): a place's things are in its named lists (its
//   inside, top and underside, taught as kinds of list: "Every inside is a list."), and a list sense says which list a
//   preposition or a verb reaches ("If a thing is in a place then the inside of the place has the thing.", on the page
//   the teacher names; "If X contains a thing then the inside of X has the thing."). After it, "N is in M" in a lesson's
//   then-part or a fact puts N in M's list (or takes it out: "is not in"), in a test or a question it asks whether the list
//   has N, "What is in M?" gives the list, "How many Ks are in M?" counts its Ks and "Where is N?" gives every place
//   whose list has N, each with its way ("Cuppy is in Boxy and on Table."; in no list: no answer): all composed from the
//   base Words' code rows, with no place atom. The world's things (an "every" in a test, a rule of two things, "Where")
//   are the thing Word's code: the base file's one code row with no word and no jstranslator entry, which lists a Map's
//   keys ([...S.things.keys()]), never thingsAt. Such a step has atom null and base (the jstranslator entries it is made of); a sense
//   step also has sense { way, verb, list }, and a question's last step reply { says, args } (the LISTS replies row, and
//   each value's code). An action's plan says each list change as its own result ("Cuppy is in Boxy.", LISTS into and
//   outOf), and its js sets the list to its new items, so Bigger still says every step and waits for the Yes. A
//   preposition with no sense is composed as before, and a wiki with no base never has the list model.
//   Needs and how-questions (a base wiki), all taught: a need is a verb defined by the base Word has ("If X needs a thing
//   Y then X has Y.": a step with need), what a doing needs is a definition of the doing ("If X cooks a food then X needs
//   the recipe of the food.": a step with needs { verb, list, of }), a list a kind has is a line of its own ('The recipe
//   of every burger has "Grill a patty.".': a step with kindList { kind, list, item }, kept on the kind's page), and the
//   text Bigger says when a need is not met is a line on the how page (lines.how, "manner": 'If an action X needs a
//   thing Y and Bigger does not have Y then Bigger says "I don't know how to X because I don't know the Y.".': a step with
//   says { text, doing, thing }, the words the line names its nouns by). A how-question ("How does Bigger cook a
//   burger?") starts at the how page and is answered by the texts of the list the verb's need names, of its K (or a kind
//   above it), joined by spaces; with none, by the how page's text with the doing (the line's words from the verb to its
//   object) and the thing ("burger recipe", PHRASES.partOf) put in for the words that stand for them: the one rule that
//   joins a reply (LISTS.replies.howTo). Those steps have atom null; their js is what they say as base code, run as a
//   value only. A kind line whose nouns have adjectives before them ("Every dog is a domestic animal.") makes a kind of
//   each noun with its adjectives ("domestic animal", newKind), under the noun, and the if-part's kind under the other.
//   On any wiki, with or without a base, a fact that is only "a K is a K" with adjectives before a noun ("A domestic
//   animal is an animal.") is such a kind line too; an "every" line with adjectives does so on a base wiki only (on a
//   wiki with no base it stays a rule, as the step-4 replay keeps it: "Every person is a living thing.").
//   The reading loop (a base wiki): what a line ends in is read from the wiki, not picked by code. Its kind (APE's
//   reading: a question, a command, a rule or a fact) names the page it starts at (the base file's lines: "question",
//   "command", and "fact" for a fact and a rule). That page's definitions are followed, each by its leads (the Words of
//   its then-part, in the order the line says them; a definition keeps them as leads), word by word, each Word once
//   (the owner's "Every question is a thing that checks a doubt." goes question, check, confirm, find, get), down to a
//   base Word with an action (the base file: get ends in answer, set in save, do in do). answer:
//   Bigger answers it (ask); save: it waits for the Yes and is kept; do: a command, planned and done after the Yes. The
//   line that defines a Word counts as that Word's definition, so the first line of "fact" ("Every fact is a thing that
//   sets a value.") is read by its own chain. An item or a reply has ends: { action, chain } (chain: the Words on the way,
//   "fact, set"). A line whose chain reaches no action opens a "gap" doubt (token: the first Word on the way with no
//   definition, or the start page when there is none or every way ends at a base Word with no action: 'What is "fact"?
//   No line leads it to what Bigger does yet: fact.'); its answer is a line, proposed in its place (a definition for that
//   page). A line that is no command but whose chain ends in do is refused (notACommand, a "refused" doubt): Bigger
//   never does a fact or a question. So a new base wiki first needs the three pages; clear takes them out with the other taught lines. A wiki with
//   no base keeps LINE_KINDS, and its items and replies have no ends.
// Dump (dump(W), plain data, one entry per page in the order the Words came): on a wiki with no base,
//   [{ id, type, forms, aceWiki, lines: [{ id, text, kind, code, integrated }] }] (unchanged); on a wiki with a base,
//   [{ id, type, forms, aceWiki, base,                (base: true for a base Word)
//      code,                                          (a base Word's { entry, code, js, action }: its jstranslator entry, code row, JavaScript and the action a chain ends in there; null on a taught page)
//      definitions: [{ meaning, line, id }],          (the page's definitions, by their meaning marks 1, 2 ...)
//      instructions: { needs: [{ line }],             (the lines of an ability page: what a run needs)
//                      steps: [{ line }] },           (the lines of an assignment page: the steps it runs)
//      facts: [{ id, text, kind, code, integrated }] }]  (the page's other lines: facts and rules, in teaching order)
//   A meaning mark is never used twice on a page: a new definition takes one more than the page's highest mark, a
//   changed one keeps the mark of the definition it replaces.
// Session: { W, ace, self, assignments, items, doubts, replies, runs, version, change }; items, doubts, replies and runs are
//   signals of lists; each press that changes something fires each changed list once, in one batch.
// Saved (save(S), JSON text; SAVE.version): { version,
//     wiki: { words,                  the Words in the order they came, each with its article: every Statement with its
//                                     id, text, kind, code, integrated, meaning and order (and leads on a definition),
//                                     in teaching order on its page
//             next: { word, statement }, deeds, version,
//             base },                 null, or { words: [base Word ids], marks: [marks], code: [[id, { entry, code, js,
//                                     action }]] (action only on a base Word a chain ends at), lines: { kind: page },
//                                     typed: [[mark, type]] }
//     world: { things: [{ name, kinds, notKinds, properties, adjectives, actions, spaces }], kinds, rules: [{ id, neg,
//              closed }], relations, wordKinds, kindCan, made, plans, lessons: [{ id, doer, verb, gaps }], canBy },
//                                     each Map as its [key, value] pairs and each Set as its list, in the order they came
//     session: { assignments, next: { id }, items, doubts, replies, runs, version },
//     ace }                           null, or { passed: [the lines AceWiki took] }
//   Every key is in the order the session made it, so the same session always saves to the same text. load(saved, { ace,
//   self }) gives a session that goes on as the saved one: any press after a load gives what the same press gives after
//   the presses that made it. A rule's or lesson's code (when, then) is not data: load runs the kept lines' code again
//   (as a rebuild does) and takes each by its id (one no kept line makes: savedWithoutCode). A version load does not know
//   is unknownSave. Given an AceWiki client (a fresh gate), load gives it the lines AceWiki took and tells it the wiki in
//   one call, aceTellWiki(W, ace): each Word it can hold, then each kept line it took, in teaching order, one request
//   each (Gate2 has no request for many), so a load costs a request per Word and line, not a press. Nothing fires on a load.
// WaitingItem (a line waiting for the Yes):
//   { id, said, line, heard, page, onPage, definition, newWords, newForms, kind, statement, ends,  (definition: the Word id it defines, or null; ends: on a base wiki only)
//     compose: { steps: [{ part, atom, js }], js, run: { cases: [{ what, got, ok }], ok }, aceWiki: { checked, by | note }, missing },
//     plan, asks, action, replaces, status: waiting | kept | dropped, kept }  (kept: the Statement id, after the Yes; action: { doer, verb } on an action, else null)
//   replaces: for a changed line ("take out the line … and keep this one"), the kept line it takes the place of,
//   { page, line, id } (page: the Word id, id: its Statement id); else null (and null on a LearnItem and a RemoveItem). A
//   changed line takes the old line's place in teaching order: it is read and checked on the wiki without the old line,
//   and tried on the world the kept lines (and deeds) before that place make. AceWiki checks it without the old line: the
//   old line is taken out of AceWiki for the check, stays out while the change waits, and is put back on its No or when
//   the change opens a question instead. Its Yes, in one change of the wiki (CHANGES lineReplaced, with replaced: the old
//   Statement id): the old line goes out, the new one is kept in its place (its Statement has a new id and the old
//   line's order), and the world is rebuilt with the new line's code run there; a kept line that then fails opens a
//   broken Doubt. A Statement's order is its place in teaching order: its id, or the order of the line it changed.
//   plan: for an item of kind action (KINDS.action: a command Bigger does only after the Yes), its steps in the order they
//   run, [{ n, sentence, result, js, done }]: n counts from 1; sentence is the doing ("Bigger puts Cuppy in Boxy."), said
//   from the kept lesson's own line with the things filled in, through the does row of ATOMS; result is what it makes true
//   ("Cuppy is in Boxy."), each change said by its atom's ATOMS says row; never written by hand (what can't be said so is
//   a refusal, cannotSay); js is the step's code (the changes); done turns true once the step has run on the real world
//   after the Yes (a No runs nothing). Every other item has plan: []. keep(S, id) on an action is its Yes: the plan, read
//   again, must be the one Bigger said (else planChanged and nothing is done); its steps run in order on the real world,
//   each marked done, and the item's status is done. Nothing becomes a line: the steps' code is kept as the wiki's deeds
//   (W.deeds), done again whenever the world is rebuilt. asks: on an action, what Bigger says before it
//   acts (what it will do, each step in words, Yes or No?); null on every other item. drop(S, id) on an action is its No:
//   nothing runs, no question opens, and it gives the item (status dropped) with reply, what Bigger says ("Bigger will not
//   do it.", ACTION no).
// LearnItem (KINDS.learn: the new Words and forms a question or a request taught, waiting for a Yes of their own, since
//   such a line is never kept): { id, kind: learn, said, line, onPage, newWords, newForms, choices, carry, plan: [], asks,
//   status: waiting | kept | dropped, then }. asks: what Bigger will learn, Yes or No? keep(S, id) learns them (W's words
//   change, nothing else) and carries on with the line: a question (carry ask) gives its Reply or a Doubt, a request its
//   action (WaitingItem) or a Doubt; then is that one's id. Its No is the usual one ("What is wrong?").
// Doubt (a question Bigger asks): { id, kind, answers, text, status: open | settled, by, about, token, options, missing, ran: { js, value },
//   pending, onPage, line, said, carry, hint, hints }. kind is one of KINDS.doubts. hint: on a question the screen's hint
//   answered, { type, yes }; hints: the screen's hints a question carries on (both only when the screen sent hints). carry: ask when the line was asked (an answer to a
//   question about its words carries on to answer it), else null. An option is { text, take } for a word, { text, wrong } for a
//   clash. missing: for a "not composed" doubt, the parts of the line no row uses ([] for the rest). answers: an answer line ('"has" is a form of "have".') may settle it. A "no line" doubt is Bigger's own open
//   question about a Word whose page has no line: it is never filled in; a line given for it is proposed on that page.
//   A "missing form" doubt (about: a waiting line) asks for a form AceWiki needs ('What is more than one "robot"?'); the line
//   waits all the same, not checked there. Its answer ('"robots" is a form of "robot".', naming the Word by any form it
//   has) offers the line again with it. With about null, it asks a form Bigger needs before it goes on: the infinitive of a
//   verb a line uses (never composed without it), or the form a reply says a Word by (a verb's third singular).
//   A "no lesson" doubt: a request whose verb no kept lesson does ('How does Bigger drop? No lesson says it yet.').
// Reply: { id, kind: reply, said, line, heard, worded, reply, replyJs: { js, value }, compose: { steps, js }, ends }  (ends: on a base wiki only)
// Run (chat mode): { id, kind: run, said, steps: [{ page, line, js, ability, value }], made: [ids of items, doubts, replies] }
// QueueItem: { id, page, line, why } and, on a line engine4 reworded, was (the line it replaces) and approved (the owner's yes);
//   on a sense of a page, sense. lessonQueue(): the 34, then the 38, in teaching order, the opened engine's kept lines left out
// RemoveItem (KINDS.removal: a kept line to take out, waiting for the Yes like a proposed line): { id, kind: remove, said,
//   line, page, plan: [], asks, status: waiting | kept | dropped, removed }. asks: what Bigger will take out, Yes or No?
//   ("Bigger will take out the line "…". Yes or No?", CHANGE remove). Nothing changes before the Yes. keep(S, id) takes it
//   out and gives the item, kept, with removed (a Removed); its No is the usual one ("What is wrong?").
// Removed: { id, page, line, broken: [Doubt], undone: [the code of deeds that no longer run on the rebuilt world] }
//
// Calls (each press gives an Effect; a press that can't be made fails with a typed BiggerError { row, args, message } and
// changes nothing):
//   openEngine({ fresh, ace, base, saved })   Engine          emptyWiki()          a wiki          lessonQueue()   [QueueItem]
//   save(S)                      Saved (JSON text)            load(saved, { ace, self })   an Effect of a Session
//   propose(S, line, { page, replaces, newWords, yes })   WaitingItem | Doubt | Run   (replaces: { page, line }, the kept
//                                line it changes, its page by Word id or by name; a line that is not kept fails with noLine)
//                                newWords: the screen's hints, a map { word: word type } ({ dog: "noun" }, the WORD_TYPES
//                                names), sent after the owner said Yes to a whole dictionary chain; yes: that Yes (any value
//                                the screen names it by). For each new word of the line, when exactly one option of Bigger's
//                                question about it is of the hinted type (a new Word of it, or a form of a Word of it), that
//                                option is taken and Bigger does not ask: the Doubt is kept, settled, with hint: { type,
//                                yes }. A hint that fits no option or several is asked as ever. Options are matched by word
//                                type, never by their text. The hints go on with the line's questions (an answer to one
//                                carries them to the next word); a verb's other forms (its infinitive) are still asked, as
//                                a word type does not name them. The line still waits for the Yes. How far each option of a
//                                word reads the line is measured with the other hinted words known as their types, so
//                                "domestic" before the hinted noun "animal" reads as an adjective and is asked what it is,
//                                never whether it is a form of "do"; and an option that reads less far than one that reads the whole line is not
//                                offered (with no hints, nothing changes). A form AceWiki needs
//                                that Bigger asked about once (kept without it) is not asked again by a later line.
//   keep(S, id)                  WaitingItem (kept; an action: done) | on a LearnItem: Reply | WaitingItem | Doubt
//                                | on a RemoveItem: the item, kept, with removed
//   drop(S, id)                  Doubt ("What is wrong?") | on an action: the item, dropped, with reply
//   correct(S, id, line)         WaitingItem | LearnItem | Doubt | Run
//   pick(S, id, i)               WaitingItem | LearnItem | Doubt    remove(S, page, line) RemoveItem
//   ask(S, line)                 Reply | Doubt (a word it does not know: answered after the Yes on what it learns)
//   clear(S)                     the change event (cleared), on a wiki with a base
//   aceClient(ask)               an AceWiki client on any gate that answers ask(body) with a result (Gate2, or a gate in
//                                the page): give it to openEngine({ ace }) or newSession(W, { ace })
import { openEngine, emptyWiki, lessonQueue, propose, keep, drop, correct, pick, remove, ask, clear, save, load } from "./session.mjs"
import { aceClient } from "./acewiki.mjs"
import { SESSION, DOUBTS } from "./table.mjs"

// the calls a screen may make
export const CALLS = Object.freeze({ openEngine, emptyWiki, lessonQueue, propose, keep, drop, correct, pick, remove, ask, clear, save, load, aceClient })
// the kinds and states of what the calls give back
export const KINDS = Object.freeze({
  items: [SESSION.waiting, SESSION.kept, SESSION.dropped, SESSION.done],
  doubts: Object.values(DOUBTS).map((d) => d.kind),
  states: [SESSION.open, SESSION.settled],
  replies: SESSION.reply,
  runs: SESSION.run,
  action: SESSION.action,
  learn: SESSION.learn,
  removal: SESSION.removal,
})
