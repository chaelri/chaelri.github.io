// Island notifications. The Mac encrypts each one to this phone's push key; the browser decrypts it here.
self.addEventListener("push", event => {
  let data = {title: "Island", body: "Something happened"};
  try { data = event.data.json(); } catch {}
  event.waitUntil(self.registration.showNotification(data.title, {body: data.body, tag: data.tag, icon: "icon.png"}));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(clients.matchAll({type: "window", includeUncontrolled: true}).then(list =>
    list.length ? list[0].focus() : clients.openWindow(self.registration.scope)));
});
