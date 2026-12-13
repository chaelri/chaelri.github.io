// Fake Mac for the phone page: the real page code runs on this data, so screens, transitions and animations are the real ones.
(() => {
  const D = window.demoApi, box = D.box;
  const S = new URLSearchParams(location.search).get("s") || "list";
  const now = () => Date.now(), H = 3600e3;
  const limits = () => [{label: "5h", percent: 38, resets: now() + 2 * H + 2 * 60e3}, {label: "Week", percent: 3, resets: now() + 6.9 * 24 * H}];
  const M = (k, x, id) => ({id: id || k + Math.random().toString(36).slice(2, 7), k, x});
  const chatsData = {
    c1: [M("me", "make the gemini meters flip when I tap them"), M("claude", "On it. I'll add a flip state to the model and a tap target on the meters."),
         M("tool", "Read  battery-island/island.swift"), M("result", "…3601 lines"), M("tool", "Edit  battery-island/island.swift"), M("result", "Edit applied"),
         M("claude", "Done. Tapping the meters now flips between **Gemini** and **Claude and GPT** models.\n\n- 5h and weekly per group\n- dots show which one is on")],
    c2: [M("me", "open /money using local server"), M("claude", "Serving `money/` on http://127.0.0.1:8765.")],
    c3: [M("me", "add Gemini to the phone island too"), M("claude", "Before I start, one question about scope.")],
  };
  const chatFor = id => ({id, messages: chatsData[id] || [], ctx: 48000, tokens: 48000, start: now() - 40e3, version: "2.1.150", model: "Sonnet 5.5", cwd: "~/chaelri.github.io"});
  const chats = () => [
    {id: "c1", name: "fix the notch strip meters", state: "working", detail: "Churning", shells: 0, ctx: 48000},
    {id: "c3", name: "add Gemini to the phone island", state: "idle", detail: "Idle", shells: 1, ctx: 21000},
    {id: "c2", name: "open /money using local server", state: "idle", detail: "Idle", shells: 0, ctx: 12000},
    {id: "x1", name: "refactor the notch strip", state: "idle", detail: "Codex", shells: 0, ctx: 0, codex: true, agent: "codex"},
    {id: "g1", name: "add Gemini to the island", state: "idle", detail: "Gemini Hydrogen", shells: 0, ctx: 0, codex: true, agent: "gemini"}];
  const state = (o = {}) => ({approved: true, on: true, awake: true, clam: false, lid: false, lidMode: "unselected", battery: 78, charging: false,
    push: true, saver: false, vapid: "", limits: limits(), codexLimits: limits(), codexModel: "GPT-6.1 Terra · Medium", geminiModel: "Gemini 4 Hydrogen · Medium",
    geminiLimits: [{kind:"session",label:"Gemini 5h",percent:1,resets:now()+4.9*H},{kind:"weekly_all",label:"Gemini Weekly",percent:1,resets:now()+6.9*24*H},{kind:"session2",label:"Claude 5h",percent:0,resets:now()+4.9*H},{kind:"weekly2",label:"Claude Weekly",percent:0,resets:now()+6.9*24*H}], chats: chats(), asks: [], at: now(), ...o});
  const ask = () => ({id: "a1", chat: "c3", questions: [{question: "Which model should the new phone chat start on?", options: ["Gemini 4 Hydrogen", "Claude Sonnet 5.5"]}]});
  const push = (m) => { box.state.at = now(); box.render ? 0 : 0; D.render(); };
  const later = (ms, fn) => setTimeout(fn, ms);
  const set = (o, ms = 0) => later(ms, () => { Object.assign(box.state, o, {at: now()}); D.render(); });

  window.demoSend = (t, m = {}) => {
    const st = box.state;
    if (t === "open") later(350, () => { box.chat = chatFor(m.id); D.render(); });
    else if (t === "send") {
      const live = st.chats.find(c => c.id === m.id), chat = box.chat; if (!live || !chat) return;
      chat.messages.push(M("me", m.text || "Photo")); live.state = "working"; live.detail = "Churning"; chat.start = now(); D.render();
      later(1000, () => { chat.messages.push(M("tool", "Bash  ls -la")); D.render(); });
      later(1900, () => { chat.messages.push(M("result", "total 48\ndrwxr-xr-x  12 charlie  staff  384 Dec 13 21:30 .")); D.render(); });
      later(3000, () => { chat.messages.push(M("claude", "Got it. Here is what I found: the folder has **12 items**.")); chat.messages.push(M("done", "Churned for 3s · done 9:41 PM")); live.state = "idle"; live.detail = "Idle"; D.render(); });
    } else if (t === "codexNew") {
      const sonnet = (m.model || "").startsWith("claude");
      st.geminiModel = sonnet ? "Claude Sonnet 5.5 · Medium" : "Gemini 4 Hydrogen · Medium";
      later(700, () => { st.chats.unshift({id: "g9", name: "New chat", state: "idle", detail: sonnet ? "Claude Sonnet" : "Gemini Hydrogen", shells: 0, ctx: 0, codex: true, agent: m.agent || "gemini"}); chatsData.g9 = []; D.render(); });
    } else if (t === "new") {
      later(700, () => { st.chats.unshift({id: "c9", name: "New chat", state: "idle", detail: "Idle", shells: 0, ctx: 0}); chatsData.c9 = []; D.render(); });
    } else if (t === "end" || t === "close") { if (m.id) { st.chats = st.chats.filter(c => c.id !== m.id); D.render(); } }
    else if (t === "answer") { st.asks = st.asks.filter(a => a.id !== m.ask); D.render(); }
    else if (t === "awake") { st.awake = !st.awake; D.render(); }
    else if (t === "saver") { st.saver = !st.saver; D.render(); }
    else if (t === "past") later(600, () => { box.past = {agent: m.agent, picks: [{id: "p1", title: "build the island dock app", detail: "yesterday", folder: "~/chaelri.github.io", agent: "claude"}, {id: "p3", title: "summarise the Einstein decom", detail: "2 days ago", folder: "~/chaelri.github.io", agent: "codex"}, {id: "p2", title: "karla cv", detail: "3 days ago", folder: "~/Documents", agent: "gemini"}]}; D.render(); });
  };

  window.demoStart = () => {
    const scenes = {
      launch: () => { box.state = undefined; D.render(); later(1500, () => { box.state = state({approved: false}); D.render(); }); later(3500, () => { box.state = state(); D.render(); }); },
      list: () => { box.state = state(); D.render(); },
      chat: () => { box.state = state(); D.render(); later(1200, () => D.openChat("c1")); },
      stream: () => { box.state = state(); D.render(); later(800, () => D.openChat("c2")); later(2000, () => {
          const ta = document.getElementById("text"), btn = document.getElementById("send") || document.querySelector(".reply .send");
          window.demoSend("send", {id: "c2", text: "now check git status and tell me what changed"}); }); },
      ask: () => { box.state = state({asks: [ask()]}); D.render(); later(1200, () => D.openChat("c3")); },
      lid: () => { box.state = state(); D.render(); set({clam: true, lid: true}, 1800); },
      lidopen: () => { box.state = state({clam: true, lid: true}); D.render(); set({clam: false}, 1800); },
      plug: () => { box.state = state({battery: 60}); D.render(); set({charging: true, battery: 62}, 1500); },
      unplug: () => { box.state = state({battery: 90, charging: true}); D.render(); set({charging: false}, 1500); },
      full: () => { box.state = state({battery: 78, charging: true}); D.render(); set({battery: 80}, 1500); },
      charged: () => { box.state = state({battery: 98, charging: true}); D.render(); set({battery: 100}, 1500); },
      low: () => { box.state = state({battery: 24}); D.render(); set({battery: 19}, 1500); },
      refresh: () => { D.fresh(); box.state = state(); D.render(); set({refreshed: {at: now(), sub: "Your 5-hour window just reset", was: 92}}, 1500); },
      peek: () => { box.state = state(); D.render(); later(1200, () => document.getElementById("peekQuick").click()); },
      asleep: () => { box.state = state({sleep: true}); D.render(); },
      offline: () => { box.state = state({at: now() - 5 * 60e3}); D.render(); },
      codex: () => { box.state = state({chats: [{id: "x1", name: "refactor the notch", state: "idle", detail: "Idle", shells: 0, ctx: 9000, codex: true}, ...chats()]}); D.setAgent("codex"); D.render(); },
      gemini: () => { box.state = state({chats: [{id: "g1", name: "add Gemini to the island", state: "idle", detail: "Gemini", shells: 0, ctx: 0, codex: true, agent: "gemini"}, ...chats()]}); D.setAgent("gemini"); D.render(); },
      past: () => { box.state = state(); D.render(); later(1000, () => document.getElementById("pastFold").click()); },
    };
    (scenes[S] || scenes.list)();
    setInterval(() => { if (box.state && !box.state.sleep && S !== "offline") box.state.at = now(); }, 15000);
  };
})();
