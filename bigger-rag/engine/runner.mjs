// Bigger's always-running loop (owner Dec 7 06:11 "full sweep always running, at its own pace"; 06:15 "our engine drives the order and the loop").
// Run on the machine that serves POST /port:  node runner.mjs [bundle-url-or-path] [port-url]
// Bigger picks the doubt that unlocks most, asks the port, turns replies into assumptions, and rests between rounds; the brain is
// saved to bigger-state.json after every round, so a restart continues where it stopped.
import fs from 'node:fs';
const src = process.argv[2] ?? 'https://thenewurbankid-web.github.io/bigger-rag/engine/bigger.js';
const portUrl = process.argv[3] ?? 'http://localhost:8765/port';
const code = /^https?:/.test(src) ? await (await fetch(src)).text() : fs.readFileSync(src, 'utf8');
new Function(code)(); const B = globalThis.Bigger; console.log('Bigger', B.VERSION, B.commit);
const STATE = 'bigger-state.json';
const b = fs.existsSync(STATE) ? B.restore(JSON.parse(fs.readFileSync(STATE, 'utf8'))) : B.world();
const port = async (req) => { const r = await fetch(portUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req) }); return r.ok ? r.json() : {}; };
for (let round = 1; ; round++) {
  const log = await B.think(b, port, 20, 0.8, `sweep-${new Date().toISOString().slice(0, 10)}`);
  fs.writeFileSync(STATE, JSON.stringify(B.snapshot(b)));
  fs.appendFileSync('bigger-loop.jsonl', log.map((l) => JSON.stringify({ round, ...l, request: { ...l.request, context: l.request.context?.length } })).join('\n') + '\n');
  const open = B.assumptions(b).filter((a) => a.status === 'guess').length;
  console.log(`round ${round}: ${log.length} steps, ${open} open guesses, last: ${log.at(-1)?.became}`);
  await new Promise((r) => setTimeout(r, log.at(-1)?.became?.startsWith('idle') ? 10 * 60_000 : 30_000)); // its own pace: rest longer when nothing is new
}
