/* Catholic Companion · Motion Showcase
 * Versioned, same-origin-only cache. Bump CACHE_NAME when changing this worker.
 */
"use strict";

const CACHE_NAME = "cc-motion-showcase-v8";
const SHELL_ASSETS = [
  new URL("./manifest.webmanifest", self.registration.scope).href,
  new URL("./patriarchal-atlas.html", self.registration.scope).href,
  new URL("./vice-combinatorics.html", self.registration.scope).href,
  new URL("./novendecillion-ledger.html", self.registration.scope).href,
  new URL("./rosary-mystery-engine.js", self.registration.scope).href,
  new URL("./glorious-01-the-resurrection.html", self.registration.scope).href,
  new URL("./glorious-02-the-ascension.html", self.registration.scope).href,
  new URL("./glorious-03-the-descent-of-the-holy-spirit-at-pentecost.html", self.registration.scope).href,
  new URL("./glorious-04-the-assumption-of-the-blessed-virgin-mary.html", self.registration.scope).href,
  new URL("./glorious-05-the-coronation-of-mary-as-queen-of-heaven-and-earth.html", self.registration.scope).href,
  new URL("./icons/motion-showcase.svg", self.registration.scope).href,
  new URL("./icons/motion-showcase-192.png", self.registration.scope).href,
  new URL("./icons/motion-showcase-512.png", self.registration.scope).href
];
const PAGE_URL = new URL("./", self.registration.scope);
const PAGE_FILE_URL = new URL("./index.html", self.registration.scope);
const OFFLINE_HTML = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#14110f"><title>Motion Showcase · Offline</title>
<style>body{margin:0;padding:2rem;min-height:100vh;box-sizing:border-box;background:#14110f;color:#f3ead8;font:18px/1.6 system-ui,sans-serif;display:grid;place-items:center}main{max-width:36rem}h1{color:#d9a441}a{color:#4fb3a5}</style>
<main><h1>Motion Showcase is offline</h1><p>The showcase has not been saved on this device yet, or its saved copy could not be opened.</p><p>Reconnect to the internet, open this page once, and wait for it to finish loading. Then try again offline.</p><p><a href="./">Try the showcase again</a></p></main></html>`;

function isShowcasePage(url) {
  return url.pathname === PAGE_URL.pathname || url.pathname === PAGE_FILE_URL.pathname;
}

async function cachedPage(cache, request) {
  return (await cache.match(request, { ignoreSearch: true }))
    || (await cache.match(PAGE_URL.href))
    || (await cache.match(PAGE_FILE_URL.href));
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // The page is self-contained, so these are the only separate local shell assets.
    // Keep the large HTML request separate to make its response validation explicit.
    await cache.addAll(SHELL_ASSETS);
    const response = await fetch(PAGE_FILE_URL.href, { cache: "reload" });
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
      throw new Error("Motion Showcase HTML could not be cached during installation.");
    }
    await cache.put(PAGE_FILE_URL.href, response.clone());
    await cache.put(PAGE_URL.href, response.clone());
    // Precache completes before activation so an immediate update can serve every
    // required app file to tabs that were already open.
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // Claim existing showcase tabs before retiring the previous version's cache.
    await self.clients.claim();
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("cc-motion-showcase-") && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const scopeUrl = new URL(self.registration.scope);

  // Leave external links and the worker script alone. Browser update checks must fetch
  // the newest worker, and the repository's other pages are outside this app's scope.
  if (url.origin !== scopeUrl.origin || url.pathname === new URL("./sw.js", scopeUrl).pathname) return;
  if (!url.pathname.startsWith(scopeUrl.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok && response.headers.get("content-type")?.includes("text/html")) {
          await cache.put(request, response.clone());
          if (isShowcasePage(url)) {
            await cache.put(PAGE_URL.href, response.clone());
            await cache.put(PAGE_FILE_URL.href, response.clone());
          }
          return response;
        }
        // Some browsers resolve an offline request as an HTTP 404 instead of rejecting
        // fetch(). Prefer the valid saved app shell in either case.
        return (await cachedPage(cache, request)) || response;
      } catch (_) {
        return (await cachedPage(cache, request)) || new Response(OFFLINE_HTML, {
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
        });
      }
    })());
    return;
  }

  // The showcase has no external runtime assets. Cache same-origin resources as they
  // are requested, preferring fresh successful network copies while online.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    try {
      const response = await fetch(request);
      if (response.ok && response.type !== "opaque") {
        await cache.put(request, response.clone());
        return response;
      }
      return cached || response;
    } catch (_) {
      return cached || Response.error();
    }
  })());
});
