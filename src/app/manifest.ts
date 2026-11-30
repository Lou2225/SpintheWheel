import type { MetadataRoute } from "next";

/**
 * Web App Manifest for installable Offline-Tolerant PWA.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Spin the Wheel — Event Prize Platform",
    short_name: "Spin the Wheel",
    description: "Interactive 3D event prize wheel and verified Winners Board.",
    start_url: "/",
    display: "standalone",
    background_color: "#090D16",
    theme_color: "#E5B84B",
    orientation: "portrait",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
