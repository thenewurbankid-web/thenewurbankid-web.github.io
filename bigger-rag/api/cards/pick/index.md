---
title: Pick
kind: typedef
longname: Cards.Pick
description: "The pick: what an answerer returns."
---

# Pick

<SourceLink href="/bigger-rag/api/source/cards-js/#L18" label="cards.js:18" />

The pick: what an answerer returns.

**Properties**

- `answer` (string) — one short sentence
- `card` (string) — "entity" (one or two things), "list" (several matches) or "count" (a number)
- `ids` (Array.\<string>) — row IDs, as written in \[brackets] in the facts
- `fields` (Array.\<string>) — column names that support the answer (only those)

**Type**

`Object`
