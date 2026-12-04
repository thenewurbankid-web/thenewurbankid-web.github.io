/**
 * Reads an uploaded table into JSON records, in the browser. Nothing is uploaded anywhere.
 * CSV is read by the small parser here; Excel (.xlsx, .xls, .ods) by SheetJS, loaded from its own CDN the first time.
 * @namespace Table
 */
(() => {
  const SHEETJS_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
  const MAX_ROWS = 200; // Bigger reads every line one by one; keep a table small enough to read in seconds

  /**
   * Splits CSV text into rows of cells. Handles quotes, doubled quotes, commas and newlines inside quotes.
   * @memberof Table
   * @param {string} text
   * @returns {string[][]}
   */
  function csvRows(text) {
    const rows = []; let row = [], cell = '', q = false;
    const sep = (text.split('\n')[0].match(/;/g)?.length ?? 0) > (text.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
      else if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim() !== ''));
  }
  /** first row is the header; numbers stay numbers; empty cells are left out */
  const toRecords = (rows) => { const head = rows[0].map((h, i) => String(h ?? '').trim() || `column${i + 1}`);
    return rows.slice(1).map((r) => Object.fromEntries(head.flatMap((h, i) => { const v = r[i]; if (v == null || String(v).trim() === '') return [];
      const n = typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : v; return [[h, typeof n === 'string' ? n.trim() : n]]; }))); };

  let sheetjs = null;
  /**
   * Reads a CSV or Excel file into records (first sheet, first row as header, at most 200 rows).
   * @memberof Table
   * @param {string} name file name; the extension picks the reader
   * @param {ArrayBuffer} bytes file contents
   * @returns {Promise<{records: Object[], sheet: ?string, cut: number}>} cut = rows left out over the limit
   */
  async function read(name, bytes) {
    let rows, sheet = null;
    if (/\.(csv|txt|tsv)$/i.test(name)) {
      const text = new TextDecoder().decode(bytes);
      rows = /\.tsv$/i.test(name) ? text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split('\t')) : csvRows(text);
    } else {
      sheetjs ??= await import(SHEETJS_URL);
      const wb = sheetjs.read(new Uint8Array(bytes), { type: 'array', cellDates: true });
      sheet = wb.SheetNames[0]; rows = sheetjs.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, raw: true, defval: null, blankrows: false })
        .map((r) => r.map((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v)));
    }
    if (!rows.length) return { records: [], sheet, cut: 0 };
    const all = toRecords(rows).filter((r) => Object.keys(r).length);
    return { records: all.slice(0, MAX_ROWS), sheet, cut: Math.max(0, all.length - MAX_ROWS) };
  }
  /**
   * A column's type, read from its name and values: pk (first *id column), fk (other *id column), number, date, enum, text.
   * @memberof Table
   * @param {string} col column name
   * @param {number} i column position
   * @param {Array} values the column's values
   * @returns {string}
   */
  function colType(col, i, values) {
    const v = values.filter((x) => x != null && x !== '');
    if (/(^|_)id$/i.test(col)) return i === 0 ? 'pk' : 'fk';
    if (v.length && v.every((x) => typeof x === 'number')) return 'number';
    if (v.length && v.every((x) => /^\d{4}-\d\d-\d\d/.test(String(x)))) return 'date';
    const d = new Set(v);
    if (v.length >= 4 && d.size <= Math.max(2, v.length / 2) && [...d].every((x) => String(x).length < 20)) return 'enum';
    return 'text';
  }
  /**
   * Starter code for any table, written by code (no LLM): one sentence per column, picked by the column's type.
   * A foreign key into the same table becomes a join ("Orion is a laptop."). The visitor edits the words.
   * @memberof Table
   * @param {Object[]} records
   * @returns {string} source of (rows) => string
   */
  function starter(records) {
    const cols = [...new Set(records.flatMap((r) => Object.keys(r)))];
    const types = cols.map((c, i) => colType(c, i, records.map((r) => r[c])));
    const pk = cols[types.indexOf('pk')];
    const name = cols.find((c, i) => types[i] === 'text' && new Set(records.map((r) => r[c])).size === records.length) ?? pk ?? cols[0];
    const pkValues = new Set(pk ? records.map((r) => r[pk]) : []);
    const words = (c) => c.replace(/_/g, ' ');
    const q = (c) => JSON.stringify(c);
    const lines = [];
    cols.forEach((c, i) => {
      const t = types[i]; const v = `row[${q(c)}]`;
      if (c === name) return;
      if (t === 'pk') { lines.push(`    // ${c}: the row's key, not needed in sentences`); return; }
      if (t === 'fk' && records.some((r) => pkValues.has(r[c]))) {
        lines.push(`    // ${c} points to another row of this table: join it`);
        lines.push(`    const ${c.replace(/\W/g, '_')}_row = byId[${v}];`);
        lines.push(`    if (${c.replace(/\W/g, '_')}_row) lines.push(name + ' is a ' + ${c.replace(/\W/g, '_')}_row[${q(name)}] + '.');`); return;
      }
      const sentence = t === 'number' ? `name + ' has ' + ${v} + ' ${words(c)}.'` : `'The ${words(c)} of ' + name + ' is ' + ${v} + '.'`;
      lines.push(`    if (${v} != null) lines.push(${sentence}); // ${t}`);
    });
    return `// Starter code, written from your columns (no LLM). One sentence per column:
// edit the words into simple English, e.g. "Atlas is in the lab." Runs in your browser, sandboxed.
(rows) => {
  const byId = {};
  for (const row of rows) byId[row[${q(pk ?? name)}]] = row;

  const paragraphs = [];
  for (const row of rows) {
    const name = row[${q(name)}];
    const lines = [];
${lines.join('\n')}
    if (lines.length) paragraphs.push(lines.join(' '));
  }
  return paragraphs.join('\\n\\n');
}`;
  }
  /**
   * Saves rows as an Excel file (.xlsx), made in the browser with SheetJS. Upload it back after editing.
   * @memberof Table
   * @param {Object[]} records
   * @param {string} [filename='table.xlsx']
   * @param {string} [sheet='table']
   * @returns {Promise<{file: string, rows: number}>}
   */
  async function download(records, filename = 'table.xlsx', sheet = 'table') {
    sheetjs ??= await import(SHEETJS_URL);
    const wb = sheetjs.utils.book_new();
    sheetjs.utils.book_append_sheet(wb, sheetjs.utils.json_to_sheet(records), sheet.slice(0, 31));
    sheetjs.writeFile(wb, filename);
    return { file: filename, rows: records.length };
  }
  window.Table = { read, csvRows, starter, colType, download, MAX_ROWS, SHEETJS_URL };
})();
