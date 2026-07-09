/* Firebase Cloud Messaging service worker — background push notifications. */
importScripts("https://www.gstatic.com/firebasejs/10.13.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.13.0/firebase-messaging-compat.js");

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

(async () => {
  try {
    const res = await fetch("/api/public/firebase-config.json", { cache: "no-store" });
    if (!res.ok) return;
    const config = await res.json();
    firebase.initializeApp(config);
    const messaging = firebase.messaging();

    messaging.onBackgroundMessage((payload) => {
      const title = payload.notification?.title || payload.data?.title || "Nouvelle notification";
      const options = {
        body: payload.notification?.body || payload.data?.body || "",
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        data: payload.data || {},
      };
      self.registration.showNotification(title, options);
    });
  } catch (e) {
    // Silent — SW must not throw.
  }
})();

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.link || "/crm";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    }),
  );
});