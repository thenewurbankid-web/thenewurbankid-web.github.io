---
title: BRAG
kind: namespace
longname: BRAG
description: "Page tools for browser agents (Claude in Chrome, any WebMCP client, or a script). One table of tools, three ways in: WebMCP: registered with navigator.modelContext when the browser has it. window.BRAG.<tool>(input): the same tools as plain async functions. The page itself: every input has a label and a data-testid. Every tool takes one JSON object and resolves to plain JSON. The full list with inputs is in the spec, section 7.4."
---

# BRAG

<SourceLink href="/bigger-rag/api/source/tools-js/#L14" label="tools.js:14" />

Page tools for browser agents (Claude in Chrome, any WebMCP client, or a script).

One table of tools, three ways in:

- WebMCP: registered with navigator.modelContext when the browser has it.
- window.BRAG.\<tool>(input): the same tools as plain async functions.
- The page itself: every input has a label and a data-testid.

Every tool takes one JSON object and resolves to plain JSON. The full list with inputs is in the spec, section 7.4.

**Example**

```js
await BRAG.load_sample({ id: 'pets' });
const r = await BRAG.ask({ question: 'Where is Rover?' }); // r.plain, r.guard, r.brag (answer, facts with sources, keptOut)
```

---

## Static Fields

<MemberHeading id="tools" depth="3" name="tools" sig="tools: Array.<BRAG.Tool>" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/tools-js/#L67" sourceLabel="tools.js:67" />

The tool list without the code: what an agent reads to see what it can call.

## Other

<MemberHeading id="tool" depth="3" name="Tool" sig="Tool: Object" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/tools-js/#L22" sourceLabel="tools.js:22" />

One page tool.

**Properties**

- `name` (string) — tool name, e.g. "ask"
- `description` (string) — what it does, for the agent
- `inputSchema` (Object) — JSON Schema of its one input object
