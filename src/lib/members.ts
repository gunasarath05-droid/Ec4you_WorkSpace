import { promises as fs } from "fs";
import path from "path";
import { teamById } from "./data";
import { appendRow, readTable, sheetsEnabled } from "./sheets";
import type { Member } from "./types";

/**
 * Employees who registered on first sign-in. Server-only.
 * Stored in the Google Sheet's "Members" tab when GOOGLE_SHEET_ID is set,
 * otherwise in data/members.json (handy for local development).
 */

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

export function allMembers(): Promise<Member[]> {
  return sheetsEnabled() ? readFromSheet() : readFromFile();
}

export async function memberById(id: string) {
  return (await allMembers()).find((m) => m.id === id);
}

export async function memberByEmail(email: string) {
  const e = email.trim().toLowerCase();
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

  if (sheetsEnabled()) {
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
