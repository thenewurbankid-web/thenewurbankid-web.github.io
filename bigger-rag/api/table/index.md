---
title: Table
kind: namespace
longname: Table
description: Reads an uploaded table into JSON records, in the browser. Nothing is uploaded anywhere. CSV is read by the small parser here; Excel (.xlsx, .xls, .ods) by SheetJS, loaded from its own CDN the first time.
---

# Table

<SourceLink href="/bigger-rag/api/source/table-js/#L6" label="table.js:6" />

Reads an uploaded table into JSON records, in the browser. Nothing is uploaded anywhere. CSV is read by the small parser here; Excel (.xlsx, .xls, .ods) by SheetJS, loaded from its own CDN the first time.

---

## Static Methods

<MemberHeading id="csvrows" depth="3" name="csvRows" sig="csvRows(text: string): Array.<Array.<string>>" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/table-js/#L16" sourceLabel="table.js:16" />

Splits CSV text into rows of cells. Handles quotes, doubled quotes, commas and newlines inside quotes.

**Parameters**

- `text` (string)

**Returns**

- `Array.<Array.<string>>`

<MemberHeading
  id="read"
  depth="3"
  name="read"
  sig="read(
	name: string,
	bytes: ArrayBuffer,
): Promise.<{records: Array.<Object>, sheet: ?string, cut: number}>"
/>

<MemberMeta badges="static,async" sourceHref="/bigger-rag/api/source/table-js/#L42" sourceLabel="table.js:42" />

Reads a CSV or Excel file into records (first sheet, first row as header, at most 200 rows).

**Parameters**

- `name` (string) — file name; the extension picks the reader
- `bytes` (ArrayBuffer) — file contents

**Returns**

- `Promise.<{records: Array.<Object>, sheet: ?string, cut: number}>` — cut = rows left out over the limit

<MemberHeading id="starter" depth="3" name="starter" sig="starter(records: Array.<Object>): string" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/table-js/#L63" sourceLabel="table.js:63" />

A To English function to start from, written by code (no LLM): the first column names the row, every other column becomes "The column of name is value."

**Parameters**

- `records` (Array.\<Object>)

**Returns**

- `string` — source of (records) => string
