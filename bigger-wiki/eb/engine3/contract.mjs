// The contract between Bigger's engine (engine3) and any screen that shows it (the three-panel wiki, the atoms page).
// Plain data only. The screen never writes facts itself: it calls these functions and draws what comes back.
//
// WaitingFact: a fact Bigger proposes. Nothing is in the wiki or the world until the person presses Yes.
//   { id: "w1", line: "Bigger's name is Bigger.",   // what the person sees (plain words, never an escaped spelling)
//     strict: "Bigger's name is Bigger.",           // what goes to AceWiki (may hold an escaped spelling like read-noun)
//     page: "Bigger",                               // the word page it will be kept on
//     from: { assignment: "Bigger_assignment_remember", input: "Your name is Bigger." },
//     checks: { before: "no escape word" | "picked read-noun for read", after: "AceWiki read every word as picked; no clash" },
//     status: "waiting" | "kept" | "dropped" }
//
// Doubt: a question Bigger asks. Shown in the chat and on the page it names; settling it in one place settles it in both.
//   { id: "d1", text: "What is wrong?",            // always a full question in plain words
//     kind: "what-is-wrong" | "which-form" | "no-form" | "clash" | "unknown-word" | "no-ability" | "no-answer",
//     page: "Bigger" | null,                        // the word page it is logged under
//     about: "w1" | null,                           // the waiting fact it is about, if any
//     clashesWith: ["No watch is an animal."] | [], // stored lines a clash was traced to
//     options: ["read as a verb", "read as a noun"] | [],  // for which-form doubts: pressing one answers it
//     status: "open" | "settled" }
//
// Calls (all return { waiting: WaitingFact[], doubts: Doubt[], reply: string|null, trace: string[] }):
//   tell(input)                 run the given assignments on the person's line; facts come back as waiting, never kept
//   yes(waitingId)              the Yes button: keep the fact on its page (AceWiki stores it, the world runs it)
//   no(waitingId)               the No button: drop the fact, open the doubt "What is wrong?" about it
//   correct(doubtId, line)      the person's answer to a doubt, typed: goes through the same checks, comes back as a new waiting fact
//   pick(doubtId, option)       the person presses one option of a which-form doubt: the line goes on with that form
//   ask(question)               the answer assignment: a reply from stored facts, or a no-answer doubt
// Only a press of Yes keeps a fact. A typed "yes" is a line like any other.
export const STATUS = Object.freeze({ waiting: "waiting", kept: "kept", dropped: "dropped", open: "open", settled: "settled" })
export const DOUBT_KINDS = Object.freeze(["what-is-wrong", "which-form", "no-form", "clash", "unknown-word", "no-ability", "no-answer"])
