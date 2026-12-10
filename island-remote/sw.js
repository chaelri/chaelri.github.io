// Island notifications. The Mac encrypts each one to this phone's push key; the browser decrypts it here.
// Take over right away: the PWA rarely fully closes on iOS, so a new sw.js would otherwise wait forever.
const V = "sw6";
const NOT_CHAT = ["battery", "hello", "limit-refresh"];
// Debug trail the page reads and forwards to the Mac (/tmp/island-push.log).
const trail = m => caches.open("notif").then(async c => { const k = new URL("__log", self.registration.scope), r = await c.match(k), t = r ? await r.text() : "";
  await c.put(k, new Response((t + `${new Date().toISOString().slice(11, 19)} ${V} ${m}\n`).slice(-3000))); }).catch(() => {});
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(clients.claim().then(() => trail("activated"))));
self.addEventListener("push", event => {
  let data = {title: "Island", body: "Something happened"};
  try { data = event.data.json(); } catch {}
  // Remember chat notifications: iOS often skips notificationclick, so the page works out which one was
  // tapped by seeing which of these is gone from Notification Center when it comes back.
  const tag = data.tag || "", k = new URL("__shown", self.registration.scope);
  const note = NOT_CHAT.includes(tag) ? Promise.resolve() : caches.open("notif").then(async c => {
    const r = await c.match(k), list = (r ? await r.json().catch(() => []) : []).filter(n => n.tag !== tag);
    list.push({tag, at: Date.now()}); await c.put(k, new Response(JSON.stringify(list.slice(-20))));
  }).catch(() => {});
  // Declarative pushes (web_push 8030) come with a proposed notification that opens its own link on tap;
  // showing our own here would replace it with one whose tap iOS never reports, so leave it alone.
  const decl = !!event.notification;
  event.waitUntil(Promise.all([note, trail(`push tag=${tag} decl=${decl}`),
    decl ? null : self.registration.showNotification(data.title, {body: data.body, tag: data.tag, data: {tag: data.tag}, icon: "icon.png"})]));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  // Chat notifications are tagged with the chat id; other tags (battery, hello, limit-refresh) just open the app.
  const tag = event.notification.data?.tag || event.notification.tag || "", chat = NOT_CHAT.includes(tag) ? "" : tag;
  // Also drop the chat id in Cache Storage: iOS often loses the postMessage while the app is suspended,
  // so the page picks it up from here when it comes back to the front.
  const save = chat ? caches.open("notif").then(c => c.put(new URL("__open", self.registration.scope), new Response(JSON.stringify({chat, at: Date.now()})))) : Promise.resolve();
  event.waitUntil(save.then(() => clients.matchAll({type: "window", includeUncontrolled: true})).then(async list => {
    await trail(`click tag=${tag} data=${JSON.stringify(event.notification.data)} clients=${list.length} ${list.map(c => c.visibilityState + ":" + c.url).join(",")}`);
    if (!list.length) return clients.openWindow(self.registration.scope + (chat ? "?chat=" + encodeURIComponent(chat) : ""));
    if (chat) list[0].postMessage({openChat: chat});
    return list[0].focus();
  }));
});
