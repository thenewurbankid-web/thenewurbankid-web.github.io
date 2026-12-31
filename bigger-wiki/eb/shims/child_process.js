// block: Engine in the page
// node:child_process for the page. The only program the engine runs is APE (its gate), and APE runs in the page
// (unchanged Prolog sources in swipl-wasm). Same arguments, same output as the ape.exe command line.
import { readFileSync } from "./fs.js"
// run APE in the page with the same arguments as the ape.exe command line; gives back its output
export function execFileSync(program, args) {
  if (!(program.endsWith("ape") || program.endsWith("ape.exe"))) throw new Error(`${program} can't run in the page (only APE can)`)
  const opt = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === "-noclex") opt.push(["noclex", "on"])
    else if (a === "-ulexfile") opt.push(["ulextext", readFileSync(args[++i])])
    else if (a === "-solo") opt.push(["solo", args[++i]])
    else if (a === "-text") opt.push(["text", args[++i]])
    else throw new Error(`APE argument ${a} is not handled in the page`)
  }
  return globalThis.apeRun(opt) + "\n"
}
export default { execFileSync }
