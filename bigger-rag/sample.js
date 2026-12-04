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

/* SAMPLE 3, "IT assets": an enterprise-style table (primary key, a foreign key into a sites table, status, cost, dates).
   Look-alike names sit next to the real assets ("Atlas Backup" is a service, "Atlas" is a server); several come first.
   The To English code joins site_id to the site name. The answer key is the rows themselves. */
(() => {
  const data = [
  { asset_id: 'AST-1001', name: 'Atlas Backup', type: 'service', site_id: 'S-04', status: 'active', cost_usd: 1200, updated: '2026-11-02' },
  { asset_id: 'AST-1002', name: 'Orion Print', type: 'printer', site_id: 'S-03', status: 'active', cost_usd: 640, updated: '2026-10-18' },
  { asset_id: 'AST-1003', name: 'Atlas', type: 'server', site_id: 'S-01', status: 'active', cost_usd: 8900, updated: '2026-11-20' },
  { asset_id: 'AST-1004', name: 'Nova Desk', type: 'desk', site_id: 'S-02', status: 'retired', cost_usd: 310, updated: '2025-06-01' },
  { asset_id: 'AST-1005', name: 'Vega Cloud', type: 'service', site_id: 'S-04', status: 'active', cost_usd: 2400, updated: '2026-09-30' },
  { asset_id: 'AST-1006', name: 'Orion', type: 'laptop', site_id: 'S-02', status: 'active', cost_usd: 1850, updated: '2026-11-11' },
  { asset_id: 'AST-1007', name: 'Lynx Scan', type: 'scanner', site_id: 'S-03', status: 'in repair', cost_usd: 420, updated: '2026-08-14' },
  { asset_id: 'AST-1008', name: 'Nova', type: 'truck', site_id: 'S-05', status: 'active', cost_usd: 46000, updated: '2026-07-07' },
  { asset_id: 'AST-1009', name: 'Vega', type: 'router', site_id: 'S-01', status: 'active', cost_usd: 980, updated: '2026-10-02' },
  { asset_id: 'AST-1010', name: 'Lynx', type: 'tablet', site_id: null, status: 'lost', cost_usd: 700, updated: '2026-11-28' },
];
  const toEnglish = `// Table -> English. Runs in your browser, sandboxed. Gets the rows, returns the paragraphs.
// site_id is a foreign key into the sites table; the join happens here, in code.
(records) => {
  const SITES = { 'S-01': 'lab', 'S-02': 'office', 'S-03': 'hall', 'S-04': 'cloud', 'S-05': 'yard' };
  const a = (w) => (/^[aeiou]/i.test(w) ? 'an' : 'a');
  return records.map((r) => [
    \`\${r.name} is \${a(r.type)} \${r.type}.\`,
    SITES[r.site_id] ? \`\${r.name} is in the \${SITES[r.site_id]}.\` : '',
  ].filter(Boolean).join(' ')).join('\\n\\n');
}`;
  const docs = (0, eval)(toEnglish)(data); // our own code, the same text the page shows
  window.SAMPLES.assets = {
    title: 'IT assets table (look-alike names)',
    table: 'assets',
    blurb: 'An IT asset register: each row has an id, a type and a site (a foreign key the code joins to a site name). Names look alike on purpose: "Atlas Backup" is a service, "Atlas" is a server; "Orion Print" is a printer, "Orion" is a laptop. Several look-alikes come before the real rows. Lynx has no site, so "Where is Lynx?" has no answer.',
    data, toEnglish, docs,
    get docsWrongFirst() { return this.docs.split(/\n\s*\n/).reverse().join('\n\n'); },
    /* the guided examples: one click each, the first runs on page load */
    examples: [
      { q: 'Where is Atlas?', shows: 'Look-alike names. "Atlas Backup" is in the cloud; the real Atlas is in the lab. RAG hands back its best-matching sentence, which does not say where; BRAG answers from what it knows about Atlas itself.' },
      { q: 'Is Atlas a server?', shows: 'Yes/no. RAG can only hand back a sentence; BRAG answers yes, with its reason (atlas -> server).' },
      { q: 'Where is Vega?', shows: 'The place comes from a foreign key (site_id S-01) that the table code joins to "lab". "Vega Cloud" sits in the cloud as a trap.' },
      { q: 'Where is Lynx?', shows: 'Not in the data: Lynx has no site. RAG returns a near-miss sentence; BRAG says it does not know instead of guessing.' },
    ],
    questions: [
      { q: 'What is Atlas?', right: ['server'], wrong: ['service', 'backup'] },
      { q: 'Where is Atlas?', right: ['lab'], wrong: ['cloud'] },
      { q: 'Is Atlas a service?', right: ['no', 'not'], wrong: ['yes'] },
      { q: 'Is Atlas a server?', right: ['yes'], wrong: ['no', 'not'] },
      { q: 'What is Orion?', right: ['laptop'], wrong: ['printer', 'print'] },
      { q: 'Where is Orion?', right: ['office'], wrong: ['hall'] },
      { q: 'Is Orion a printer?', right: ['no', 'not'], wrong: ['yes'] },
      { q: 'What is Nova?', right: ['truck'], wrong: ['desk'] },
      { q: 'Where is Nova?', right: ['yard'], wrong: ['office'] },
      { q: 'What is Vega?', right: ['router'], wrong: ['service', 'cloud'] },
      { q: 'Where is Vega?', right: ['lab'], wrong: ['cloud'] },
      { q: 'Is Vega a router?', right: ['yes'], wrong: ['no', 'not'] },
      { q: 'Where is Lynx?', right: [], unknownOk: true, wrong: ['hall', 'tablet', 'scan', 'lab', 'office', 'yard', 'cloud'] },
    ],
  };
})();
