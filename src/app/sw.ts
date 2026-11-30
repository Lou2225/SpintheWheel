/// <reference lib="webworker" />

import { defaultCache } from "@serwist/next/worker";
import { CacheFirst, NetworkOnly, type PrecacheEntry, type RuntimeCaching, Serwist } from "serwist";

declare const self: ServiceWorkerGlobalScope & {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
};

/**
 * Security & offline safety runtime caching rules (`GEMINI.md` §4 #13):
 * - NEVER cache `/admin/**`, `/auth/**`, `/s/**`, Server Actions (`next-action` / `POST`),
 *   Supabase API/Realtime requests, or Turnstile verification calls.
 * - Cache-first for static 3D models, KTX2 textures, audio sprites, and fonts.
 */
const runtimeCaching: RuntimeCaching[] = [
  {
    matcher: ({ request, url }) => {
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
    },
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
