---
title: LLM
kind: namespace
longname: LLM
description: "The answer step shared by all columns: no LLM, WebLLM in the browser, or the visitor's own API."
---

# LLM

<SourceLink href="/bigger-rag/api/source/llm-js/#L11" label="llm.js:11" />

The answer step shared by all columns: no LLM, WebLLM in the browser, or the visitor's own API.

---

## Static Methods

<MemberHeading
  id="loadwebllm"
  depth="3"
  name="loadWebLLM"
  sig="loadWebLLM(
	model: string,
	onProgress?: function,
): Promise.<Object>"
/>

<MemberMeta badges="static,async" sourceHref="/bigger-rag/api/source/llm-js/#L25" sourceLabel="llm.js:25" />

Loads a WebLLM model on the visitor's GPU (WebGPU). Downloaded once, cached by the browser.

**Parameters**

- `model` (string) — e.g. "Qwen2.5-1.5B-Instruct-q4f16_1-MLC"
- `onProgress` (function, optional) — progress 0..1 and a status line

**Returns**

- `Promise.<Object>` — the WebLLM engine

<MemberHeading
  id="answer"
  depth="3"
  name="answer"
  sig="answer(
	cfg: Object,
	passages: Array.<string>,
	question: string,
): Promise.<{text: string, inTok: ?number, outTok: ?number, ms: number}>"
/>

<MemberMeta badges="static,async" sourceHref="/bigger-rag/api/source/llm-js/#L42" sourceLabel="llm.js:42" />

The answer step: one call to the chosen LLM with the system prompt, the passages (or fact lines) and the question.

**Parameters**

- `cfg` (Object) — {kind: 'webllm' | 'openai' | 'anthropic', model, base, key, onProgress}
- `passages` (Array.\<string>) — what the model may use; nothing else
- `question` (string)

**Returns**

- `Promise.<{text: string, inTok: ?number, outTok: ?number, ms: number}>` — real token usage as the provider reports it
