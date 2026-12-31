// Reads the Prolog term APE prints (drs([...],[...])) into plain JS: {f, args} | {var} | atom string | number | list.
export function parseTerm(text) {
  let i = 0
  const ws = () => { while (/\s/.test(text[i])) i++ }
  const atom = () => {
    ws()
    if (text[i] === "'") { let s = ""; i++; for (;;) { const ch = text[i++]; if (ch === "\\") { s += text[i++]; continue } if (ch === "'") { if (text[i] === "'") { s += "'"; i++; continue } return s } s += ch } }
    const m = /^(=>|[a-z][A-Za-z0-9_]*|[0-9]+|[-~?!.]|[^\s(),\[\]]+?)(?=[\s(),\[\]]|$)/.exec(text.slice(i)) || /^(=>|-|~)/.exec(text.slice(i))
    i += m[0].length; return m[0]
  }
  const primary = () => {
    ws()
    if (text[i] === "[") { i++; const xs = []; ws(); if (text[i] === "]") { i++; return xs } for (;;) { xs.push(term()); ws(); if (text[i++] === "]") return xs } }
    if (/[A-Z_]/.test(text[i])) { const m = /^[A-Z_][A-Za-z0-9_]*/.exec(text.slice(i)); i += m[0].length; return { var: m[0] } }
    if (text[i] === "-" && text[i + 1] === "(") { i++; return { f: "-", args: args() } }
    const a = atom()
    if (text[i] === "(") return { f: a, args: args() }
    return /^[0-9]+$/.test(a) ? Number(a) : a
  }
  const args = () => { i++; const xs = []; for (;;) { xs.push(term()); ws(); if (text[i++] === ")") return xs } }
  const term = () => {
    const t = primary(); ws()
    if (text[i] === "-" && /[0-9]/.test(text[i + 1])) { i++; const m = /^[0-9]+\/[0-9]*/.exec(text.slice(i)); i += m[0].length; return { ...t, at: m[0] } }
    return t
  }
  return term()
}
