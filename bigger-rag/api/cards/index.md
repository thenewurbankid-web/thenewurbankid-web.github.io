---
title: Cards
kind: namespace
longname: Cards
description: "Replies as UI components, filled by code. The contract is a PICK, not values: whoever answers (the LLM on either side, or BRAG direct's code) only picks the card, the row IDs and the field names. fill() then reads the values from the table by ID, so a value on a card is always the table's own value. A picked ID or field that is not in the table is shown as an error, never drawn as a value."
---

# Cards

<SourceLink href="/bigger-rag/api/source/cards-js/#L8" label="cards.js:8" />

Replies as UI components, filled by code. The contract is a PICK, not values: whoever answers (the LLM on either side, or BRAG direct's code) only picks the card, the row IDs and the field names. fill() then reads the values from the table by ID, so a value on a card is always the table's own value. A picked ID or field that is not in the table is shown as an error, never drawn as a value.

---

## Static Methods

<MemberHeading id="idsin" depth="3" name="idsIn" sig="idsIn(text: string, rows: Array.<Object>): Array.<string>" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/cards-js/#L37" sourceLabel="cards.js:37" />

The row IDs a sentence is about: every row whose name appears in it as whole words. Used on BOTH sides, so RAG's passages and Bigger's facts carry IDs the same way.

**Parameters**

- `text` (string)
- `rows` (Array.\<Object>)

**Returns**

- `Array.<string>`

<MemberHeading id="tag" depth="3" name="tag" sig="tag(facts: Array.<string>, rows: Array.<Object>): Array.<string>" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/cards-js/#L51" sourceLabel="cards.js:51" />

Prefixes each fact with the IDs it mentions: "\[A-105] Atlas is a server."

**Parameters**

- `facts` (Array.\<string>)
- `rows` (Array.\<Object>)

**Returns**

- `Array.<string>`

<MemberHeading id="rules" depth="3" name="rules" sig="rules(rows: Array.<Object>): string" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/cards-js/#L59" sourceLabel="cards.js:59" />

The rules the LLM gets with its facts: the same on both sides.

**Parameters**

- `rows` (Array.\<Object>)

**Returns**

- `string`

<MemberHeading id="parse" depth="3" name="parse" sig="parse(text: string): Object" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/cards-js/#L67" sourceLabel="cards.js:67" />

Reads a pick out of LLM text (it may wrap the JSON in prose or a code fence).

**Parameters**

- `text` (string)

**Returns**

- `Object`

<MemberHeading
  id="fill"
  depth="3"
  name="fill"
  sig="fill(
	pick: Cards.Pick,
	rows: Array.<Object>,
	offered?: Array.<string>,
): Object"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/cards-js/#L83" sourceLabel="cards.js:83" />

Fills a pick from the table. Values come only from the rows; what does not exist is reported.

**Parameters**

- `pick` ([Cards.Pick](/bigger-rag/api/cards#pick))
- `rows` (Array.\<Object>)
- `offered` (Array.\<string>, optional, default: `null`) — IDs the answerer was given in its facts (a picked ID outside them is flagged)

**Returns**

- `Object`

<MemberHeading
  id="pickbycode"
  depth="3"
  name="pickByCode"
  sig="pickByCode(
	r: Object,
	answer: string,
	question: string,
	rows: Array.<Object>,
): Cards.Pick"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/cards-js/#L107" sourceLabel="cards.js:107" />

BRAG direct's pick, made by code from Bigger's result: the rows on its reasoning chain (or named in the answer), and the fields whose value is in that chain or whose name is in the question.

**Parameters**

- `r` (Object) — biggerRetrieve() result
- `answer` (string) — the worded answer
- `question` (string)
- `rows` (Array.\<Object>)

**Returns**

- [`Cards.Pick`](/bigger-rag/api/cards#pick)

<MemberHeading
  id="render"
  depth="3"
  name="render"
  sig="render(
	filled: Object,
	onPick: function,
	path?: Array.<string>,
): HTMLElement"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/cards-js/#L129" sourceLabel="cards.js:129" />

Draws a filled card. Clicking a thing or a field calls onPick(rowIndex, column) so the page can show the cell.

**Parameters**

- `filled` (Object) — from fill()
- `onPick` (function)
- `path` (Array.\<string>, optional) — the reasoning chain, drawn as steps

**Returns**

- `HTMLElement`

## Other

<MemberHeading id="pick" depth="3" name="Pick" sig="Pick: Object" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/cards-js/#L18" sourceLabel="cards.js:18" />

The pick: what an answerer returns.

**Properties**

- `answer` (string) — one short sentence
- `card` (string) — "entity" (one or two things), "list" (several matches) or "count" (a number)
- `ids` (Array.\<string>) — row IDs, as written in \[brackets] in the facts
- `fields` (Array.\<string>) — column names that support the answer (only those)
