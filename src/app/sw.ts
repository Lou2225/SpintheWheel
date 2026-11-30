/// <reference lib="webworker" />

import { defaultCache } from "@serwist/next/worker";
import { CacheFirst, NetworkOnly, type PrecacheEntry, type RuntimeCaching, Serwist } from "serwist";

declare const self: ServiceWorkerGlobalScope & {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
};

/**
 * Requests that must NEVER be cached or intercepted by the Service Worker (`GEMINI.md` §4 #13):
 * - `/admin/**`, `/auth/**`, `/s/**`, Server Actions (`next-action` / non-GET),
 *   Supabase API/Realtime requests, Turnstile verification calls, and local dev (`localhost`).
 * Returning early with `stopImmediatePropagation()` lets the browser handle these natively
 * without Serwist throwing `no-response` rejections on network hiccups or dev restarts.
 */
function shouldBypassServiceWorker(request: Request, url: URL): boolean {
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    return true;
  }
  if (request.method !== "GET") {
    return true;
  }
  if (request.headers.has("next-action")) {
    return true;
  }
  if (
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/auth") ||
    url.pathname.startsWith("/s/")
  ) {
    return true;
  }
  if (url.hostname.endsWith(".supabase.co") || url.hostname === "challenges.cloudflare.com") {
    return true;
  }
  return false;
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (shouldBypassServiceWorker(event.request, url)) {
    event.stopImmediatePropagation();
  }
});

/**
 * Runtime caching rules for safe static assets and app shell routes.
 */
const runtimeCaching: RuntimeCaching[] = [
  {
    matcher: ({ request, url }) => shouldBypassServiceWorker(request, url),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ url }) => /\.(?:glb|gltf|ktx2|opus|aac|mp3|wav|woff2)$/i.test(url.pathname),
    handler: new CacheFirst({
      cacheName: "stw-media-assets-v1",
    }),
  },
  ...defaultCache,
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching,
});

serwist.addEventListeners();
