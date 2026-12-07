import type { MetadataRoute } from "next";

/** Web app manifest: lets phones install the site as an app ("Add to Home screen"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Workspace EC4U",
    short_name: "EC4U",
    description: "EC4You morning meeting updates, attendance, content calendar and chat.",
    start_url: "/meeting",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f8fc",
    theme_color: "#f6f8fc",
    categories: ["business", "productivity"],
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Morning Meeting", url: "/meeting", icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }] },
      { name: "Content Calendar", url: "/content", icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }] },
      { name: "Chat", url: "/chat", icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
