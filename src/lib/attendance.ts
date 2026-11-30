import { getDb } from "./db";
import { dateKey, shiftDateKey } from "./time";

/**
 * Attendance (MongoDB). Server-only. Every day for every member resolves to one status, in this order:
 *   Sunday → "Week off" · holiday → "Holiday" · admin override → that · leave applied → "Leave"/"Half day"
 *   · task update that day → "Present" · otherwise → "Not updated" (past/today) or nothing (future).
 * Nothing is marked as leave automatically: someone who forgot to update shows "Not updated" until
 * they apply leave or an admin sets the day.
 */

export type DayStatus = "Present" | "Half day" | "Leave" | "Absent" | "Not updated" | "Week off" | "Holiday";
export const OVERRIDE_STATUSES = ["Present", "Half day", "Leave", "Absent"] as const;
export type OverrideStatus = (typeof OVERRIDE_STATUSES)[number];

export type Holiday = { date: string; name: string };
export type Leave = { memberId: string; date: string; kind: "full" | "half"; reason: string; createdAt: string };
type Override = { memberId: string; date: string; status: OverrideStatus; note?: string; by: string; at: string };

export type Day = {
  date: string;
  status: DayStatus | null; // null: future working day with nothing planned, or before the member joined
  detail?: string; // holiday name, leave reason, first update time, admin note…
  source?: "auto" | "leave" | "admin";
};

const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
/** 0 = Sunday … 6 = Saturday, for a YYYY-MM-DD in IST. */
export const weekday = (key: string) => new Date(`${key}T12:00:00+05:30`).getUTCDay();
export const isSunday = (key: string) => weekday(key) === 0;

/** All YYYY-MM-DD keys of a month ("2026-11"). */
export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}
export const thisMonth = () => dateKey().slice(0, 7);
export const isMonth = (v?: string): v is string => Boolean(v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v));
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function cols() {
  const db = await getDb();
  return {
    holidays: db.collection<Holiday & { by?: string }>("holidays"),
    leaves: db.collection<Leave>("leaves"),
    overrides: db.collection<Override>("attendance_overrides"),
    tasks: db.collection<{ memberId: string; dateKey: string; createdAt: string; deleted?: boolean }>("tasks"),
    members: db.collection<{ id: string; registeredAt?: string; deleted?: boolean }>("members"),
  };
}

/* ---------- reading ---------- */

/**
 * Status of every day in [from, to] for the given members.
 * Returns memberId → Day[] (same order as the dates).
 */
export async function attendance(memberIds: string[], from: string, to: string): Promise<Map<string, Day[]>> {
  const c = await cols();
  const today = dateKey();
  const dates: string[] = [];
  for (let d = from; d <= to; d = shiftDateKey(d, 1)) dates.push(d);

  const range = { $gte: from, $lte: to };
  const [holidays, leaves, overrides, firstUpdates, joined] = await Promise.all([
    c.holidays.find({ date: range }).toArray(),
    c.leaves.find({ memberId: { $in: memberIds }, date: range }).toArray(),
    c.overrides.find({ memberId: { $in: memberIds }, date: range }).toArray(),
    // Earliest update per member per day.
    c.tasks
      .aggregate<{ _id: { m: string; d: string }; first: string }>([
        { $match: { memberId: { $in: memberIds }, dateKey: range, deleted: { $ne: true } } },
        { $group: { _id: { m: "$memberId", d: "$dateKey" }, first: { $min: "$createdAt" } } },
      ])
      .toArray(),
    c.members.find({ id: { $in: memberIds } }, { projection: { id: 1, registeredAt: 1 } }).toArray(),
  ]);

  const holidayOn = new Map(holidays.map((h) => [h.date, h.name]));
  const key = (m: string, d: string) => `${m}|${d}`;
  const leaveOf = new Map(leaves.map((l) => [key(l.memberId, l.date), l]));
  const overrideOf = new Map(overrides.map((o) => [key(o.memberId, o.date), o]));
  const firstOf = new Map(firstUpdates.map((f) => [key(f._id.m, f._id.d), f.first]));
  const joinedOn = new Map(joined.map((m) => [m.id, m.registeredAt ? dateKey(new Date(m.registeredAt)) : undefined]));

  const result = new Map<string, Day[]>();
  for (const memberId of memberIds) {
    const start = joinedOn.get(memberId);
    result.set(
      memberId,
      dates.map((date): Day => {
        if (isSunday(date)) return { date, status: "Week off" };
        if (start && date < start) return { date, status: null }; // before they joined: not counted at all
        const holiday = holidayOn.get(date);
        if (holiday) return { date, status: "Holiday", detail: holiday };
        const o = overrideOf.get(key(memberId, date));
        if (o) return { date, status: o.status, detail: o.note, source: "admin" };
        const first = firstOf.get(key(memberId, date));
        const l = leaveOf.get(key(memberId, date));
        if (l?.kind === "half") return { date, status: "Half day", detail: l.reason, source: "leave" };
        // Full-day leave but they updated anyway: they worked, so Present.
        if (l && !first) return { date, status: "Leave", detail: l.reason, source: "leave" };
        if (first) return { date, status: "Present", detail: first, source: "auto" };
        if (date > today) return { date, status: null };
        return { date, status: "Not updated", source: "auto" };
      }),
    );
  }
  return result;
}

export type Summary = Record<"Present" | "Half day" | "Leave" | "Absent" | "Not updated" | "Holiday" | "Working days", number>;

/** Counts for a member's days. Half days count as half present in "Working days" totals elsewhere if needed. */
export function summarize(days: Day[]): Summary {
  const s: Summary = { Present: 0, "Half day": 0, Leave: 0, Absent: 0, "Not updated": 0, Holiday: 0, "Working days": 0 };
  for (const d of days) {
    if (!d.status) continue;
    if (d.status === "Week off") continue;
    if (d.status === "Holiday") s.Holiday++;
    else {
      s["Working days"]++;
      s[d.status]++;
    }
  }
  return s;
}

export async function getHolidays(from: string, to: string): Promise<Holiday[]> {
  return (await cols()).holidays.find({ date: { $gte: from, $lte: to } }, { projection: { _id: 0, date: 1, name: 1 } }).sort({ date: 1 }).toArray();
}

export async function getLeaves(memberId: string, from: string, to: string): Promise<Leave[]> {
  return (await cols()).leaves.find({ memberId, date: { $gte: from, $lte: to } }, { projection: { _id: 0 } }).sort({ date: 1 }).toArray();
}

/* ---------- members: leave ---------- */

export type Result = { ok: true } | { ok: false; error: string };
const LEAVE_PAST_DAYS = 7; // forgot to apply? allowed up to a week back
const LEAVE_AHEAD_DAYS = 120;

export async function applyLeave(memberId: string, input: { date: string; kind: string; reason: string }): Promise<Result> {
  const date = input.date;
  if (!isDay(date)) return { ok: false, error: "Pick a date." };
  const today = dateKey();
  if (date < shiftDateKey(today, -LEAVE_PAST_DAYS)) return { ok: false, error: `Leave can be added up to ${LEAVE_PAST_DAYS} days back. Ask your Admin for older dates.` };
  if (date > shiftDateKey(today, LEAVE_AHEAD_DAYS)) return { ok: false, error: "Pick a date within the next 4 months." };
  if (isSunday(date)) return { ok: false, error: "That's a Sunday, already a week off." };
  const kind = input.kind === "half" ? "half" : "full";
  const reason = input.reason.trim().replace(/\s+/g, " ");
  if (reason.length > 200) return { ok: false, error: "Keep the reason under 200 characters." };
  const c = await cols();
  const holiday = await c.holidays.findOne({ date });
  if (holiday) return { ok: false, error: `That's a holiday (${holiday.name}).` };
  await c.leaves.updateOne(
    { memberId, date },
    { $set: { kind, reason }, $setOnInsert: { memberId, date, createdAt: new Date().toISOString() } },
    { upsert: true },
  );
  return { ok: true };
}

export async function cancelLeave(memberId: string, date: string): Promise<Result> {
  if (!isDay(date)) return { ok: false, error: "Pick a date." };
  if (date < shiftDateKey(dateKey(), -LEAVE_PAST_DAYS)) return { ok: false, error: "That leave is too old to change. Ask your Admin." };
  const res = await (await cols()).leaves.deleteOne({ memberId, date });
  return res.deletedCount ? { ok: true } : { ok: false, error: "That leave was already removed. Refresh the page." };
}

/* ---------- admin ---------- */

export async function addHoliday(input: { date: string; name: string }, by: string): Promise<Result> {
  if (!isDay(input.date)) return { ok: false, error: "Pick a date." };
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2) return { ok: false, error: "Enter the holiday name." };
  if (name.length > 60) return { ok: false, error: "Keep the name under 60 characters." };
  if (isSunday(input.date)) return { ok: false, error: "That's a Sunday, already a week off." };
  try {
    await (await cols()).holidays.insertOne({ date: input.date, name, by });
    return { ok: true };
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return { ok: false, error: "There's already a holiday on that date." };
    throw err;
  }
}

export async function deleteHoliday(date: string): Promise<Result> {
  const res = await (await cols()).holidays.deleteOne({ date });
  return res.deletedCount ? { ok: true } : { ok: false, error: "That holiday was already removed. Refresh the page." };
}

/** Admin sets a member's day; status null clears it back to automatic. */
export async function setOverride(memberId: string, date: string, status: OverrideStatus | null, note: string, by: string): Promise<Result> {
  if (!isDay(date)) return { ok: false, error: "Pick a date." };
  if (date > dateKey()) return { ok: false, error: "Only today or past days can be set. Members apply leave for future days." };
  const c = await cols();
  if (!status) {
    await c.overrides.deleteOne({ memberId, date });
    return { ok: true };
  }
  if (!OVERRIDE_STATUSES.includes(status)) return { ok: false, error: "Pick a status." };
  const clean = note.trim().replace(/\s+/g, " ").slice(0, 200);
  const set = { status, by, at: new Date().toISOString() };
  await c.overrides.updateOne({ memberId, date }, clean ? { $set: { ...set, note: clean } } : { $set: set, $unset: { note: "" } }, { upsert: true });
  return { ok: true };
}
