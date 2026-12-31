// Hält die App auf dem Gerät bereit, damit sie sofort und auch ohne Internet startet. Bei jeder neuen Version CACHE hochzählen!
var CACHE = "media-manager-28";
var FILES = ["./", "index.html", "app.css", "lang.js", "version.js", "icons.js", "beliebt.js", "personen.js", "katalog.js", "uebersetzer.js", "uebersetzer/arbeiter.js", "uebersetzer/bergamot.js", "namen.js", "sources.js", "store.js", "kopien.js", "pictures.js", "profil.js", "coverquellen.js", "scanner.js", "strichcode.js", "rueckblick.js", "app.js", "manifest.webmanifest",
  "icon-180.png", "icon-192.png", "icon-512.png", "fonts/inter-latin-wght-normal.woff2", "fonts/inter-latin-ext-wght-normal.woff2"];

// Einmal gesehene Cover bleiben auf dem Gerät, dann sind sie auch ohne Internet da. app.js räumt auf.
var PICTURES = /^https:\/\/(static\.tvmaze\.com(?!.*original_untouched)|cdn\.mangabaka\.org|image\.tmdb\.org|cdn\.myanimelist\.net|is\d-ssl\.mzstatic\.com|covers\.openlibrary\.org|commons\.wikimedia\.org\/wiki\/Special:FilePath)\//;
function picture(e, url) {
  return caches.open("bilder-1").catch(function () { return null; }).then(function (store) {
    return (store ? store.match(url.href, { ignoreVary: true }) : Promise.resolve()).then(function (hit) {
      if (hit) return hit;
      return (url.hostname === "static.tvmaze.com" ? fetch(url.href, { mode: "cors", credentials: "omit" }) : fetch(e.request)).then(function (r) {
        if (store && (r.ok || r.type === "opaque")) e.waitUntil(store.put(url.href, r.clone()).catch(function () {}));
        return r;
      });
    });
  });
}

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: "reload" }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("media-manager-") === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method === "GET" && e.request.mode === "no-cors" && PICTURES.test(url.href)) return e.respondWith(picture(e, url));
  // Mit Fragezeichen wird nur nach einer neuen Version gesehen, das gehört nicht in den Speicher.
  if (e.request.method !== "GET" || url.origin !== self.location.origin || url.search || /\/uebersetzer\/.*\.(bin|wasm)$/.test(url.pathname)) return; // den Übersetzer speichert uebersetzer/arbeiter.js selbst, nur einmal
  // Die App startet aus dem Speicher und wartet nicht auf das Netz. Eine neue Version bringt eine neue sw.js mit, die alles frisch lädt.
  e.respondWith(caches.open(CACHE).then(function (c) {
    function load() {
      return fetch(url.href, { cache: "no-cache" }).then(function (r) {
        if (r.ok) e.waitUntil(c.put(url.href, r.clone()).catch(function () {}));
        return r;
      });
    }
    function saved() { return c.match(url.href).then(function (hit) { return hit || (e.request.mode === "navigate" ? c.match("index.html") : undefined); }); }
    if (e.request.cache === "reload") return load().catch(function () { return saved().then(function (hit) { return hit || Response.error(); }); });
    return saved().then(function (hit) { return hit || load(); });
  }));
});
// Tippen auf eine Mitteilung öffnet die App an der passenden Stelle.
self.addEventListener("notificationclick", function (e) {
  var to = new URL("./" + (e.notification.data || ""), self.registration.scope).href;
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(function (all) {
    if (!all.length) return self.clients.openWindow(to);
    return all[0].focus().then(function (c) { return (c || all[0]).navigate(to); });
  }));
});
