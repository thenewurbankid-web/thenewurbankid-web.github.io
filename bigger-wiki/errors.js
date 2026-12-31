// block: Screen
// The ways a step of the screen can fail, as typed Effect errors. Each one is shown to the person in plain words;
// none of them is ever turned into a reply from Bigger.
import { Data } from "effect"

// the engine ran the step and stopped with an error
export class EngineStopped extends Data.TaggedError("EngineStopped") {}
// this copy only replays recorded runs, and this step was not recorded
export class NotRecorded extends Data.TaggedError("NotRecorded") {}
// another step is still running, so this press waits for nothing and does nothing
export class Busy extends Data.TaggedError("Busy") {}
// a file that was opened is not a saved Bigger wiki
export class NotAWikiFile extends Data.TaggedError("NotAWikiFile") {}
// this browser would not keep the steps (storage is full or turned off)
export class CannotKeep extends Data.TaggedError("CannotKeep") {}
