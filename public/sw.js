/* Cache only public build assets and the data-free offline shell. Private HTML,
   RSC payloads, API responses, avatars and file download URLs never enter Cache API. */
self.importScripts("/assets/worker-manifest.js");
const PUBLIC_ASSETS = self.CA_PUBLIC_ASSETS;
const STATIC_PUBLIC = new Set(PUBLIC_ASSETS.urls);
const BASE = "ca-progress-shell-v5-" + PUBLIC_ASSETS.revision;
const ROUTES = new Set(["/offline", "/dashboard", "/syllabus", "/progress", "/study", "/planner", "/notes", "/my-study-files"]);
const blocked = url => /[?&](?:[^=]*(?:token|signature|credential)|expires)=/i.test(url.search);
self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(BASE);
  const shell = await fetch("/offline", { cache: "reload" });
  if (!shell.ok || shell.redirected) throw new Error("Offline shell unavailable");
  const html = await shell.clone().text();
  const assets = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"?]+)"/g)].map(match => match[1]))];
  await cache.addAll([...new Set([...assets, ...PUBLIC_ASSETS.precache])]);
  await cache.put("/offline", shell);
})()));
self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") event.waitUntil(self.skipWaiting());
});
self.addEventListener("sync", event => {
  if (event.tag !== "ca-progress-offline-sync") return;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: false }).then(clients => {
    for (const client of clients) client.postMessage({ type: "SYNC_OFFLINE_EDITS" });
  }));
});
self.addEventListener("push", event => {
  event.waitUntil((async () => {
    let payload = {};
    try { payload = event.data?.json() ?? {}; } catch { payload = { body: event.data?.text() ?? "" }; }
    const title = typeof payload.title === "string" ? payload.title.slice(0, 100) : "CA Progress";
    const body = typeof payload.body === "string" ? payload.body.slice(0, 240) : "You have a new update.";
    const rawHref = typeof payload.href === "string" ? payload.href : "/dashboard";
    const href = rawHref.startsWith("/") && !rawHref.startsWith("//") ? rawHref : "/dashboard";
    await self.registration.showNotification(title, { body, icon: PUBLIC_ASSETS.notificationIcon, badge: PUBLIC_ASSETS.notificationBadge, data: { href }, tag: typeof payload.tag === "string" ? payload.tag.slice(0, 100) : undefined });
  })());
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const href = typeof event.notification.data?.href === "string" ? event.notification.data.href : "/dashboard";
    const target = new URL(href, self.location.origin).href;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) { await client.focus(); if ("navigate" in client) await client.navigate(target); return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("ca-progress-shell-") && name !== BASE) await caches.delete(name);
  await self.clients.claim();
})()));
async function lockOfflineIdentity() {
  await new Promise(resolve => {
    const request = indexedDB.open("ca-progress-offline");
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("meta")) { db.close(); resolve(); return; }
      const tx = db.transaction("meta", "readwrite");
      tx.objectStore("meta").delete(JSON.stringify(["__device__", "active"]));
      tx.oncomplete = tx.onabort = () => { db.close(); resolve(); };
    };
    request.onerror = () => resolve();
  });
  for (const client of await self.clients.matchAll()) client.postMessage({ type: "OFFLINE_LOCKED" });
}
self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/auth/") || url.pathname === "/login") {
    event.respondWith((async () => { await lockOfflineIdentity(); return fetch(request); })()); return;
  }
  if (request.method !== "GET" || blocked(url)) return;
  const navigation = request.mode === "navigate" && (ROUTES.has(url.pathname) || /^\/notes\/[0-9a-f-]{36}$/i.test(url.pathname));
  const asset = url.pathname.startsWith("/_next/static/") && ["script", "style", "font"].includes(request.destination);
  const registeredAsset = STATIC_PUBLIC.has(url.pathname) && !url.search && !request.headers.has("authorization") && !request.headers.has("range");
  const viewerAsset = (/^\/viewers\/pdf\/3\.6\.0-cp-pointer1\/(?:[\w.-]+\/)*[\w.-]+\.(?:js|wasm|json)$/.test(url.pathname) || url.pathname === "/viewers/video/10.10.0-cp1/player.js") && !url.search && !request.headers.has("authorization") && !request.headers.has("range");
  if (!navigation && !asset && !registeredAsset && !viewerAsset) return;
  event.respondWith((async () => {
    const cache = await caches.open(BASE);
    if (registeredAsset || viewerAsset) {
      const saved = await cache.match(request);
      if (saved) return saved;
    }
    try {
      const response = await fetch(request);
      if ((asset || viewerAsset || (registeredAsset && /^(image\/|font\/)/i.test(response.headers.get("content-type") || ""))) && response.ok && response.type === "basic" && !response.redirected) event.waitUntil(cache.put(request, response.clone()));
      return response;
    } catch {
      return (await cache.match(navigation ? "/offline" : request)) ?? new Response("Offline asset unavailable. Reconnect to load this page.", { status: 503, headers: { "Content-Type": "text/plain" } });
    }
  })());
});
