/* Nom du fichier à enregistrer : sw.js */

const CACHE_VERSION = "2026-12-03-r2-v11";
const CACHE_NAME = `dakproelite-cache-${CACHE_VERSION}`;

const CORE_FILES = [
  "./",
  "./index.html",
  "./manifest.json"
];

const PAYMENT_AND_AUTH_PATTERNS = [
  /\/pay\//i,
  /\/wallet\//i,
  /\/momo\//i,
  /\/moov\//i,
  /\/celtiis\//i,
  /\/webhook\//i,
  /\/callback\//i,
  /\/return\//i,
  /\/cancel\//i,
  /\/token\//i,
  /\/auth\//i,
  /\/session\//i,
  /\/retrait\//i,
  /\/payout\//i
];

function isBypassRequest(request, url) {
  if (request.method !== "GET") return true;
  if (url.origin !== self.location.origin) return true;

  const path = url.pathname.toLowerCase();
  if (path.endsWith("/sw.js")) return true;
  return PAYMENT_AND_AUTH_PATTERNS.some(pattern => pattern.test(path));
}

/* Supprime TOUS les anciens caches qui ne sont pas exactement CACHE_NAME */
async function cleanAllOutdatedCaches() {
  if (!("caches" in self)) return;
  const cacheNames = await caches.keys();
  await Promise.all(
    cacheNames
      .filter(name => name !== CACHE_NAME)
      .map(name => caches.delete(name))
  );
}

async function notifyClients(payload) {
  const clients = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true
  });
  clients.forEach(client => {
    try {
      client.postMessage(payload);
    } catch (e) {}
  });
}

/* INSTALLATION : force la récupération fraîche sur le serveur */
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      await Promise.all(
        CORE_FILES.map(async file => {
          try {
            const sep = file.includes("?") ? "&" : "?";
            const response = await fetch(
              new Request(`${file}${sep}v=${encodeURIComponent(CACHE_VERSION)}`, {
                cache: "reload"
              })
            );
            if (response.ok) {
              await cache.put(file, response);
            }
          } catch (error) {
            console.warn("Cache initial indisponible :", file);
          }
        })
      );
    })
  );
  self.skipWaiting();
});

/* ACTIVATION : purge totale des anciens caches + contrôle immédiat */
self.addEventListener("activate", event => {
  event.waitUntil(
    cleanAllOutdatedCaches()
      .then(() => self.clients.claim())
      .then(() =>
        notifyClients({
          type: "CACHE_UPDATED",
          cacheName: CACHE_NAME,
          version: CACHE_VERSION
        })
      )
  );
});

/* COMMUNICATION AVEC index.html */
self.addEventListener("message", async event => {
  const data = event.data || {};
  const type = data.type;

  if (type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (type === "CLEAR_OLD_CACHES") {
    await cleanAllOutdatedCaches();
    await notifyClients({
      type: "OLD_CACHES_CLEARED",
      cacheName: CACHE_NAME,
      version: CACHE_VERSION
    });
    return;
  }

  if (type === "PING_SW") {
    await notifyClients({
      type: "SW_READY",
      cacheName: CACHE_NAME,
      version: CACHE_VERSION
    });
  }
});

/* GESTION DU RÉSEAU ET DU CACHE */
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (isBypassRequest(request, url)) return;

  // Pages HTML : toujours le réseau en priorité (no-store)
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(new Request(request, { cache: "no-store" }))
        .then(response => {
          if (response.ok) {
            const copyForPage = response.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(request, copyForPage);
              if (url.pathname.endsWith("/") || url.pathname.endsWith("/index.html")) {
                cache.put("./index.html", response.clone());
              }
            });
          }
          return response;
        })
        .catch(async () => {
          return (
            (await caches.match(request, { ignoreSearch: true })) ||
            (await caches.match("./index.html")) ||
            new Response(
              "DAKPROÉLITE : connexion indisponible. Veuillez réessayer.",
              {
                status: 503,
                headers: { "Content-Type": "text/plain; charset=utf-8" }
              }
            )
          );
        })
    );
    return;
  }

  // Ressources locales (manifest, scripts, css) : Network First + repli cache
  event.respondWith(
    fetch(new Request(request, { cache: "no-cache" }))
      .then(response => {
        if (response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(request, copy);
          });
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        return cached || Response.error();
      })
  );
});
