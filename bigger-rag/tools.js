/**
 * Page tools for browser agents (Claude in Chrome, any WebMCP client, or a script).
 *
 * One table of tools, three ways in:
 *  - WebMCP: registered with navigator.modelContext when the browser has it.
 *  - window.BRAG.<tool>(input): the same tools as plain async functions.
 *  - The page itself: every input has a label and a data-testid.
 *
 * Every tool takes one JSON object and resolves to plain JSON. The full list with inputs is in the spec, section 7.4.
 * @namespace BRAG
 * @example await BRAG.load_sample({ id: 'pets' });
 * const r = await BRAG.ask({ question: 'Where is Rover?' }); // r.plain, r.guard, r.brag (answer, facts with sources, keptOut)
 */
/**
 * One page tool.
 * @typedef {Object} Tool
 * @memberof BRAG
 * @property {string} name tool name, e.g. "ask"
 * @property {string} description what it does, for the agent
 * @property {Object} inputSchema JSON Schema of its one input object
 */
(() => {
  const str = (description) => ({ type: 'string', description });
  const obj = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

  const TOOLS = [
    { name: 'list_samples', description: 'List the examples (search, handbook, assets) and their test questions.', inputSchema: obj(), run: (_, a) => a.samples() },
    { name: 'load_sample', description: 'Load an example (its table, To English code, sentences and Bigger\'s facts; clears the chat score). The BRAG subject stays as it is.', inputSchema: obj({ id: str('Example id from list_samples: "search", "handbook" or "assets".') }, ['id']), run: (i, a) => a.pickSample(i.id) },
    { name: 'get_paragraphs', description: 'Read the paragraphs box: the only source both RAG and Bigger use.', inputSchema: obj(), run: (_, a) => ({ paragraphs: a.getParagraphs() }) },
    { name: 'set_paragraphs', description: 'Replace the paragraphs (blank line between paragraphs). Bigger re-reads them; clashing lines are both held and flagged. Clears chat facts and the score.', inputSchema: obj({ text: str('The new paragraphs.') }, ['text']), run: (i, a) => a.setParagraphs(i.text) },
    { name: 'reread_paragraphs', description: 'Re-read the paragraphs box as it is now and reset the score.', inputSchema: obj(), run: (_, a) => a.reread() },
    { name: 'get_facts', description: 'Read-only list of every line Bigger read: where it came from, whether it was learned, clashes, and what Bigger says back.', inputSchema: obj(), run: (_, a) => a.facts() },
    { name: 'ask', description: 'Ask: a question ("Where is Drizzle?", "?" optional) or a request ("List the coats in the loft", "Find Drizzle"), read by the BRAG subject\'s listening lines; a request is never taught. Both sides retrieve facts (RAG: passages from search; BRAG: facts Bigger finds by logic), then the same answer step runs. Returns rag (facts, answer, LLM prompt), brag (facts with sources, answer, LLM prompt) and brag.direct (Bigger\'s own answer, no LLM, worded by the answering subject).', inputSchema: obj({ question: str('A question, or a request such as "Show the coats in the loft."') }, ['question']), run: (i, a) => a.ask(i.question) },
    { name: 'tell', description: 'The chat\'s Tell mode: teach Bigger a fact in plain English. It replaces clashing paragraph lines and is marked "from chat".', inputSchema: obj({ fact: str('One short sentence, e.g. "Rover is a cat."') }, ['fact']), run: (i, a) => a.tell(i.fact) },
    { name: 'list_chat_facts', description: 'List the facts told in the chat (the only facts that can be deleted).', inputSchema: obj(), run: (_, a) => a.chatFacts() },
    { name: 'delete_chat_fact', description: 'Delete one fact told in the chat; Bigger re-reads the paragraphs without it.', inputSchema: obj({ fact: str('The fact as listed by list_chat_facts.') }, ['fact']), run: (i, a) => a.deleteChatFact(i.fact) },
    { name: 'get_data', description: 'Read the JSON records behind the data table (null if the box is not valid JSON).', inputSchema: obj(), run: (_, a) => ({ records: a.getData() }) },
    { name: 'set_data', description: 'Replace the JSON records behind the data table.', inputSchema: obj({ records: { type: 'array', items: { type: 'object' }, description: 'Array of flat records.' } }, ['records']), run: (i, a) => a.setData(i.records) },
    { name: 'upload_table', description: 'Load a CSV or Excel file into the data table (first sheet, first row as header, at most 200 rows). Read in the browser; nothing is uploaded. Give CSV as text, or any file as base64.', inputSchema: obj({ filename: str('File name; the extension picks the reader, e.g. "pets.csv" or "stock.xlsx".'), text: str('CSV or TSV text.'), base64: str('The file as base64 (for .xlsx, .xls, .ods).') }, ['filename']), run: (i, a) => a.uploadTable(i.filename, i.base64 ? Uint8Array.from(atob(i.base64), (c) => c.charCodeAt(0)).buffer : new TextEncoder().encode(i.text ?? '').buffer) },
    { name: 'download_table_excel', description: 'Save the current table as an Excel file (.xlsx) made in the browser, so it can be edited and uploaded back with upload_table.', inputSchema: obj(), run: (_, a) => a.downloadTable() },
    { name: 'write_to_english_code', description: 'Fill the To English box with code for the loaded table: written by the LLM chosen under "Answer with" ("llm"), or starter code written from the columns and their types, no LLM ("starter"). It is shown, not run; call run_to_english to run it.', inputSchema: obj({ with: { type: 'string', enum: ['llm', 'starter'] } }, ['with']), run: (i, a) => a.writeToEnglishCode(i.with) },
    { name: 'show_data_as', description: 'Switch the data section between the table view and the JSON view.', inputSchema: obj({ view: { type: 'string', enum: ['table', 'json'] } }, ['view']), run: (i, a) => a.showData(i.view) },
    { name: 'get_to_english_code', description: 'Read the JS that turns the JSON records into English paragraphs.', inputSchema: obj(), run: (_, a) => ({ code: a.getToEnglishCode() }) },
    { name: 'set_to_english_code', description: 'Set the JS that turns records into English. Must be one function: (records) => text. Runs in a sandboxed Worker with a 2 s limit.', inputSchema: obj({ code: str('e.g. (records) => records.map((r) => `${r.name} is a ${r.is}.`).join("\\n\\n")') }, ['code']), run: (i, a) => a.setToEnglishCode(i.code) },
    { name: 'run_to_english', description: 'Run the To English JS on the records, fill the paragraphs with the result, and have Bigger re-read them.', inputSchema: obj(), run: (_, a) => a.runToEnglish() },
    { name: 'get_everyday_basics', description: 'Read the Everyday basics subject (read before the BRAG subject, by every example): lines like "Cant means can not.", "When asked tell me X, I hear X.", "When asked why X, I give my reasons." Returns the text and any lines Bigger could not read.', inputSchema: obj(), run: (_, a) => a.getBasics() },
    { name: 'set_everyday_basics', description: 'Replace the Everyday basics text. Shapes Bigger reads: "<word> means <words>.", "When asked <words> X, I hear X.", "When asked <word> X, I give my reasons.", "A line that starts with <word> or <word> is a request.", "When a word is new to me, I answer without it and say so." Returns the lines it could not read.', inputSchema: obj({ text: str('the whole basics text, one line per rule') }, ['text']), run: ({ text }, a) => a.setBasics(text) },
    { name: 'get_answering_subject', description: 'Read the BRAG subject (one for every example): the plain lines that word Bigger\'s direct answer ("When I was not told, I say I don\'t know.") and its mode (ask or understand).', inputSchema: obj(), run: (_, a) => a.getSubject() },
    { name: 'set_answering_subject', description: 'Replace the BRAG subject text (used by every example). One rule per line: "When <I was not told | nobody told me what someone is | two lines clash | a name does not fit | someone was only told about>, I <say I don\'t know | say no | ask | ask which is right | ask if it is another one>." plus "When unsure, I ask." or "When unsure, I just understand." Returns the rules read and any line it could not read.', inputSchema: obj({ text: str('The subject, one line per rule.') }, ['text']), run: (i, a) => a.setSubject(i.text) },
    { name: 'get_transform_code', description: 'Read the JS that transforms each BRAG result.', inputSchema: obj(), run: (_, a) => ({ code: a.getTransformCode() }) },
    { name: 'set_transform_code', description: 'Set the JS that transforms each BRAG result. One function: (result) => any. Sandboxed, 2 s limit.', inputSchema: obj({ code: str('e.g. (r) => ({ answer: r.brag.answer, sources: r.brag.facts.map((f) => f.source) })') }, ['code']), run: (i, a) => a.setTransformCode(i.code) },
    { name: 'set_transform_enabled', description: 'Turn the transform on or off for later questions.', inputSchema: obj({ on: { type: 'boolean' } }, ['on']), run: (i, a) => a.setTransformOn(i.on) },
    { name: 'run_transform', description: 'Run the transform JS now on the last question\'s result (or on a result you pass).', inputSchema: obj({ result: { type: 'object', description: 'Optional. Defaults to the last result.' } }), run: (i, a) => a.runTransform(i.result) },
    { name: 'get_last_result', description: 'The last question\'s full result: the facts and answers of RAG and BRAG, BRAG with no LLM, and the prompts sent.', inputSchema: obj(), run: (_, a) => a.getLast() },
    { name: 'get_score', description: 'Running score: rag, ret (BRAG with the answer step) and dir (BRAG direct, no LLM): asked, right, wrong, missed, tokens, time.', inputSchema: obj(), run: (_, a) => a.getScore() },
    { name: 'set_answer_with', description: 'Choose the LLM for the RAG + LLM and BRAG + LLM windows: "none" (no LLM), "openai" (any OpenAI-compatible API), "anthropic", or "webllm" (experimental in-browser model; call load_webllm first, turns never wait for it). Mode "rephrase" rewords each side\'s own answer from its facts; "generate" answers from the facts. A key stays in this browser only.', inputSchema: obj({ kind: { type: 'string', enum: ['none', 'webllm', 'openai', 'anthropic'] }, mode: { type: 'string', enum: ['rephrase', 'generate'] }, webllmModel: str('Optional WebLLM model id.'), base: str('Optional API base URL (openai kind).'), model: str('Optional API model name.'), key: str('Optional API key; kept in this page only.') }, ['kind']), run: (i, a) => a.setAnswerWith(i) },
    { name: 'set_rag_search', description: 'Choose RAG\'s search: "keyword" (BM25, instant) or "embeddings" (all-MiniLM-L6-v2 in the browser, cosine, top 3; downloads about 23 MB once). Turns never wait for the download.', inputSchema: obj({ search: { type: 'string', enum: ['keyword', 'embeddings'] } }, ['search']), run: (i, a) => a.setRagSearch(i.search) },
    { name: 'load_webllm', description: 'Download and start the chosen WebLLM model (needs WebGPU; can take minutes the first time).', inputSchema: obj(), run: (_, a) => a.loadWebLLM() },
  ];

  const app = () => { if (!window.BRAGApp) throw new Error('The page is still loading.'); return window.BRAGApp; };
  const call = async (t, input) => t.run(input ?? {}, app());

  /**
   * The tool list without the code: what an agent reads to see what it can call.
   * @name tools
   * @memberof BRAG
   * @type {Array.<BRAG.Tool>}
   */
  const BRAG = { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) };
  for (const t of TOOLS) BRAG[t.name] = (input) => call(t, input);
  window.BRAG = BRAG;

  /* WebMCP: register when the browser offers navigator.modelContext */
  const mc = navigator.modelContext;
  if (mc) {
    const defs = TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema,
      execute: async (input) => { try { const r = await call(t, input); return { content: [{ type: 'text', text: JSON.stringify(r ?? null) }] }; } catch (e) { return { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true }; } } }));
    try { if (mc.provideContext) mc.provideContext({ tools: defs }); else for (const d of defs) mc.registerTool(d); BRAG.webmcp = true; } catch (e) { console.warn('WebMCP registration failed:', e); BRAG.webmcp = false; }
  } else BRAG.webmcp = false;
})();
