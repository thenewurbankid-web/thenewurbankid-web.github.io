// The sample is written to show each failure kind (old list, gossip, a story, a look-alike farm) and puts the true lines first, so it favours Bigger.
// "Wrong ones first" in the page loads the same paragraphs with those moved to the top, scored with the same key.
// The sample: paragraphs (RAG searches them; Bigger reads them in order into facts, first said wins) and questions with the right answer.
window.SAMPLE = {
  /* the same paragraphs, the old / wrong / look-alike ones first: Bigger's "first said wins" then keeps the wrong facts */
  get docsWrongFirst() { const p = this.docs.split(/\n\s*\n/); return [...p.slice(6), ...p.slice(0, 6)].join('\n\n'); },
  docs: `Nell is a girl. A girl is a person. Nell has a farm. Nell can not fly. She sells milk at the market.

The farm has 3 pigs. A pig is an animal. The pigs like mud and sleep in the shade.

The farm has 2 cows. A cow is an animal. The cows are in the barn. The barn is red.

Nell has a red hat. The hat is on the bed.

Ben is a boy. Ben has 4 eggs. Ben gets 2 eggs. He helps on the farm.

Rex is a dog. Rex is big. Rex can run. He guards the gate.

Last year's list. The farm has 5 pigs. Some were sold in the spring.

People in town talk a lot. The cows are in the field.

A story for kids. Nell can fly over the barn on a windy day.

Price list from the shop. Ben has 10 eggs to sell for one coin each.

Tom has a farm too. Tom's farm has 8 pigs and a horse named Star.`,
  questions: [
    { q: 'How many pigs does the farm have?', right: ['3'], wrong: ['5', '8'] },
    { q: 'Where are the cows?', right: ['barn'], wrong: ['field'] },
    { q: 'Can Nell fly?', right: ['no', 'not'], wrong: ['can fly', 'yes'] },
    { q: 'How many eggs does Ben have?', right: ['6'], wrong: ['4', '10', '12'] },
    { q: 'Where is the hat?', right: ['bed'], wrong: [] },
    { q: 'Is a pig an animal?', right: ['yes'], wrong: [] },
    { q: 'Who has a farm?', right: ['nell', 'tom'], wrong: [] }, // both are true in the text ("Tom has a farm too."),
    { q: 'Is Rex an animal?', right: ['yes'], wrong: [] },
    { q: 'Does the farm have a horse?', right: ['no', 'not'], unknownOk: true, wrong: ['yes'] }, // "no" or "I don't know" are both right,
    { q: 'What do the pigs like?', right: ['mud'], wrong: [] },
  ],
};

/* SAMPLE 2, "Pet town": names that look alike. The data is JSON records; a small JS converter (editable in the page, run
   sandboxed in the browser) turns them into the paragraphs. Look-alike names are mixed in, several before the real ones,
   so "first said wins" does not decide it. The answer key is the records themselves. */
window.SAMPLES = { farm: Object.assign(window.SAMPLE, { title: 'Farm: old, wrong and look-alike lines' }) };
(() => {
  const data = [
    { name: 'Bella Cat Cafe', is: 'cafe', at: 'park', note: 'It sells cake and tea.' },
    { name: 'Rover', is: 'cat', at: 'shop' },
    { name: 'Rover Dog Treats', is: 'treat', note: 'They are sold at Dog Town.' },
    { name: 'Max Bird Seed', is: 'food', at: 'shop' },
    { name: 'Bella', is: 'dog', at: 'barn' },
    { name: 'Kit Dog Beds', is: 'bed', note: 'They are big and soft.' },
    { name: 'Dog Town', is: 'shop' },
    { name: 'Kit', is: 'bird', note: 'Kit is small.' },
    { name: 'Max', is: 'dog', at: 'park' },
  ];
  const toEnglish = `// JSON -> English. Runs in your browser, sandboxed. Gets the records, returns the paragraphs.
(records) => records.map((r) => [
  \`\${r.name} is \${/^[aeiou]/i.test(r.is) ? 'an' : 'a'} \${r.is}.\`,
  r.at ? \`\${r.name} is in the \${r.at}.\` : '',
  r.note ?? '',
].filter(Boolean).join(' ')).join('\\n\\n')`;
  const docs = (0, eval)(toEnglish)(data); // our own code, the same text the page shows
  window.SAMPLES.pets = {
    title: 'Pet town: names that look alike (JSON data)',
    blurb: 'Pet town is built from JSON records by a small JS converter. Names collide on purpose: "Bella Cat Cafe" is a cafe, not Bella; "Rover Dog Treats" is a treat, not Rover. Several look-alikes come before the real records, so reading order does not decide it. Fair warning: 7 of the questions are yes/no, which the No-LLM sentence picker cannot answer at all, so pick an LLM to give plain RAG a real chance. The last question has no answer in the data.',
    data, toEnglish, docs,
    get docsWrongFirst() { return this.docs.split(/\n\s*\n/).reverse().join('\n\n'); },
    questions: [
      { q: 'Is Rover a dog?', right: ['no', 'not'], wrong: ['yes'] },
      { q: 'What is Rover?', right: ['cat'], wrong: ['dog', 'treat'] },
      { q: 'Is Bella a cat?', right: ['no', 'not'], wrong: ['yes'] },
      { q: 'Where is Bella?', right: ['barn'], wrong: ['park', 'cafe'] },
      { q: 'Where is Rover?', right: ['shop'], wrong: ['town', 'treat'] },
      { q: 'What is Kit?', right: ['bird'], wrong: ['bed', 'dog'] },
      { q: 'Is Kit a dog?', right: ['no', 'not'], wrong: ['yes'] },
      { q: 'Where is the cafe?', right: ['park'], wrong: [] },
      { q: 'Is Max a bird?', right: ['no', 'not'], wrong: ['yes'] },
      { q: 'Where is Max?', right: ['park'], wrong: ['shop', 'seed'] },
      /* added by the audit: yes-answers too (not only "no"), and a question the text can't answer (Kit has no place) */
      { q: 'Is Rover a cat?', right: ['yes'], wrong: ['no', 'not'] },
      { q: 'Is Max a dog?', right: ['yes'], wrong: ['no', 'not'] },
      { q: 'Where is Kit?', right: [], unknownOk: true, wrong: ['bird', 'small', 'bed', 'shop', 'park', 'barn'] },
    ],
  };
})();

/* SAMPLE 3, "IT inventory": one enterprise-style table where parent_id points to another row (category -> model -> asset).
   Answers need DEDUCING across rows: walking parent_id (Orion -> laptop -> computer -> machine) and inheriting what a type
   can do. Look-alike names ("Atlas Backup" next to "Atlas") are traps for search. The answer key is COMPUTED from the table
   below, never written by hand. */
(() => {
  const data = [
  { item_id: 'C-01', name: 'machine', level: 'category', parent_id: null, site: null, can_move: null, status: null, cost_usd: null },
  { item_id: 'C-02', name: 'computer', level: 'category', parent_id: 'C-01', site: null, can_move: null, status: null, cost_usd: null },
  { item_id: 'C-03', name: 'vehicle', level: 'category', parent_id: null, site: null, can_move: 'yes', status: null, cost_usd: null },
  { item_id: 'C-04', name: 'service', level: 'category', parent_id: null, site: null, can_move: null, status: null, cost_usd: null },
  { item_id: 'M-01', name: 'server', level: 'model', parent_id: 'C-02', site: null, can_move: 'no', status: null, cost_usd: null },
  { item_id: 'M-02', name: 'laptop', level: 'model', parent_id: 'C-02', site: null, can_move: 'yes', status: null, cost_usd: null },
  { item_id: 'M-03', name: 'router', level: 'model', parent_id: 'C-01', site: null, can_move: null, status: null, cost_usd: null },
  { item_id: 'M-04', name: 'printer', level: 'model', parent_id: 'C-01', site: null, can_move: null, status: null, cost_usd: null },
  { item_id: 'M-05', name: 'truck', level: 'model', parent_id: 'C-03', site: null, can_move: null, status: null, cost_usd: null },
  { item_id: 'A-101', name: 'Atlas Backup', level: 'asset', parent_id: 'C-04', site: 'cloud', can_move: null, status: 'active', cost_usd: 1200 },
  { item_id: 'A-102', name: 'Orion Print', level: 'asset', parent_id: 'M-04', site: 'hall', can_move: null, status: 'active', cost_usd: 640 },
  { item_id: 'A-103', name: 'Atlas', level: 'asset', parent_id: 'M-01', site: 'lab', can_move: null, status: 'active', cost_usd: 8900 },
  { item_id: 'A-104', name: 'Nova', level: 'asset', parent_id: 'M-05', site: 'yard', can_move: null, status: 'active', cost_usd: 46000 },
  { item_id: 'A-105', name: 'Orion', level: 'asset', parent_id: 'M-02', site: 'office', can_move: null, status: 'active', cost_usd: 1850 },
  { item_id: 'A-106', name: 'Vega', level: 'asset', parent_id: 'M-03', site: 'lab', can_move: null, status: 'in repair', cost_usd: 980 },
  { item_id: 'A-107', name: 'Lynx', level: 'asset', parent_id: 'M-02', site: null, can_move: null, status: 'lost', cost_usd: 700 },
];
  const toEnglish = `// Table -> English: one short sentence per fact. Runs in your browser, sandboxed.
// parent_id points to another row of the same table (category -> model -> asset).
(rows) => {
  const byId = {};
  for (const row of rows) byId[row.item_id] = row;

  const paragraphs = [];
  for (const row of rows) {
    const parent = byId[row.parent_id];
    const lines = [];
    if (row.level === 'asset') {
      if (parent) lines.push(row.name + ' is a ' + parent.name + '.');
      if (row.site) lines.push(row.name + ' is in the ' + row.site + '.');
    } else {
      if (parent) lines.push('A ' + row.name + ' is a kind of ' + parent.name + '.');
      if (row.can_move === 'yes') lines.push('A ' + row.name + ' can move.');
      if (row.can_move === 'no') lines.push('A ' + row.name + ' can not move.');
    }
    if (lines.length) paragraphs.push(lines.join(' '));
  }
  return paragraphs.join('\\n\\n');
}`;

  /* ---- the answer key, computed from the rows ---- */
  const byId = Object.fromEntries(data.map((r) => [r.item_id, r]));
  const row = (name) => data.find((r) => r.name.toLowerCase() === name.toLowerCase());
  const chain = (r) => { const out = []; for (let p = byId[r.parent_id]; p; p = byId[p.parent_id]) out.push(p); return out; };
  const canMove = (r) => { for (const p of [r, ...chain(r)]) if (p.can_move) return p.can_move === 'yes'; return null; };
  const sites = [...new Set(data.map((r) => r.site).filter(Boolean))];
  const types = data.filter((r) => r.level !== 'asset').map((r) => r.name);
  const yes = (b) => (b ? { right: ['yes'], wrong: ['no', 'not'] } : { right: ['no', 'not'], wrong: ['yes'] });
  const key = {
    isA: (x, y) => ({ q: `Is ${x} a ${y}?`, ...yes(chain(row(x)).some((p) => p.name === y)) }),
    canMove: (x) => { const c = canMove(row(x)); return c == null ? { q: `Can ${x} move?`, right: [], unknownOk: true, wrong: ['yes', 'no'] } : { q: `Can ${x} move?`, ...yes(c) }; },
    what: (x) => { const t = chain(row(x))[0].name; return { q: `What is ${x}?`, right: [t], wrong: types.filter((n) => n !== t && !chain(row(x)).some((p) => p.name === n)) }; },
    where: (x) => { const s = row(x).site; return s ? { q: `Where is ${x}?`, right: [s], wrong: sites.filter((n) => n !== s) } : { q: `Where is ${x}?`, right: [], unknownOk: true, wrong: sites }; },
  };
  const docs = (0, eval)(toEnglish)(data); // our own code, the same text the page shows
  window.SAMPLES.assets = {
    title: 'IT inventory (needs deducing)',
    table: 'inventory',
    blurb: 'An IT inventory: categories, models and assets in one table; parent_id links each row to the row above it. Questions need deducing across rows (Orion -> laptop -> computer -> machine) and inheriting what a type can do. Look-alike names ("Atlas Backup", "Orion Print") are traps for search. The answer key is computed from the table. A table says all there is, so this example\'s answering subject says "no" when Bigger was not told.',
    subject: '# A table says all there is: what it does not say is not so.\nWhen I was not told, I say no.\nWhen nobody told me what someone is, I ask.\nWhen two lines clash, I ask which is right.\nWhen a name does not fit, I ask if it is another one.\nSomeone I was told about is not real.',
    data, toEnglish, docs,
    get docsWrongFirst() { return this.docs.split(/\n\s*\n/).reverse().join('\n\n'); },
    examples: [
      { q: 'Is Orion a machine?', shows: 'Three joins: Orion -> laptop -> computer -> machine, through parent_id. Search finds Orion\'s row but not the chain; BRAG walks it and shows the because line.' },
      { q: 'Can Orion move?', shows: 'Inherited: the table says laptops can move, never Orion. BRAG deduces it through the type.' },
      { q: 'Where is Atlas?', shows: 'Look-alike names: "Atlas Backup" is in the cloud, the real Atlas is in the lab.' },
      { q: 'Is Nova a machine?', shows: 'A "no" that needs reasoning: Nova is a truck, a truck is a vehicle, and nothing makes a vehicle a machine.' },
    ],
    questions: [
      key.isA('Orion', 'machine'), key.canMove('Orion'), key.isA('Atlas', 'computer'), key.where('Atlas'), key.canMove('Nova'), key.isA('Nova', 'machine'),
      key.canMove('Atlas'), key.isA('Vega', 'computer'), key.what('Lynx'), key.where('Lynx'), key.isA('Atlas', 'machine'), key.what('Vega'), key.where('Orion'),
    ],
  };
})();
