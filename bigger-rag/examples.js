/* The three examples: product search, a company handbook, and an IT inventory.
   Each is ONE table and a small To English function. All three use the same listen-and-answer lines (BRAG_SUBJECT below).
   Every answer key is COMPUTED from the table, never written by hand. */
(() => {
  /* ---- one subject for every example: how Bigger answers. Visitors can edit it in the page. ---- */
  /* web research: the SUBJECT holds where Bigger looks (in order) and the shapes of the lines it makes; the LESSON holds what it does. Both are plain lines the visitor can edit. */
  window.WEB_SUBJECT = `# Where I look, in order
I look in Wikipedia for a name.
I look in Wikidata for what a name is and what it has.
I look in the dictionary for a word.
# The lines I make from what I find (NAME, KIND, NUMBER and THINGS are filled in from the find)
NAME is a KIND.
NAME has NUMBER THINGS.
# What the parts of a thing are called
The parts of a group are its members.
The parts of a band are its members.`;
  window.WEB_LESSON = `When I don't know a name, I look it up on the web.
When I don't know a word, I look it up in the dictionary.
When a lookup gives a list, I count it.
When a line I make does not match what I found, I do not keep it.
When I use a line from the web, I say where it came from.
When asked to tell more, I give the next line I have not said.
When asked about it, it is the last name I was asked about.
When I answer, I use one line.`;
  window.BRAG_SUBJECT = `# What Bigger knows about lines and tables, the same for every example.
A line that ends with a question mark is a question.
A line that starts with a question word or an asking word is a question.
A line that starts with a request word is a request.
Any other line is something to learn.
Someone I was told about is not real.
# A table says all there is, so what it does not say is not so.
When I was not told, I say no.
When nobody told me what someone is, I ask.
When two lines clash, I ask which is right.
When a place changes, I ask which is right.
When a name does not fit, I ask if it is another one.
When I was told a reason, I say it with because.
When asked to find X, I ask: Where is X?
When asked to show X, I ask: What is X?
When asked to list or name X, I name every X.`;

  /* ---- the Everyday basics subject: read first, before the listen-and-answer lines, by every example. Visitors edit it too. ---- */
  window.BASICS_SUBJECT = `# Everyday basics: small lines, one idea each. Bigger reads them before every question.
# Short words
n't means not.
nt after is, are, was, were, do, does, did, has, have, could, would or should means not.
Can't means can not.
Won't means will not.
'm means am.
're means are.
's after that, who, what, where or how means is.
An apostrophe can be left out.
# Polite asks
A polite word asks for what comes after it.
Please, can you, could you, would you, tell me, show me, do you know and I want to know are polite words.
# Reasons
Why asks for my reasons.
Explain asks for my reasons.
How come asks for my reasons.
# Kinds of words
What, who, where, which and how are question words.
Is, are, can, does, do, did and has are asking words.
Show, find, list and name are request words.
# New words
When a word is new to me, I answer without it and say so.`;

  /* ---- small helpers for the answer keys ---- */
  const yes = (q, b) => (b ? { q, right: ['yes'], wrong: ['no', 'not'] } : { q, right: ['no', 'not'], wrong: ['yes'] });
  /* a "no" that a reader may also fairly leave open: "no" and "I don't know" both count as right, "yes" is wrong */
  const notSo = (k) => (k.right[0] === 'yes' ? k : { ...k, unknownOk: true });
  const lower = (s) => String(s).toLowerCase();
  const helpers = (data, idCol, kindCol) => {
    const byId = Object.fromEntries(data.map((r) => [r[idCol], r]));
    const row = (name) => data.find((r) => lower(r.name) === lower(name));
    const kinds = (r) => { const out = []; for (let p = byId[r[kindCol]]; p; p = byId[p[kindCol]]) out.push(p); return out; };
    const isA = (r, kind) => kinds(r).some((p) => lower(p.name) === lower(kind));
    return { byId, row, kinds, isA };
  };
  /* the one with the most (or fewest) of a number column, among rows of a kind; null on a tie */
  const best = (rows, col, most) => { const xs = rows.filter((r) => r[col] != null).sort((a, b) => (most ? b[col] - a[col] : a[col] - b[col]));
    return xs.length && (xs.length < 2 || xs[0][col] !== xs[1][col]) ? xs[0] : null; };

  /* =====================  1. Product search  ===================== */
  {
    const data = [
      { product_id: 'P-01', name: 'clothing', kind_id: null, aisle: null, store: null, sizes: null, pockets: null, price_usd: null },
      { product_id: 'P-02', name: 'coat', kind_id: 'P-01', aisle: null, store: null, sizes: null, pockets: null, price_usd: null },
      { product_id: 'P-03', name: 'jacket', kind_id: 'P-02', aisle: null, store: null, sizes: null, pockets: null, price_usd: null },
      { product_id: 'P-04', name: 'parka', kind_id: 'P-02', aisle: null, store: null, sizes: null, pockets: null, price_usd: null },
      { product_id: 'P-05', name: 'shoe', kind_id: 'P-01', aisle: null, store: null, sizes: null, pockets: null, price_usd: null },
      { product_id: 'P-06', name: 'boot', kind_id: 'P-05', aisle: null, store: null, sizes: null, pockets: null, price_usd: null },
      { product_id: 'S-11', name: 'Drizzle', kind_id: 'P-03', aisle: 'loft', store: 'Mall', sizes: 4, pockets: 2, price_usd: 45 },
      { product_id: 'S-12', name: 'Drizzle Boot', kind_id: 'P-06', aisle: 'cellar', store: 'Mall', sizes: 7, pockets: null, price_usd: 60 },
      { product_id: 'S-13', name: 'Summit', kind_id: 'P-04', aisle: 'loft', store: 'Mall', sizes: 6, pockets: 4, price_usd: 120 },
      { product_id: 'S-14', name: 'Puddle', kind_id: 'P-06', aisle: 'cellar', store: 'Mall', sizes: 5, pockets: null, price_usd: 35 },
      { product_id: 'S-15', name: 'Trail', kind_id: 'P-05', aisle: 'porch', store: 'Outlet', sizes: 8, pockets: null, price_usd: 50 },
      { product_id: 'S-16', name: 'Breeze', kind_id: 'P-03', aisle: 'porch', store: 'Outlet', sizes: 3, pockets: 1, price_usd: 30 },
    ];
    const toEnglish = `// Table -> English: one short sentence per fact. Runs in your browser, sandboxed.
// kind_id points to another row (product -> kind -> kind). Each aisle is in a store.
(rows) => {
  const byId = {};
  for (const row of rows) byId[row.product_id] = row;

  const paragraphs = [];
  const aisles = {};
  for (const row of rows) {
    const kind = byId[row.kind_id];
    const lines = [];
    if (row.aisle) {
      if (kind) lines.push(row.name + ' is a ' + kind.name + '.');
      lines.push(row.name + ' is in the ' + row.aisle + '.');
      if (row.sizes) lines.push(row.name + ' has ' + row.sizes + ' sizes.');
      if (row.pockets) lines.push(row.name + ' has ' + row.pockets + ' pockets.');
      aisles[row.aisle] = row.store;
    } else if (kind) {
      lines.push('A ' + row.name + ' is a kind of ' + kind.name + '.');
    }
    if (lines.length) paragraphs.push(lines.join(' '));
  }
  for (const aisle in aisles) paragraphs.push('The ' + aisle + ' is in ' + aisles[aisle] + '.');
  return paragraphs.join('\\n\\n');
}`;
    const H = helpers(data, 'product_id', 'kind_id'); const products = data.filter((r) => r.aisle);
    const ofKind = (k) => products.filter((r) => H.isA(r, k));
    const others = (r) => products.filter((x) => x !== r).map((x) => lower(x.name)).filter((n) => !n.includes(lower(r.name)) && !lower(r.name).includes(n));
    const key = {
      most: (col, kind, most = true) => { const b = best(ofKind(kind), col, most); return { q: `Which ${kind} has the ${most ? 'most' : 'fewest'} ${col}?`, right: [lower(b.name)], wrong: others(b) }; },
      inAisle: (aisle) => { const xs = products.filter((r) => r.aisle === aisle).map((r) => lower(r.name)); return { q: `What is in the ${aisle}?`, right: xs, all: true, wrong: products.filter((r) => r.aisle !== aisle).map((r) => lower(r.name)).filter((n) => !xs.some((x) => x.includes(n) || n.includes(x))) }; },
      inStore: (name, store) => notSo(yes(`Is ${name} in ${store}?`, H.row(name).store === store)),
      isA: (name, kind) => yes(`Is ${name} a ${kind}?`, H.isA(H.row(name), kind)),
      where: (name) => ({ q: `Where is ${name}?`, right: [H.row(name).aisle], wrong: [...new Set(products.map((r) => r.aisle))].filter((a) => a !== H.row(name).aisle) }),
      total: (col) => ({ q: `How many ${col} are there?`, right: [String(products.reduce((n, r) => n + (r[col] ?? 0), 0))], wrong: products.map((r) => String(r[col])).filter((x) => x !== 'null') }),
    };
    window.SAMPLES.search = {
      tab: 'Product search', title: 'Product search', table: 'catalog', data, toEnglish, docs: (0, eval)(toEnglish)(data),
      blurb: 'A shop catalog. kind_id links a product to its kind (Summit is a parka, a parka is a kind of coat); aisles sit in stores. Search finds rows with the same words; BRAG follows the links. "Drizzle Boot" is a look-alike for "Drizzle".',
      examples: [
        { q: 'Which coat has the most sizes?', shows: 'Search over a kind: only coats count (Summit is a parka, a parka is a coat). Trail and Drizzle Boot have more sizes but are not coats.' },
        { q: 'What is in the loft?', shows: 'A list of results, each one a card picked by ID.' },
        { q: 'Is Breeze in Mall?', shows: 'Places inside places: Breeze is in the porch, the porch is in Outlet.' },
        { q: 'Where is Drizzle?', shows: 'Look-alike names: "Drizzle Boot" is in the cellar, Drizzle is in the loft.' },
      ],
      questions: [key.most('sizes', 'coat'), key.inAisle('loft'), key.inStore('Breeze', 'Mall'), key.where('Drizzle'), key.isA('Summit', 'coat'), key.isA('Puddle', 'coat'),
        key.most('sizes', 'jacket', false), key.inStore('Summit', 'Mall'), key.total('pockets'), key.where('Puddle')],
    };
  }

  /* =====================  Web research  ===================== */
  /* no table: Bigger starts from a few lines you teach, then looks names up on the web (its subject and lesson are shown with the chat) */
  window.SAMPLES.web = {
    tab: 'Web research', title: 'Web research', web: true, questions: [], docs: 'A group is a thing.\nA rapper is a person.',
    blurb: 'No table. Bigger looks names up on the web (Wikipedia, Wikidata, a dictionary), turns what it finds into lines, checks each one, and answers with the source. The chat is the context: ask, then "Tell me more", then a question with "it".',
    examples: [
      { q: 'What is wu tang clan?', shows: 'A name is looked up whole, on Wikipedia, and its parts on Wikidata.' },
      { q: 'How many members does it have?', shows: '"it" is the last name asked about (a lesson line).' },
      { q: 'Tell me more about wu tang clan', shows: 'The next line not said yet in this chat (a lesson line).' },
      { q: 'Tell me more', shows: 'Again: the next one, until all is said.' },
    ],
  };

  /* =====================  2. Company handbook  ===================== */
  {
    const data = [
      { id: 'R-01', name: 'worker', kind_id: null, can_buy: null, can_ride: null, office: null, holidays: null },
      { id: 'R-02', name: 'employee', kind_id: 'R-01', can_buy: 'yes', can_ride: null, office: null, holidays: null },
      { id: 'R-03', name: 'manager', kind_id: 'R-02', can_buy: null, can_ride: 'yes', office: null, holidays: null },
      { id: 'R-04', name: 'intern', kind_id: 'R-02', can_buy: 'no', can_ride: null, office: null, holidays: null },
      { id: 'R-05', name: 'contractor', kind_id: 'R-01', can_buy: 'no', can_ride: null, office: null, holidays: null },
      { id: 'O-01', name: 'London', kind_id: null, can_buy: null, can_ride: null, office: 'England', holidays: null },
      { id: 'O-02', name: 'Paris', kind_id: null, can_buy: null, can_ride: null, office: 'France', holidays: null },
      { id: 'E-21', name: 'Mia', kind_id: 'R-03', can_buy: null, can_ride: null, office: 'London', holidays: 9 },
      { id: 'E-22', name: 'Leo', kind_id: 'R-04', can_buy: null, can_ride: null, office: 'Paris', holidays: 4 },
      { id: 'E-23', name: 'Ada', kind_id: 'R-05', can_buy: null, can_ride: null, office: 'Paris', holidays: 6 },
      { id: 'E-24', name: 'Sam', kind_id: 'R-02', can_buy: null, can_ride: null, office: 'London', holidays: 7 },
    ];
    const toEnglish = `// Table -> English: the handbook's rules as short sentences. Runs in your browser, sandboxed.
// R- rows are roles (kind_id: a manager is a kind of employee), O- rows are offices, E- rows are people.
// can_buy = may buy with the company card; can_ride = may ride the company car.
(rows) => {
  const byId = {};
  for (const row of rows) byId[row.id] = row;

  const an = (word) => (/^[aeiou]/i.test(word) ? 'an ' : 'a ') + word;
  const paragraphs = [];
  for (const row of rows) {
    const kind = byId[row.kind_id];
    const lines = [];
    const role = an(row.name).replace(/^a/, 'A');
    if (row.id.startsWith('R-')) {
      if (kind) lines.push(role + ' is a kind of ' + kind.name + '.');
      if (row.can_buy === 'yes') lines.push(role + ' can buy.');
      if (row.can_buy === 'no') lines.push(role + ' can not buy.');
      if (row.can_ride === 'yes') lines.push(role + ' can ride.');
    } else if (row.id.startsWith('O-')) {
      lines.push(row.name + ' is in ' + row.office + '.');
    } else {
      if (kind) lines.push(row.name + ' is ' + an(kind.name) + '.');
      if (row.office) lines.push(row.name + ' is in ' + row.office + '.');
      if (row.holidays) lines.push(row.name + ' has ' + row.holidays + ' holidays.');
    }
    if (lines.length) paragraphs.push(lines.join(' '));
  }
  return paragraphs.join('\\n\\n');
}`;
    const H = helpers(data, 'id', 'kind_id'); const people = data.filter((r) => r.id.startsWith('E-'));
    /* a rule holds for a person through the nearest role that says it; nothing said = no (closed world) */
    const may = (r, col) => { for (const p of [r, ...H.kinds(r)]) if (p[col]) return p[col] === 'yes'; return false; };
    const country = (r) => H.row(r.office)?.office;
    const key = {
      may: (name, col) => notSo(yes(`Can ${name} ${col.replace('can_', '')}?`, may(H.row(name), col))),
      isA: (name, kind) => yes(`Is ${name} ${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind}?`, H.isA(H.row(name), kind)),
      inCountry: (name, c) => notSo(yes(`Is ${name} in ${c}?`, country(H.row(name)) === c)),
      most: (most = true) => { const b = best(people, 'holidays', most); return { q: `Who has the ${most ? 'most' : 'fewest'} holidays?`, right: [lower(b.name)], wrong: people.filter((x) => x !== b).map((x) => lower(x.name)) }; },
      count: (name) => ({ q: `How many holidays does ${name} have?`, right: [String(H.row(name).holidays)], wrong: people.filter((x) => x.name !== name).map((x) => String(x.holidays)) }),
    };
    window.SAMPLES.handbook = {
      tab: 'Handbook', title: 'Company handbook', table: 'handbook', data, toEnglish, docs: (0, eval)(toEnglish)(data),
      blurb: 'A small company handbook as one table: roles (a manager is a kind of employee), offices, and people. The rules are written once, for a role; answers about a person need the role chain. The intern rule overrides the employee rule: the nearest one wins.',
      examples: [
        { q: 'Can Leo buy?', shows: 'The trap: "An employee can buy" looks like the answer, but Leo is an intern and "An intern can not buy." The nearest rule wins.' },
        { q: 'Can Mia buy?', shows: 'Inherited through two roles: Mia is a manager, a manager is an employee, an employee can buy.' },
        { q: 'Is Leo in France?', shows: 'Places inside places: Leo is in Paris, Paris is in France.' },
        { q: 'Who has the most holidays?', shows: 'Compares a number across rows; one card with the field that decides it.' },
      ],
      questions: [key.may('Leo', 'can_buy'), key.may('Mia', 'can_buy'), key.inCountry('Leo', 'France'), key.most(), key.may('Ada', 'can_buy'), key.may('Mia', 'can_ride'),
        key.isA('Mia', 'worker'), key.isA('Ada', 'employee'), key.inCountry('Sam', 'France'), key.count('Ada'), key.most(false), key.may('Sam', 'can_ride')],
    };
  }

  /* =====================  3. IT inventory  ===================== */
  {
    const data = [
      { item_id: 'C-01', name: 'machine', level: 'category', parent_id: null, room: null, building: null, can_move: null, status: null, ports: null },
      { item_id: 'C-02', name: 'computer', level: 'category', parent_id: 'C-01', room: null, building: null, can_move: null, status: null, ports: null },
      { item_id: 'C-03', name: 'vehicle', level: 'category', parent_id: null, room: null, building: null, can_move: 'yes', status: null, ports: null },
      { item_id: 'M-01', name: 'server', level: 'model', parent_id: 'C-02', room: null, building: null, can_move: 'no', status: null, ports: null },
      { item_id: 'M-02', name: 'laptop', level: 'model', parent_id: 'C-02', room: null, building: null, can_move: 'yes', status: null, ports: null },
      { item_id: 'M-03', name: 'router', level: 'model', parent_id: 'C-01', room: null, building: null, can_move: null, status: null, ports: null },
      { item_id: 'M-04', name: 'truck', level: 'model', parent_id: 'C-03', room: null, building: null, can_move: null, status: null, ports: null },
      { item_id: 'A-101', name: 'Atlas Backup', level: 'asset', parent_id: 'M-01', room: 'vault', building: 'Annex', can_move: null, status: 'active', ports: 2 },
      { item_id: 'A-102', name: 'Atlas', level: 'asset', parent_id: 'M-01', room: 'lab', building: 'Tower', can_move: null, status: 'active', ports: 8 },
      { item_id: 'A-103', name: 'Nova', level: 'asset', parent_id: 'M-04', room: 'yard', building: 'Annex', can_move: null, status: 'active', ports: null },
      { item_id: 'A-104', name: 'Orion', level: 'asset', parent_id: 'M-02', room: 'office', building: 'Tower', can_move: null, status: 'active', ports: 3 },
      { item_id: 'A-105', name: 'Vega', level: 'asset', parent_id: 'M-03', room: 'lab', building: 'Tower', can_move: null, status: 'in repair', ports: 9 },
      { item_id: 'A-106', name: 'Lynx', level: 'asset', parent_id: 'M-02', room: null, building: null, can_move: null, status: 'lost', ports: 2 },
    ];
    const toEnglish = `// Table -> English: one short sentence per fact. Runs in your browser, sandboxed.
// parent_id points to another row of the same table (category -> model -> asset). Each room is in a building.
(rows) => {
  const byId = {};
  for (const row of rows) byId[row.item_id] = row;

  const paragraphs = [];
  const rooms = {};
  for (const row of rows) {
    const parent = byId[row.parent_id];
    const lines = [];
    if (row.level === 'asset') {
      if (parent) lines.push(row.name + ' is a ' + parent.name + '.');
      if (row.room) lines.push(row.name + ' is in the ' + row.room + '.');
      if (row.ports) lines.push(row.name + ' has ' + row.ports + ' ports.');
      if (row.room) rooms[row.room] = row.building;
    } else {
      if (parent) lines.push('A ' + row.name + ' is a kind of ' + parent.name + '.');
      if (row.can_move === 'yes') lines.push('A ' + row.name + ' can move.');
      if (row.can_move === 'no') lines.push('A ' + row.name + ' can not move.');
    }
    if (lines.length) paragraphs.push(lines.join(' '));
  }
  for (const room in rooms) paragraphs.push('The ' + room + ' is in ' + rooms[room] + '.');
  return paragraphs.join('\\n\\n');
}`;
    const H = helpers(data, 'item_id', 'parent_id'); const assets = data.filter((r) => r.level === 'asset');
    const canMove = (r) => { for (const p of [r, ...H.kinds(r)]) if (p.can_move) return p.can_move === 'yes'; return false; };
    const key = {
      isA: (x, y) => yes(`Is ${x} a ${y}?`, H.isA(H.row(x), y)),
      canMove: (x) => yes(`Can ${x} move?`, canMove(H.row(x))),
      inBuilding: (x, b) => notSo(yes(`Is ${x} in ${b}?`, H.row(x).building === b)),
      where: (x) => { const r = H.row(x); return r.room ? { q: `Where is ${x}?`, right: [r.room], wrong: [...new Set(assets.map((a) => a.room).filter((n) => n && n !== r.room))] } : { q: `Where is ${x}?`, right: [], unknownOk: true, wrong: [...new Set(assets.map((a) => a.room).filter(Boolean))] }; },
      most: (kind) => { const b = best(assets.filter((r) => H.isA(r, kind)), 'ports', true); return { q: `Which ${kind} has the most ports?`, right: [lower(b.name)], wrong: assets.filter((x) => x !== b).map((x) => lower(x.name)).filter((n) => !n.includes(lower(b.name)) && !lower(b.name).includes(n)) }; },
    };
    window.SAMPLES.assets = {
      tab: 'IT inventory', title: 'IT inventory', table: 'inventory', data, toEnglish, docs: (0, eval)(toEnglish)(data),
      blurb: 'An IT inventory: categories, models and assets in one table; parent_id links each row to the row above it. Answers need deducing across rows (Orion -> laptop -> computer -> machine), inheriting what a type can or can not do, and rooms inside buildings. "Atlas Backup" is a look-alike for "Atlas".',
      examples: [
        { q: 'Is Orion a machine?', shows: 'Three joins through parent_id: Orion -> laptop -> computer -> machine.' },
        { q: 'Can Atlas move?', shows: '"Can not" is inherited: servers can not move, so Atlas can not.' },
        { q: 'Is Atlas in Tower?', shows: 'Rooms inside buildings, and a look-alike: Atlas Backup is in the Annex.' },
        { q: 'Which computer has the most ports?', shows: 'Compares only computers: Vega has more ports but is a router.' },
      ],
      questions: [key.isA('Orion', 'machine'), key.canMove('Atlas'), key.inBuilding('Atlas', 'Tower'), key.most('computer'), key.canMove('Orion'), key.isA('Nova', 'machine'),
        key.where('Atlas'), key.inBuilding('Nova', 'Tower'), key.isA('Vega', 'computer'), key.where('Lynx'), key.canMove('Nova'), key.most('machine')],
    };
  }
})();
