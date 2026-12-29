// Hält die App selbst offline bereit. Bei Verbindung wird immer die neueste Fassung geladen.
var CACHE = "media-manager-18";
var FILES = ["./", "index.html", "app.css", "lang.js", "version.js", "icons.js", "beliebt.js", "personen.js", "katalog.js", "uebersetzer.js", "uebersetzer/arbeiter.js", "uebersetzer/bergamot.js", "namen.js", "sources.js", "store.js", "pictures.js", "app.js", "manifest.webmanifest",
  "icon-180.png", "icon-192.png", "icon-512.png", "fonts/inter-latin-wght-normal.woff2", "fonts/inter-latin-ext-wght-normal.woff2"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("media-manager-") === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  // Mit Fragezeichen wird nur nach einer neuen Version gesehen, das gehört nicht in den Speicher.
  if (e.request.method !== "GET" || url.origin !== self.location.origin || url.search || /\/uebersetzer\/.*\.(bin|wasm)$/.test(url.pathname)) return; // den Übersetzer speichert uebersetzer/arbeiter.js selbst, nur einmal
  e.respondWith(fetch(url.href, { cache: "no-cache" }).then(function (r) {
    if (r.ok) {
      var copy = r.clone();
      e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(e.request, copy); }));
    }
    return r;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      return hit || (e.request.mode === "navigate" ? caches.match("index.html") : Response.error());
    });
  }));
});
