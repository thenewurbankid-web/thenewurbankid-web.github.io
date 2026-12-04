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
): Promise.<string>"
/>

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/llm-js/#L34" sourceLabel="llm.js:34" />

Loads a WebLLM model on the visitor's GPU (WebGPU). Downloaded once, cached by the browser. One load at a time: a second call while loading returns the same promise. If the GPU lacks 16-bit float shaders (shader-f16), the 32-bit build of the same model is loaded instead, since that is the most common cause of a failed load.

**Parameters**

- `model` (string) — e.g. "Qwen2.5-0.5B-Instruct-q4f16_1-MLC"
- `onProgress` (function, optional) — progress 0..1 and a status line

**Returns**

- `Promise.<string>` — the model id actually loaded

<MemberHeading
  id="answer"
  depth="3"
  name="answer"
  sig="answer(
	cfg: Object,
	passages: Array.<string>,
	question: string,
	mode?: 'generate' | 'rephrase',
	draft?: string,
	onText?: function,
): Promise.<{text: string, inTok: ?number, outTok: ?number, ms: number, sent: {system: string, user: string}}>"
/>

<MemberMeta badges="static,async" sourceHref="/bigger-rag/api/source/llm-js/#L114" sourceLabel="llm.js:114" />

The answer step, the same for both sides: one call with the same system prompt and the same template. Only the context differs: retrieved passages for RAG, Bigger's answer and facts for BRAG.

**Parameters**

- `cfg` (Object) — see `LLM.complete`
- `passages` (Array.\<string>) — what the model may use; nothing else
- `question` (string)
- `mode` ('generate' | 'rephrase', optional, default: `'generate'`) — generate: answer from the facts; rephrase: reword the side's own answer, using the facts only
- `draft` (string, optional, default: `null`) — the side's own answer (rephrase mode)
- `onText` (function, optional, default: `null`) — streaming callback

**Returns**

- `Promise.<{text: string, inTok: ?number, outTok: ?number, ms: number, sent: {system: string, user: string}}>` — sent = the exact prompt

<MemberHeading
  id="writetoenglish"
  depth="3"
  name="writeToEnglish"
  sig="writeToEnglish(
	cfg: Object,
	records: Array.<Object>,
): Promise.<{code: string, inTok: ?number, outTok: ?number, ms: number}>"
/>

<MemberMeta badges="static,async" sourceHref="/bigger-rag/api/source/llm-js/#L125" sourceLabel="llm.js:125" />

Asks the chosen LLM to write the To English function for a table. The code is only returned, never run here: the page shows it in the editable box and runs it in the sandbox when the visitor says so.

**Parameters**

- `cfg` (Object) — see `LLM.complete`
- `records` (Array.\<Object>) — the table rows (only the columns and 3 rows are sent)

**Returns**

- `Promise.<{code: string, inTok: ?number, outTok: ?number, ms: number}>`
