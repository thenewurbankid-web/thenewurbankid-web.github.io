// Docs site behaviour: theme toggle, mobile menu, copy buttons, on-this-page highlight, search.
{
  const root = document.documentElement, $ = (id) => document.getElementById(id);
  $("tbtn")?.addEventListener("click", () => {
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("cockpit-docs-theme", root.dataset.theme); } catch (e) {}
  });
  $("mbtn")?.addEventListener("click", () => $("side")?.classList.toggle("open"));

  for (const pre of document.querySelectorAll("main pre")) {
    const b = document.createElement("button"); b.textContent = "Copy";
    b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(pre.querySelector("code")?.innerText ?? pre.innerText); b.textContent = "Copied"; } catch (e) { b.textContent = "Select and copy"; } setTimeout(() => (b.textContent = "Copy"), 1500); });
    pre.append(b);
  }

  const links = [...document.querySelectorAll(".toc a")];
  if (links.length) {
    const heads = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1)))).filter(Boolean);
    const spy = new IntersectionObserver(() => {
      let cur = heads[0];
      for (const h of heads) if (h.getBoundingClientRect().top < 120) cur = h;
      links.forEach((a) => a.classList.toggle("on", a.hash === "#" + cur?.id));
    }, { rootMargin: "0px 0px -70% 0px" });
    heads.forEach((h) => spy.observe(h));
  }

  const dlg = $("sd"), q = $("sq"), res = $("sr");
  let data = null, sel = 0;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  async function open() {
    dlg.showModal(); q.value = ""; q.focus(); draw();
    if (!data) { try { data = await (await fetch("assets/search.json")).json(); } catch (e) { data = []; } draw(); }
  }
  function draw() {
    const terms = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = !data ? [] : !terms.length ? data.filter((d) => !d.h).slice(0, 12) :
      data.map((d) => { const hay = (d.t + " " + d.h + " " + d.x).toLowerCase(); let s = 0; for (const t of terms) { if (!hay.includes(t)) return null; s += (d.h.toLowerCase().includes(t) ? 3 : 0) + (d.t.toLowerCase().includes(t) ? 2 : 0) + 1; } return [s, d]; })
        .filter(Boolean).sort((a, b) => b[0] - a[0]).slice(0, 20).map((x) => x[1]);
    sel = 0;
    res.innerHTML = !data ? "<p style='padding:12px'>Loading…</p>" : hits.length ? hits.map((d, i) => `<a href="${esc(d.u)}"${i === 0 ? ' class="on"' : ""}>${esc(d.h || d.t)}<small>${esc(d.h ? d.t + " · " : "")}${esc(d.x.slice(0, 110))}</small></a>`).join("") : "<p style='padding:12px'>No results.</p>";
  }
  $("sbtn")?.addEventListener("click", open);
  q?.addEventListener("input", draw);
  q?.addEventListener("keydown", (e) => {
    const items = [...res.querySelectorAll("a")]; if (!items.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); items[sel]?.classList.remove("on"); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; items[sel].classList.add("on"); items[sel].scrollIntoView({ block: "nearest" }); }
    if (e.key === "Enter") { location.href = items[sel].href; dlg.close(); }
  });
  addEventListener("keydown", (e) => {
    if ((e.key === "/" || (e.key === "k" && (e.metaKey || e.ctrlKey))) && !/input|textarea/i.test(document.activeElement?.tagName)) { e.preventDefault(); open(); }
  });
  dlg?.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
}
