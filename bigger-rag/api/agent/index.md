---
title: Agent
kind: namespace
longname: Agent
description: "Claude in Chrome (or any agent that drives this page) as the visitor's LLM. A web page can not call the extension, so the page waits instead: each LLM step becomes a pending task; the agent reads it with the get_pending_llm_task tool and answers with submit_llm_answer. The answer then goes through the same checks as any model (the same closed-world prompt, the card picked by ID and filled by code). Presence: the page only knows an agent is here once it calls one of the page's tools. Nothing else is guessed."
---

# Agent

<SourceLink href="/bigger-rag/api/source/agent-js/#L9" label="agent.js:9" />

Claude in Chrome (or any agent that drives this page) as the visitor's LLM. A web page can not call the extension, so the page waits instead: each LLM step becomes a pending task; the agent reads it with the get_pending_llm_task tool and answers with submit_llm_answer. The answer then goes through the same checks as any model (the same closed-world prompt, the card picked by ID and filled by code). Presence: the page only knows an agent is here once it calls one of the page's tools. Nothing else is guessed.

---

## Static Methods

<MemberHeading id="ask" depth="3" name="ask" sig="ask()" />

<MemberMeta badges="static" sourceHref="/bigger-rag/api/source/agent-js/#L17" sourceLabel="agent.js:17" />

Ask the agent: resolves with its text when it answers, rejects after the timeout.
