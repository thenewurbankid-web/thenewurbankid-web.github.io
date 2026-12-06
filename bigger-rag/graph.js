/* The word graph you can edit (owner Dec 6). Drawn with Cytoscape.js (MIT, vendor/). Two-way: every edit becomes a taught line or a take-back,
   shown before it applies and said back by Bigger, through the same page tools Claude uses; any change to the lines redraws the graph. */
(() => {
  const $ = (id) => document.getElementById(id); let cy = null, from = null, pending = null;
  const api = () => window.BiggerSearch;
  function load() { return window.cytoscape ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/cytoscape.min.js'; s.onload = ok; s.onerror = () => no(new Error('could not load the graph library')); document.head.append(s); }); }
  async function data() { const g = await api().bigger_word_graph(); const subj = (await api().subject_list()).subject.filter((x) => x.kept).map((x) => x.line.toLowerCase());
    const mine = (a, b) => subj.some((l) => new RegExp(`^(an? )?${a}s? (is|are) (an? )?${b}s?\\.$`).test(l));
    const words = new Set(); for (const l of g.links) { words.add(l.word); words.add(l.isA); }
    return [...[...words].map((w) => ({ data: { id: w, label: w, root: g.roots.includes(w) ? 1 : 0 } })), ...g.links.map((l) => ({ data: { id: `${l.word}>${l.isA}`, source: l.word, target: l.isA, mine: mine(l.word, l.isA) ? 1 : 0 } }))]; }
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  async function draw() { const box = $('cy'); if (!box || box.hidden) return; const els = await data(); const pos = {}; cy?.nodes().forEach((n) => { pos[n.id()] = n.position(); });
    if (!cy) { cy = window.cytoscape({ container: box, wheelSensitivity: 0.3, style: [
        { selector: 'node', style: { label: 'data(label)', 'font-size': 10, color: css('--text'), 'background-color': css('--line'), width: 10, height: 10, 'text-valign': 'bottom', 'text-margin-y': 2 } },
        { selector: 'node[root = 1]', style: { 'background-color': css('--bigger'), 'font-weight': 'bold', 'font-size': 13, width: 16, height: 16 } },
        { selector: 'node.from', style: { 'background-color': css('--accent'), width: 18, height: 18 } },
        { selector: 'edge', style: { width: 1, 'line-color': css('--line'), 'target-arrow-shape': 'triangle', 'target-arrow-color': css('--line'), 'arrow-scale': 0.6, 'curve-style': 'straight' } },
        { selector: 'edge[mine = 1]', style: { width: 2.5, 'line-color': css('--good'), 'target-arrow-color': css('--good') } },
        { selector: ':selected', style: { 'line-color': css('--accent'), 'target-arrow-color': css('--accent'), 'background-color': css('--accent') } }] });
      cy.on('tap', 'node', (e) => pick(e.target.id())); cy.on('tap', 'edge', (e) => pickEdge(e.target)); cy.on('tap', (e) => { if (e.target === cy) clear(); }); }
    cy.elements().remove(); cy.add(els); const fresh = cy.nodes().filter((n) => !pos[n.id()]);
    if (fresh.length === cy.nodes().length) cy.layout({ name: 'cose', animate: false, nodeRepulsion: () => 9000, idealEdgeLength: () => 40, gravity: 0.6, numIter: 1500, randomize: true }).run(); else { cy.nodes().forEach((n) => { if (pos[n.id()]) n.position(pos[n.id()]); }); if (fresh.length) fresh.layout({ name: 'grid', boundingBox: { x1: 0, y1: 0, w: 200, h: 100 } }).run(); }
    $('cycount').textContent = `${cy.nodes().length} words · ${cy.edges().length} links · ${cy.edges('[mine = 1]').length} taught by you or Claude (green)`; }
  function bar(text, actions = []) { const b = $('cybar'); b.replaceChildren(document.createTextNode(text)); for (const [label, fn, primary] of actions) { const x = document.createElement('button'); x.type = 'button'; x.className = `btn sm${primary ? ' primary' : ''}`; x.textContent = label; x.onclick = fn; b.append(' ', x); } }
  function clear() { from = null; pending = null; cy?.nodes().removeClass('from'); bar('Tap a word, then tap what it is a kind of, to teach a link. Tap a green link to take it back.'); }
  function pick(w) { if (!from) { from = w; cy.$id(w).addClass('from'); bar(`"${w}" picked. Now tap what a ${w} is a kind of.`, [['Cancel', clear]]); return; }
    if (from === w) return clear(); pending = `A ${from} is ${/^[aeiou]/.test(w) ? 'an' : 'a'} ${w}.`; bar(`Line to teach: "${pending}"`, [['Teach it', teachPending, true], ['Cancel', clear]]); }
  async function teachPending() { const line = pending; const r = api().teachAs(line, 'you'); clear(); bar(r.kept ? `Kept: "${line}" It is in the research subject, and the graph shows it.` : `Not kept: ${r.why}`); }
  function pickEdge(e) { const line = `A ${e.data('source')} is ${/^[aeiou]/.test(e.data('target')) ? 'an' : 'a'} ${e.data('target')}.`; if (!e.data('mine')) { bar(`"${line}" is Bigger's base knowledge. It can't be taken back here; teach a different link instead.`, [['OK', clear]]); return; }
    bar(`Take back: "${line}"?`, [['Take it back', async () => { const r = api().takeBack(line); clear(); bar(r.taken_back ? `Taken back: "${line}". Bigger re-learned without it.` : `I could not find "${line}" in the subject.`); }, true], ['Cancel', clear]]); }
  let t = null; window.addEventListener('bigger-changed', () => { if (!cy) return; clearTimeout(t); t = setTimeout(draw, 150); });
  function setup() { const btn = $('cyopen'); if (!btn) return; btn.onclick = async () => { const box = $('cy'); box.hidden = !box.hidden; btn.textContent = box.hidden ? 'Open the graph editor' : 'Close the graph editor'; $('cybar').hidden = box.hidden; if (box.hidden) return;
      bar('Loading…'); try { await load(); await draw(); clear(); } catch (e) { bar(`The graph could not load: ${e.message}`); } };
    $('cyfit').onclick = () => cy?.fit(undefined, 20); $('cyfind').onchange = () => { const n = cy?.$id($('cyfind').value.trim().toLowerCase()); if (n?.length) { cy.animate({ center: { eles: n }, zoom: 1.6 }); n.select(); } }; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
