// block: Composer
// in: nothing
// out: the one visible table: word types, statement kinds, the atom rows (each atom's ACE pattern), error texts, reading settings
// Everything engine4 knows about English that is not a wiki line is a row in this file, and Docs shows every row in full.
// No other engine4 file may hold a word or a text (the build fails if one does).

// Word types. The first five are AceWiki's own; the rest are Bigger-only, which AceWiki can't check (aceWiki: false).
// forms: the forms a Word of the type has, in AceWiki's order. A page's type is this field, never its name.
export const WORD_TYPES = Object.freeze({
  noun: { aceWiki: true, forms: ["singular", "plural"] },
  propername: { aceWiki: true, forms: ["name"] },
  trverb: { aceWiki: true, forms: ["third singular", "infinitive", "past participle"] },
  nounof: { aceWiki: true, forms: ["singular with of", "plural with of"] },
  tradj: { aceWiki: true, forms: ["adjective with preposition"] },
  adjective: { aceWiki: false, forms: ["adjective"] },
  dvverb: { aceWiki: false, forms: ["third singular", "infinitive"] },
  ivverb: { aceWiki: false, forms: ["third singular", "infinitive"] },
  preposition: { aceWiki: false, forms: ["preposition"] },
  quoted: { aceWiki: false, forms: ["quoted word"] },
  ability: { aceWiki: false, forms: ["third singular", "infinitive"] },
  assignment: { aceWiki: false, forms: ["third singular", "infinitive"] },
})

// Statement kinds: AceWiki's three.
export const STATEMENT_KINDS = Object.freeze({
  declaration: { aceWiki: true },
  question: { aceWiki: true },
  comment: { aceWiki: true },
})

// The atoms, each against the ACE sentence pattern it matches (whole) or the part of one it matches (part).
// N, M: names. K, X, Y: nouns (kinds). ADJ: an adjective. V: a verb. P: a property noun. "w": a quoted word.
// says (an atom that can be part of an action's plan): what it does said in words, from its values by place; does says a
// step's doing (ACTION part: each preposition and its place).
export const ATOMS = Object.freeze({
  newKind: { covers: "part", pattern: "a K (a noun: its page makes it a kind)", example: "Every person is a living thing." },
  kindOf: { covers: "part", pattern: "Every X is a Y. (X becomes a kind of Y)", example: "Every name is a noun." },
  create: { covers: "whole", pattern: "N is a K.", example: "Bigger is a thing." },
  known: { covers: "part", pattern: "N (a name that names a thing)", example: "Is Mira physical?" },
  isKind: { covers: "whole", pattern: "Is N a K? / N is a K (in an if-part)", example: "Is Mira a person?" },
  notA: { covers: "part", pattern: "No X is a Y. (then-part, for each X)", example: "No man is a dog." },
  notKind: { covers: "part", pattern: "No X is a Y. (asked of one thing)", example: "Is Rex a man?" },
  theOne: { covers: "part", pattern: "the K (the one thing of that kind)", example: "The world is a thing." },
  wordIs: { covers: "whole", pattern: "\"w\" is a K.", example: "\"read\" is a verb." },
  wordIsA: { covers: "whole", pattern: "Is \"w\" a K?", example: "Is \"read\" a verb?" },
  set: { covers: "whole", pattern: "N's P is M.", example: "Bigger's name is Bigger." },
  get: { covers: "whole", pattern: "What is N's P?", example: "What is Bigger's name?" },
  have: { covers: "whole", pattern: "Does N have a P?", example: "Does Bigger have a name?" },
  setIs: { covers: "whole", pattern: "N is ADJ. / Every X is ADJ. (then-part)", example: "Every living thing is physical." },
  is: { covers: "whole", pattern: "Is N ADJ?", example: "Is Mira physical?" },
  relate: { covers: "whole", pattern: "N Vs M. / N is a P of M.", example: "Mary likes John." },
  related: { covers: "whole", pattern: "Does N V M?", example: "Does Mary like John?" },
  relatedTo: { covers: "whole", pattern: "What does N V?", example: "What does Mary like?" },
  someOf: { covers: "part", pattern: "a K (an object with no name)", example: "Every property has a value." },
  some: { covers: "part", pattern: "a K ... (in an if-part: there is one)", example: "If a person tells Bigger a fact then \"your\" calls Bigger." },
  able: { covers: "whole", pattern: "N can V a K.", example: "Bigger can read a sentence." },
  can: { covers: "whole", pattern: "Can N V?", example: "Can Bigger read?" },
  do: { covers: "part", pattern: "N should V X. (the doing)", example: "Bigger should read the input of the user." },
  step: { covers: "whole", pattern: "N should V X.", example: "Bigger should read the input of the user." },
  canKind: { covers: "whole", pattern: "Every X can V a Y.", example: "Every person can create a thing." },
  kindCan: { covers: "whole", pattern: "Can N V? (through its kind)", example: "Can Mira create a thing?" },
  beAt: { covers: "whole", pattern: "N takes a space in M. (N is somewhere in M; a thing with no place yet is put there)", example: "Bigger takes a space in the world." },
  putAt: { covers: "whole", pattern: "N is in|on|under M. (and what a put or add lesson ends in)", example: "The ball is on the shelf.", says: [{ arg: 0 }, " is ", { arg: 1 }, " ", { arg: 2 }, "."] },
  unAt: { covers: "part", pattern: "what a remove or take ... from M lesson ends in", example: "Bigger should remove the ball from the box.", says: [{ arg: 0 }, " is not at ", { arg: 1 }, "."] },
  isAt: { covers: "whole", pattern: "Is N in|on|under M? / N takes a space in M (in an if-part)", example: "Is Bigger in the world?" },
  whereIs: { covers: "whole", pattern: "Where is N?", example: "Where is the ball?" },
  thingsAt: { covers: "part", pattern: "every K that is in|on|under M / What is on M?", example: "What is in the box?" },
  howMany: { covers: "whole", pattern: "How many Ks are in|on|under M?", example: "How many balls are in the box?" },
  compare: { covers: "part", pattern: "more than / less than / at least / at most / exactly n Ks", example: "Does the box contain more than 3 balls?" },
  each: { covers: "part", pattern: "N should V every K that ... . (the doing, for each)", example: "Bigger should take every ball that is in the box." },
  all: { covers: "whole", pattern: "Is every K in|on|under M?", example: "Is every ball in the box?" },
  either: { covers: "part", pattern: "... or ... .", example: "The ball is in the box or the cup is on the shelf." },
  notAt: { covers: "whole", pattern: "N is not in|on|under M. (and what a remove lesson ends in)", example: "If Bigger removes a thing from a place then the thing is not in the place.", says: [{ arg: 0 }, " is not ", { arg: 1 }, " ", { arg: 2 }, "."] },
  canBy: { covers: "whole", pattern: "N can V a K (in a K ...). (a verb with no atom: its lessons say how)", example: "Bigger can put a thing in a place." },
  lesson: { covers: "whole", pattern: "If N Vs a K (in a K ...) then ... . (a lesson of the verb)", example: "If Bigger puts a thing in a place then the thing is in the place." },
  hasLesson: { covers: "part", pattern: "a lesson of V (asked of N)", example: "If Bigger puts a thing on a place then the thing is on the place." },
  does: { covers: "whole", pattern: "N Vs X (in M ...). (the doing, by the lessons of V)", example: "Bigger puts the cup in the box.", says: [{ arg: "doer" }, " ", { arg: "verb" }, " ", { arg: "object" }, { arg: "parts" }, "."] },
  mustBe: { covers: "part", pattern: "a K (the kind of a gap in a lesson: a thing, a place)", example: "Bigger should put the ball in the cup." },
  not: { covers: "part", pattern: "not / does not / No", example: "Every thing that does not take a space in the world is non-physical." },
  rule: { covers: "whole", pattern: "Every X ... . / If ... then ... .", example: "Every person is a living thing." },
  settle: { covers: "part", pattern: "every (each kept rule, for every thing, until nothing changes)", example: "Is Mira physical?" },
  read: { covers: "whole", pattern: "N reads a sentence. (the action: its words, in order)", example: "Bigger can read a sentence." },
  separate: { covers: "whole", pattern: "N separates a mark from its word. (the action)", example: "Bigger can separate a mark." },
  remember: { covers: "whole", pattern: "N remembers a fact. (the action: hands the words to the wiki side)", example: "Bigger can remember a fact." },
  answer: { covers: "whole", pattern: "N answers a question. (the action: hands the words to the wiki side)", example: "Bigger can answer a question." },
  take: { covers: "whole", pattern: "N takes a word. (the action: the word, as it is)", example: "Bigger can take a word." },
  isFact: { covers: "part", pattern: "a fact (a read line that is a fact or a rule)", example: "Bigger should remember every fact." },
  isQuestion: { covers: "part", pattern: "a question (a read line that is a question)", example: "Bigger should answer every question that is about Bigger." },
  isAbout: { covers: "part", pattern: "... that is about N (the line names N)", example: "Bigger should remember every fact that is about Bigger." },
  plan: { covers: "whole", pattern: "N should V X. (kept as a step of N's plan; a run does it)", example: "Bigger should read the input of the user." },
  hasPlan: { covers: "whole", pattern: "Should N V X? (a step of N's plan)", example: "Should Bigger read the input of the user?" },
  heard: { covers: "whole", pattern: "A person tells N a fact. (what Bigger hears)", example: "If a person tells Bigger a fact then \"your\" calls Bigger." },
})

// The texts of errors. A text is a list of parts: plain text, or { arg } for a value the error carries.
export const ERRORS = Object.freeze({
  notAKind: { says: ["\"", { arg: "kind" }, "\" is not a kind yet."] },
  notAThing: { says: ["\"", { arg: "name" }, "\" is not a thing yet."] },
  kindLoop: { says: ["\"", { arg: "kind" }, "\" can't be a kind of \"", { arg: "parent" }, "\": \"", { arg: "parent" }, "\" is already a kind of it."] },
  noOne: { says: ["There is no ", { arg: "kind" }, " yet."] },
  manyOnes: { says: ["There is more than one ", { arg: "kind" }, "."], asks: true },
  bothKindAndNot: { says: ["\"", { arg: "name" }, "\" would be a \"", { arg: "kind" }, "\" and not a \"", { arg: "kind" }, "\"."], clash: true },
  bothAndNot: { says: [{ arg: "name" }, " would be both ", { arg: "adjective" }, " and not ", { arg: "adjective" }, "."], clash: true },
  cannot: { says: [{ arg: "name" }, " cannot ", { arg: "action" }, "."] },
  unknownType: { says: ["\"", { arg: "type" }, "\" is not a word type."] },
  wrongForms: { says: ["A ", { arg: "type" }, " word has ", { arg: "want" }, " forms, not ", { arg: "got" }, "."] },
  unknownStatementKind: { says: ["\"", { arg: "kind" }, "\" is not a kind of statement."] },
  duplicateWord: { says: ["\"", { arg: "form" }, "\" is already a form of a word."] },
  noSuchWord: { says: ["There is no word ", { arg: "id" }, "."] },
  unknownStatement: { says: ["There is no statement ", { arg: "id" }, "."] },
  refused: { says: ["APE can't read this line: it stopped at \"", { arg: "word" }, "\"."] },
  unknownWord: { says: ["There is no word page for ", { arg: "list" }, " yet."] },
  notComposed: { says: ["No row of the composer table uses: ", { arg: "list" }, "."] },
  clash: { says: ["This clashes with what Bigger knows: ", { arg: "list" }], clash: true },
  aceClash: { says: ["AceWiki says this clashes with: ", { arg: "list" }], clash: true },
  aceRefused: { says: ["AceWiki could not read this line: ", { arg: "list" }] },
  notJavaScript: { says: ["The code composed for this line is not JavaScript: ", { arg: "list" }] },
  notAStatement: { says: ["This line is not a statement for the wiki: it is a ", { arg: "kind" }, "."] },
  manyCalls: { says: ["\"", { arg: "word" }, "\" could mean more than one thing: ", { arg: "list" }, "."] },
  noItem: { says: ["There is no waiting line ", { arg: "id" }, "."] },
  noDoubt: { says: ["There is no open question ", { arg: "id" }, "."] },
  noOption: { says: ["Question ", { arg: "id" }, " has no option ", { arg: "option" }, "."] },
  noLine: { says: ["The page ", { arg: "page" }, " has no line \"", { arg: "line" }, "\"."] },
  formTaken: { says: ["Word ", { arg: "word" }, " already has its ", { arg: "form" }, "."] },
  broken: { says: ["This kept line does not hold any more: ", { arg: "list" }] },
  noPage: { says: ["No word of this line has a page it can go on: ", { arg: "line" }] },
  notAQuestion: { says: ["This line is not a question: ", { arg: "line" }] },
  unknownPage: { says: ["There is no page \"", { arg: "page" }, "\" yet."] },
  notFresh: { says: ["An engine that is not fresh opens only from a saved session: give openEngine the saved text (saved)."] },
  unknownSave: { says: ["This saved session has version ", { arg: "version" }, ", and Bigger opens only version ", { arg: "known" }, "."] },
  savedWithoutCode: { says: ["The saved world holds \"", { arg: "line" }, "\", and no kept line's code makes it, so the saved session can't be opened."] },
  notThere: { says: ["\"", { arg: "thing" }, "\" is not at \"", { arg: "place" }, "\"."] },
  placeLoop: { says: ["\"", { arg: "thing" }, "\" can't be put at \"", { arg: "place" }, "\": \"", { arg: "place" }, "\" is already at it."] },
  elsewhere: { says: ["\"", { arg: "thing" }, "\" is at \"", { arg: "at" }, "\", which is not at \"", { arg: "place" }, "\"."], clash: true },
  wrongKind: { says: ["Is ", { arg: "name" }, " a ", { arg: "kind" }, "?"], asks: true },
  whichWay: { says: ["No lesson says how ", { arg: "doer" }, " does \"", { arg: "verb" }, "\" with \"", { arg: "way" }, "\"; its lessons take ", { arg: "list" }, "."], asks: true },
  noLesson: { says: ["No lesson says what ", { arg: "doer" }, " does to \"", { arg: "verb" }, "\" with these parts."] },
  whereTo: { says: ["Where should ", { arg: "doer" }, " ", { arg: "verb" }, " it? Its lessons take ", { arg: "list" }, " a place: say it again with one."], asks: true },
  whichThings: { says: [{ arg: "doer" }, " needs ", { arg: "count" }, " of the kind ", { arg: "kind" }, " to ", { arg: "verb" }, ", and has ", { arg: "have" }, " so far."], asks: true },
  cannotSay: { says: ["A step of this action calls ", { arg: "atom" }, ", and no row says that step in words, so Bigger will not do it."] },
  planChanged: { says: ["The world changed since Bigger said how it would act, so Bigger did nothing: say it again to hear the new steps."] },
  cannotSayDoing: { says: ["Bigger can't say what it does by the lesson \"", { arg: "line" }, "\" from that line, so Bigger will not do it."] },
  noPageForm: { says: ["\"", { arg: "token" }, "\" has no ", { arg: "form" }, " yet, so Bigger can't use it in a line."] },
  noDoing: { says: ["How does ", { arg: "doer" }, " ", { arg: "verb" }, "? No lesson says it yet."] },
  closedWiki: { says: ["This wiki is closed: a new word gets in only when Bigger asks about it and learns it."] },
  noBaseCode: { says: ["The base word \"", { arg: "word" }, "\" does not say its code: each base row needs its jstranslator entry and its code row (or null for both)."] },
  noBase: { says: ["This wiki has no base layer, so there is nothing it keeps when it is cleared."] },
  baseWord: { says: ["\"", { arg: "word" }, "\" is a base word: its meaning is its code, so no line or form can change it."] },
  notInWiki: { says: ["\"", { arg: "word" }, "\" has no page in the wiki and is not a base word, so Bigger can't use it yet. What is \"", { arg: "word" }, "\"?"] },
  circle: { says: ["This definition goes round in a circle: ", { arg: "list" }, "."] },
  notACommand: { says: ["This line is a ", { arg: "kind" }, ", not a command, but what it leads to is a doing: ", { arg: "list" }, "."] },
  noEnd: { says: ["What is \"", { arg: "word" }, "\"? No line leads it to what Bigger does yet: ", { arg: "list" }, "."] },
  noQuantifier: { says: ["\"", { arg: "quantifier" }, "\" is not a way to compare numbers."] },
})

// How compare reads APE's quantifier names: which way the first number must be from the second (Math.sign of a - b), and
// whether the same number counts too. In ACE "3 balls" (eq) means at least 3.
export const COMPARE = Object.freeze({
  greater: { sign: 1, same: false },
  less: { sign: -1, same: false },
  geq: { sign: 1, same: true },
  leq: { sign: -1, same: true },
  exactly: { sign: 0, same: true },
  eq: { sign: 1, same: true },
})

// Reading text: the language Intl.Segmenter splits words and marks by, and the mark a quoted word stands between.
// firstLetter: how the first letter of a line Bigger says is written (the name of a String method: a sentence starts with a
// capital letter).
export const READING = Object.freeze({ locale: "en", granularity: "word", listJoiner: ", ", wordJoiner: " ", quote: "\"", firstLetter: "toLocaleUpperCase" })

// Things a line speaks of with no name ("has a value") get the kind, this joiner, and a number. Rules run at most this many rounds.
export const MADE = Object.freeze({ joiner: "#", rounds: 40 })

// The changes the wiki tells its listeners about (the change signal). Each event carries its row as its type.
export const CHANGES = Object.freeze({
  wordAdded: { says: "word-added" },
  statementAdded: { says: "statement-added" },
  statementRemoved: { says: "statement-removed" },
  lineKept: { says: "line-kept" },
  lineRemoved: { says: "line-removed" },
  lineReplaced: { says: "line-replaced" },
  acted: { says: "acted" },
  wordsLearned: { says: "words-learned" },
  cleared: { says: "cleared" },
})

// Reading with APE (engine2's gate.mjs, unchanged). For each Word type: the page kind gate.mjs knows (null: APE can't read
// that type yet), the form that names the page (key), and the other forms it takes, by their place in the type's forms.
export const APE_PAGES = Object.freeze({
  noun: { gate: "noun", key: 0, forms: [1] },
  propername: { gate: "name", key: 0, forms: [] },
  trverb: { gate: "verb", key: 1, forms: [0] },
  nounof: { gate: null, key: 0, forms: [] },
  tradj: { gate: null, key: 0, forms: [] },
  adjective: { gate: "adjective", key: 0, forms: [] },
  dvverb: { gate: "verb with two objects", key: 1, forms: [0] },
  ivverb: { gate: "verb without object", key: 1, forms: [0] },
  preposition: { gate: "preposition", key: 0, forms: [] },
  quoted: { gate: null, key: 0, forms: [] },
  ability: { gate: null, key: 0, forms: [] },
  assignment: { gate: null, key: 0, forms: [] },
})

// APE's own signs: where it stopped (in its message), and the mark a form not known yet is spelled with, so no line can hold it.
export const APE = Object.freeze({ stop: "<>", unseen: "#" })

// A token with no Word (one APE named as undefined, else the word it stopped at, if no Word has it): Bigger asks about the first
// one only, and reads the line again after the answer. It is tried as each form of each Word type here, in this order, and kept
// as a proposal when APE then reads past it; at most this many new Words (most). Before these, each Word with a form not known
// yet is tried with the token as that form (a question for the person); at most this many of those (forms).
export const PROPOSE = Object.freeze({ kinds: ["noun", "adjective", "trverb", "ivverb", "dvverb", "preposition", "propername"], most: 12, forms: 6 })

// What a read line is, by the DRS APE gives: the first row whose condition stands at the top of the DRS (null: any other line),
// and, on a wiki with no base, the kind of AceWiki statement it is (null: not a statement for the wiki). On a base wiki the
// kind only names the page the reading loop starts at (the base file's lines), and ENDS says the statement.
export const LINE_KINDS = Object.freeze({
  question: { drs: "question", statement: "question" },
  command: { drs: "command", statement: null },
  rule: { drs: "=>", statement: "declaration" },
  fact: { drs: null, statement: "declaration" },
})

// What a line on a base wiki ends in (the reading loop, lineEnd in src/wiki.mjs): the action of the base Word its chain of
// definitions reaches (the base file's action), and the kind of AceWiki statement a line with that action is (null: not a
// statement for the wiki). answer: Bigger answers it (a question); save: it is kept after the Yes (a fact or a rule); do:
// Bigger does it after the Yes (a command). On a wiki with no base, LINE_KINDS says it instead.
export const ENDS = Object.freeze({
  answer: { statement: "question" },
  save: { statement: "declaration" },
  do: { statement: null },
})

// Questions Bigger asks the person while reading.
export const QUESTIONS = Object.freeze({
  form: { says: ["Is \"", { arg: "token" }, "\" a form of \"", { arg: "word" }, "\"?"] },
})

// ---- The composer's table: how the parts of a DRS become atom calls (block Composer, src/compose.mjs) ----

// The names APE gives the parts of a DRS (its conditions and terms).
export const DRS = Object.freeze({
  drs: "drs", object: "object", property: "property", predicate: "predicate", relation: "relation", modifier: "modifier_pp",
  query: "query", named: "named", string: "string", rule: "=>", not: "-", can: "can", should: "should", question: "question",
  command: "command", be: "be", exactly: "eq", howMany: "howm", what: "what", where: "where", how: "how", something: "something", at: "/",
})

// What each part of a DRS is called in a step's part, which of its values is its word (null: none), and the Word types its word
// may be (none: the word is APE's own, a name or a quoted word). A part with no row
// here (such as "or", "must") is never composed: it is listed in missing.
export const PARTS = Object.freeze({
  object: { says: "noun", word: 1, types: ["noun"] },
  property: { says: "adjective", word: 1, types: ["adjective"] },
  predicate: { says: "verb", word: 1, types: ["trverb", "ivverb", "dvverb"] },
  relation: { says: "of", word: null, types: [] },
  modifier_pp: { says: "preposition", word: 1, types: ["preposition"] },
  query: { says: "question word", word: 1, types: [] },
  named: { says: "name", word: 0, types: [] },
  string: { says: "quoted word", word: 0, types: [] },
  "=>": { says: "every / if", word: null, types: [] },
  "-": { says: "not", word: null, types: [] },
  can: { says: "can", word: null, types: [] },
  should: { says: "should", word: null, types: [] },
  question: { says: "question", word: null, types: [] },
  command: { says: "command", word: null, types: [] },
})

// A noun with no name, as a value in a line that says something (not in an if-part, where it is "some thing that ..."):
// as the object of a verb it is a thing of its own for that owner and verb ("has a value"); as the place of a preposition
// or the end of an of-part it is the one thing of that kind ("in the world"); as the subject of "is" it is the one thing of
// that kind, made the first time ("The world is a thing.").
export const NOUN_TERMS = Object.freeze({ object: "someOf", place: "theOne", subject: "someOf" })

// The words that open a noun phrase for the one of its kind ("the X"): only these give theOne. "a X" is any X, a kind, never
// the one. at: what parts the sentence from the token in APE's place of a word ("1/8": sentence 1, token 8).
export const ONE = Object.freeze({ words: ["the"], at: "/" })

// Verb senses that an atom does (from engine3's base word list): the verb, the noun its object must be, and the preposition
// whose place it takes, passed to the atoms as a value (the way the thing is at the place). does: the atom that makes it so;
// asks: the atom that tests it (also for "is <preposition> M"); not: the atom for "is not <preposition> M". A row with no verb
// is "N is <preposition> M." itself.
export const SENSES = Object.freeze({
  takeSpace: { verb: "take", object: "space", preposition: "in", does: "beAt", asks: "isAt" },
  isIn: { verb: null, object: null, preposition: "in", does: "putAt", asks: "isAt", not: "notAt" },
  isOn: { verb: null, object: null, preposition: "on", does: "putAt", asks: "isAt", not: "notAt" },
  isUnder: { verb: null, object: null, preposition: "under", does: "putAt", asks: "isAt", not: "notAt" },
})

// A lesson ("If N Vs a K in a K then ... ."): the name of the part a verb's object fills (each preposition's part is named
// by the preposition, an of-part by its own word), the name of that part when it is every K ("Bigger can count every thing
// that is in a place."), and the names its then-part's code gives the values of the parts and the ways the person chose;
// doer: the name of the doer's value, in a lesson for any doer ("If X puts ...").
export const LESSON = Object.freeze({ object: "object", every: "every", values: "v", ways: "w", doer: "doer" })

// Abilities an atom does (from engine3's base word list): "N can <verb> a <object>." gives N the atom as its action.
export const ACTIONS = Object.freeze({
  read: { verb: "read", object: "sentence", atom: "read" },
  separate: { verb: "separate", object: "mark", atom: "separate" },
  take: { verb: "take", object: "word", atom: "take" },
  remember: { verb: "remember", object: "fact", atom: "remember" },
  answer: { verb: "answer", object: "question", atom: "answer" },
})

// Checks a plan's "every K that ..." names: a noun or a preposition, and the atom that checks a read line for it.
export const CHECKS = Object.freeze({
  isFact: { noun: "fact", lines: ["fact", "rule"] },
  isQuestion: { noun: "question", lines: ["question"] },
  isAbout: { preposition: "about" },
})

// What Bigger hears: when a person types a fact, a person (by) tells Bigger the fact (what), with this verb (atom heard).
// calls: the verb of a taught line that says what a quoted word calls ("your" calls Bigger); before a word of these types,
// the word is the thing's owner, so it becomes the name and owns ("Your name" is "Bigger's name").
export const EVENTS = Object.freeze({
  heard: { verb: "tell", by: "person", what: "fact" },
  calls: { verb: "call", owns: "'s", before: ["noun"] },
})

// The pieces composed JavaScript is made of. A call is A.<atom>(<on>, <args>), where <on> is the world S (or a run R).
export const JS = Object.freeze({
  call: { says: ["A.", { arg: "atom" }, "(", { arg: "on" }, { arg: "args" }, ")"] },
  arg: { says: [", ", { arg: "value" }] },
  test: { says: ["(S, ", { arg: "thing" }, ") => ", { arg: "body" }] },
  each: { says: ["(", { arg: "thing" }, ") => ", { arg: "body" }] },
  pair: { says: ["(", { arg: "thing" }, ") => { if (", { arg: "test" }, ") { ", { arg: "body" }, " } }"] },
  lesson: { says: ["(S, ", { arg: "values" }, ", ", { arg: "ways" }, ") => { ", { arg: "body" }, " }"] },
  part: { says: [{ arg: "values" }, "[", { arg: "key" }, "]"] },
  entry: { says: [{ arg: "key" }, ": ", { arg: "value" }] },
  comma: ", ",
  block: { says: ["{ ", { arg: "body" }, " }"] },
  isTrue: { says: [{ arg: "value" }, " === true"] },
  choose: { says: ["(", { arg: "test" }, " ? ", { arg: "yes" }, " : ", { arg: "no" }, ")"] },
  filter: { says: [{ arg: "list" }, ".filter((", { arg: "thing" }, ") => ", { arg: "body" }, ")"] },
  pairs: { says: [{ arg: "list" }, ".map((", { arg: "thing" }, ") => [", { arg: "way" }, ", ", { arg: "thing" }, "])"] },
  spread: { says: ["[", { arg: "lists" }, "]"] },
  spreadOne: { says: ["...", { arg: "list" }] },
  or: " || ",
  world: "S", run: "R", thing: "x", other: "y", quote: "\"",
  and: " && ", then: "; ", line: ";\n", plus: " + ", space: " ", yes: "true",
})

// ---- The step runner's table: how a composed line is tried on a copy of the world (block Step runner, src/run.mjs) ----

// How composed text becomes code: a function of the atoms A, the world S and a run R, whose body is this. Only composed text
// (made of the JS rows) is ever made into code. fresh: the name of a new thing a case makes; other: a kind no line names.
// pages: the Word types whose page makes a kind (atom newKind), on the copy. instead: a plan step is kept on the copy (atom
// plan), never run. answer: the case of a step whose atom has no CASES row (the test a question ends with): its own value.
export const RUN = Object.freeze({
  params: ["A", "S", "R"],
  body: { says: ["return (", { arg: "js" }, ")"] },
  fresh: "#new", other: "#other",
  pages: { noun: "newKind" },
  instead: { step: "plan" },
  ranInto: { says: ["the line ran into: ", { arg: "error" }] },
  answer: [{ on: "after", what: ["the question is answered on the copy"], answer: true }],
  base: [{ on: "after", what: ["its base code runs on the copy"], answer: true }],
})

// The cases of each atom a line's step calls: where the probe runs (on: before or after the line, on the real world, on a
// new member of the kind in arg "of", on a new thing of another kind, on a new thing that meets or misses a rule's if-part),
// what the case says (its args are the step's), the probe (an atom and the step's args by place, or a RUN name), and what it
// must give. holds: the place of a rule's then-part, which must hold for the new thing.
export const CASES = Object.freeze({
  create: [
    { on: "after", what: [{ arg: 1 }, " is a ", { arg: 0 }, " after the line"], probe: { atom: "isKind", args: [1, 0] }, want: true },
    { on: "before", what: [{ arg: 1 }, " is not a ", { arg: 0 }, " before it"], probe: { atom: "isKind", args: [1, 0] }, want: false },
  ],
  kindOf: [
    { on: "member", of: 0, what: ["a new ", { arg: 0 }, " is a ", { arg: 1 }], probe: { atom: "isKind", args: ["fresh", 1] }, want: true },
    { on: "other", what: ["a new thing of another kind is not a ", { arg: 1 }], probe: { atom: "isKind", args: ["fresh", 1] }, want: false },
  ],
  setIs: [
    { on: "after", what: [{ arg: 0 }, " is ", { arg: 1 }, " (", { arg: 2 }, ") after the line"], probe: { atom: "is", args: [0, 1], equals: 2 }, want: true },
    { on: "before", what: [{ arg: 0 }, " is not ", { arg: 1 }, " (", { arg: 2 }, ") before it"], probe: { atom: "is", args: [0, 1], equals: 2 }, want: false },
  ],
  wordIs: [
    { on: "after", what: [{ arg: 0 }, " is a ", { arg: 1 }, " after the line"], probe: { atom: "wordIsA", args: [0, 1] }, want: true },
    { on: "before", what: [{ arg: 0 }, " is not a ", { arg: 1 }, " before it"], probe: { atom: "wordIsA", args: [0, 1] }, want: false },
  ],
  relate: [
    { on: "after", what: [{ arg: 0 }, " ", { arg: 1 }, " ", { arg: 2 }, " after the line"], probe: { atom: "related", args: [0, 1, 2, 3] }, want: true },
    { on: "before", what: ["not ", { arg: 0 }, " ", { arg: 1 }, " ", { arg: 2 }, " before it"], probe: { atom: "related", args: [0, 1, 2, 3] }, want: false },
  ],
  putAt: [
    { on: "after", what: [{ arg: 0 }, " is ", { arg: 1 }, " ", { arg: 2 }, " after the line"], probe: { atom: "isAt", args: [0, 1, 2] }, want: true },
  ],
  notAt: [
    { on: "after", what: [{ arg: 0 }, " is not ", { arg: 1 }, " ", { arg: 2 }, " after the line"], probe: { atom: "isAt", args: [0, 1, 2] }, want: false },
  ],
  canBy: [
    { on: "after", what: [{ arg: 0 }, " can ", { arg: 1 }, " after the line"], probe: { atom: "can", args: [0, 1] }, want: true },
  ],
  lesson: [
    { on: "after", what: [{ arg: 1 }, " has a lesson for \"", { arg: 2 }, "\" after the line"], probe: { atom: "hasLesson", args: [1, 2] }, want: true },
  ],
  beAt: [
    { on: "after", what: [{ arg: 0 }, " is ", { arg: 1 }, " ", { arg: 2 }, " after the line"], probe: { atom: "isAt", args: [0, 1, 2] }, want: true },
    { on: "before", what: [{ arg: 0 }, " is not ", { arg: 1 }, " ", { arg: 2 }, " before it"], probe: { atom: "isAt", args: [0, 1, 2] }, want: false },
  ],
  notA: [
    { on: "after", what: [{ arg: 0 }, " is not a ", { arg: 1 }, " after the line"], probe: { atom: "notKind", args: [0, 1] }, want: true },
    { on: "before", what: ["nothing said ", { arg: 0 }, " is not a ", { arg: 1 }, " before it"], probe: { atom: "notKind", args: [0, 1] }, want: false },
  ],
  canKind: [
    { on: "member", of: 0, what: ["a new ", { arg: 0 }, " can ", { arg: 1 }], probe: { atom: "kindCan", args: ["fresh", 1] }, want: true },
    { on: "other", what: ["a new thing of another kind can't ", { arg: 1 }], probe: { atom: "kindCan", args: ["fresh", 1] }, want: false },
  ],
  able: [
    { on: "after", what: [{ arg: 0 }, " can ", { arg: 1 }, " on the copy"], probe: { atom: "can", args: [0, 1] }, want: true },
    { on: "real", what: [{ arg: 0 }, " can't ", { arg: 1 }, " in the real world yet"], probe: { atom: "can", args: [0, 1] }, want: false },
  ],
  plan: [
    { on: "after", what: [{ arg: 0 }, "'s plan has the step ", { arg: 1 }, " on the copy"], probe: { atom: "hasPlan", args: [0, 1, 2] }, want: true },
    { on: "real", what: [{ arg: 0 }, "'s plan in the real world does not have it yet"], probe: { atom: "hasPlan", args: [0, 1, 2] }, want: false },
  ],
  set: [
    { on: "after", what: [{ arg: 0 }, "'s ", { arg: 1 }, " is ", { arg: 2 }, " after the line"], probe: { atom: "get", args: [0, 1], equals: 2 }, want: true },
    { on: "before", what: [{ arg: 0 }, "'s ", { arg: 1 }, " is not ", { arg: 2 }, " before it"], probe: { atom: "get", args: [0, 1], equals: 2 }, want: false },
  ],
  rule: [
    { on: "meets", what: ["a new thing that meets the if-part gets the then-part"], holds: 2, want: true },
    { on: "misses", what: ["a new thing that misses the if-part does not get it"], holds: 2, want: false },
  ],
  settle: [],
})

// AceWiki through engine3's Gate2 and escape.mjs (both unchanged): the ops, how each AceWiki type's forms are sent (after:
// the values AceWiki wants after the forms), the kind of doubt a clash is, the kind of statement AceWiki is told (keeps),
// and what is said when AceWiki was not running.
export const ACEWIKI = Object.freeze({
  word: "word", tell: "tell", forget: "forget", clash: "clash", keeps: "declaration",
  forms: { propername: { after: [false, "", false] } },
  notChecked: "AceWiki was not running, so this line was not checked there.",
  action: "An action is done in Bigger's world after the Yes and is never kept as a line, so it was not checked in AceWiki.",
  // what AceWiki can't hold, so a line with it is not checked there: a page of a Bigger-only type, a part of a DRS (by its
  // DRS name; AceWiki reads "'s" and "of" only with its of-nouns, a type Bigger does not make), a word that for AceWiki
  // points back but for Bigger names the one of its kind (back), a Word of a Bigger-only type, and a Word with a form not taught yet (AceWiki takes a Word with all its forms)
  holdsNo: {
    page: { says: ["AceWiki has no ", { arg: "type" }, " pages, so this line was not checked there."] },
    parts: { can: "\"can\"", should: "\"should\"", command: "a command", string: "a quoted word", relation: "\"'s\" or \"of\" (Bigger's nouns are no of-nouns)" },
    part: { says: ["AceWiki can't hold a line with ", { arg: "part" }, ", so this line was not checked there."] },
    back: { words: ONE.words, says: ["AceWiki reads \"", { arg: "word" }, "\" only for something named before it, and for Bigger \"", { arg: "word" }, "\" is the one of its kind, so this line was not checked there."] },
    word: { says: ["AceWiki has no word like \"", { arg: "word" }, "\", so this line was not checked there."] },
    forms: { says: ["AceWiki needs every form of \"", { arg: "word" }, "\"; until Bigger is told the one it lacks, this line is not checked there."] },
  },
  // Bigger's own question for a form, by the Word's type and the form's place in WORD_TYPES (types whose Words can lack a
  // form): one AceWiki needs, or the form that names a Word's page (a verb's infinitive, a noun's singular), which Bigger
  // asks before it composes a line with that Word. The answer is a line like '"robots" is a form of "robot".'
  asksForm: {
    noun: [{ says: ["What is one \"", { arg: "word" }, "\"?"] }, { says: ["What is more than one \"", { arg: "word" }, "\"?"] }],
    nounof: [{ says: ["What is one \"", { arg: "word" }, "\" of something?"] }, { says: ["What is more than one \"", { arg: "word" }, "\" of something?"] }],
    trverb: [
      { says: ["What is \"", { arg: "word" }, "\" for one thing, as in \"it reads\"?"] },
      { says: ["What is \"", { arg: "word" }, "\" after \"can\", as in \"it can read\"?"] },
      { says: ["What is \"", { arg: "word" }, "\" after \"is\", as in \"it is read\"?"] },
    ],
    ivverb: [
      { says: ["What is \"", { arg: "word" }, "\" for one thing, as in \"it sleeps\"?"] },
      { says: ["What is \"", { arg: "word" }, "\" after \"can\", as in \"it can sleep\"?"] },
    ],
    dvverb: [
      { says: ["What is \"", { arg: "word" }, "\" for one thing, as in \"it gives\"?"] },
      { says: ["What is \"", { arg: "word" }, "\" after \"can\", as in \"it can give\"?"] },
    ],
  },
})

// ---- The session's table: teach mode, the Yes and No buttons, and Bigger's questions (block Session, src/session.mjs) ----

// A line goes on the article of its page: of these types, in this order, the Word of the line's first word (or name) of
// that type (a line with none of them can't wait: noPage). names: the type of a new Word for a name APE read that has no Word yet (it is
// saved only with the Yes). The states of a waiting line, and of a question.
// offWorld: the types of pages whose lines are never run into the real world: an ability page's can-lines give an ability
// only to a run that uses them, and an assignment page's should-lines run only when the session is given the page (chat
// mode). self: the name of who hears and speaks in an opened engine. removal: the kind of a kept line waiting to be taken out. abilities: the type of a page whose can-lines give a run its abilities. reply and run: the kinds of a reply and of a
// chat run.
export const SESSION = Object.freeze({
  self: "Bigger",
  pageTypes: ["propername", "noun"],
  names: "propername",
  offWorld: ["ability", "assignment"],
  abilities: "ability",
  assignments: "assignment",
  waiting: "waiting", kept: "kept", dropped: "dropped", done: "done",
  open: "open", settled: "settled",
  reply: "reply", run: "run",
  action: "action",
  learn: "learn", ask: "ask",
  removal: "remove",
})

// Bigger's questions (doubts): each kind, and its text when Bigger asks it in its own words (else the text of the error
// that opened it). answers: a line that answers it can be an answer line (ANSWERS), not only a new line.
export const DOUBTS = Object.freeze({
  unknownWord: { kind: "unknown word", says: ["What is \"", { arg: "token" }, "\"?"], answers: true },
  unknownForm: { kind: "unknown form", answers: true },
  whichForm: { kind: "which form", says: ["Which is \"", { arg: "token" }, "\"?"], answers: true },
  notComposed: { kind: "not composed" },
  clash: { kind: "clash" },
  refused: { kind: "refused" },
  notJavaScript: { kind: "not JavaScript" },
  failed: { kind: "failed", says: ["The code of this line does not do what it says: ", { arg: "list" }] },
  whatIsWrong: { kind: "what is wrong", says: ["What is wrong?"] },
  broken: { kind: "broken" },
  noAnswer: { kind: "no answer" },
  cannotWord: { kind: "cannot word", says: ["I can't word a reply to \"", { arg: "line" }, "\" from what I was taught."] },
  cannot: { kind: "cannot", says: ["Can ", { arg: "name" }, " ", { arg: "action" }, "?"] },
  unknownPage: { kind: "unknown page", says: ["What is the page \"", { arg: "token" }, "\"?"], answers: true },
  missingForm: { kind: "missing form", answers: true },
  noLesson: { kind: "no lesson" },
  circle: { kind: "circle" },
  noEnd: { kind: "gap" },
  notInWiki: { kind: "not in wiki" },
  whichWay: { kind: "which way", says: ["Should ", { arg: "doer" }, " ", { arg: "verb" }, " it ", { arg: "options" }, "?"] },
  wrongKind: { kind: "wrong kind" },
  whichOne: { kind: "which one", says: ["Which ", { arg: "kind" }, " do you mean: ", { arg: "options" }, "?"] },
  whichThing: { kind: "which thing", says: ["Which ", { arg: "kind" }, " should ", { arg: "doer" }, " ", { arg: "verb" }, " (", { arg: "count" }, " in all, ", { arg: "have" }, " chosen so far): ", { arg: "options" }, "?"] },
  tooFew: { kind: "too few", says: [{ arg: "doer" }, " was asked to ", { arg: "verb" }, " ", { arg: "count" }, " of the kind ", { arg: "kind" }, ", but there are only ", { arg: "have" }, ", so ", { arg: "doer" }, " will not do it."] },
  whereTo: { kind: "where to" },
  cannotSay: { kind: "cannot say" },
  noLine: { kind: "no line", says: ["What is \"", { arg: "token" }, "\"? No line says it yet."] },
})

// The options Bigger offers with a question: a form of a Word, a new Word, and for a clash: keep what is known, or a known
// line is wrong.
export const OPTIONS = Object.freeze({
  form: { says: ["\"", { arg: "token" }, "\" is the ", { arg: "form" }, " of \"", { arg: "word" }, "\""] },
  newWord: { says: ["\"", { arg: "token" }, "\" is a new ", { arg: "type" }, " word (its ", { arg: "form" }, ")"] },
  knowIsRight: { says: ["What I know is right"] },
  isWrong: { says: ["\"", { arg: "line" }, "\" is wrong"] },
})

// Answer lines: how the person answers Bigger's questions about a word. They are read by APE with these nouns as well as the
// wiki's Words. '"has" is a form of "have".' (form) names a form of a Word; '"Mira" is a name.' (kinds) names the Word types
// a new word or page may be ('"Bigger_ability_read" is an ability.', '"your" is a word.'). A kind with objects can say how
// many objects it has, with the objects row ('"tells" is a verb with two objects.', '"waits" is a verb with 0 objects.'). When an answer fits more than one
// option, APE decides: the ones with which it reads the line furthest; of those, a word named as a kind is the form that
// names its page ('"input" is a noun.': its singular), when one option makes it that. Each noun: its forms for APE, which
// reads them as Words of this type. In a wiki with a base, an answer may use these nouns and the counts (how many objects)
// with no page of their own: they are Bigger's words for talking about words.
export const ANSWERS = Object.freeze({
  type: "noun",
  objects: { forms: ["object", "objects"], preposition: { type: "preposition", forms: ["with"] }, counts: ["no", "one", "two", "0", "1", "2"] },
  form: { forms: ["form", "forms"] },
  kinds: {
    noun: { forms: ["noun", "nouns"], types: ["noun"] },
    name: { forms: ["name", "names"], types: ["propername"] },
    verb: { forms: ["verb", "verbs"], types: ["trverb", "ivverb", "dvverb"], objects: { 0: ["ivverb"], 1: ["trverb"], 2: ["dvverb"] } },
    adjective: { forms: ["adjective", "adjectives"], types: ["adjective"] },
    preposition: { forms: ["preposition", "prepositions"], types: ["preposition"] },
    ability: { forms: ["ability", "abilities"], types: ["ability"] },
    assignment: { forms: ["assignment", "assignments"], types: ["assignment"] },
    word: { forms: ["word", "words"], types: ["quoted"] },
  },
})

// The presses the session tells its listeners about (its change signal), each with the text its event carries.
export const PRESSES = Object.freeze({
  propose: { says: "proposed" },
  keep: { says: "kept" },
  drop: { says: "dropped" },
  correct: { says: "corrected" },
  pick: { says: "picked" },
  remove: { says: "removed" },
  ask: { says: "asked" },
  clear: { says: "cleared" },
})

// ---- Replies: how the value of a question becomes the line Bigger says (src/reply.mjs) ----

// The reply to a question is worded by the row of the last atom the question called (the test it ends with), with that call's own
// values ({ arg: place }), its value (value), the owner mark (owns, EVENTS.calls.owns) and the third singular form of its verb
// (verb, from the verb's Word). known: the line when the value is known (not undefined, not an empty list). yes: the line
// when the value is true. no: the line when it is false, and, when noBy names an atom, that atom says so too (false alone
// may only mean nothing says it). Any other value is not known: Bigger asks the question back in its own words. An atom with
// no row here can't be worded yet: Bigger says so. Then Bigger's own pointing words are put in.
export const REPLIES = Object.freeze({
  get: { known: [{ arg: 0 }, { arg: "owns" }, " ", { arg: 1 }, " is ", { arg: "value" }, "."] },
  relatedTo: { known: [{ arg: 0 }, " ", { arg: "verb" }, " ", { arg: "value" }, "."] },
  related: { yes: [{ arg: 0 }, " ", { arg: "verb" }, " ", { arg: 2 }, "."] },
  is: { yes: [{ arg: 0 }, " is ", { arg: 1 }, "."], no: [{ arg: 0 }, " is not ", { arg: 1 }, "."] },
  isKind: { yes: [{ arg: 0 }, " is a ", { arg: 1 }, "."], no: [{ arg: 0 }, " is not a ", { arg: 1 }, "."], noBy: "notKind" },
  isAt: { yes: [{ arg: 0 }, " is ", { arg: 1 }, " ", { arg: 2 }, "."] },
  howMany: { from: "thingsAt", kinds: 2, known: [{ arg: "value" }, " ", { arg: "kinds" }, " are ", { arg: 0 }, " ", { arg: 1 }, "."], one: [{ arg: "value" }, " ", { arg: 2 }, " is ", { arg: 0 }, " ", { arg: 1 }, "."] },
})

// How a reply names a thing a line made with no name (MADE): the one of its kind ("the world") when it was made with no
// owner, else one of its kind ("a sentence"); a list a kind has (partOf: "burger recipe"); how a list of things is joined; and the form a reply says a Word by, by its
// place in WORD_TYPES: a verb (verb) by its third singular, the kind of many things (kinds) by its plural.
export const PHRASES = Object.freeze({
  places: { verb: 0, kinds: 1 },
  theOne: { says: ["the ", { arg: "kind" }] },
  partOf: { says: [{ arg: "owner" }, " ", { arg: "part" }] },
  someOf: { says: ["a ", { arg: "kind" }] },
  and: " and ",
  or: " or ",
})

// An action ("Bigger, put two cups in the box!"): what Bigger says before it does anything, the steps of its plan in
// order, each said off its code (ATOMS says), and the joiner between them; Bigger waits for the Yes. The No (no) closes it
// quietly: Bigger says it will not do it, and asks nothing.
export const ACTION = Object.freeze({
  asks: { says: [{ arg: "doer" }, " will ", { arg: "verb" }, " in these steps: ", { arg: "list" }, " Yes or No?"] },
  step: { says: [{ arg: "n" }, ". ", { arg: "sentence" }] },
  part: { says: [" ", { arg: "way" }, " ", { arg: "place" }] },
  joiner: " ",
  no: { says: [{ arg: "doer" }, " will not do it."] },
})

// A kept line to take out (remove): what Bigger says before it takes it out; it waits for the Yes like a proposed line.
export const CHANGE = Object.freeze({
  remove: { says: [{ arg: "self" }, " will take out the line \"", { arg: "line" }, "\". Yes or No?"] },
})

// What Bigger says before it learns the Words a question or a request taught it (they are never kept as a line, so they wait
// for a Yes of their own): each new Word and form, as its option says it, joined; then it carries on with the line.
export const LEARN = Object.freeze({
  asks: { says: [{ arg: "self" }, " will learn that ", { arg: "list" }, ". Yes or No?"] },
  joiner: " and ",
})

// The base layer a new wiki can be made on (baseWiki in src/wiki.mjs): its file, the owner's draft until approved.
export const BASE = Object.freeze({ path: "../base/base-words.json" })

// ---- The list model on a base wiki (src/compose.mjs, src/run.mjs, src/reply.mjs) ----

// A place holds its things in named lists (its inside, its top, its underside: nouns taught as kinds of list), and a
// taught line says which list a preposition or a verb reaches: a list sense ("If a thing is in a place then the inside of
// the place has the thing.", "If X contains a thing then the inside of X has the thing."). Lines and questions that use
// that preposition or verb are then composed from the base Words' code rows, never from a place atom. code: the base
// Words the model is made of, each by its jstranslator entry (the row's entry in base/base-words.json): includes (a list
// has an item), push (an item is added), filter (an item is taken out), member (a part of a thing), assign (a part is
// set), own (a thing has a part), empty (a new list), length (how many), instance (a thing is of a kind), things (the
// world's things: the thing Word's code, the one base row not in the library, which lists a Map's keys). Nothing here
// is a word: the words and the lists come from the taught lines.
// into and outOf: how a plan says a change a base-code step makes to a list (an item is now in it, or no longer), with
// the thing, the way (the sense's preposition, or its verb) and the place; replies: how a question answered from a
// list is worded (isIn: is the thing there; holds: does the place do the sense's verb to it; whatIn: what the list
// holds; countIn: how many of a kind it holds; whereIs: every place whose list holds the thing, each said by at, its way
// and the place; a thing in no list has no reply, so Bigger says it does not know; howTo: a how-question, by the texts of
// the list the verb's taught need names (yes), or by the taught text of a need not met, filled in (no: gap)). say: the
// base Word of a taught text Bigger says (a need not met).
export const LISTS = Object.freeze({
  code: { includes: "api.method.includes", push: "api.method.push", filter: "api.method.filter", member: "expr.member", assign: "expr.assign", own: "op.in", empty: "expr.array.empty", length: "api.member.length", instance: "op.instanceof", things: "map.keys", say: "api.console.log" },
  into: { says: [{ arg: "thing" }, " is ", { arg: "way" }, " ", { arg: "place" }, "."] },
  outOf: { says: [{ arg: "thing" }, " is not ", { arg: "way" }, " ", { arg: "place" }, "."] },
  replies: {
    isIn: { yes: [{ arg: "thing" }, " is ", { arg: "way" }, " ", { arg: "place" }, "."], no: [{ arg: "thing" }, " is not ", { arg: "way" }, " ", { arg: "place" }, "."] },
    whatIn: { one: [{ arg: "value" }, " is ", { arg: "way" }, " ", { arg: "place" }, "."], known: [{ arg: "value" }, " are ", { arg: "way" }, " ", { arg: "place" }, "."], none: ["Nothing is ", { arg: "way" }, " ", { arg: "place" }, "."] },
    holds: { yes: [{ arg: "place" }, " ", { arg: "verb" }, " ", { arg: "thing" }, "."], no: [{ arg: "place" }, " does not ", { arg: "way" }, " ", { arg: "thing" }, "."] },
    countIn: { one: [{ arg: "value" }, " ", { arg: "kind" }, " is ", { arg: "way" }, " ", { arg: "place" }, "."], known: [{ arg: "value" }, " ", { arg: "kinds" }, " are ", { arg: "way" }, " ", { arg: "place" }, "."] },
    howTo: { yes: [{ arg: "value" }], no: [{ arg: "gap" }] },
    whereIs: { one: [{ arg: "thing" }, " is ", { arg: "value" }, "."], known: [{ arg: "thing" }, " is ", { arg: "value" }, "."] },
  },
  at: { says: [{ arg: "way" }, " ", { arg: "place" }] },
})

// A saved session (save and load in src/session.mjs): the version of its plain data. A loaded session opens only this version.
export const SAVE = Object.freeze({ version: 1 })

// ---- The lesson queue (lessonQueue in src/session.mjs) ----

// The lesson queue, from engine4's own files only (from src/): path, the 34 (a byte copy of engine3's reworded queue), and the
// field that holds each reworded line (null: none); next, the 38 lesson lines (engine4's copy of english-to-js/queue.json,
// in its teaching order, each with its page, line and why; a line engine4 reworded has was, the line it replaces, and
// approved once the owner said yes to it). A line of the 34 gets its place from its words: it goes after the first line that has its page as a word (outside quotes), unless it
// has it itself; a page no line has as a word is asked about when it comes. why: the text that says which.
export const LESSONS = Object.freeze({
  path: "../queue/lessons-34.json",
  next: "../queue/lessons-38.json",
  line: "new",
  why: {
    own: { says: ["its page \"", { arg: "page" }, "\" is a word of the line itself"] },
    after: { says: ["its page \"", { arg: "page" }, "\" is a word of line ", { arg: "id" }, ", taught before it"] },
    page: { says: ["its page \"", { arg: "page" }, "\" is the page of line ", { arg: "id" }, ", taught before it"] },
    asked: { says: ["its page \"", { arg: "page" }, "\" is a word of no line: Bigger asks what it is"] },
  },
})
