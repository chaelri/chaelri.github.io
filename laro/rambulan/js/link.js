// Serverless link between the board (iPad/Mac) and phones, for the GitHub Pages build.
//
//   phone  --WebRTC data channel (direct over the hotspot)-->  board     inputs ~30 Hz
//   board  --WebRTC data channel-->  phone                               HUD status
//
// Firebase Realtime Database (plain REST + EventSource, no SDK, no key) is only the
// doorbell: it carries the WebRTC offer/answer once per join. If the direct channel
// does not open within RELAY_AFTER ms the same messages go through the database instead.
//
// Public path rambulan_rooms/<room>: offers/<pid>, answers/<pid>, up/<pid>, down/<pid>.
// Nothing secret lives there (session descriptions + game inputs); rooms are random.

const DB = "https://test-database-55379-default-rtdb.asia-southeast1.firebasedatabase.app/rambulan_rooms";
const ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
const RELAY_AFTER = 6000;
const ICE_WAIT = 2500;

const url = (path) => `${DB}/${path}.json`;
const put = (path, val) => fetch(url(path), { method: "PUT", body: JSON.stringify(val), keepalive: true }).catch(() => {});
const del = (path) => fetch(url(path), { method: "DELETE", keepalive: true }).catch(() => {});

// Stream `path`: cb(key, value|null) per child change. With leaf=true the path is one whole
// object (answers/<pid>) and cb("", value) fires for every PUT of it.
function stream(path, cb, leaf = false) {
  let es = null, dead = false;
  const open = () => {
    if (dead) return;
    es = new EventSource(url(path));
    const handle = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      if (!m) return;
      const p = m.path === "/" ? [] : m.path.split("/").slice(1);
      if (leaf) { if (p.length === 0) cb("", m.data); return; }
      if (p.length === 0) {
        if (m.data && typeof m.data === "object" && e.type === "put") for (const k in m.data) cb(k, m.data[k]);
        else if (m.data === null) cb("", null);
      } else if (p.length === 1) cb(p[0], m.data);
    };
    es.addEventListener("put", handle);
    es.addEventListener("patch", handle);
    es.onerror = () => { if (es.readyState === 2 && !dead) setTimeout(open, 1500); };
  };
  open();
  return { close() { dead = true; if (es) es.close(); } };
}

function gathered(pc) {
  return new Promise((res) => {
    if (pc.iceGatheringState === "complete") return res();
    const t = setTimeout(res, ICE_WAIT);
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } });
  });
}

const rid = () => Math.random().toString(36).slice(2, 10);

// ---------------------------------------------------------------- board
// on(msg) gets the same messages server.py used to deliver: hello / bye / msg.
export function boardLink(room, on) {
  const base = `${room}`;
  const peers = new Map();           // pid -> {pc, r, u, id, relay, n, seen}
  let nDown = 0;
  del(base);                         // start from an empty room

  const live = (p) => p.r && p.r.readyState === "open";
  const drop = (pid, say = true) => {
    const p = peers.get(pid); if (!p) return;
    peers.delete(pid);
    try { p.pc && p.pc.close(); } catch (_) {}
    if (say) on({ t: "bye", pid });
  };

  async function onOffer(pid, o) {
    if (!o) return;
    const old = peers.get(pid);
    if (old && old.id === o.id) return;
    if (old) drop(pid, false);
    const p = { pc: new RTCPeerConnection(ICE), r: null, u: null, id: o.id, relay: false, n: 0, seen: false };
    peers.set(pid, p);
    const gone = () => { if (peers.get(pid) === p && !p.relay) drop(pid); };
    p.pc.ondatachannel = (e) => {
      const ch = e.channel;
      if (ch.label === "r") { p.r = ch; ch.onopen = () => { p.seen = true; on({ t: "hello", pid }); }; ch.onclose = gone; }
      else p.u = ch;
      ch.onmessage = (ev) => { try { on({ t: "msg", pid, m: JSON.parse(ev.data) }); } catch (_) {} };
    };
    p.pc.onconnectionstatechange = () => { if (["failed", "closed", "disconnected"].includes(p.pc.connectionState)) setTimeout(() => { if (p.pc.connectionState !== "connected") gone(); }, 3000); };
    try {
      await p.pc.setRemoteDescription({ type: "offer", sdp: o.sdp });
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      await gathered(p.pc);
      put(`${base}/answers/${pid}`, { id: o.id, sdp: p.pc.localDescription.sdp });
    } catch (e) { drop(pid, false); }
  }

  function onUp(pid, v) {
    if (!v || !v.m) return;
    let p = peers.get(pid);
    if (!p) { p = { pc: null, r: null, u: null, id: "", relay: true, n: 0, seen: false }; peers.set(pid, p); }
    if (live(p)) return;             // direct channel wins; ignore stale relay traffic
    p.relay = true;
    if (!p.seen) { p.seen = true; on({ t: "hello", pid }); }
    on({ t: "msg", pid, m: v.m });
  }

  const s1 = stream(`${base}/offers`, onOffer);
  const s2 = stream(`${base}/up`, onUp);

  function send(to, m) {
    if (to === "*") { for (const pid of peers.keys()) send(pid, m); return; }
    const p = peers.get(to); if (!p) return;
    const text = JSON.stringify(m);
    const ch = m.t === "st" && p.u && p.u.readyState === "open" ? p.u : p.r;
    if (ch && ch.readyState === "open") ch.send(text);
    else if (p.relay) put(`${base}/down/${to}`, { n: ++nDown, m });
  }

  addEventListener("pagehide", () => del(base));
  return {
    send,
    mode: (pid) => { const p = peers.get(pid); return p ? (live(p) ? "direct" : p.relay ? "relay" : "pairing") : "none"; },
    close() { s1.close(); s2.close(); for (const pid of [...peers.keys()]) drop(pid, false); del(base); },
  };
}

// ---------------------------------------------------------------- phone
// onMsg(obj) per board message; onState(ok, mode) on link changes; returns {send}.
export function phoneLink(room, pid, onMsg, onState) {
  const base = `${room}`;
  let pc = null, r = null, u = null, id = "", mode = "none", nUp = 0, lastIn = 0, alive = true, ans = null;
  const state = (m) => { if (m === mode) return; mode = m; onState(m !== "none", m); };

  function start() {
    if (!alive) return;
    try { pc && pc.close(); } catch (_) {}
    if (ans) ans.close();
    pc = new RTCPeerConnection(ICE);
    id = rid();
    const mine = pc;
    r = pc.createDataChannel("r");
    u = pc.createDataChannel("u", { ordered: false, maxRetransmits: 0 });
    const msg = (e) => { try { onMsg(JSON.parse(e.data)); } catch (_) {} };
    r.onmessage = u.onmessage = msg;
    r.onopen = () => { if (mine === pc) state("direct"); };
    r.onclose = () => { if (mine === pc) { state("none"); setTimeout(start, 800); } };
    pc.onconnectionstatechange = () => { if (mine === pc && ["failed", "closed"].includes(pc.connectionState)) { state("none"); setTimeout(start, 800); } };
    setTimeout(() => { if (mine === pc && mode === "none") state("relay"); }, RELAY_AFTER);
    ans = stream(`${base}/answers/${pid}`, async (_, a) => {
      if (!a || a.id !== id || mine !== pc || pc.signalingState !== "have-local-offer") return;
      try { await pc.setRemoteDescription({ type: "answer", sdp: a.sdp }); } catch (_) {}
    }, true);
    (async () => {
      try {
        await pc.setLocalDescription(await pc.createOffer());
        await gathered(pc);
        put(`${base}/offers/${pid}`, { id, sdp: pc.localDescription.sdp });
      } catch (_) {}
    })();
  }

  const down = stream(`${base}/down/${pid}`, (_, v) => { if (v && v.m && mode !== "direct") onMsg(v.m); }, true);
  start();

  addEventListener("pagehide", () => { del(`${base}/offers/${pid}`); del(`${base}/answers/${pid}`); del(`${base}/up/${pid}`); del(`${base}/down/${pid}`); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && mode !== "direct") start(); });

  return {
    send(m) {
      const text = JSON.stringify(m);
      const ch = m.t === "in" && u && u.readyState === "open" ? u : r;
      if (ch && ch.readyState === "open") return ch.send(text);
      if (mode !== "relay") return;
      if (m.t === "in") { const now = performance.now(); if (now - lastIn < 80) return; lastIn = now; }
      put(`${base}/up/${pid}`, { n: ++nUp, m });
    },
    mode: () => mode,
    close() { alive = false; down.close(); if (ans) ans.close(); try { pc.close(); } catch (_) {} },
  };
}

export const newRoom = () => Math.random().toString(36).slice(2, 8).toUpperCase();
