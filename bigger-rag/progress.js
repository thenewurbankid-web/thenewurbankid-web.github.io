/* ModelProgress: a progress bar for downloading and loading a model in the browser.
   Two stages, each with its own bar: Download (MB of total, percent, speed) and Load into the GPU (shards of total).
   Use: const bar = ModelProgress.create(box, 'Qwen3 4B'); L.loadWebLLM(id, bar.update); then bar.done() or bar.fail(msg).
   update(progress 0..1, text) reads WebLLM's progress text ("Fetching param cache[12/80]: 345MB fetched. 23% completed…",
   "Loading model from cache[3/80]: …"); any other loader can call update(progress, '') and gets one plain bar. */
(() => {
  const css = `.mprog{border:1px solid var(--line,#444);border-radius:10px;padding:8px 10px;margin:6px 0;font-size:13px;display:grid;gap:6px;max-width:560px}
.mprog .mrow{display:grid;grid-template-columns:7.5em 1fr;gap:8px;align-items:center}.mprog .mlab{color:var(--dim,#999)}
.mprog .mbar{height:10px;border-radius:6px;background:var(--panel,#2a2a2a);border:1px solid var(--line,#444);overflow:hidden}
.mprog .mfill{height:100%;width:0;background:var(--bigger,#c586c0);transition:width .3s}.mprog .mrow.done .mfill{background:var(--good,#4ec9b0)}
.mprog .mtxt{grid-column:2;color:var(--dim,#999);font-variant-numeric:tabular-nums}.mprog .mhead{font-weight:600}.mprog.fail{border-color:var(--bad,#f48771)}`;
  const addCss = () => { if (document.getElementById('mprog-css')) return; const s = document.createElement('style'); s.id = 'mprog-css'; s.textContent = css; document.head.append(s); };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const mb = (x) => (x >= 1000 ? `${(x / 1000).toFixed(2)} GB` : `${Math.round(x)} MB`);
  function create(box, name = 'the model') { addCss(); box.querySelector('.mprog')?.remove();
    const root = el('div', 'mprog'); root.setAttribute('role', 'group'); root.setAttribute('aria-label', `Loading ${name}`); const head = el('div', 'mhead', `Getting ${name} ready`);
    const stage = (label) => { const r = el('div', 'mrow'); const bar = el('div', 'mbar'); const fill = el('div', 'mfill'); bar.append(fill); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); const t = el('div', 'mtxt', 'waiting'); r.append(el('span', 'mlab', label), bar, t); root.append(r);
      return { set(p, text) { const v = Math.max(0, Math.min(100, Math.round(p * 100))); fill.style.width = `${v}%`; bar.setAttribute('aria-valuenow', String(v)); t.textContent = text; }, finish(text) { this.set(1, text); r.classList.add('done'); } }; };
    root.append(head); const dl = stage('1. Download'); const ld = stage('2. Load to GPU'); box.append(root);
    const t0 = Date.now(); let dlDone = false, last = { p: 0, mbNow: 0 };
    return {
      update(p = 0, text = '') { const s = String(text); const secs = Math.round((Date.now() - t0) / 1000);
        const shard = /\[(\d+)\/(\d+)\]/.exec(s); const got = /([\d.]+)\s*MB (?:fetched|loaded)/i.exec(s); const pct = /(\d+)% completed/i.exec(s); const frac = pct ? Number(pct[1]) / 100 : p;
        if (/fetching/i.test(s) || (!/loading/i.test(s) && !dlDone)) { const now = got ? Number(got[1]) : null; const total = now && frac > 0.01 ? now / frac : null; const speed = now && secs ? now / secs : null;
          dl.set(frac, `${now != null ? `${mb(now)}${total ? ` of ${mb(total)}` : ''} · ` : ''}${Math.round(frac * 100)}%${speed ? ` · ${speed.toFixed(1)} MB/s` : ''} · ${secs} s${/cache/i.test(s) && !/fetch/i.test(s) ? ' (from this browser\'s cache)' : ''}`); last = { p: frac, mbNow: now ?? last.mbNow }; if (frac >= 1) { dlDone = true; dl.finish(`${last.mbNow ? `${mb(last.mbNow)} · ` : ''}done`); } }
        else { if (!dlDone) { dlDone = true; dl.finish(`${last.mbNow ? `${mb(last.mbNow)} · ` : ''}done (or already in this browser)`); } const f = shard ? Number(shard[1]) / Number(shard[2]) : frac; ld.set(f, `${shard ? `part ${shard[1]} of ${shard[2]} · ` : ''}${Math.round(f * 100)}% · ${secs} s`); } },
      done(msg = `${name} is ready.`) { if (!dlDone) dl.finish('done'); ld.finish('done'); head.textContent = msg; },
      fail(msg) { root.classList.add('fail'); head.textContent = msg; },
      remove() { root.remove(); } };
  }
  window.ModelProgress = { create };
})();
