---
title: Embed
kind: namespace
longname: Embed
description: "The standard RAG search, in the browser: embeddings (all-MiniLM-L6-v2 through transformers.js), cosine similarity, top k. Loaded only when the visitor asks for it (about 23 MB, cached by the browser). Until then RAG uses keyword search (BM25)."
---

# Embed

<SourceLink href="/bigger-rag/api/source/emb-js/#L6" label="emb.js:6" />

The standard RAG search, in the browser: embeddings (all-MiniLM-L6-v2 through transformers.js), cosine similarity, top k. Loaded only when the visitor asks for it (about 23 MB, cached by the browser). Until then RAG uses keyword search (BM25).

---

## Static Methods

<MemberHeading id="load" depth="3" name="load" sig="load(onProgress?: function): Promise.<void>" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/emb-js/#L18" sourceLabel="emb.js:18" />

Downloads and starts the embedding model once.

**Parameters**

- `onProgress` (function, optional) — fraction 0..1 and a status line

**Returns**

- `Promise.<void>`

<MemberHeading
  id="search"
  depth="3"
  name="search"
  sig="search(
	chunks: Array.<{id: number, text: string}>,
	question: string,
	k?: number,
): Promise.<Array.<{chunk: Object, score: number}>>"
/>

<MemberMeta badges="static,async" sourceHref="/bigger-rag/api/source/emb-js/#L38" sourceLabel="emb.js:38" />

The k passages closest in meaning to the question. Vectors are normalized, so the dot product is the cosine.

**Parameters**

- `chunks` (Array.\<{id: number, text: string}>) — the passages (one paragraph each)
- `question` (string)
- `k` (number, optional, default: `3`)

**Returns**

- `Promise.<Array.<{chunk: Object, score: number}>>`
