/* tlw pick widget: <script src="/tlw.js"></script> at the end of any tlw page.
   Mark each option's choose button with data-pick="A" (add data-multi on <body> for multi-select).
   Adds a selected state to those buttons and a panel at the end of the page:
   your pick + comment box + submit. Submit POSTs to /submit (tools/tlw/serve.py).
   Confidence card (Charlie, 2026-11-28: every tlw shows how final Claude thinks it is):
     <script>window.TLW_CONFIDENCE={score:6,holds:"what keeps it from a 10",next:"the next step"}</script> before this script.
   Full-screen pages (games, 3d): <body data-tlw-drawer> turns the panel into a corner drawer. */
(() => {
  const multi = document.body.hasAttribute("data-multi");
  const picks = new Set();
  const css = `
  #tlwPanel,#tlwPanel *{box-sizing:border-box}
  .tlw-pick-on{background:var(--pink,#db2777)!important;border-color:var(--pink,#db2777)!important;color:#fff!important}
  #tlwPanel{max-width:720px;margin:64px auto 0;padding:24px;border-radius:21px;background:var(--card,#1b2238);border:1px solid var(--line,rgba(255,255,255,.1));display:flex;flex-direction:column;gap:16px;font-family:inherit;color:var(--ink,#e6edf7)}
  #tlwPanel h2{font-size:24px;font-weight:800;line-height:1.1;margin:0}
  #tlwPanel .tlw-sel{color:var(--muted,#a9b0c0);font-size:15px;margin:0}
  #tlwPanel .tlw-sel b{color:var(--ink,#e6edf7)}
  #tlwPanel textarea{width:100%;min-height:96px;resize:vertical;padding:16px;border-radius:13px;border:1px solid var(--line,rgba(255,255,255,.1));background:var(--bg,#0f1424);color:inherit;font-size:16px;line-height:1.4;font-family:inherit}
  #tlwPanel textarea:focus{outline:3px solid var(--pink,#db2777);outline-offset:2px}
  #tlwPanel .tlw-row{display:flex;align-items:center;gap:16px;flex-wrap:wrap}
  #tlwSend{height:48px;padding:0 24px;border-radius:999px;border:0;background:var(--pink,#db2777);color:#fff;font-size:15px;font-weight:800;line-height:1;font-family:inherit;cursor:pointer}
  #tlwSend:disabled{opacity:.45;cursor:default}
  #tlwSend:focus-visible{outline:3px solid #fff;outline-offset:2px}
  #tlwMsg{font-size:15px;color:var(--muted,#a9b0c0)}
  .tlw-conf{display:grid;grid-template-columns:auto 1fr;gap:8px 24px;align-items:center;padding:16px 24px;border-radius:13px;background:var(--bg,#0f1424)}
  .tlw-conf .n{font-size:38px;font-weight:800;line-height:1;grid-row:span 2}
  .tlw-conf .n small{font-size:15px;font-weight:600;color:var(--muted,#a9b0c0)}
  .tlw-conf .k{font-size:12px;letter-spacing:.12em;text-transform:uppercase;font-weight:700;color:var(--muted,#a9b0c0)}
  .tlw-meter{display:flex;gap:4px}
  .tlw-meter i{flex:1;height:8px;border-radius:999px;background:rgba(255,255,255,.12)}
  .tlw-meter i.on{background:var(--c)}
  .tlw-conf p{grid-column:1/-1;margin:0;font-size:15px;line-height:22px;color:var(--ink,#e6edf7)}
  .tlw-conf p b{color:var(--muted,#a9b0c0);font-weight:600}
  body[data-tlw-drawer] #tlwPanel{position:fixed;right:16px;bottom:16px;z-index:50;margin:0;width:min(420px,calc(100% - 32px));max-height:calc(100% - 96px);overflow:auto;box-shadow:0 16px 40px rgba(0,0,0,.45);display:none}
  body[data-tlw-drawer].tlw-open #tlwPanel{display:flex}
  #tlwFab{position:fixed;right:16px;bottom:16px;z-index:51;height:44px;padding:0 20px;border-radius:999px;border:0;background:var(--card,#1b2238);color:var(--ink,#e6edf7);font-size:15px;font-weight:600;line-height:1;font-family:inherit;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.4)}
  body.tlw-open #tlwFab{bottom:auto;top:16px}
  .tlw-own{--card:#1b2238;--ink:#e6edf7;--muted:#a9b0c0;--line:rgba(255,255,255,.1);--bg:#0f1424}`;
  document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

  const panel = document.createElement("section");
  panel.id = "tlwPanel";
  const C = window.TLW_CONFIDENCE;
  const conf = C ? (() => { const n = Math.max(0, Math.min(10, +C.score)), col = n >= 8 ? "#5fd3a5" : n >= 6 ? "#f5c76b" : "#f0506b";
    return `<div class="tlw-conf" style="--c:${col}"><div class="n">${n}<small>/10</small></div><div class="k">how final</div>
      <div class="tlw-meter">${[...Array(10)].map((_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</div>
      ${C.holds ? `<p><b>Holds it back:</b> ${C.holds}</p>` : ""}${C.next ? `<p><b>Next:</b> ${C.next}</p>` : ""}</div>`; })() : "";
  const agent = (window.TLW_AGENT || "").trim();
  const submitLabel = agent ? `submit to ${agent}` : "submit";
  const sentLabel = agent ? `sent. ${agent} has it.` : "sent.";
  panel.innerHTML = conf + `<h2>your answer</h2>
    <p class="tlw-sel" id="tlwSel">Nothing picked yet.</p>
    <textarea id="tlwNote" placeholder="Anything to add or change. Enter sends, Shift+Enter for a new line."></textarea>
    <div class="tlw-row"><button id="tlwSend" disabled>${submitLabel}</button><span id="tlwMsg"></span></div>`;
  const drawer = document.body.hasAttribute("data-tlw-drawer");
  (drawer ? document.body : document.querySelector(".wrap") || document.body).appendChild(panel);
  // page sets only some of the vars the panel borrows (e.g. a brown --ink but no --card) -> use the panel's own set
  const own = !getComputedStyle(document.documentElement).getPropertyValue("--card").trim(); if (own) panel.classList.add("tlw-own");
  if (drawer) {
    const fab = document.createElement("button"); fab.id = "tlwFab";
    fab.textContent = C ? `feedback · ${C.score}/10` : "feedback"; if (own) fab.classList.add("tlw-own"); document.body.appendChild(fab);
    fab.onclick = () => { const o = document.body.classList.toggle("tlw-open"); fab.textContent = o ? "close" : C ? `feedback · ${C.score}/10` : "feedback"; };
  }

  const sel = panel.querySelector("#tlwSel"), note = panel.querySelector("#tlwNote"),
        send = panel.querySelector("#tlwSend"), msg = panel.querySelector("#tlwMsg");
  const btns = () => [...document.querySelectorAll("[data-pick]")];
  const label = b => b.dataset.label || b.dataset.pick;
  const refresh = () => {
    btns().forEach(b => {
      const on = picks.has(b.dataset.pick);
      b.classList.toggle("tlw-pick-on", on);
      b.setAttribute("aria-pressed", on);
      if (!b.dataset.text) b.dataset.text = b.textContent;
      b.textContent = on ? "picked " + b.dataset.pick : b.dataset.text;
    });
    const names = btns().filter(b => picks.has(b.dataset.pick)).map(label);
    sel.innerHTML = names.length ? "Picked: <b>" + names.join(", ") + "</b>" : "Nothing picked yet.";
    send.disabled = !names.length && !note.value.trim();
    msg.textContent = "";
  };
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-pick]");
    if (!b) return;
    const k = b.dataset.pick;
    if (picks.has(k)) picks.delete(k);
    else { if (!multi) picks.clear(); else if(b.dataset.pickGroup)btns().filter(x=>x.dataset.pickGroup===b.dataset.pickGroup).forEach(x=>picks.delete(x.dataset.pick)); picks.add(k); }
    refresh();
  });
  note.addEventListener("input", refresh);
  // Enter sends, Shift+Enter is a new line (Charlie, 2026-12-08).
  note.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    if (!send.disabled) send.click();
  });
  send.addEventListener("click", async () => {
    send.disabled = true; msg.textContent = "sending";
    const picked = btns().filter(b => picks.has(b.dataset.pick)).map(b => ({ id: b.dataset.pick, label: label(b) }));
    try {
      const r = await fetch("/submit", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page: document.title, picked, comment: note.value.trim() }) });
      if (!r.ok) throw 0;
      msg.textContent = sentLabel;
      send.textContent = "submit again";
      send.disabled = false;
    } catch { msg.textContent = "could not send. is the tlw server running?"; send.disabled = false; }
  });
  refresh();
})();
