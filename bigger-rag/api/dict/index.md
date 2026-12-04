---
title: Dict
kind: namespace
longname: Dict
description: "The web dictionary: when a word is new to Bigger, look it up. A synonym made of words Bigger knows becomes ONE line \"<word> means <synonym>.\"; the source's definition is kept as it was written, with its source, and shown only when Bigger does not know. Sources, tried in order: dictionaryapi.dev (free, no key), then Wiktionary's definition API (origin allowed). The line is only offered; the page marks it unconfirmed until the visitor accepts it."
---

# Dict

<SourceLink href="/bigger-rag/api/source/dict-js/#L8" label="dict.js:8" />

The web dictionary: when a word is new to Bigger, look it up. A synonym made of words Bigger knows becomes ONE line "\<word> means \<synonym>."; the source's definition is kept as it was written, with its source, and shown only when Bigger does not know. Sources, tried in order: dictionaryapi.dev (free, no key), then Wiktionary's definition API (origin allowed). The line is only offered; the page marks it unconfirmed until the visitor accepts it.

---

## Static Methods

<MemberHeading id="candidates" depth="3" name="candidates" sig="candidates()" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/dict-js/#L27" sourceLabel="dict.js:27" />

Synonyms only, made of plain words: a synonym can stand in for the word ("purchase" -> "buy"). The head of a definition can not ("rain" is not "water", "snow" is not "from"), so definitions are never turned into synonyms.

<MemberHeading id="definitionof" depth="3" name="definitionOf" sig="definitionOf()" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/dict-js/#L33" sourceLabel="dict.js:33" />

The definition to keep, as the source wrote it: the first one that does not use the word itself ("To have rain fall" says nothing new).
