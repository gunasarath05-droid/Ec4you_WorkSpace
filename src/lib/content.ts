import { randomUUID } from "crypto";
import { isAdminEmail } from "./admin";
import { getDb } from "./db";
import type { Member } from "./types";

/**
 * Content calendar (mirrors the team's Google Sheet): per client and date a deliverable with
 * Type · Title · Niche · Shoot required, an auto Deliverable ID (DEL-00001), and statuses.
 * Server-only, MongoDB.
 *
 * Permissions: everyone views. The plan (client, date, type, title, niche, shoot required) is edited
 * by the Content Writer and Admin teams (and ADMIN_EMAILS). Statuses can be updated by anyone signed in,
 * so the designer, videographer and writer each mark their own part.
 */

export const TYPES = ["Poster", "Reel", "Carousel", "Story"] as const;
export type DeliverableType = (typeof TYPES)[number];
export const TYPE_LETTER: Record<DeliverableType, string> = { Poster: "P", Reel: "R", Carousel: "C", Story: "S" };

export const NICHES = ["Edutainment", "Entertainment", "Promotional", "Awareness", "Informational"] as const;

export const SHOOT_STATUSES = ["Not needed", "Pending", "Scheduled", "Done"] as const;
export const SCRIPT_STATUSES = ["Not started", "Writing", "Review", "Approved"] as const;
export const DELIVERABLE_STATUSES = ["Not started", "Designing", "Review", "Changes", "Ready"] as const;
export type ShootStatus = (typeof SHOOT_STATUSES)[number];
export type ScriptStatus = (typeof SCRIPT_STATUSES)[number];
export type DeliverableStatus = (typeof DELIVERABLE_STATUSES)[number];

/** Teams whose members plan the calendar. */
export const CONTENT_EDITOR_TEAMS = ["cw", "admin"];
export const canEditContent = (m: Pick<Member, "teamId" | "email">) => CONTENT_EDITOR_TEAMS.includes(m.teamId) || isAdminEmail(m.email);

export type ContentEntry = {
  id: string;
  deliverableId: string; // DEL-00001
  clientId: string;
  date: string; // YYYY-MM-DD
  type: DeliverableType;
  title: string;
  niche: string; // one of NICHES, or "" when not set
  shootRequired: boolean;
  shootStatus: ShootStatus;
  scriptStatus: ScriptStatus;
  deliverableStatus: DeliverableStatus;
  shared: boolean;
  confirmed: boolean;
  posted: boolean;
  createdBy: string;
  createdAt: string;
  updatedBy?: string;
  updatedAt?: string;
};

/* ---------- storage ---------- */

const ready: { done?: Promise<void> } = ((globalThis as { __contentReady?: { done?: Promise<void> } }).__contentReady ??= {});

async function col() {
  const db = await getDb();
  const c = db.collection<ContentEntry>("content_plan");
  // Once per server: bring entries saved in the first version (creative/concept/shoot) to this shape.
  ready.done ??= (async () => {
    const old = await db.collection("content_plan").find({ type: { $exists: false } }).sort({ createdAt: 1 }).toArray();
    for (const d of old) {
      const shootRequired = Boolean(d.shoot);
      await db.collection("content_plan").updateOne(
        { _id: d._id, type: { $exists: false } },
        {
          $set: {
            type: TYPES.includes(d.creative) ? d.creative : "Poster",
            title: String(d.concept ?? ""),
            niche: "",
            shootRequired,
            shootStatus: shootRequired ? "Pending" : "Not needed",
            scriptStatus: "Not started",
            deliverableStatus: "Not started",
            shared: false,
            confirmed: false,
            posted: false,
            deliverableId: await nextDeliverableId(),
          },
          $unset: { creative: "", concept: "", shoot: "" },
        },
      );
    }
  })().catch((err) => {
    ready.done = undefined;
    throw err;
  });
  await ready.done;
  return c;
}

/** DEL-00001, DEL-00002, … from a counter that only goes up (deleted IDs aren't reused). */
async function nextDeliverableId(): Promise<string> {
  const counters = (await getDb()).collection<{ _id: string; n: number }>("counters");
  const res = await counters.findOneAndUpdate({ _id: "deliverable" }, { $inc: { n: 1 } }, { upsert: true, returnDocument: "after" });
  return `DEL-${String(res?.n ?? 1).padStart(5, "0")}`;
}

const PROJ = { projection: { _id: 0 } } as const;
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const monthRange = (month: string) => ({ $gte: `${month}-01`, $lte: `${month}-31` });

export async function entriesForDay(date: string): Promise<ContentEntry[]> {
  return (await col()).find({ date }, PROJ).sort({ createdAt: 1 }).toArray();
}

export async function entriesForMonth(month: string, filter: { clientId?: string; type?: string } = {}): Promise<ContentEntry[]> {
  const q: Record<string, unknown> = { date: monthRange(month) };
  if (filter.clientId) q.clientId = filter.clientId;
  if (filter.type) q.type = filter.type;
  return (await col()).find(q, PROJ).sort({ date: 1, createdAt: 1 }).toArray();
}

export async function countsForMonth(month: string): Promise<Map<string, number>> {
  const rows = await (await col())
    .aggregate<{ _id: string; n: number }>([{ $match: { date: monthRange(month) } }, { $group: { _id: "$clientId", n: { $sum: 1 } } }])
    .toArray();
  return new Map(rows.map((r) => [r._id, r.n]));
}

/* ---------- plan (Content + Admin) ---------- */

export type PlanInput = { clientId: string; date: string; type: string; title: string; niche: string; shootRequired: boolean };
export type StatusInput = Partial<Pick<ContentEntry, "shootStatus" | "scriptStatus" | "deliverableStatus" | "shared" | "confirmed" | "posted">>;
export type Result = { ok: true } | { ok: false; error: string };

type CleanPlan = Pick<ContentEntry, "clientId" | "date" | "type" | "title" | "niche" | "shootRequired">;

function cleanPlan(input: PlanInput, validClient: (id: string) => boolean): CleanPlan | { error: string } {
  if (!validClient(input.clientId)) return { error: "Pick a client." };
  if (!isDay(input.date)) return { error: "Pick a date." };
  const type = TYPES.find((t) => t === input.type);
  if (!type) return { error: "Pick a deliverable type." };
  const title = input.title.trim().replace(/[ \t]+/g, " ");
  if (!title) return { error: "Add the title." };
  if (title.length > 200) return { error: "Keep the title under 200 characters." };
  const niche = NICHES.find((n) => n === input.niche) ?? "";
  return { clientId: input.clientId, date: input.date, type, title, niche, shootRequired: Boolean(input.shootRequired) };
}

/** Only known values are kept; anything else is dropped. */
function cleanStatus(s: StatusInput): StatusInput {
  const out: StatusInput = {};
  if (s.shootStatus && SHOOT_STATUSES.includes(s.shootStatus)) out.shootStatus = s.shootStatus;
  if (s.scriptStatus && SCRIPT_STATUSES.includes(s.scriptStatus)) out.scriptStatus = s.scriptStatus;
  if (s.deliverableStatus && DELIVERABLE_STATUSES.includes(s.deliverableStatus)) out.deliverableStatus = s.deliverableStatus;
  for (const k of ["shared", "confirmed", "posted"] as const) if (typeof s[k] === "boolean") out[k] = s[k];
  return out;
}

export async function addEntry(by: string, input: PlanInput, status: StatusInput, validClient: (id: string) => boolean): Promise<Result> {
  const v = cleanPlan(input, validClient);
  if ("error" in v) return { ok: false, error: v.error };
  const c = await col();
  await c.insertOne({
    ...v,
    shootStatus: v.shootRequired ? "Pending" : "Not needed",
    scriptStatus: "Not started",
    deliverableStatus: "Not started",
    shared: false,
    confirmed: false,
    posted: false,
    ...cleanStatus(status),
    id: randomUUID(),
    deliverableId: await nextDeliverableId(),
    createdBy: by,
    createdAt: new Date().toISOString(),
  });
  return { ok: true };
}

export async function updatePlan(by: string, id: string, input: PlanInput, status: StatusInput, validClient: (id: string) => boolean): Promise<Result> {
  const v = cleanPlan(input, validClient);
  if ("error" in v) return { ok: false, error: v.error };
  const c = await col();
  const current = await c.findOne({ id });
  if (!current) return { ok: false, error: "This entry no longer exists. Refresh the page." };
  const s = cleanStatus(status);
  // Turning "shoot required" off/on keeps the shoot status sensible unless it was set explicitly.
  if (!s.shootStatus && v.shootRequired !== current.shootRequired) s.shootStatus = v.shootRequired ? "Pending" : "Not needed";
  await c.updateOne({ id }, { $set: { ...v, ...s, updatedBy: by, updatedAt: new Date().toISOString() } });
  return { ok: true };
}

export async function deleteEntry(id: string): Promise<Result> {
  const res = await (await col()).deleteOne({ id });
  return res.deletedCount ? { ok: true } : { ok: false, error: "This entry was already deleted. Refresh the page." };
}

/* ---------- statuses (anyone) ---------- */

export async function updateStatus(by: string, id: string, status: StatusInput): Promise<Result> {
  const s = cleanStatus(status);
  if (!Object.keys(s).length) return { ok: false, error: "Nothing to update." };
  const res = await (await col()).updateOne({ id }, { $set: { ...s, updatedBy: by, updatedAt: new Date().toISOString() } });
  return res.matchedCount ? { ok: true } : { ok: false, error: "This entry no longer exists. Refresh the page." };
}
