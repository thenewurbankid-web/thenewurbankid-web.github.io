/**
 * Replies as UI components, filled by code. The contract is a PICK, not values:
 * whoever answers (the LLM on either side, or BRAG direct's code) only picks the card, the row IDs and the field names.
 * fill() then reads the values from the table by ID, so a value on a card is always the table's own value.
 * A picked ID or field that is not in the table is shown as an error, never drawn as a value.
 * @namespace Cards
 */
(() => {
  /**
   * The pick: what an answerer returns.
   * @typedef {Object} Pick
   * @memberof Cards
   * @property {string} answer one short sentence
   * @property {string} card "entity" (one or two things), "list" (several matches) or "count" (a number)
   * @property {string[]} ids row IDs, as written in [brackets] in the facts
   * @property {string[]} fields column names that support the answer (only those)
   */
  const CARDS = ['entity', 'list', 'count'];
  const SHAPE = '{"answer": "one short sentence", "card": "entity | list | count", "ids": ["ID"], "fields": ["column"]}';

  const low = (s) => String(s ?? '').toLowerCase().trim();
  const idCol = (rows) => Object.keys(rows[0] ?? {})[0];
  const nameCol = (rows) => (Object.keys(rows[0] ?? {}).includes('name') ? 'name' : Object.keys(rows[0] ?? {})[1]);
  const columns = (rows) => [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /** a cell as text; an ID that points to another row reads as that row's name */
  function shown(rows, v) { const r = rows.find((x) => x[idCol(rows)] === v && v != null); return r ? String(r[nameCol(rows)]) : v == null ? '' : String(v); }

  /**
   * The row IDs a sentence is about: every row whose name appears in it as whole words. Used on BOTH sides,
   * so RAG's passages and Bigger's facts carry IDs the same way.
   * @memberof Cards
   * @param {string} text
   * @param {Object[]} rows
   * @returns {string[]}
   */
  function idsIn(text, rows) {
    let t = ` ${low(text).replace(/[^a-z0-9 ]/g, ' ')} `; const id = idCol(rows), nm = nameCol(rows); const found = new Set();
    /* longest names first, blanked once found, so "Drizzle Boot" is not also read as "Drizzle" */
    for (const r of rows.filter((x) => x[nm] != null).sort((a, b) => String(b[nm]).length - String(a[nm]).length)) {
      const re = new RegExp(` ${esc(low(r[nm]))}s? `, 'g'); if (re.test(t)) { found.add(r[id]); t = t.replace(re, ' # '); } }
    return rows.filter((r) => found.has(r[id])).map((r) => r[id]);
  }
  /**
   * Prefixes each fact with the IDs it mentions: "[A-105] Atlas is a server."
   * @memberof Cards
   * @param {string[]} facts
   * @param {Object[]} rows
   * @returns {string[]}
   */
  const tag = (facts, rows) => facts.map((f) => { const ids = rows.length ? idsIn(f, rows) : []; return ids.length ? `[${ids.join(', ')}] ${f}` : f; });

  /**
   * The rules the LLM gets with its facts: the same on both sides.
   * @memberof Cards
   * @param {Object[]} rows
   * @returns {string}
   */
  const rules = (rows) => `Reply with JSON only, in this shape: ${SHAPE}. "card": one of ${CARDS.join(', ')}. "ids": only IDs written in [brackets] in the facts. "fields": only these column names, and only the ones that support the answer: ${columns(rows).slice(1).join(', ')}. Do not write any values; code fills them in from the table by ID.`;

  /**
   * Reads a pick out of LLM text (it may wrap the JSON in prose or a code fence).
   * @memberof Cards
   * @param {string} text
   * @returns {{pick: ?Cards.Pick, error: ?string}}
   */
  function parse(text) {
    const t = String(text ?? ''); const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return { pick: null, error: 'no JSON in the reply' };
    let j; try { j = JSON.parse(t.slice(a, b + 1)); } catch (e) { return { pick: null, error: `bad JSON: ${e.message}` }; }
    const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]).map((x) => String(x)).filter(Boolean).slice(0, 12);
    return { pick: { answer: String(j.answer ?? ''), card: String(j.card ?? 'entity'), ids: list(j.ids), fields: list(j.fields) }, error: null };
  }

  /**
   * Fills a pick from the table. Values come only from the rows; what does not exist is reported.
   * @memberof Cards
   * @param {Cards.Pick} pick
   * @param {Object[]} rows
   * @param {string[]} [offered] IDs the answerer was given in its facts (a picked ID outside them is flagged)
   * @returns {{answer: string, card: string, items: Object[], errors: string[], notes: string[]}}
   */
  function fill(pick, rows, offered = null) {
    const errors = [], notes = []; const id = idCol(rows), nm = nameCol(rows), cols = columns(rows);
    if (!CARDS.includes(pick.card)) errors.push(`card "${pick.card}" is not one of ${CARDS.join(', ')}`);
    const fields = []; for (const f of pick.fields) { const c = cols.find((x) => low(x) === low(f).replace(/\s+/g, '_')); if (!c) errors.push(`field "${f}" is not a column`); else if (c !== id && c !== nm && !fields.includes(c)) fields.push(c); }
    const items = [];
    for (const want of pick.ids) {
      const ri = rows.findIndex((r) => low(r[id]) === low(want));
      if (ri < 0) { errors.push(`ID "${want}" is not in the table (made up)`); continue; }
      if (offered && !offered.includes(rows[ri][id])) notes.push(`ID "${want}" was not in its facts`);
      const row = rows[ri]; items.push({ id: row[id], ri, name: String(row[nm] ?? row[id]), fields: fields.filter((c) => row[c] != null && row[c] !== '').map((c) => ({ col: c, value: shown(rows, row[c]) })) });
    }
    return { answer: pick.answer, card: CARDS.includes(pick.card) ? pick.card : 'entity', items, errors, notes };
  }

  /**
   * BRAG direct's pick, made by code from Bigger's result: the rows on its reasoning chain (or named in the answer),
   * and the fields whose value is in that chain or whose name is in the question.
   * @memberof Cards
   * @param {Object} r biggerRetrieve() result
   * @param {?string} answer the worded answer
   * @param {string} question
   * @param {Object[]} rows
   * @returns {Cards.Pick}
   */
  function pickByCode(r, answer, question, rows) {
    if (!rows.length) return { answer: answer ?? "I don't know.", card: 'entity', ids: [], fields: [] };
    const because = String(r.because ?? ''); const said = String(answer ?? ''); const text = `${because} ${said}`;
    const chain = idsIn(because.split(':')[0], rows); const named = idsIn(said, rows);
    const many = /,/.test(said) && named.length > 1; const count = /^\s*\d+\s*\.?$/.test(said) || /^\d+\b/.test(said);
    const ids = [...new Set(count ? idsIn(because, rows) : many ? named : [...chain, ...named])];
    const words = new Set(low(`${question} ${text}`).split(/[^a-z0-9]+/).filter(Boolean)); const id = idCol(rows), nm = nameCol(rows);
    const fields = columns(rows).filter((c) => c !== id && c !== nm && ids.some((x) => { const row = rows.find((y) => y[id] === x); const v = low(shown(rows, row?.[c]));
      const named = low(c).split('_').some((w) => w.length > 2 && (words.has(w) || words.has(`${w}s`) || words.has(w.replace(/s$/, ''))));
      /* a number only counts when its column is named; a word value counts when it is in the reasoning */
      return named || (v && !/^\d/.test(v) && v.split(/[^a-z0-9]+/).filter(Boolean).every((w) => words.has(w) || words.has(`${w}s`))); }));
    return { answer: answer == null ? "I don't know." : said.charAt(0).toUpperCase() + said.slice(1), card: count ? 'count' : many ? 'list' : 'entity', ids, fields };
  }

  /**
   * Draws a filled card. Clicking a thing or a field calls onPick(rowIndex, column) so the page can show the cell.
   * @memberof Cards
   * @param {Object} filled from fill()
   * @param {function(number, ?string)} onPick
   * @param {string[]} [path] the reasoning chain, drawn as steps
   * @returns {HTMLElement}
   */
  function render(filled, onPick, path = []) {
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const root = el('div', `ui ui-${filled.card}`); root.dataset.testid = 'answer-card';
    if (filled.card === 'count') { const s = el('div', 'ui-stat'); s.append(el('b', null, (filled.answer.match(/\d+/) ?? ['?'])[0]), el('span', null, filled.items.length ? `from ${filled.items.length} rows` : 'count')); root.append(s); }
    if (path.length > 1) { const p = el('div', 'ui-path'); path.forEach((n, i) => { if (i) p.append(el('span', 'arr', '→')); p.append(el('span', 'node', n)); }); root.append(p); }
    if (filled.items.length) { const list = el('div', 'ui-results');
      for (const it of filled.items) { const row = el('div', 'ui-row'); const name = el('button', 'ent'); name.append(el('span', 'id', it.id), el('span', null, it.name)); name.title = 'Show this row in the table'; name.onclick = () => onPick(it.ri, null); row.append(name);
        for (const f of it.fields) { const chip = el('button', 'prop'); chip.append(el('span', 'k', f.col), el('span', 'v', f.value)); chip.title = 'Show this cell in the table'; chip.onclick = () => onPick(it.ri, f.col); row.append(chip); }
        list.append(row); }
      root.append(list); }
    for (const e of filled.errors) root.append(el('div', 'ui-err', `✗ ${e}`));
    for (const n of filled.notes) root.append(el('div', 'ui-note', `! ${n}`));
    return root;
  }
  window.Cards = { SHAPE, CARDS, idsIn, tag, rules, parse, fill, pickByCode, render };
})();
