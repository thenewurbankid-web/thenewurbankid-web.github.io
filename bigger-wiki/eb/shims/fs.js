// block: Engine in the page
// node:fs for the page: files live in memory. boot.js loads the engine's lesson files in before the engine starts.
export const files = new Map()
// the name a file is kept under: a URL's address, or the path as text
const key = (p) => String(p instanceof URL ? p.href : p)
// read a file kept in memory; stops with an error if it isn't there
export function readFileSync(p) { const k = key(p); if (!files.has(k)) throw new Error(`no file ${k} in the page`); return files.get(k) }
// keep a file's text in memory
export function writeFileSync(p, text) { files.set(key(p), String(text)) }
// say whether a file is kept in memory
export function existsSync(p) { return files.has(key(p)) }
export default { readFileSync, writeFileSync, existsSync }
