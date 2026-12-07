/* One door: the page gives Bigger tools (the 4B, Wikipedia) and shows what happens. Every decision is a lesson line that Bigger's respond runs. */
(() => {
  const B = globalThis.Bigger, L = window.LLM, $ = (id) => document.getElementById(id);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  let base = null, chat = null, files = {}, modelReady = false, busy = false;

  /* ---------- tools ---------- */
  const SHOTS = 'Question: Is "Rex" a word? Answer: The word "Rex" is a name.\nQuestion: What kind of word is "happy"? Answer: The word "happy" is an adjective.\nQuestion: What is a puppy? Answer: A puppy is a young dog.\nQuestion: What is Paris? Answer: Paris is a city.\n';
  const clean = (t) => String(t ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/<\/?think>/g, '').trim();
  const nothing = /i (don't|do not) know|not sure|unknown|no information/i;
  async function ask4B(system, user, max, live) { if (!modelReady) return null; const r = await L.complete({ kind: 'webllm', model: $('model').value }, system, `${user}${/Qwen3/.test($('model').value) ? ' /no_think' : ''}`, max, (t) => live?.(clean(t))); return clean(r.text); }
  const helpers = (view) => ({
    model: async (q, _notes, page) => { if (!page && !view.hold) view.group(); try {
      if (page) { if (!view.hold) view.group(); view.tool(`I ask the model to write the page as short lines.`); const t = await ask4B('Rewrite the text as 3 to 8 very short English sentences, one fact each. Use ONLY these shapes: "X is a Y." / "X is in Y." / "X can V." / "X has N Y." For a member of a group, write "RZA is in Wutang." Write the plain kind with no describing word before it: "Wutang is a group.", not "Wutang is a hip hop group." Leave out names of two or more words. Use the plain name without "The", and the same name each time. Only facts from the text.', `Text: ${page.slice(0, 1500)}\nSentences:`, 200, (s) => view.live(`The model writes: ${s}`)); view.tool(t ? `The model wrote: ${t.replace(/\n/g, ' ')}` : 'The model wrote nothing.'); return t && !nothing.test(t) ? t.replace(/\n/g, ' ') : null; }
      if (!modelReady) { view.tool('No model is loaded, so the model can not answer.'); return null; }
      view.tool(`I ask the model: ${q}`); const t = await ask4B(`Answer with one or two very short, simple English sentences. Use the forms of the examples. Write the plain kind with no describing word before it ("Wutang is a group.", not "Wutang is a hip hop group."). If you do not know, say "I don't know".\n${SHOTS}`, `Question: ${q} Answer:`, 90, (s) => view.live(`The model says: ${s}`)); const line = t?.split('\n')[0] ?? ''; view.tool(line ? `The model said: ${line}` : 'The model said nothing.'); return line && !nothing.test(line) ? line : null;
    } catch (e) { view.tool(`The model failed: ${e.message}`); return null; } },
    /* the web as a tool: find the page, then have the model write it as short lines (without a model, the page's first sentences) */
    web: async (q) => { view.group(); view.hold = true; const page = await helpers(view).page(q); if (!page) return null; if (modelReady) { const h = helpers(view); view.hold = true; const t = await h.model(q, [], page); view.hold = false; return t; } const first = (page.match(/[^.!?]+[.!?]+/g) ?? [page]).slice(1, 3).join(' '); view.tool(`No model is loaded, so I read the page's first lines as they are: ${first}`); view.hold = false; return first; },
    page: async (q) => { if (!view.hold) view.group(); const term = q.replace(/^(what|who|where) (is|are|was|were) /i, '').replace(/^(the|a|an) /i, '').replace(/[?.!]+$/, '').trim(); view.tool(`I search Wikipedia for "${term}".`); try {
      const find = async (t) => (await (await fetch(`https://en.wikipedia.org/w/api.php?origin=*&action=query&list=search&srsearch=${encodeURIComponent(t)}&srinfo=suggestion&format=json&srlimit=3`)).json()).query ?? {}; let s = await find(term); if (!s.search?.length && s.searchinfo?.suggestion) { view.tool(`Wikipedia suggests "${s.searchinfo.suggestion}", so I search that.`); s = await find(s.searchinfo.suggestion); }
      const hits = (s.search ?? []).filter((h) => !/\(disambiguation\)$/i.test(h.title)); const title = hits[0]?.title; if (!title) { view.tool('Wikipedia found nothing.'); return null; }
      const p = await (await fetch(`https://en.wikipedia.org/w/api.php?origin=*&action=query&prop=extracts|pageprops&ppprop=disambiguation&explaintext=1&exintro=1&redirects=1&format=json&titles=${encodeURIComponent(title)}`)).json(); const pg = Object.values(p.query?.pages ?? {})[0]; if (pg?.pageprops && 'disambiguation' in pg.pageprops) { view.tool(`"${title}" on Wikipedia only lists meanings of the word, so I do not use it.`); return null; }
      view.source(title); view.tool(`I read the Wikipedia page "${title}".`); return pg?.extract ? `${title}. ${pg.extract}` : null; } catch (e) { view.tool(`Wikipedia could not be reached: ${e.message}`); return null; } },
  });

  /* ---------- Bigger: the base lessons are the program ---------- */
  const linesOf = (t) => t.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  function build(text) { const core = B.world(); const bad = []; for (const l of linesOf(text)) { const r = B.hear(core, l); if (r.verdict !== 'keep') bad.push(`${l} (${r.questions?.[0] ?? r.why ?? r.verdict})`); } base = core; chat = B.restore(B.snapshot(core)); $('lstat').textContent = bad.length ? `Bigger did not keep ${bad.length} line${bad.length > 1 ? 's' : ''}: ${bad.join(' · ')}` : `Bigger kept every line (Bigger ${B.VERSION}).`; showKept(); }
  function showKept() { const n = (chat?.lines?.length ?? 0) - (base?.lines?.length ?? 0); $('kept').textContent = n > 0 ? `Learned in this chat: ${n} line${n > 1 ? 's' : ''}, kept only in this chat. The base lessons stay as they were.` : ''; }

  /* ---------- the chat ---------- */
  function message(text) { const box = $('chat'); const q = el('div', 'q'); q.append(el('span', 'who', 'You'), document.createTextNode(text)); box.append(q);
    const a = el('div', 'a pending'); const say = el('div', 'say', 'Thinking…'); const how = el('details', 'how'); const sum = el('summary', null, 'How I found this'); const body = el('div', 'body'); how.append(sum, body); how.hidden = true; const src = el('div', 'how'); a.append(el('span', 'who', 'Bigger'), say, src, how); box.append(a); stick(box, true);
    let liveEl = null; const add = (cls, head, got) => { how.hidden = false; const d = el('div', `st ${cls}`); if (head) d.append(el('b', null, head)); if (got != null) d.append(el('span', 'got', got)); body.append(d); stick(box); return d; };
    const groups = []; const v = { a, say, hold: false, group() { groups.push([]); }, tool(t) { liveEl = null; (groups.at(-1) ?? (groups.push([]), groups[0])).push(t); add('tool', null, t); }, live(t) { if (!liveEl) liveEl = add('tool', null, ''); liveEl.lastChild.textContent = t; }, source(t) { src.textContent = `Source: Wikipedia, "${t}"`; },
      /* after the run: each lesson step, and under it what the tool it called did */
      steps(outs) { body.replaceChildren(); let gi = 0; const calls = /I ask the model\.?(?= |$)|I search the web\.?(?= |$)|\(fetched \d+|write it in short lines/i;
        for (const o of outs) { if (outs.length > 1) add('', `“${o.line.trim()}”`, null); for (const st of o.steps ?? []) { add('', st.lesson.replace(/^\(again\) /, 'Again: '), st.got ? `→ ${st.got}` : '→ nothing yet'); if (calls.test(`${st.lesson} ${st.got ?? ''}`) && groups[gi]) { for (const t of groups[gi]) add('tool', null, t); gi++; } } }
        for (; gi < groups.length; gi++) for (const t of groups[gi]) add('tool', null, t); },
      done(t) { a.classList.remove('pending'); say.textContent = t; stick(box); } }; return v; }
  function stick(box, force) { if (!box.dataset.w) { box.dataset.w = 1; box.dataset.s = 1; box.addEventListener('scroll', () => { box.dataset.s = box.scrollHeight - box.scrollTop - box.clientHeight < 60 ? 1 : ''; }, { passive: true }); } if (force || box.dataset.s) box.scrollTop = box.scrollHeight; }

  async function say(text) { if (busy || !text.trim()) return; busy = true; $('q').disabled = true; const v = message(text.trim());
    try { const outs = await B.run(chat, text.trim(), helpers(v)); const said = [];
      for (const o of outs) said.push(o.say); v.steps(outs);
      v.done((said.filter(Boolean).join(' ') || '…').replace(/^\s*([a-z])/, (m, c) => c.toUpperCase()));
      if (/look it up on the web\?/i.test(said.join(' '))) { const off = el('div', 'offer'); for (const [t, w] of [['Yes, look it up', 'yes.'], ['No', 'no.']]) { const b = el('button', null, t); b.type = 'button'; b.onclick = () => { off.remove(); say(w); }; off.append(b); } v.a.append(off); stick($('chat')); }
    } catch (e) { v.done(`Something broke: ${e.message}`); }
    busy = false; $('q').disabled = false; $('q').focus(); showKept(); }

  /* ---------- model loading ---------- */
  async function load() { const b = $('load'), st = $('mstat'); b.disabled = true; const bar = window.ModelProgress?.create($('prog'), $('model').selectedOptions[0].textContent);
    try { await L.loadWebLLM($('model').value, (p, t) => bar?.update(p, t)); modelReady = true; bar?.done(); setTimeout(() => bar?.remove(), 2500); b.textContent = 'Loaded'; b.classList.remove('btn'); st.textContent = `${$('model').selectedOptions[0].textContent.split(' (')[0]} is ready. Bigger asks it when a line breaks.`; }
    catch (e) { bar?.fail(`Could not load: ${e.message}`); st.textContent = `The model did not load (${e.message}). Bigger still talks and reads the web, without the model.`; b.disabled = false; } }

  /* ---------- start ---------- */
  (async () => { for (const f of ['responding.lines.txt', 'names.txt', 'pronouns.txt']) files[f] = await (await fetch(`${f}?v=82c1b2d`, { cache: 'no-cache' })).text();
    const all = Object.values(files).join('\n'); $('lessons').value = all; build(all);
    $('use').onclick = () => { build($('lessons').value); $('chat').replaceChildren(); };
    $('reset').onclick = () => { $('lessons').value = all; build(all); $('chat').replaceChildren(); };
    $('ask').onsubmit = (e) => { e.preventDefault(); const t = $('q').value; $('q').value = ''; say(t); }; $('load').onclick = load;
    window.OneDoor = { say, get chat() { return chat; }, get base() { return base; }, B };
  })();
})();
