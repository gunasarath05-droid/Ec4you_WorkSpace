import type { Client, Team } from "./types";

// Teams and clients. Members register themselves on first sign-in (see lib/members.ts).

export const TEAMS: Team[] = [
  { id: "dm", name: "Digital Marketing", code: "DM", color: "#3B6FD8", workTypes: ["Social Media Creatives", "SEO", "Paid Ads", "Email Campaign", "Reporting"] },
  { id: "web", name: "Web Developers", code: "WD", color: "#0369A1", workTypes: ["New Page", "Bug Fix", "Website Update", "Hosting / Deployment"] },
  { id: "app", name: "App Developer", code: "AD", color: "#047857", workTypes: ["Feature", "Bug Fix", "App Release", "API Work"] },
  { id: "gd", name: "Graphic Designer", code: "GD", color: "#B45309", workTypes: ["Social Post", "Banner", "Brand Identity", "Print Design"] },
  { id: "ve", name: "Video Editing", code: "VE", color: "#B91C1C", workTypes: ["Reel Edit", "Ad Video", "Long-form Edit", "Motion Graphics"] },
  { id: "cw", name: "Content Writer", code: "CW", color: "#6D28D9", workTypes: ["Blog", "Ad Copy", "Website Content", "Captions"] },
  { id: "vg", name: "Videography", code: "VG", color: "#BE185D", workTypes: ["Shoot", "Pre-production", "Location Recce"] },
  { id: "admin", name: "Admin", code: "AM", color: "#475569", workTypes: ["Accounts", "Client Follow-up", "HR", "Office Admin"] },
];

const c = (id: string, name: string, link?: string): Client => ({ id, name, link });

/**
 * Starting client list. With MongoDB, these seed the "clients" collection once and are then
 * managed in the Admin panel (lib/clients.ts). Without MongoDB this list is used as is.
 */
const CLIENT_LIST: Client[] = [
  c("relux", "Relux", "https://reluxelectric.com/"),
  c("svj", "SVJ", "https://www.srivishaljewellers.in/"),
  c("tdm", "TDM", "https://suryaautocafe.com/"),
  c("nethaji", "Nethaji", "https://nethajividhyalayam.com/"),
  c("vishaka", "Vishaka", "https://vishakaconstructions.com/"),
  c("fca", "FCA", "https://www.instagram.com/fcasembakkam/"),
  c("gss", "GSS", "https://www.instagram.com/gsscarmakeovers/"),
  c("ecoklien", "Ecoklien", "https://ecoklien.com/"),
  c("mack", "Mack", "https://www.instagram.com/mackdetailingstudio/"),
  c("mmt", "MMT", "https://madrasmoderntourism.com/"),
  c("gideon", "Gideon", "https://www.gideonauto.com/"),
  c("ariviyaa", "Ariviyaa", "https://www.ariviyaa.com/"),
  c("payexpress", "Payexpress"),
  c("gogo", "GoGo", "https://gogocamping.in/"),
  c("thidal", "Thidal", "https://thidaltrust.com/"),
  c("sujes-bakes", "Sujes Bakes", "https://www.instagram.com/sujes_bakes/"),
  c("ec4ras", "EC4Ras", "https://ecklien4ras.com/"),
  c("saral", "Saral", "https://www.instagram.com/saral.utsav/"),
];

/** Internal work isn't a client, so it always sits at the end of the list. */
export const INTERNAL_CLIENT_ID = "ec4you";
const INTERNAL = c(INTERNAL_CLIENT_ID, "EC4You (Internal)");

/** A–Z by name (case-insensitive), internal work last. */
export function sortClients(list: Client[]): Client[] {
  return [...list].sort((a, b) =>
    a.id === INTERNAL_CLIENT_ID ? 1 : b.id === INTERNAL_CLIENT_ID ? -1 : a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
  );
}

export const SEED_CLIENTS: Client[] = sortClients([...CLIENT_LIST, INTERNAL]);

/** What to show under a client's name: website domain, Instagram handle, or a note. */
export function clientSubtitle(client: Client): { kind: "website" | "instagram" | "none"; label: string } {
  if (!client.link) return { kind: "none", label: client.id === INTERNAL_CLIENT_ID ? "Internal work" : "New client" };
  try {
    const url = new URL(client.link);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "instagram.com") return { kind: "instagram", label: `@${url.pathname.split("/").filter(Boolean)[0] ?? ""}` };
    return { kind: "website", label: host };
  } catch {
    return { kind: "website", label: client.link };
  }
}

export const teamById = (id: string) => TEAMS.find((t) => t.id === id);

export const initials = (name: string) => {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  // One word ("Relux", "SVJ") → its first two letters; otherwise first letter of the first two words.
  const letters = words.length === 1 ? words[0]!.slice(0, 2) : words.slice(0, 2).map((w) => w[0]).join("");
  return letters.toUpperCase();
};
