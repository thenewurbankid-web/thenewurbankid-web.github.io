// block: Contract
// in: an error row of the table and its values
// out: a BiggerError, whose text is the row's text with the values filled in
// Errors carry the table row they come from. No error text is written here.
import { Effect } from "effect"

// a Bigger error: the row, its values, its text, and whether it is a clash
export class BiggerError extends Error {
  // the error's text is the row's parts with the values put in
  constructor(row, args) {
    super(say(row, args))
    this.row = row
    this.args = args
    this.clash = row.clash === true
  }
}
// the text a row says: its plain parts as they are, each { arg } part as that value
export function say(row, args) {
  return row.says.map((part) => (part.arg === undefined ? part : String(args[part.arg]))).join("")
}
// run a check or a make that may stop with a BiggerError, as an Effect whose error is that BiggerError
export function attempt(run) {
  return Effect.try({
    try: run,
    // the error is the BiggerError itself, so its row is its type
    catch: (e) => e,
  })
}
// stop with the row's error
export function fail(row, args) {
  throw new BiggerError(row, args)
}
