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
   * A To English function to start from, written by code (no LLM): the first column names the row, every other column becomes "The column of name is value."
   * @memberof Table
   * @param {Object[]} records
   * @returns {string} source of (records) => string
   */
  function starter(records) {
    const cols = [...new Set(records.flatMap((r) => Object.keys(r)))]; const [id, ...rest] = cols;
    const lines = rest.map((c) => `    r[${JSON.stringify(c)}] != null ? \`The ${c.replace(/[`$\\]/g, '')} of \${r[${JSON.stringify(id)}]} is \${r[${JSON.stringify(c)}]}.\` : '',`).join('\n');
    return `// Starting point, written by code: edit the sentences into simple English Bigger can read.\n(records) => records.map((r) => [\n${lines}\n  ].filter(Boolean).join(' ')).join('\\n\\n')`;
  }
  window.Table = { read, csvRows, starter, MAX_ROWS, SHEETJS_URL };
})();
