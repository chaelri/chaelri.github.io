// sw.js — Gem Arena offline-first shell (same aggressive pattern as devo).
//   - Every SW update gets a brand-new shell cache (Date.now() in the id), skips waiting
//     and claims open tabs at once; old shell caches are deleted on activate.
//   - App shell (index.html, gem-chibi.js, manifest, icons): network first, no-store,
//     but give up after NET_TIMEOUT_MS and serve the cached copy.
//   - three.js + addons (jsdelivr) and Google Fonts: cache first, refreshed in the background.
//   - Sound effects and map pictures: cache first, never revalidated (bump SFX_CACHE, or the picture's ?v=, if they change).

// One fixed shell cache. (A Date.now() name made a new cache every time the browser restarted the worker,
// and caches.match() then served the OLDEST copy on a slow network - a stale, crashing build.)
// Bump SW_VERSION on any change to this file; network-first keeps the shell itself fresh.
const SW_VERSION = 117;
const SHELL_CACHE = "gem-arena-shell";
const CDN_CACHE = "gem-arena-cdn-v1";
const SFX_CACHE = "gem-arena-sfx-v1";
const KEEP = new Set([CDN_CACHE, SFX_CACHE]);
const NET_TIMEOUT_MS = 6000; // the game page is big; give a slow connection more time before falling back
const WEAK_WINDOW_MS = 30000;
let weakUntil = 0;

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./gem-chibi.js",
  "./gem-chibi.js?v=bloom11",
  "./meta/save.js?v=7",
  "./meta/economy.js?v=2",
  "./story/ch1.js?v=6",
  "./story/scenes.js?v=5",
  "./voice/lines.js?v=4",
  "./js/scenes.js?v=6",
  "./js/core.js?v=22",
  "./js/bosslab.js?v=1",
  "./js/victory.js?v=14",
  "./js/balert.js?v=5",
  "./js/zoo.js?v=1",
  "./js/finisher.js?v=6",
  "./js/xray.js?v=3",
  "./js/net.js?v=11",
  "./js/duo.js?v=18",
  "./js/squad.js?v=5",
  "./js/lobby.js?v=3",
  "./js/climb.js?v=9",
  "./js/forge.js?v=2",
  "./js/arts.js?v=1",
  "./js/arts-kit.js?v=1",
  "./js/arts-ult.js?v=1",
  "./js/royale-wilds.js?v=1",
  "./js/wilds.js?v=2",
  "./js/forge-ui.js?v=1",
  "./js/poses.js?v=2",
  "./js/skillroom.js?v=4",
  "./js/variants.js?v=3",
  "./js/world.js?v=16",
  "./js/herolooks.js?v=3",
  "./js/heroes2.js?v=6",
  "./js/koa.js?v=4",
  "./js/kiln.js?v=5",
  "./js/vex-lumi.js?v=5",
  "./js/koa-iris-look.js?v=5",
  "./js/kits.js?v=4",
  "./js/bram.js?v=3",
  "./js/sable.js?v=3",
  "./js/koa-iris.js?v=8",
  "./js/royale-kits2.js?v=6",
  "./js/royale-koa-iris.js?v=5",
  "./js/warden.js?v=5",
  "./js/hero.js?v=19",
  "./js/enemies.js?v=23",
  "./js/forest-foes.js?v=2",
  "./js/combat.js?v=42",
  "./js/moves.js?v=9",
  "./js/skills.js?v=25",
  "./js/game.js?v=31",
  "./js/stadium.js?v=5",
  "./js/story.js?v=54",
  "./js/update.js?v=63",
  "./js/team.js?v=30",
  "./js/royale-map.js?v=14",
  "./js/royale-build.js?v=10",
  "./js/royale-forest.js?v=7",
  "./js/royale-world.js?v=3",
  "./js/royale-toys.js?v=3",
  "./js/royale-more.js?v=2",
  "./js/royale-bay.js?v=3",
  "./js/royale-sands.js?v=5",
  "./js/royale-fair.js?v=2",
  "./js/map-foes.js?v=1",
  "./js/royale-intro.js?v=3",
  "./js/royale-light.js?v=3",
  "./js/royale-fuse.js?v=3",
  "./js/royale-kits.js?v=18",
  "./js/royale-loot.js?v=9",
  "./js/royale-bots.js?v=41",
  "./js/royale-duel.js?v=6",
  "./js/royale-cloak.js?v=4",
  "./js/royale-anim.js?v=15",
  "./js/royale-power.js?v=9",
  "./js/royale-icons.js?v=1",
  "./js/royale-hunt.js?v=1",
  "./js/royale.js?v=62",
  "./js/stun.js?v=1",
  "./js/royale-warm.js?v=2",
  "./js/practice.js?v=6",
  "./js/royale-rise.js?v=2",
  "./js/cards.js?v=1",
  "./js/app.js?v=20",
  "./js/route.js?v=28",
  "./js/academy.js?v=7",
  "./js/cutscene.js?v=10",
  "./js/camera.js?v=24",
  "./js/title.js?v=6",
  "./js/sol.js?v=12",
  "./js/veya.js?v=8",
  "./js/rook.js?v=8",
  "./js/main.js?v=23",
  "./js/kael.js?v=70",
  "./js/wren.js?v=14",
  "./js/sound2.js?v=3",
  "./manifest.json",
  "./fonts/newsreader-italic.woff2", /* the title face */
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon.svg",
];
const CDN_ASSETS = [
  "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/OutputPass.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/RenderPass.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/UnrealBloomPass.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/BokehPass.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/MaskPass.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/Pass.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/ShaderPass.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/shaders/BokehShader.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/shaders/CopyShader.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/shaders/LuminosityHighPassShader.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/shaders/OutputShader.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js",
  "https://fonts.googleapis.com/css2?family=Fredoka:wght@300..700&display=swap",
];
const CDN_HOSTS = new Set(["cdn.jsdelivr.net", "www.gstatic.com", "fonts.googleapis.com", "fonts.gstatic.com"]);

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    // one by one, not addAll: a single 404 must not fail the whole install
    await Promise.allSettled(CORE_ASSETS.map(async (url) => {
      const res = await fetch(new Request(url, { cache: "no-store" }));
      if (!res.ok) throw new Error(`${url} → ${res.status}`);
      await shell.put(url, res);
    }));
    const cdn = await caches.open(CDN_CACHE);
    await Promise.allSettled(CDN_ASSETS.map(async (url) => {
      if (await cdn.match(url)) return;
      const res = await fetch(url);
      if (res.ok || res.type === "opaque") await cdn.put(url, res);
    }));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== SHELL_CACHE && !KEEP.has(k)).map((k) => caches.delete(k))); // also clears the old gem-arena-ga-* piles
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin !== self.location.origin) {
    if (CDN_HOSTS.has(url.hostname)) event.respondWith(cacheFirst(req, CDN_CACHE, true));
    return;
  }
  if (url.pathname.includes("/sfx/") || url.pathname.includes("/music/") || url.pathname.includes("/assets/maps/")) { event.respondWith(cacheFirst(req, SFX_CACHE, false)); return; }

  if (req.mode === "navigate") {
    event.respondWith(networkWithTimeout(event, req, "./index.html")
      .then((res) => res || new Response("Offline", { status: 503, statusText: "Offline" })));
    return;
  }
  event.respondWith(networkWithTimeout(event, req)
    .then((res) => res || new Response("Offline and not cached", { status: 504, statusText: "Gateway Timeout" })));
});

async function cacheFirst(req, cacheName, refresh) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit && !refresh) return hit;
  const update = fetch(req).then((res) => {
    if (res.ok || res.type === "opaque") cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  if (hit) return hit;
  return (await update) || new Response("Offline and not cached", { status: 504, statusText: "Gateway Timeout" });
}

function networkWithTimeout(event, req, fallbackUrl) {
  const network = fetch(req, { cache: "no-store" }).then(async (res) => {
    if (res.ok) { const cache = await caches.open(SHELL_CACHE); await cache.put(fallbackUrl || req, res.clone()); }
    return res;
  });
  event.waitUntil(network.catch(() => {}));
  const fromCache = async () => {
    const shell = await caches.open(SHELL_CACHE); // only our one shell cache, never an old leftover
    return (await shell.match(req, { ignoreSearch: req.mode === "navigate" })) ||
      (fallbackUrl && ((await shell.match(fallbackUrl)) || (await shell.match("./")))) || null;
  };
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res) => { if (!settled && res) { settled = true; resolve(res); } };
    const timer = setTimeout(async () => {
      const cached = await fromCache();
      if (cached) { weakUntil = Date.now() + WEAK_WINDOW_MS; finish(cached); }
    }, Date.now() < weakUntil ? 0 : NET_TIMEOUT_MS);
    network.then((res) => { clearTimeout(timer); if (!settled) weakUntil = 0; finish(res); })
      .catch(async () => {
        clearTimeout(timer); weakUntil = Date.now() + WEAK_WINDOW_MS;
        const cached = await fromCache();
        if (cached) finish(cached); else if (!settled) { settled = true; resolve(null); }
      });
  });
}
