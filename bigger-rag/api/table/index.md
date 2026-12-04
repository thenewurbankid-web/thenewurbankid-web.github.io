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

<MemberHeading id="coltype" depth="3" name="colType" sig="colType(col: string, i: number, values: Array): string" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/table-js/#L65" sourceLabel="table.js:65" />

A column's type, read from its name and values: pk (first \*id column), fk (other \*id column), number, date, enum, text.

**Parameters**

- `col` (string) — column name
- `i` (number) — column position
- `values` (Array) — the column's values

**Returns**

- `string`

<MemberHeading id="starter" depth="3" name="starter" sig="starter(records: Array.<Object>): string" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/table-js/#L81" sourceLabel="table.js:81" />

Starter code for any table, written by code (no LLM): one sentence per column, picked by the column's type. A foreign key into the same table becomes a join ("Orion is a laptop."). The visitor edits the words.

**Parameters**

- `records` (Array.\<Object>)

**Returns**

- `string` — source of (rows) => string

<MemberHeading
  id="download"
  depth="3"
  name="download"
  sig="download(
	records: Array.<Object>,
	filename?: string,
	sheet?: string,
): Promise.<{file: string, rows: number}>"
/>

<MemberMeta badges="static,async" sourceHref="/bigger-rag/api/source/table-js/#L126" sourceLabel="table.js:126" />

Saves rows as an Excel file (.xlsx), made in the browser with SheetJS. Upload it back after editing.

**Parameters**

- `records` (Array.\<Object>)
- `filename` (string, optional, default: `'table.xlsx'`)
- `sheet` (string, optional, default: `'table'`)

**Returns**

- `Promise.<{file: string, rows: number}>`
