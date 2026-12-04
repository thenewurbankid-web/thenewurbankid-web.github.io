---
title: Knowledge
kind: typedef
longname: Knowledge
description: What Bigger holds after reading.
---

# Knowledge

<SourceLink href="/bigger-rag/api/source/rag-js/#L28" label="rag.js:28" />

What Bigger holds after reading.

**Properties**

- `world` (Object) — Bigger's world (engine state) built from its lessons plus the lines it kept
- `pack` (Array.\<Object>) — the lines it kept, in order
- `report` (Array.\<Object>) — one row per line read: {line, from, para, kept, clash, saysBack, newWords, replaced, replacedBy, already}
- `told` (Array.\<string>) — the facts it holds, said back as sentences
- `school` (Set.\<string>) — facts it knew from its school lessons before reading

**Type**

`Object`
