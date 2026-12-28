self.addEventListener("push", (e) =>
  e.waitUntil(
    self.registration.showNotification("LifeOps", {
      body: e.data?.text() || "Review your obligations",
      tag: "lifeops",
    }),
  ),
);
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/lifeops/"));
});
