// The base words, in seed order. Each has: its kind for the parser, the atom its default sense runs,
// one childlike seed sentence (checked by the unchanged APE), and a true and a false example that run.
import { ATOMS, word, newWorld } from "./atoms.mjs"
const A = ATOMS
// a small world for the examples: Bigger, a ball (not in the world yet), and a word "hello" (never in the world)
export function exampleWorld() {
  const S = newWorld()
  A.kindOf(S, "word", "thing")
  A.create(S, "thing", "Bigger"); A.create(S, "thing", "ball"); A.create(S, "word", "hello")
  A.set(S, "Bigger", "name", "Bigger"); A.able(S, "Bigger", "listen", () => "Bigger listens.")
  A.takeSpace(S, "Bigger")
  return S
}
export const BASE = [
  { w: "thing", kind: "noun", atom: "create", js: 'create(S, "thing", "ball")', seed: ["A thing can have a property.", "A thing can do an action."],
    yes: (S) => A.isA(S, "ball", "thing"), no: (S) => S.things.has("cup"), says: ["ball is a thing", "cup is a thing"] },
  { w: "property", kind: "noun", forms: ["properties"], atom: "set", js: 'set(S, "Bigger", "name", "Bigger")', seed: ["A property has a value."],
    yes: (S) => A.get(S, "Bigger", "name") === "Bigger", no: (S) => A.get(S, "ball", "name") !== undefined, says: ["Bigger's name is Bigger", "the ball has a name"] },
  { w: "value", kind: "noun", atom: "get", js: 'get(S, "Bigger", "name")', seed: ["A property has a value."],
    yes: (S) => A.get(S, "Bigger", "name") === "Bigger", no: (S) => A.get(S, "Bigger", "name") === "Ball", says: ["the value of Bigger's name is Bigger", "the value is Ball"] },
  { w: "action", kind: "noun", atom: "able", js: 'able(S, "Bigger", "listen", () => "Bigger listens.")', seed: ["A thing can do an action."],
    yes: (S) => A.can(S, "Bigger", "listen"), no: (S) => A.can(S, "ball", "listen"), says: ["Bigger can listen", "the ball can listen"] },
  { w: "do", kind: "verb", forms: ["does"], atom: "do", js: 'do(S, "Bigger", "listen")', seed: ["A thing can do an action."],
    yes: (S) => A.do(S, "Bigger", "listen") === "Bigger listens.", no: (S) => { try { A.do(S, "ball", "listen"); return true } catch { return false } }, says: ["Bigger does listen", "the ball does listen"] },
  { w: "have", kind: "verb", forms: ["has"], atom: "have", js: 'have(S, "Bigger", "name")', seed: ["A thing can have a property."],
    yes: (S) => A.have(S, "Bigger", "name"), no: (S) => A.have(S, "Bigger", "colour"), says: ["Bigger has a name", "Bigger has a colour"] },
  { w: "set", kind: "verb", forms: ["sets"], atom: "set", js: 'set(S, "ball", "colour", "red")', seed: ["Somebody can set a property of a thing."],
    yes: (S) => (A.set(S, "ball", "colour", "red"), A.get(S, "ball", "colour") === "red"), no: (S) => A.get(S, "Bigger", "colour") === "red", says: ["after set, the ball's colour is red", "Bigger's colour is red"] },
  { w: "get", kind: "verb", forms: ["gets"], atom: "get", js: 'get(S, "Bigger", "name")', seed: ["Somebody can get a property of a thing."],
    yes: (S) => A.get(S, "Bigger", "name") === "Bigger", no: (S) => A.get(S, "ball", "size") !== undefined, says: ["get Bigger's name gives Bigger", "get the ball's size gives a value"] },
  { w: "create", kind: "verb", forms: ["creates"], atom: "create", js: 'create(S, "thing", "cup")', seed: ["Somebody can create a thing."],
    yes: (S) => (A.create(S, "thing", "cup"), S.things.has("cup")), no: (S) => S.things.has("table"), says: ["after create, the cup is there", "the table is there"] },
  { w: "kind", kind: "noun", atom: "kindOf", js: 'kindOf(S, "world", "thing")', seed: ["The world is a kind of a thing."],
    yes: (S) => A.isA(S, "world", "thing"), no: (S) => A.isA(S, "Bigger", "world"), says: ["the world is a kind of a thing", "Bigger is a world"] },
  { w: "world", kind: "noun", atom: "create", js: 'newWorld()  // the world is made first, before any lesson', seed: ["The world is a thing."],
    yes: (S) => A.isA(S, "world", "thing"), no: (S) => A.isA(S, "world", "word"), says: ["the world is a thing", "the world is a word"] },
  { w: "space", kind: "noun", atom: "takeSpace", js: 'world.spaces  // a list of places; each holds one thing', seed: ["A space is a part of the world."],
    yes: (S) => S.things.get("world").spaces.size === 1, no: (S) => S.things.get("world").spaces.size === 0, says: ["the world has one space taken", "the world has no space taken"] },
  { w: "part", kind: "noun", atom: "takeSpace", js: 'world.spaces.get("space 1")', seed: ["A space is a part of the world."],
    yes: (S) => S.things.get("world").spaces.has("space 1"), no: (S) => S.things.get("world").spaces.has("space 9"), says: ["space 1 is a part of the world", "space 9 is a part of the world"] },
  { w: "take", kind: "verb", forms: ["takes"], atom: "takeSpace", js: 'takeSpace(S, "Bigger")', seed: ["A thing can take a space in the world."],
    yes: (S) => A.takeSpace(S, "Bigger") === "space 1", no: (S) => A.isIn(S, "ball", "world"), says: ["Bigger takes space 1", "the ball takes a space"] },
  { w: "in", kind: "preposition", atom: "isIn", js: 'isIn(S, "Bigger", "world")', seed: ["A thing can take a space in the world."],
    yes: (S) => A.isIn(S, "Bigger", "world"), no: (S) => A.isIn(S, "hello", "world"), says: ["Bigger is in the world", "hello is in the world"] },
  { w: "physical", kind: "adjective", atom: "physical", js: 'physical(S, "Bigger")', seed: ["If a thing takes a space in the world then the thing is physical."],
    yes: (S) => A.physical(S, "Bigger"), no: (S) => A.physical(S, "hello"), says: ["Bigger is physical", "hello is physical"] },
  { w: "non-physical", kind: "adjective", atom: "nonPhysical", js: 'nonPhysical(S, "hello")', seed: ["If a thing does not take a space in the world then the thing is non-physical."],
    yes: (S) => A.nonPhysical(S, "hello"), no: (S) => A.nonPhysical(S, "Bigger"), says: ["hello is non-physical", "Bigger is non-physical"] },
  { w: "not", kind: "function word", atom: "not", js: 'not(S, physical(S, "hello"))', seed: ["If a thing does not take a space in the world then the thing is non-physical."],
    yes: (S) => A.not(S, A.physical(S, "hello")), no: (S) => A.not(S, A.physical(S, "Bigger")), says: ["hello is not physical", "Bigger is not physical"] },
  { w: "read", kind: "verb", forms: ["reads"], atom: "read", builtIn: true, js: 'read(S, "Your name is Bigger.")  // gives ["Your", "name", "is", "Bigger."]',
    seed: ["If a thing reads a sentence then the thing takes every word of the sentence."], wanted: "To read is to take the words of a sentence one by one.",
    needs: "a sentence (text)", gives: "the words of the sentence, in their order, split at spaces; nothing is dropped (the order lives only in this code)",
    yes: (S) => A.read(S, "Your name is Bigger.").join(",") === "Your,name,is,Bigger.", no: (S) => A.read(S, "Your name is Bigger.").join(",") === "Bigger.,is,name,Your", says: ["read gives Your, name, is, Bigger.", "read gives Bigger., is, name, Your"] },
  { w: "sentence", kind: "noun", atom: "read", js: '"Your name is Bigger."  // a sentence is text that read takes', seed: ["If a thing reads a sentence then the thing takes every word of the sentence."],
    yes: (S) => A.read(S, "Bigger can read.").length === 3, no: (S) => A.read(S, "").length > 0, says: ["\"Bigger can read.\" has 3 words", "an empty sentence has a word"] },
  { w: "word", kind: "noun", atom: "read", js: 'read(S, sentence)[0]  // one word of a sentence', seed: ["If a thing reads a sentence then the thing takes every word of the sentence."],
    yes: (S) => A.read(S, "Your name is Bigger.")[0] === "Your", no: (S) => A.separate(S, A.read(S, "Your name is Bigger.")).includes("Bigger."), says: ["the first word is Your", "after separate, \"Bigger.\" with its mark is a word"] },
]
BASE.push(
  { w: "separate", kind: "verb", forms: ["separates"], atom: "separate", builtIn: true, lessonPage: true, js: 'separate(S, ["Bigger,", "read"])  // gives ["Bigger", ",", "read"]', seed: [],
    needs: "words", gives: "the same words, with each mark at a word's start or end as an item of its own",
    yes: (S) => A.separate(S, ["Bigger,", "read"]).join(" ") === "Bigger , read", no: (S) => A.separate(S, ["Bigger,", "read"]).join(" ") === "Bigger, read", says: ["separate gives Bigger | , | read", "the comma stays on Bigger"] },
  { w: "mark", kind: "noun", atom: "separate", lessonPage: true, js: '/[^\\p{L}\\p{N}]/u  // a sign that is not a letter or a digit', seed: [],
    yes: (S) => A.separate(S, ["Hi!"]).includes("!"), no: (S) => A.separate(S, ["Hi"]).length > 1, says: ["! is a mark", "Hi has a mark"] },
)
BASE.push({ w: "remember", kind: "verb", forms: ["remembers"], atom: "remember", builtIn: true, lessonPage: true, js: 'remember(S, words, env)  // keeps the fact as a line on the page of the thing it is about', seed: [],
  needs: "words (what read gives)", gives: "the fact it kept, as a line on a wiki page, or nothing",
  yes: (S) => A.remember(S, ["a"], { keepFact: () => "kept" }) === "kept", no: (S) => A.remember(S, ["a"], { keepFact: () => null }) !== null, says: ["remember hands the words to keepFact", "remember keeps something when keepFact keeps nothing"] })
BASE.push({ w: "answer", kind: "verb", forms: ["answers"], atom: "answer", builtIn: true, lessonPage: true, js: 'answer(S, words, env)  // looks the answer up in what is kept, and says it back', seed: [],
  needs: "words (what read gives)", gives: "the reply, or nothing (then a doubt)",
  yes: (S) => A.answer(S, ["a"], { answerQuestion: () => "reply" }) === "reply", no: (S) => A.answer(S, ["a"], { answerQuestion: () => null }) !== null, says: ["answer hands the words to answerQuestion", "answer replies when answerQuestion has nothing"] })
for (const b of BASE) b.lessonPage ??= b.w === "read"
for (const b of BASE) word(b.w, b.kind, A[b.atom], b.seed)
// a second sense of "take": when what is taken is a word, take the words as they are (the default sense takes a space)
import { addSense } from "./atoms.mjs"
addSense("take", { object: "word" }, (S, words) => words)
