---
title: Dict
kind: namespace
longname: Dict
description: "The web dictionary: when a word is new to Bigger, look it up and turn the entry into ONE plain line Bigger can read, \"<word> means .\". Nothing is copied: only a pointer from the new word to a known one. Sources, tried in order: dictionaryapi.dev (free, no key), then Wiktionary's definition API (origin allowed). The line is only offered; the page marks it unconfirmed until the visitor accepts it."
---

# Dict

<SourceLink href="/bigger-rag/api/source/dict-js/#L8" label="dict.js:8" />

The web dictionary: when a word is new to Bigger, look it up and turn the entry into ONE plain line Bigger can read, "\<word> means [.". Nothing is copied: only a pointer from the new word to a known one. Sources, tried in order: dictionaryapi.dev (free, no key), then Wiktionary's definition API (origin allowed). The line is only offered; the page marks it unconfirmed until the visitor accepts it.]()

---

## Static Methods

<MemberHeading id="candidates" depth="3" name="candidates" sig="candidates()" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/dict-js/#L27" sourceLabel="dict.js:27" />

Candidate meanings, best first: synonyms, then the head of each definition, as a pair and word by word ("Condensed water falling from a cloud" -> "condensed water", "condensed", "water", "falling"). A definition that uses the word itself is skipped.

<MemberHeading
  id="lookup"
  depth="3"
  name="lookup"
  sig="lookup(
	word: string,
	knows,
	get,
): Promise.<{word: string, line: (string|null), means: (string|null), source: (string|null), url: (string|null), tried: Array.<string>, definition: (string|null)}>"
/>

<MemberMeta badges="static,async" sourceHref="/bigger-rag/api/source/dict-js/#L44" sourceLabel="dict.js:44" />

Look a word up and pick the first meaning made only of words Bigger knows.

**Parameters**

- `word` (string) — the new word
- `knows`
- `get`

**Returns**

- `Promise.<{word: string, line: (string|null), means: (string|null), source: (string|null), url: (string|null), tried: Array.<string>, definition: (string|null)}>`
