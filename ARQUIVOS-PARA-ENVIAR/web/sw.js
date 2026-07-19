const CACHE_NAME = "vertice-aplicativos-v4.0.0";
const APP_SHELL = [
  "./",
  "./index.html",
  "./product-config.js",
  "./license.js",
  "./app.css",
  "./adaptive-ui.css",
  "./goals.css",
  "./local-auth.css",
  "./guided-tutorial.css",
  "./native-app.css",
  "./commercial.css",
  "./core.js",
  "./local-auth.js",
  "./storage.js", "./catalog-separation.js", "./inventory-professional.js",
  "./enterprise-core.js",
  "./learning-engine.js",
  "./action-engine.js",
  "./advisor.js",
  "./local-engine.js",
  "./local-intelligence.js",
  "./temporal-memory.js",
  "./hypothesis-engine.js",
  "./action-planner.js",
  "./agent.js",
  "./agent-pro.js",
  "./assistant.js",
  "./ai.js",
  "./app.js",
  "./goals.js",
  "./enterprise.js",
  "./profile-interface.js",
  "./interactive-reports.js",
  "./guided-tutorial.js",
  "./native-app.js",
  "./mobile.js",
  "./manifest.webmanifest",
  "./TERMOS-DE-USO.html",
  "./POLITICA-DE-PRIVACIDADE.html",
  "./APRESENTACAO-COMERCIAL.html",
  "./icons/icon128.png",
  "./icons/icon192.png",
  "./icons/icon512.png",
  "./icons/maskable192.png",
  "./icons/maskable512.png"
  ,"./icons/vertice-glyph.svg"
  ,"./icons/vertice-mark.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/.netlify/functions/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
          return response;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
      return response;
    }))
  );
});
