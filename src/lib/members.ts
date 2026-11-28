import { promises as fs } from "fs";
import path from "path";
import { cache } from "react";
import { teamById } from "./data";
import { getDb, mongoEnabled } from "./db";
import { bumpRev, markDirty, newSheetState, scheduleSheetSync } from "./sheet-sync";
import { appendRow, readTable, sheetsEnabled } from "./sheets";
import type { Member } from "./types";

/**
 * Employees who registered on first sign-in. Server-only. Storage, in order of preference:
 *  1. MongoDB (MONGODB_URI) – main store; new members are also copied to the Sheet in the background
 *  2. Google Sheet "Members" tab (GOOGLE_SCRIPT_URL only, no MongoDB)
 *  3. data/members.json (local development)
 */
const mode = () => (mongoEnabled() ? "mongo" : sheetsEnabled() ? "sheet" : "file");

async function membersCollection() {
  return (await getDb()).collection<Member & { registeredAt?: string }>("members");
}
const PROJECTION = { projection: { _id: 0, id: 1, name: 1, email: 1, teamId: 1, role: 1, blocked: 1 } };
/** Members removed by an admin stay in MongoDB until their Sheet row is gone too (see sheet-sync). */
const LIVE = { deleted: { $ne: true } };

/** Only addresses on this domain can sign in. */
export const EMAIL_DOMAIN = (process.env.ALLOWED_EMAIL_DOMAIN ?? "ec4you.in").toLowerCase();

const TAB = "Members";
const H = { id: "ID", name: "Name", email: "Email", teamId: "Team ID", team: "Team", registeredAt: "Registered at" } as const;
const HEADERS = Object.values(H);
/** For warming the cache at server start (see src/instrumentation.ts). */
export const MEMBERS_TAB = { tab: TAB, headers: HEADERS };

const FILE = path.join(process.cwd(), "data", "members.json");

async function readFromSheet(): Promise<Member[]> {
  const { rows } = await readTable(TAB, HEADERS);
  return rows
    .map((r) => {
      const teamId = r.get(H.teamId);
      return { id: r.get(H.id), name: r.get(H.name), email: r.get(H.email).toLowerCase(), teamId, role: teamById(teamId)?.name ?? "" };
    })
    .filter((m) => m.id && m.email && teamById(m.teamId));
}

async function readFromFile(): Promise<Member[]> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as Member[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

/** Read at most once per request: layout, page and timeline all need it. */
export const allMembers = cache(async (): Promise<Member[]> => {
  const m = mode();
  if (m === "mongo") return (await membersCollection()).find(LIVE, PROJECTION).sort({ name: 1 }).toArray();
  return m === "sheet" ? readFromSheet() : readFromFile();
});

export async function memberById(id: string): Promise<Member | undefined> {
  if (mode() === "mongo") return (await (await membersCollection()).findOne({ id, ...LIVE }, PROJECTION)) ?? undefined;
  return (await allMembers()).find((m) => m.id === id);
}

export async function memberByEmail(email: string): Promise<Member | undefined> {
  const e = email.trim().toLowerCase();
  if (mode() === "mongo") return (await (await membersCollection()).findOne({ email: e, ...LIVE }, PROJECTION)) ?? undefined;
  return (await allMembers()).find((m) => m.email === e);
}

export function normaliseEmail(raw: string): { email: string } | { error: string } {
  const email = raw.trim().toLowerCase();
  if (!email) return { error: "Enter your work email." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: `Enter a full email address, like name@${EMAIL_DOMAIN}.` };
  if (!email.endsWith(`@${EMAIL_DOMAIN}`)) return { error: `Use your @${EMAIL_DOMAIN} work email.` };
  return { email };
}

export async function registerMember(input: { email: string; name: string; teamId: string }): Promise<Member> {
  const all = await allMembers();
  const existing = all.find((m) => m.email === input.email);
  if (existing) return existing;

  const team = teamById(input.teamId);
  if (!team) throw new Error(`Unknown team: ${input.teamId}`);

  // id from the email's local part, made unique if it clashes with another member.
  const base = input.email.split("@")[0]!.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "member";
  const taken = new Set(all.map((m) => m.id));
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;

  const member: Member = { id, name: input.name, email: input.email, teamId: team.id, role: team.name };

  if (mode() === "mongo") {
    const col = await membersCollection();
    // The unique indexes on email and id settle races between two sign-ups at the same moment.
    for (let n = 2; ; n++) {
      try {
        await col.insertOne({ ...member, registeredAt: new Date().toISOString(), sheet: newSheetState } as never);
        break;
      } catch (err) {
        if ((err as { code?: number }).code !== 11000) throw err;
        const same = await memberByEmail(input.email);
        if (same) return same; // someone registered this email a moment ago
        // A removed member with this email whose Sheet row is still being cleaned up: finish removing it.
        const removed = await col.deleteOne({ email: input.email, deleted: true });
        if (!removed.deletedCount) member.id = `${base}-${n}`; // otherwise it was an id clash: try the next one
      }
    }
    scheduleSheetSync();
    return member;
  }

  if (mode() === "sheet") {
    await appendRow(TAB, HEADERS, {
      [H.id]: id,
      [H.name]: member.name,
      [H.email]: member.email,
      [H.teamId]: team.id,
      [H.team]: team.name,
      [H.registeredAt]: new Date().toISOString(),
    });
  } else {
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify([...all, member], null, 2), "utf8");
  }
  return member;
}

/* ---------- admin (MongoDB only) ---------- */

export type MemberResult = { ok: true } | { ok: false; error: string };
const GONE: MemberResult = { ok: false, error: "This member no longer exists. Refresh the page." };

export async function updateMember(id: string, input: { name: string; teamId: string }): Promise<MemberResult> {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2) return { ok: false, error: "Enter the member's full name." };
  if (name.length > 60) return { ok: false, error: "Keep the name under 60 characters." };
  const team = teamById(input.teamId);
  if (!team) return { ok: false, error: "Pick a team." };
  const res = await (await membersCollection()).updateOne({ id, ...LIVE }, {
    $set: { name, teamId: team.id, role: team.name, ...markDirty },
    $inc: bumpRev,
  } as never);
  if (!res.matchedCount) return GONE;
  scheduleSheetSync();
  return { ok: true };
}

/** Blocked members can't sign in, and an existing session stops working. */
export async function setMemberBlocked(id: string, blocked: boolean): Promise<MemberResult> {
  const res = await (await membersCollection()).updateOne({ id, ...LIVE }, blocked ? { $set: { blocked: true } } : { $unset: { blocked: "" } });
  return res.matchedCount ? { ok: true } : GONE;
}

/** Only members without tasks can be deleted; otherwise their tasks would lose the name. Block them instead. */
export async function deleteMember(id: string): Promise<MemberResult> {
  const tasks = await (await getDb()).collection("tasks").countDocuments({ memberId: id, deleted: { $ne: true } });
  if (tasks) return { ok: false, error: `This member has ${tasks} task${tasks === 1 ? "" : "s"}, so they can't be deleted. Block them instead.` };
  const col = await membersCollection();
  if (!sheetsEnabled()) {
    const res = await col.deleteOne({ id, ...LIVE });
    return res.deletedCount ? { ok: true } : GONE;
  }
  // Marked deleted + dirty: the Sheet sync removes their row, then removes the record.
  const res = await col.updateOne({ id, ...LIVE }, { $set: { deleted: true, ...markDirty }, $inc: bumpRev } as never);
  if (!res.matchedCount) return GONE;
  scheduleSheetSync();
  return { ok: true };
}
