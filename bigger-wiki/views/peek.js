// block: Screen
// On a phone the chat is its own tab. A step made on the page (a new line, a change, a removal, a Yes) gets its answer in
// the chat, and that same chat entry also shows here, over the page, so the answer is in sight where you pressed.
// It is drawn by the chat's own code from the same entry: Yes and No here are the same buttons as in the chat.
import { h } from "../h.js"
import { act } from "../actions.js"
import { chatLog } from "./chat.js"
// draw Bigger's newest answer over the page, with a way to open the whole chat or close it
export function peekSheet(s) {
  const entry = s.peek == null ? null : s.log[s.peek]
  if (!entry || s.panel === "chat") return []
  return [h("div.peekbar", h("span.small", "Bigger answered in the chat"),
      h("button.link", { "data-test-id": "peek-chat", on: { click: () => act.show("chat") } }, "Open chat"),
      h("button.link", { "data-test-id": "peek-close", on: { click: () => act.closePeek() } }, "Close")),
    ...chatLog({ ...s, log: [entry] })]
}
