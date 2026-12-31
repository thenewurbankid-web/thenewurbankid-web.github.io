// Rules from the wiki, applied to facts until nothing new follows. Facts and rule parts are the DRS's own kinds:
// thing kinds (object), happenings (predicate, with its event), prepositions on a happening (modifier_pp), "of" links.
const V = (t) => (t?.var ? "?" + t.var : t?.f === "string" ? "str:" + t.args[0] : t?.f === "named" ? "name:" + t.args[0] : t == null ? null : String(t))
export function partsOf(conds, unknown = []) {
  const out = []
  for (const c of conds) {
    const a = c.args || []
    if (c.f === "object") out.push({ t: "obj", x: V(a[0]), k: String(a[1]).replace(/_/g, "-") })
    else if (c.f === "predicate") out.push({ t: "ev", e: V(a[0]), verb: String(a[1]).replace(/_/g, "-"), x: V(a[2]), y: V(a[3]), z: V(a[4]) })
    else if (c.f === "modifier_pp") out.push({ t: "mod", e: V(a[0]), prep: String(a[1]), y: V(a[2]) })
    else if (c.f === "relation") out.push({ t: "of", x: V(a[0]), y: V(a[2]) })
    else if (c.f === "query") out.push({ t: "query", x: V(a[0]), word: String(a[1]) })
    else unknown.push(c.f)
  }
  return out
}
const isVar = (x) => typeof x === "string" && x.startsWith("?")
export class Facts {
  constructor() { this.list = []; this.keys = new Map() }
  add(f, why) { const k = JSON.stringify(f); if (this.keys.has(k)) return false; this.keys.set(k, why); this.list.push(f); return true }
}
function unify(env, pat, val) {
  if (pat == null) return val == null ? env : null
  if (isVar(pat)) { if (pat in env) return env[pat] === val ? env : null; return { ...env, [pat]: val } }
  return pat === val ? env : null
}
function* match(F, parts, env) {
  if (!parts.length) { yield env; return }
  const [p, ...rest] = parts
  for (const f of F.list) {
    if (f.t !== p.t) continue
    let e = env
    for (const k of ["x", "y", "z", "e", "k", "verb", "prep"]) { if (!(k in p) && !(k in f)) continue; e = e && unify(e, p[k], f[k]) }
    if (e) yield* match(F, rest, e)
  }
}
let fresh = 0
const newNames = new Map()
export function apply(F, rules) {
  for (let changed = true; changed; ) {
    changed = false
    for (const r of rules) for (const env of [...match(F, r.if, {})]) {
      const e = { ...env }
      // a new thing in the "then" part is named by its rule and match, so the same match never makes it twice
      const tag = r.text + JSON.stringify(env)
      for (const p of r.then) for (const k of ["x", "y", "z", "e"]) if (isVar(p[k]) && !(p[k] in e)) e[p[k]] = (newNames.get(tag + p[k]) || newNames.set(tag + p[k], "new" + ++fresh).get(tag + p[k]))
      for (const p of r.then) {
        const f = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, isVar(v) ? e[v] : v]))
        if (F.add(f, { by: r.text })) changed = true
      }
    }
  }
  return F
}
export function rulesOf(wiki) {
  const out = []
  for (const p of Object.values(wiki.pages)) for (const s of p.sentences) if (s.drs) {
    const top = s.drs.args[1].find((c) => c.f === "=>")
    if (top) out.push({ text: s.text, if: partsOf(top.args[0].args[1]), then: partsOf(top.args[1].args[1]) })
  }
  return out
}
