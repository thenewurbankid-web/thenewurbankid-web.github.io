---
title: Bigger
kind: namespace
longname: Bigger
description: "Bigger's engine as the page loads it (bigger.js, bundled from the engine repo, unchanged). The demo uses it only through these calls. The same functions sit behind the command-line door kb.ts: ask, tell, query, helper, words, teach, takeback."
---

# Bigger

<SourceLink href="/bigger-rag/api/source/docs-src/bigger-api-js/#L6" label="bigger-api.js:6" />

Bigger's engine as the page loads it (bigger.js, bundled from the engine repo, unchanged). The demo uses it only through these calls. The same functions sit behind the command-line door kb.ts: ask, tell, query, helper, words, teach, takeback.

---

## Static Methods

<MemberHeading
  id="buildworld"
  depth="3"
  name="buildWorld"
  sig="buildWorld(
	engine: Object,
	brain: Object,
	lessons: Array.<Object>,
	pack?: Array.<Object>,
): Object"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/docs-src/bigger-api-js/#L36" sourceLabel="bigger-api.js:36" />

Runs every lesson through the engine, then the pack (the user's lines) on top, as one story.

**Parameters**

- `engine` (Object)
- `brain` (Object)
- `lessons` (Array.\<Object>) — school lines
- `pack` (Array.\<Object>, optional) — the user's lines, each {line, source}

**Returns**

- `Object` — the world, and for each word the line that taught it

<MemberHeading
  id="askkb"
  depth="3"
  name="askKB"
  sig="askKB(
	engine: Object,
	brain: Object,
	world: Object,
	question: string,
	engineSource: string,
): Object"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/docs-src/bigger-api-js/#L47" sourceLabel="bigger-api.js:47" />

Asks Bigger one question. A question that uses a word Bigger doesn't hold gets a question back, never a guess.

**Parameters**

- `engine` (Object)
- `brain` (Object)
- `world` (Object) — from buildWorld
- `question` (string)
- `engineSource` (string)

**Returns**

- `Object`

<MemberHeading id="knows" depth="3" name="knows" sig="knows(W: Object): Object" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/docs-src/bigger-api-js/#L54" sourceLabel="bigger-api.js:54" />

Everything Bigger holds, as sentences: told (what lines said) and follows (what it works out by its chains, with because).

**Parameters**

- `W` (Object) — the world

**Returns**

- `Object` — follows items are {s, because}

<MemberHeading id="allowedwords" depth="3" name="allowedWords" sig="allowedWords(world: Object, engineSource: string): Set.<string>" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/docs-src/bigger-api-js/#L62" sourceLabel="bigger-api.js:62" />

The words a question may use: every word Bigger holds, with other names and forms.

**Parameters**

- `world` (Object)
- `engineSource` (string)

**Returns**

- `Set.<string>`

<MemberHeading
  id="queryhelper"
  depth="3"
  name="queryHelper"
  sig="queryHelper(
	world: Object,
	engineSource: string,
	question: string,
): Object"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/docs-src/bigger-api-js/#L62" sourceLabel="bigger-api.js:62" />

Query helper: marks the words of a question Bigger doesn't hold and offers the closest words it does hold.

**Parameters**

- `world` (Object)
- `engineSource` (string)
- `question` (string)

**Returns**

- `Object`

## Static Fields

<MemberHeading id="engine" depth="3" name="engine" sig="engine: Object" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/docs-src/bigger-api-js/#L14" sourceLabel="bigger-api.js:14" />

The engine: reads one line of English against a world. A statement is learned; a question is answered.

**Properties**

- `execute` (function) — reads one line: returns {did, said, why, asks, guesses, trace}
- `newWorld` (function) — an empty world

<MemberHeading id="brain" depth="3" name="brain" sig="brain: Object" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/docs-src/bigger-api-js/#L20" sourceLabel="bigger-api.js:20" />

The brain Bigger wakes with: letters, sounds, links and its built-in words.

<MemberHeading id="baselessons" depth="3" name="baseLessons" sig="baseLessons: Array.<Object>" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/docs-src/bigger-api-js/#L26" sourceLabel="bigger-api.js:26" />

Bigger's school lessons (preschool units and subjects), each {line, source}. Read before any user text.
