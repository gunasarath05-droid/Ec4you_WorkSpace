import { cache } from "react";
import { SEED_CLIENTS, sortClients } from "./data";
import { getDb, mongoEnabled } from "./db";
import type { Client } from "./types";

/**
 * Clients. Server-only.
 * With MongoDB they live in the "clients" collection (seeded once from data.ts) and are managed
 * in the Admin panel. Without MongoDB the fixed list in data.ts is used.
 */

// Checked once per server instance, not on every read (each query is a network round trip).
const seeded: { done?: boolean } = ((globalThis as { __clientsSeeded?: { done?: boolean } }).__clientsSeeded ??= {});

async function collection() {
  const col = (await getDb()).collection<Client>("clients");
  if (!seeded.done) {
    // First use: copy the starting list in. Upserts by id, so two servers doing it at once is harmless.
    if ((await col.estimatedDocumentCount()) === 0) {
      await col.bulkWrite(SEED_CLIENTS.map((c) => ({ updateOne: { filter: { id: c.id }, update: { $setOnInsert: c }, upsert: true } })));
    }
    seeded.done = true;
  }
  return col;
}

/** Every client, read at most once per request (layout, page and timeline share it). */
const loadAll = cache(async (): Promise<Client[]> => {
  if (!mongoEnabled()) return SEED_CLIENTS;
  return sortClients(await (await collection()).find({}, { projection: { _id: 0 } }).toArray());
});

/** All clients, A–Z (internal last). Pass { includeHidden: false } for the Morning Meeting picker. */
export async function getClients({ includeHidden = true } = {}): Promise<Client[]> {
  const all = await loadAll();
  return includeHidden ? all : all.filter((c) => !c.hidden);
}

/** id → client lookup for pages that show many tasks. */
export async function clientMap(): Promise<Map<string, Client>> {
  return new Map((await getClients()).map((c) => [c.id, c]));
}

export async function getClient(id: string): Promise<Client | undefined> {
  return (await getClients()).find((c) => c.id === id);
}

/* ---------- admin ---------- */

function cleanLink(link: string): string | undefined {
  const v = link.trim();
  if (!v) return undefined;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export type ClientInput = { name: string; link: string };
export type ClientResult = { ok: true } | { ok: false; error: string };

function validate(input: ClientInput): { name: string; link?: string } | { error: string } {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2) return { error: "Enter the client name." };
  if (name.length > 60) return { error: "Keep the client name under 60 characters." };
  const link = cleanLink(input.link);
  if (input.link.trim() && !link) return { error: "Enter a valid website or Instagram link, or leave it empty." };
  return { name, link };
}

export async function addClient(input: ClientInput): Promise<ClientResult> {
  const v = validate(input);
  if ("error" in v) return { ok: false, error: v.error };
  const col = await collection();
  if (await col.findOne({ name: { $regex: `^${v.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } })) {
    return { ok: false, error: `A client called “${v.name}” already exists.` };
  }
  const base = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "client";
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    try {
      await col.insertOne({ id, name: v.name, ...(v.link && { link: v.link }) });
      return { ok: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err; // only retry on an id clash
    }
  }
}

export async function updateClient(id: string, input: ClientInput): Promise<ClientResult> {
  const v = validate(input);
  if ("error" in v) return { ok: false, error: v.error };
  const res = await (await collection()).updateOne({ id }, v.link ? { $set: { name: v.name, link: v.link } } : { $set: { name: v.name }, $unset: { link: "" } });
  return res.matchedCount ? { ok: true } : { ok: false, error: "This client no longer exists. Refresh the page." };
}

export async function setClientHidden(id: string, hidden: boolean): Promise<ClientResult> {
  const res = await (await collection()).updateOne({ id }, hidden ? { $set: { hidden: true } } : { $unset: { hidden: "" } });
  return res.matchedCount ? { ok: true } : { ok: false, error: "This client no longer exists. Refresh the page." };
}

/** Delete only clients no task uses; otherwise old tasks would lose their client name. */
export async function deleteClient(id: string): Promise<ClientResult> {
  const db = await getDb();
  const used = await db.collection("tasks").countDocuments({ clientId: id, deleted: { $ne: true } });
  if (used) return { ok: false, error: `${used} task${used === 1 ? " uses" : "s use"} this client, so it can't be deleted. Hide it from the picker instead.` };
  await (await collection()).deleteOne({ id });
  return { ok: true };
}
