/* The chat: you ask Bigger. Bigger answers only from lines it holds. When it does not know, it gives the model a sentence
   with blanks, reads the model's line back, and shows the lines it would learn. You approve or reject each; a reject asks why,
   and the reason goes into the next try. Plan mode runs the same loop: Bigger's open question is the next step of the plan. */
(() => {
  const B = window.Bigger, R = window.RagDemo, L = window.LLM, K = window.Blanks; const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const dot = (s) => String(s).trim().replace(/([^.!?])$/, '$1.');
  const MAX_ROUNDS = 3;

  /* ---------- Bigger: the lines you approved, on top of its base ---------- */
  let taught = []; let kb = R.teach('', [], { inner: true });
  const KEY = 'bigger-chat-v1'; try { taught = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (taught.length) kb = R.teach('', taught, { inner: true }); } catch { taught = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(taught)); } catch {} };
  const known = () => B.allowedWords(kb.world, B.engineSource);
  /* does Bigger read this line? taught on a copy, then thrown away unless you approve it */
  function tryLines(lines) { const t = R.teach('', [...taught, ...lines], { inner: true }); const r = t.report.filter((x) => x.line === dot(lines.at(-1))).at(-1) ?? t.report.at(-1);
    if (!r) return { kept: false, why: 'I could not read it' };
    if (r.already) return { kept: true, already: true };
    const kept = !!r.kept && !(r.replaced ?? []).length;
    const why = kept ? null : r.replaced?.length ? `it clashes with "${r.replaced.map((c) => c.was).join('", "')}"` : r.newWords?.length ? `I can't read "${r.newWords.join('", "')}" yet` : r.asks?.join(' ') || 'what I read back did not match';
    return { kept, why, newWords: r.newWords ?? [], saysBack: r.saysBack ?? [] }; }
  function teach(line) { taught.push(dot(line)); kb = R.teach('', taught, { inner: true }); save(); }
  function ask(q) { const r = R.biggerRetrieve(kb, q); const ok = r.by === 'bigger' && !(r.missing ?? []).length && r.answer && !/^i don'?t know/i.test(String(r.answer));
    return ok ? { ok, answer: String(r.answer), because: r.because ?? null, lines: (r.lines ?? []).filter((l) => !/\(because/.test(l)).slice(0, 3) } : { ok: false, missing: r.missing ?? r.asked?.failedWords ?? [], why: r.asked?.because ?? null }; }
  const unknownIn = (line) => { const ok = known(); return (String(line).match(/[A-Za-z']+/g) ?? []).filter((w, i) => !(i > 0 && /^[A-Z]/.test(w))).map((w) => w.toLowerCase()).filter((w) => !ok.has(w) && !ok.has(w.replace(/e?s$/, '')) && !ok.has(w.replace(/ies$/, 'y')) && !ok.has(w.replace(/ed$/, '')) && !ok.has(w.replace(/ing$/, ''))); };

  /* ---------- the chat ---------- */
  const chat = $('chat'); const scroll = () => { chat.scrollTop = chat.scrollHeight; };
  function bubble(who, text, cls) { const m = el('div', `m ${cls}`); m.append(el('span', 'who', who)); if (text != null) m.append(el('div', 'tx', text)); chat.append(m); scroll(); return m; }
  const you = (t) => bubble('You', t, 'you'); const big = (t) => bubble('Bigger', t, 'big'); const mod = (t) => bubble('Model (fills blanks)', t, 'mod');

  /* the sentence with blanks Bigger gives the model for a question it can not answer (the shape of the question picks it) */
  function blankFor(q) { const s = q.trim().replace(/\?+$/, ''); let m;
    const art = (a) => (a ? `${a.trim()} ` : '');
    if ((m = /^what (?:is|are) (a |an |the )?(.+)$/i.exec(s))) { const X = cap(`${art(m[1])}${m[2]}`); return { subject: X, blank: `${X} is a ___ because ___.` }; }
    if ((m = /^(?:can|could) (a |an |the )?(\w+) (.+)$/i.exec(s))) { const X = cap(`${art(m[1])}${m[2]}`); return { subject: X, blank: `${X} ___ ${m[3]} because ___.`, note: 'Fill the first blank with "can" or "can not".' }; }
    if ((m = /^(?:is|are) (a |an |the )?(\w+) (a |an )?(.+)$/i.exec(s))) { const X = cap(`${art(m[1])}${m[2]}`); return { subject: X, blank: `${X} ___ ${art(m[3])}${m[4]} because ___.`, note: 'Fill the first blank with "is" or "is not".' }; }
    if ((m = /^how many (\w+) (?:does|do) (a |an |the )?(.+?) have$/i.exec(s))) { const X = cap(`${art(m[2])}${m[3]}`); return { subject: X, blank: `${X} has ___ ${m[1]} because ___.` }; }
    if ((m = /^where (?:is|are) (a |an |the )?(.+)$/i.exec(s))) { const X = cap(`${art(m[1])}${m[2]}`); return { subject: X, blank: `${X} is in ___ because ___.` }; }
    if ((m = /^what can (a |an |the )?(.+?) do$/i.exec(s))) { const X = cap(`${art(m[1])}${m[2]}`); return { subject: X, blank: `${X} can ___ because ___.` }; }
    if ((m = /^who (\w+) (.+)$/i.exec(s))) return { subject: null, blank: `___ ${m[1]} ${m[2]} because ___.` };
    return { subject: null, blank: `${cap(s)}? ___, because ___.` }; }
  /* "it has feathers and lays eggs" -> "A kiwi has feathers.", "A kiwi lays eggs." */
  function becauseLines(because, subject) { if (!because) return []; const S = subject ? cap(subject) : null;
    const parts = because.split(/\s*(?:,|;|\band\b|\bso\b)\s*/i).map((x) => x.trim()).filter((x) => x.split(/\s+/).length > 1 || (S && x));
    let lastSubj = S; return parts.map((p) => { let x = p.replace(/^(it|they|he|she)\b/i, () => lastSubj ?? '$&');
      const first = x.split(/\s+/)[0]; if (lastSubj && /^(is|are|has|have|can|lays?|eats?|lives?|makes?|does|do|was)$/i.test(first)) x = `${lastSubj} ${x}`;
      const sub = /^((?:a |an |the )?[A-Za-z][\w-]*)/i.exec(x)?.[1]; if (sub) lastSubj = sub; return dot(cap(x)); }); }

  /* ---------- one round: the model fills, Bigger reads, you decide ---------- */
  let busy = false;
  async function round(task) { task.round++; const ctx = [...taught.slice(-12), ...task.context]; const how = [];
    const wait = big(task.round === 1 ? task.opening : (task.rejected.at(-1)?.why && !/did not fill|can not read|I can't/.test(task.rejected.at(-1).why) ? 'Let me try again with your reason.' : 'Let me ask the model again.')); wait.classList.add('pending');
    let out; try { out = await K.complete({ blank: task.blank, context: task.note ? [...ctx, task.note] : ctx, avoid: task.rejected, allowed: allowedWords(task), lock: $('lock').checked }); } catch (e) { wait.querySelector('.tx').textContent = `The model is not ready: ${e.message}. Load a model above.`; return endTask(task); }
    const pct = (c) => `${Math.round(c * 100)}%`; const sureTxt = out.fills.map((f, i) => (out.confidence?.[i] != null ? `"${f}" ${pct(out.confidence[i])}` : null)).filter(Boolean).join(', ');
    wait.classList.remove('pending'); mod(`${out.line}${out.kept ? '' : '  (it changed my words)'}`); if (sureTxt) how.push(`How sure the model was (least likely word of each fill): ${sureTxt}. Sure means ${pct(K.SURE)} or more.`); how.push(`Blank: ${task.blank}`, `Model (${out.constrained ? 'locked to your and Bigger\'s words' : 'free, then checked'}): ${out.line}`); if (out.outside?.length) how.push(`Words outside: ${out.outside.join(', ')}`);
    const props = [];
    if (task.mode === 'plan') { if (!out.kept) { if (task.round < MAX_ROUNDS) { task.rejected.push({ line: out.line, why: 'it did not fill my sentence' }); return round(task); } return finishPlan(task); } const step = out.fills[0]; if (!step || /\b(done|finished)\b|^nothing/i.test(step)) { big('The model says the plan is done.'); return finishPlan(task); }
      const unk = unknownIn(step); props.push({ line: `Going to do: ${cap(step)}`, stepText: cap(step), step: true, because: out.because, st: unk.length ? `I can't read "${unk.join('", "')}" yet. You can still use the step; I'll ask what it means.` : 'I can read every word of this step.', can: true, unk });
      for (const l of becauseLines(out.because, null)) { const t = tryLines([l]); if (!t.already) props.push({ line: l, st: t.kept ? 'I would learn this reason.' : `I can't keep this reason: ${t.why}`, can: t.kept }); } }
    else { const lines = []; if (out.kept && task.subject && out.fills.length && !/^\s*$/.test(out.fills[0])) lines.push(out.main); lines.push(...becauseLines(out.because, task.subject));
      for (const l of lines) { let t = tryLines([l]); if (t.already) { props.push({ line: l, st: 'I already know this.', can: false, known: true }); continue; }
        /* a word Bigger can't read: it asks the model once what the word is, and checks that line first */
        if (!t.kept && t.newWords?.length) { const w = t.newWords[0]; const def = await K.complete({ blank: `A ${w} is a kind of ___.`, context: ctx, avoid: [], allowed: allowedWords(task), lock: $('lock').checked }); how.push(`Asked back: A ${w} is a kind of ___. -> ${def.line}`);
          const d = tryLines([def.main]); if (d.kept) { const t2 = tryLines([def.main, l]); props.push({ line: def.main, st: `What "${w}" is, so I can read the next line.`, can: true, def: true }); t = t2; } }
        props.push({ line: l, st: t.kept ? `I can read this${t.saysBack?.length ? `: ${t.saysBack.slice(0, 2).join(' ')}` : '.'}` : `I can't keep this: ${t.why}`, can: t.kept }); } }
    /* logprob evidence: a line built from an unsure fill is marked as a guess, so the user checks it first */
    const cMain = out.confidence?.[0] ?? null, cWhy = out.because ? out.confidence?.[out.confidence.length - 1] ?? null : null;
    for (const p of props) { if (p.known || p.def) continue; const c = (p.step || p.line === out.main) ? cMain : cWhy; if (c == null) continue; p.conf = c;
      p.st = c < K.SURE ? `The model was unsure (${pct(c)}), so this is a guess. ${p.st}` : `The model was sure (${pct(c)}). ${p.st}`; }
    if (!props.some((p) => p.can)) { big(props.length ? 'I could not read any of the model\'s lines.' : 'The model gave me nothing I can use.'); const pl = list(props, task); if (task.round < MAX_ROUNDS) { task.rejected.push({ line: out.line, why: props[0]?.st ?? 'I can not read it' }); return round(task); } return endTask(task, 'I still do not know. You can tell me a short line yourself, like "A kiwi is a bird."'); }
    /* what Bigger needs to know first: words the model marked as outside, and words of the step Bigger can't read */
    const need = [...new Set([...(out.outside ?? []).filter((w) => unknownIn(w).length && !allowedWords(task).map((x) => x.toLowerCase()).includes(w)), /* word forms (feathers, needs) of known words are not questions */ ...(task.mode === 'plan' ? unknownIn(out.fills[0] ?? '') : [])])];
    const m = big(task.mode === 'plan' ? `Step ${task.plan.length + 1}? Approve or reject:` : 'This is what I would learn. Approve or reject each line:'); m.append(list(props, task)); if (need.length) m.append(needBox(need, task)); m.append(howBox(how)); scroll(); }
  /* "Need to know: What is a kettle?" Your answer is read like any line; Bigger keeps it when it reads it back */
  function needBox(words, task) { const box = el('div', 'props'); for (const w of words) { const r = el('div', 'prop need'); r.append(el('span', 'l', `Need to know: What does "${w}" mean?`)); const f = el('form'); const i = el('input'); i.placeholder = `Tell me in a short line, e.g. ${/^[aeiou]/.test(w) ? 'An' : 'A'} ${w} is a kind of …`; f.append(i, Object.assign(el('button', 'btn sm', 'Tell'), { type: 'submit' })); const st = el('span', 'st', '');
      f.onsubmit = (e) => { e.preventDefault(); const l = i.value.trim(); if (!l) return; const t = tryLines([l]); if (t.kept && !t.already) teach(l); st.textContent = t.already ? 'I already know this.' : t.kept ? `Learned: "${dot(l)}"` : `I can't keep it: ${t.why}`; if (t.kept) { f.remove(); r.classList.add('ok'); task.context.push(dot(l)); } }; r.append(f, st); box.append(r); } return box; }
  /* the words the model may use: Bigger's, plus every word said in this chat */
  const allowedWords = (task) => [...known(), ...taught.flatMap((l) => l.match(/[A-Za-z][A-Za-z'-]*/g) ?? []), ...[...chat.querySelectorAll('.m.you .tx')].flatMap((n) => n.textContent.match(/[A-Za-z][A-Za-z'-]*/g) ?? []), ...String(task.goal ?? '').split(/\s+/)];
  function howBox(lines) { const d = el('details', 'how'); d.append(el('summary', null, 'How I got this'), el('pre', null, lines.join('\n'))); return d; }
  function list(props, task) { const box = el('div', 'props'); task.open = props.filter((p) => p.can).length;
    for (const p of props) { const r = el('div', `prop${p.can ? '' : p.known ? ' known' : ' cant'}`); r.append(el('span', 'l', p.line)); if (p.because) r.append(el('span', 'because', `because ${p.because}`));
      if (p.can) { const ok = el('button', 'btn sm', 'Approve'), no = el('button', 'btn sm', 'Reject'); ok.type = no.type = 'button'; r.append(ok, no);
        ok.onclick = () => { r.classList.add('ok'); ok.remove(); no.remove(); if (p.step) task.plan.push({ step: p.stepText, because: p.because }); else { const t = tryLines([p.line]); if (t.kept && !t.already) teach(p.line); } r.querySelector('.st').textContent = p.step ? 'In the plan.' : 'Learned.'; decided(task); };
        no.onclick = () => { ok.remove(); no.remove(); r.classList.add('no'); const f = el('form'); const i = el('input'); i.placeholder = 'Why not? (it goes into the next try)'; const s = el('button', 'btn sm primary', 'Send'); f.append(i, s); r.append(f); i.focus();
          f.onsubmit = (e) => { e.preventDefault(); const why = i.value.trim(); f.replaceWith(el('span', 'because', why ? `no, because ${why}` : 'no')); task.rejected.push({ line: p.line, why }); task.reasons++; if (why) task.context.push(`Not "${p.line}": ${why}`); decided(task); }; }; }
      r.append(el('span', 'st', p.st)); box.append(r); }
    return box; }
  async function decided(task) { task.open--; if (task.open > 0) return;
    if (task.mode === 'plan') { if (task.reasons) { task.reasons = 0; return round(task); } return task.plan.length >= 12 ? finishPlan(task) : nextStep(task); }
    if (task.reasons && task.round < MAX_ROUNDS) { task.reasons = 0; return round(task); }
    const a = ask(task.q); if (a.ok) { answer(a, task.q); return endTask(task); }
    if (task.round < MAX_ROUNDS) return round(task); endTask(task, 'I still do not know. You can tell me a short line yourself.'); }
  /* the answer as a sentence: "A kiwi is a bird.", "No. Kiwi can not fly." */
  function answer(a, q) { const yn = /^(yes|no)\b/i.test(a.answer); const w = /^what (?:is|are) (.+?)\??$/i.exec(q.trim());
    const text = /\?$/.test(a.answer) ? cap(a.answer) : yn ? `${cap(a.answer)}.${a.lines[0] ? ` ${a.lines[0]}` : ''}` : w ? dot(`${cap(w[1])} ${/s$/.test(w[1]) && !/^(a|an) /i.test(w[1]) ? 'are' : 'is'} ${a.answer}`) : dot(cap(a.answer)); const m = big(text);
    if (a.because && /->/.test(a.because)) { const ch = a.because.split('->').map((x) => x.trim()); const r = ch.findIndex((x) => /^(thing|something)$/.test(x)); m.append(el('div', 'because', `because ${(r > 1 ? ch.slice(0, r) : ch).join(' → ')}`)); } if (a.lines.length) m.append(howBox(['From the lines I hold:', ...a.lines])); scroll(); }
  function endTask(task, say) { if (say) big(say); busy = false; $('q').disabled = false; $('q').focus(); }

  /* ---------- plan mode: Bigger's open question is the next step ---------- */
  function nextStep(task) { const last = task.plan.at(-1)?.step; task.blank = last ? `To ${task.goal}, after "${last.replace(/\.$/, '')}", I ___ because ___.` : `To ${task.goal}, first I ___ because ___.`;
    task.note = 'If nothing is left to do, fill the first blank with "am done".'; task.opening = last ? `What comes after "${last.replace(/\.$/, '')}"?` : `What is the first step to ${task.goal}?`; task.round = 0; task.rejected = []; return round(task); }
  function finishPlan(task) { if (!task.plan.length) return endTask(task, 'No steps yet.'); const m = big(`The plan to ${task.goal}:`); const ol = el('div', 'checklist'); for (const p of task.plan) { const lb = el('label'); const cb = el('input'); cb.type = 'checkbox'; lb.append(cb, document.createTextNode(` ${p.step}`), ...(p.because ? [el('span', 'because', ` because ${p.because}`)] : [])); ol.append(lb); } /* the plan as a checklist */ m.append(ol); scroll(); endTask(task); }

  /* ---------- input ---------- */
  let mode = 'ask';
  for (const b of document.querySelectorAll('.modes button')) b.onclick = () => { mode = b.dataset.mode; for (const x of document.querySelectorAll('.modes button')) x.classList.toggle('on', x === b); $('q').placeholder = mode === 'plan' ? 'A goal, e.g. make a cup of tea' : 'Ask Bigger, e.g. Can a kiwi fly?'; };
  $('f').onsubmit = (e) => { e.preventDefault(); const q = $('q').value.trim(); if (!q || busy) return; $('q').value = ''; you(q); busy = true; $('q').disabled = true;
    if (mode === 'plan') { const goal = q.replace(/^(how (do i|to)|i want to|plan( to)?)\s+/i, '').replace(/[.?!]$/, ''); return nextStep({ mode, goal: goal.charAt(0).toLowerCase() + goal.slice(1), plan: [], context: [], rejected: [], reasons: 0, round: 0, q }); }
    if (!/\?\s*$/.test(q) && !/^(what|who|where|how|can|is|are|does|do)\b/i.test(q)) { const t = tryLines([q]); if (t.kept && !t.already) teach(q); return endTask({}, t.already ? 'I already know this.' : t.kept ? `Got it: "${dot(q)}"` : `I did not keep it: ${t.why}`); }
    const a = ask(q); if (a.ok) { answer(a, q); return endTask({}); }
    const b = blankFor(q); return round({ mode, q, subject: b.subject, blank: b.blank, note: b.note ?? null, opening: `I don't know yet. I'll ask the model to fill: "${b.blank}"`, context: [], rejected: [], reasons: 0, round: 0 }); };
  /* the model: load once, in this browser */
  K.use($('model').value); $('model').onchange = () => K.use($('model').value);
  $('load').onclick = async () => { $('load').disabled = true; const bar = window.ModelProgress?.create($('loadprog'), $('model').selectedOptions[0]?.textContent ?? 'the model'); $('status').textContent = 'Getting the model ready…'; try { const id = await L.loadWebLLM($('model').value, (p, t) => { if (bar) bar.update(p, t); else $('status').textContent = t || `${Math.round(p * 100)}%`; }); K.use(id); bar?.done(`${id.split('-MLC')[0]} is ready.`); $('status').textContent = `${id.split('-MLC')[0]} is ready.`; } catch (e) { bar?.fail(`Could not load: ${e.message}`); $('status').textContent = `Could not load: ${e.message}`; $('load').disabled = false; } };
  if (!navigator.gpu) $('status').textContent = 'This browser has no WebGPU, so the model can not run here. Try Chrome or Edge on a desktop.';
  big(`Ask me anything. I answer only from lines I hold${taught.length ? ` (${taught.length} you approved before)` : ''}. When I don't know, the model fills a sentence for me, I read it back, and you approve what I learn.`);
  window.BiggerChat = { ask, tryLines, teach, blankFor, becauseLines, taught: () => taught.slice(), reset() { taught = []; kb = R.teach('', [], { inner: true }); save(); } };
})();
