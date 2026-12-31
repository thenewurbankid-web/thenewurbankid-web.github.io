// block: Adapter
// in: an engine4 wiki (emptyWiki() from engine4/src/wiki.mjs) and its dump / out: the wiki's pages in the screen's shape,
// and a follower that hands the screen new pages on every real change of the wiki (one per change, none on a failed one)
// The screen's link to engine4's Wiki store. It only reshapes what the engine gives; it writes no page or line itself.

// one engine4 page as the screen draws it: the word, its type, its lines with their code
export const pageOf = (p) => ({ word: p.forms.find((f) => f) ?? "", id: p.id, forms: p.forms, roles: [{ kind: p.type }], aceWiki: p.aceWiki,
  lines: p.lines.map((l) => ({ line: l.text, id: l.id, kind: l.kind, js: l.code?.js })) })
// every page of the wiki, in the screen's shape
export const pagesOf = (dump, W) => dump(W).map(pageOf)
// call onPages with the new pages and the change event each time the wiki really changes; gives back a stop
export function follow(W, dump, onPages) {
  // the first value is the wiki as it is now, not a change, so it is skipped
  let first = true
  return W.change.subscribe((event) => { if (first) { first = false; return } onPages(pagesOf(dump, W), event) })
}
