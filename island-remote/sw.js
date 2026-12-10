// Island notifications. The Mac encrypts each one to this phone's push key; the browser decrypts it here.
// Take over right away: the PWA rarely fully closes on iOS, so a new sw.js would otherwise wait forever.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(clients.claim()));
self.addEventListener("push", event => {
  // Declarative pushes (web_push 8030) come with a proposed notification that opens island-remote/?chat=<id>
  // on tap by itself. Home Screen web apps never get notificationclick, so leave those alone.
  if (event.notification) return;
  let data = {title: "Island", body: "Something happened"};
  try { data = event.data.json(); } catch {}
  event.waitUntil(self.registration.showNotification(data.title, {body: data.body, tag: data.tag, icon: "icon.png"}));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(clients.matchAll({type: "window", includeUncontrolled: true}).then(list =>
    list.length ? list[0].focus() : clients.openWindow(self.registration.scope)));
});
