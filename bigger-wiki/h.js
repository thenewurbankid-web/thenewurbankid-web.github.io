// block: Screen
// h("tag.class", {attrs, on:{click}}, ...children): builds elements; text is always text, never HTML

// make one page element with its class, settings, presses and children
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split(".")
  const el = document.createElement(name)
  if (cls.length) el.className = cls.join(" ")
  if (props && (typeof props !== "object" || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null }
  for (const [k, v] of Object.entries(props || {})) {
    if (k === "on") for (const [e, f] of Object.entries(v)) el.addEventListener(e, f)
    else if (v === false || v == null) continue
    else if (k in el && typeof v !== "string") el[k] = v
    else el.setAttribute(k, v === true ? "" : v)
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k))
  return el
}
