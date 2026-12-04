---
title: RagDemo
kind: namespace
longname: RagDemo
description: BRAG (Bigger RAG) demo, the page API. Everything runs in the browser.
---

# RagDemo

<SourceLink href="/bigger-rag/api/source/rag-js/#L9" label="rag.js:9" />

BRAG (Bigger RAG) demo, the page API. Everything runs in the browser.

---

## Static Methods

<MemberHeading id="index" depth="3" name="index" sig="index(chunks: Array.<Passage>): Index" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L48" sourceLabel="rag.js:48" />

Builds the BM25 index over the passages. Both RAG columns search this index.

**Parameters**

- `chunks` (Array.\<[Passage](/bigger-rag/api/passage)>) — passages from `RagDemo.chunksOf`

**Returns**

- [`Index`](/bigger-rag/api/index/)

<MemberHeading
  id="search"
  depth="3"
  name="search"
  sig="search(
	ix: Index,
	query: Array.<{term: string, weight: number}>,
	k?: number,
): Array.<Hit>"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L62" sourceLabel="rag.js:62" />

BM25 search. Returns the top passages for a weighted query.

**Parameters**

- `ix` ([Index](/bigger-rag/api/index/)) — the index
- `query` (Array.\<{term: string, weight: number}>) — stemmed terms with weights (Bigger's group words weigh 0.5)
- `k` (number, optional, default: `3`) — how many passages

**Returns**

- `Array.<`[`Hit`](/bigger-rag/api/hit)`>`

<MemberHeading
  id="read"
  depth="3"
  name="read"
  sig="read(
	found: Array.<Hit>,
	query: Array.<{term: string, weight: number}>,
): Object"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L78" sourceLabel="rag.js:78" />

The reader used when no LLM is chosen: the sentence, among the passages found, that shares the most query weight. The same reader serves every column.

**Parameters**

- `found` (Array.\<[Hit](/bigger-rag/api/hit)>) — passages
- `query` (Array.\<{term: string, weight: number}>)

**Returns**

- `Object`

<MemberHeading id="teach" depth="3" name="teach" sig="teach(paraText: string, chat?: Array.<string>): Knowledge" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L98" sourceLabel="rag.js:98" />

Bigger reads the paragraphs line by line, in order, then the chat lines, into its facts. A paragraph line that clashes with a held fact is held too and flagged; the engine notices the clash (step 23). A chat line wins over what it clashes with, and the paragraph lines behind the old fact are set aside.

**Parameters**

- `paraText` (string) — the paragraphs (a blank line starts a new passage)
- `chat` (Array.\<string>, optional, default: `[]`) — fact lines the user typed in the chat

**Returns**

- [`Knowledge`](/bigger-rag/api/knowledge)

<MemberHeading id="clashof" depth="3" name="clashOf" sig="clashOf(k0: Array.<string>, now: Array.<string>): Array.<Clash>" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L131" sourceLabel="rag.js:131" />

Whether reading a line changed a held fact. A clash is: a fact dropped, the same fact with another number, or can / can not flipped. Not a clash: a closer kind ("thing" to "person"), or a change explained by an action Bigger read ("gets 2 eggs").

**Parameters**

- `k0` (Array.\<string>) — facts held before (Bigger's told sentences)
- `now` (Array.\<string>) — facts held after

**Returns**

- `Array.<`[`Clash`](/bigger-rag/api/clash)`>` — null when nothing clashes

<MemberHeading id="check" depth="3" name="check" sig="check(kb: Knowledge, chunk: Passage): Object" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L158" sourceLabel="rag.js:158" />

Reads one passage on top of the facts and reports whether any of it clashes.

**Parameters**

- `kb` ([Knowledge](/bigger-rag/api/knowledge))
- `chunk` ([Passage](/bigger-rag/api/passage))

**Returns**

- `Object`

<MemberHeading
  id="widen"
  depth="3"
  name="widen"
  sig="widen(
	kb: Knowledge,
	question: string,
): Array.<{term: string, why: string}>"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L171" sourceLabel="rag.js:171" />

Bigger's groups widen a question: for each word, the kind it belongs to and the things of that kind.

**Parameters**

- `kb` ([Knowledge](/bigger-rag/api/knowledge))
- `question` (string)

**Returns**

- `Array.<{term: string, why: string}>` — e.g. {term: 'pig', why: 'pig is a animal'}

<MemberHeading id="plainrag" depth="3" name="plainRag" sig="plainRag(ix: Index, question: string): Object" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L189" sourceLabel="rag.js:189" />

Column 1, plain RAG: BM25 search, then the reader.

**Parameters**

- `ix` ([Index](/bigger-rag/api/index/))
- `question` (string)

**Returns**

- `Object` — tokens: what an LLM would read (characters / 4)

<MemberHeading id="biggerrag" depth="3" name="biggerRag" sig="biggerRag(ix: Index, kb: Knowledge, question: string): Object" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L204" sourceLabel="rag.js:204" />

Column 2, RAG + Bigger: Bigger answers if its facts hold the answer (CLEAR); otherwise it widens the query, the search runs, clashing passages are dropped, and words Bigger could not place must appear in what is kept, or the answer is "I don't know".

**Parameters**

- `ix` ([Index](/bigger-rag/api/index/))
- `kb` ([Knowledge](/bigger-rag/api/knowledge))
- `question` (string)

**Returns**

- `Object` — by: 'bigger' | 'rag', with answer, found, dropped, missing, tokens, ms

<MemberHeading id="sourceof" depth="3" name="sourceOf" sig="sourceOf(kb: Knowledge, f: Object): Object" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L233" sourceLabel="rag.js:233" />

Where a retrieved fact came from: a paragraph (with its number), the chat, Bigger's school lessons, or worked out (with its because).

**Parameters**

- `kb` ([Knowledge](/bigger-rag/api/knowledge))
- `f` (Object) — a fact {s, kind, because}

**Returns**

- `Object` — {kind, para, line, because}

<MemberHeading
  id="biggerretrieve"
  depth="3"
  name="biggerRetrieve"
  sig="biggerRetrieve(
	kb: Knowledge,
	question: string,
	k?: number,
): Object"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/rag-js/#L248" sourceLabel="rag.js:248" />

Column 3, BRAG: Bigger is the retriever. It retrieves from what it holds (told facts and what follows from them), ranked by the question's words and its groups, each with its source. It composes the answer when it can (no LLM); otherwise those fact lines are the augmentation the answer step reads.

**Parameters**

- `kb` ([Knowledge](/bigger-rag/api/knowledge))
- `question` (string)
- `k` (number, optional, default: `6`) — how many facts

**Returns**

- `Object` — by: 'bigger' | 'facts', with answer, because, facts (each with source), keptOut, extra, lines, missing, tokens, ms
