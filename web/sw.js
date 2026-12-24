const scope = self.registration.scope;
const cacheName = `matrix-shell:${scope}:v7`;
const shell = [
  "./index.html", "./guide.html", "./app.js?v=6", "./word-help.js?v=6", "./styles.css?v=7", "./manifest.webmanifest",
  "./icons/matrix-192.png", "./icons/matrix-512.png",
].map((path) => new URL(path, scope).href);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(shell)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(`matrix-shell:${scope}:`) && key !== cacheName)
      .map((key) => caches.delete(key)),
  )));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(scope)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(request, { ignoreSearch: true }).then((page) => page || caches.match(shell[0]))));
  } else if (shell.includes(request.url)) {
    event.respondWith(fetch(request).catch(() => caches.match(request)));
  }
});
