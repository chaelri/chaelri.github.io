// Island notifications. The Mac encrypts each one to this phone's push key; the browser decrypts it here.
// Take over right away: the PWA rarely fully closes on iOS, so a new sw.js would otherwise wait forever.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(clients.claim()));
self.addEventListener("push", event => {
  let data = {title: "Island", body: "Something happened"};
  try { data = event.data.json(); } catch {}
  event.waitUntil(self.registration.showNotification(data.title, {body: data.body, tag: data.tag, data: {tag: data.tag}, icon: "icon.png"}));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  // Chat notifications are tagged with the chat id; other tags (battery, hello, limit-refresh) just open the app.
  const tag = event.notification.data?.tag || event.notification.tag || "", chat = ["battery", "hello", "limit-refresh"].includes(tag) ? "" : tag;
  // Also drop the chat id in Cache Storage: iOS often loses the postMessage while the app is suspended,
  // so the page picks it up from here when it comes back to the front.
  const save = chat ? caches.open("notif").then(c => c.put(new URL("__open", self.registration.scope), new Response(JSON.stringify({chat, at: Date.now()})))) : Promise.resolve();
  event.waitUntil(save.then(() => clients.matchAll({type: "window", includeUncontrolled: true})).then(list => {
    if (!list.length) return clients.openWindow(self.registration.scope + (chat ? "?chat=" + encodeURIComponent(chat) : ""));
    if (chat) list[0].postMessage({openChat: chat});
    return list[0].focus();
  }));
});
