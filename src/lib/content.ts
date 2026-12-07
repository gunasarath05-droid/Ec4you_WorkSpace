import { randomUUID } from "crypto";
import { isAdminEmail } from "./admin";
import { getDb } from "./db";
import type { Member } from "./types";

/**
 * Content calendar: what each client gets on which day. Server-only, MongoDB.
 * Everyone can view. The Content Writer and Admin teams (and ADMIN_EMAILS) can add, edit and delete.
 * A client may have several entries on one day (e.g. a poster and a reel).
 */

export const CREATIVES = ["Poster", "Reel"] as const;
export type Creative = (typeof CREATIVES)[number];

/** Teams whose members manage the calendar. */
export const CONTENT_EDITOR_TEAMS = ["cw", "admin"];
export const canEditContent = (m: Pick<Member, "teamId" | "email">) => CONTENT_EDITOR_TEAMS.includes(m.teamId) || isAdminEmail(m.email);

export type ContentEntry = {
  id: string;
  clientId: string;
  date: string; // YYYY-MM-DD
  creative: Creative;
  concept: string;
  shoot: boolean;
  createdBy: string;
  createdAt: string;
  updatedBy?: string;
  updatedAt?: string;
};

async function col() {
  return (await getDb()).collection<ContentEntry>("content_plan");
}
const PROJ = { projection: { _id: 0 } } as const;
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export async function entriesForDay(date: string): Promise<ContentEntry[]> {
  return (await col()).find({ date }, PROJ).sort({ createdAt: 1 }).toArray();
}

export async function entriesForClientMonth(clientId: string, month: string): Promise<ContentEntry[]> {
  return (await col())
    .find({ clientId, date: { $gte: `${month}-01`, $lte: `${month}-31` } }, PROJ)
    .sort({ date: 1, createdAt: 1 })
    .toArray();
}

/** Number of entries per client in a month (for the client picker). */
export async function countsForMonth(month: string): Promise<Map<string, number>> {
  const rows = await (await col())
    .aggregate<{ _id: string; n: number }>([{ $match: { date: { $gte: `${month}-01`, $lte: `${month}-31` } } }, { $group: { _id: "$clientId", n: { $sum: 1 } } }])
    .toArray();
  return new Map(rows.map((r) => [r._id, r.n]));
}

/* ---------- editing ---------- */

export type EntryInput = { clientId: string; date: string; creative: string; concept: string; shoot: boolean };
export type Result = { ok: true } | { ok: false; error: string };

function clean(input: EntryInput, validClient: (id: string) => boolean): Omit<ContentEntry, "id" | "createdBy" | "createdAt"> | { error: string } {
  if (!validClient(input.clientId)) return { error: "Pick a client." };
  if (!isDay(input.date)) return { error: "Pick a date." };
  const creative = CREATIVES.find((c) => c === input.creative);
  if (!creative) return { error: "Pick Poster or Reel." };
  const concept = input.concept.trim().replace(/[ \t]+/g, " ");
  if (!concept) return { error: "Add the concept." };
  if (concept.length > 500) return { error: "Keep the concept under 500 characters." };
  return { clientId: input.clientId, date: input.date, creative, concept, shoot: Boolean(input.shoot) };
}

export async function addEntry(by: string, input: EntryInput, validClient: (id: string) => boolean): Promise<Result> {
  const v = clean(input, validClient);
  if ("error" in v) return { ok: false, error: v.error };
  await (await col()).insertOne({ ...v, id: randomUUID(), createdBy: by, createdAt: new Date().toISOString() });
  return { ok: true };
}

export async function updateEntry(by: string, id: string, input: EntryInput, validClient: (id: string) => boolean): Promise<Result> {
  const v = clean(input, validClient);
  if ("error" in v) return { ok: false, error: v.error };
  const res = await (await col()).updateOne({ id }, { $set: { ...v, updatedBy: by, updatedAt: new Date().toISOString() } });
  return res.matchedCount ? { ok: true } : { ok: false, error: "This entry no longer exists. Refresh the page." };
}

export async function deleteEntry(id: string): Promise<Result> {
  const res = await (await col()).deleteOne({ id });
  return res.deletedCount ? { ok: true } : { ok: false, error: "This entry was already deleted. Refresh the page." };
}
