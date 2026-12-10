# PWA push notifications on iPhone: tap opens the right screen

Proven in `island-remote/` (Mac island → phone PWA) on 2026-12-11, iOS 27 Home Screen web app.

## The problem

On iPhone Home Screen web apps, tapping a web-push notification does NOT fire `notificationclick`
in the service worker (logged: no event at all, app just comes to the front where it was left).
So `clients.openWindow(url)`, `client.postMessage`, and saving a hint in Cache Storage from the
click handler all do nothing. Matches WebKit bugs 282935, 263687, 252544.

## The fix: Declarative Web Push (iOS 18.4+)

Send the push payload in the declarative format. iOS shows the notification itself and, on tap,
navigates the PWA to `navigate` with no service-worker code involved.

```json
{
  "web_push": 8030,
  "notification": {
    "title": "Chat name",
    "body": "First line of the reply",
    "tag": "<id>",
    "navigate": "https://chaelri.github.io/<app>/?chat=<id>",
    "icon": "https://chaelri.github.io/<app>/icon.png"
  },
  "title": "...", "body": "...", "tag": "..."
}
```

- `web_push: 8030`, `notification.title` and `notification.navigate` are required.
- `navigate` must be inside the PWA's scope so it opens in the installed app, not Safari.
- Keep top-level `title/body/tag` as a fallback for browsers without declarative support.
- Encryption/VAPID are unchanged (same aes128gcm payload); no re-subscribe needed.
- Sender example: `WebPush.declarative(...)` in `battery-island/island.swift`.

## Service worker

```js
self.addEventListener("install", () => self.skipWaiting());          // PWA rarely fully closes on iOS
self.addEventListener("activate", e => e.waitUntil(clients.claim()));
self.addEventListener("push", event => {
  if (event.notification) return;   // declarative: let iOS show it, or its tap link is lost
  const d = event.data.json();
  event.waitUntil(self.registration.showNotification(d.title, {body: d.body, tag: d.tag}));
});
```

Calling `showNotification` for a declarative push replaces it with a plain notification whose tap
goes nowhere. That is the main trap.

## Page

Tapping reloads the app at the `navigate` URL, also when it was already open on another screen.
Read the query on load, open the target once the data is in, then clean the URL:

```js
const q = new URLSearchParams(location.search);
if (q.has("chat")) { openWhenReady(q.get("chat")); history.replaceState(null, "", location.pathname); }
```

Because it is a reload, unsaved in-memory state (typed drafts) is lost unless kept in localStorage.
Call `registration.update()` on launch and on `visibilitychange` so sw.js changes land quickly.
