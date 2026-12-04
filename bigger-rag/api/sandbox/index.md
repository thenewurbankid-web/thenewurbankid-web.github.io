---
title: Sandbox
kind: namespace
longname: Sandbox
description: "Static code doing the labour: user JS that runs in the browser, sandboxed in a Web Worker (no page, no DOM, 2 s limit). Two uses: JSON records -> English paragraphs, and a transform on each BRAG result."
---

# Sandbox

<SourceLink href="/bigger-rag/api/source/data-js/#L6" label="data.js:6" />

Static code doing the labour: user JS that runs in the browser, sandboxed in a Web Worker (no page, no DOM, 2 s limit). Two uses: JSON records -> English paragraphs, and a transform on each BRAG result.

---

## Static Methods

<MemberHeading
  id="run"
  depth="3"
  name="run"
  sig="run(
	code: string,
	input: *,
	ms?: number,
): Promise.<{ok: boolean, r: *, e: ?string, ms: number}>"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/data-js/#L19" sourceLabel="data.js:19" />

Runs a JS function (given as source text) on an input, in a fresh Web Worker.

**Parameters**

- `code` (string) — source of a function, e.g. "(records) => ..."
- `input` (\*) — any structured-cloneable value
- `ms` (number, optional, default: `2000`) — time limit

**Returns**

- `Promise.<{ok: boolean, r: *, e: ?string, ms: number}>`
