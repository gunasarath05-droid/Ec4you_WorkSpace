import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type { Filter } from "mongodb";
import { getClient } from "./clients";
import { teamById } from "./data";
import { getDb, mongoEnabled } from "./db";
import { memberById } from "./members";
import { bumpRev, markDirty, newSheetState, scheduleSheetSync } from "./sheet-sync";
import { appendRow, readTable, sheetsEnabled, updateRowById } from "./sheets";
import { dateKey, formatDate, formatTime } from "./time";
import type { Priority, Status, Task } from "./types";

/**
 * Task storage. Server-only. Storage, in order of preference:
 *  1. MongoDB (MONGODB_URI) – main store; changes are copied to the Sheet in the background
 *     (see sheet-sync.ts). Edits made by hand in the Sheet are not read back.
 *  2. Google Sheet "Tasks" tab (GOOGLE_SCRIPT_URL only, no MongoDB) – edits in the Sheet show in the app.
 *  3. data/tasks.json (local development)
 */
const mode = () => (mongoEnabled() ? "mongo" : sheetsEnabled() ? "sheet" : "file");

async function tasksCollection() {
  return (await getDb()).collection<Task & { updatedAt?: string }>("tasks");
}
const PROJECTION = { projection: { _id: 0, sheet: 0, updatedAt: 0, deleted: 0, continuedTo: 0 } };
/** Tasks deleted by an admin stay in MongoDB until their Sheet row is gone too (see sheet-sync). */
const LIVE = { deleted: { $ne: true } };

const TAB = "Tasks";
const H = {
  id: "ID",
  date: "Date",
  time: "Time",
  memberId: "Member ID",
  member: "Member",
  teamId: "Team ID",
  team: "Team",
  clientId: "Client ID",
  client: "Client",
  title: "Task title",
  details: "Work details",
  workType: "Work type",
  priority: "Priority",
  status: "Status",
  createdAt: "Created at",
  updatedAt: "Updated at",
} as const;
const HEADERS = Object.values(H);
/** For warming the cache at server start (see src/instrumentation.ts). */
export const TASKS_TAB = { tab: TAB, headers: HEADERS };

const STATUSES: Status[] = ["Pending", "In Progress", "Completed"];
const PRIORITIES: Priority[] = ["High", "Medium", "Low"];
/** Accept values typed by hand in the Sheet, e.g. "completed" or "in progress". */
const pick = <T extends string>(list: T[], value: string, fallback: T) => list.find((x) => x.toLowerCase() === value.trim().toLowerCase()) ?? fallback;

/* ---------- Google Sheet backend ---------- */

async function sheetTasks(): Promise<Task[]> {
  const { rows } = await readTable(TAB, HEADERS);
  const out: Task[] = [];
  for (const r of rows) {
    const id = r.get(H.id);
    const createdAt = r.get(H.createdAt);
    const when = new Date(createdAt);
    if (!id || Number.isNaN(when.getTime())) continue; // skip blank or hand-made rows without a timestamp
    out.push({
      id,
      memberId: r.get(H.memberId),
      teamId: r.get(H.teamId),
      clientId: r.get(H.clientId),
      title: r.get(H.title),
      details: r.get(H.details),
      workType: r.get(H.workType),
      priority: pick(PRIORITIES, r.get(H.priority), "Medium"),
      status: pick(STATUSES, r.get(H.status), "Pending"),
      dateKey: dateKey(when),
      createdAt: when.toISOString(),
    });
  }
  return out;
}

/* ---------- JSON file backend ---------- */

const FILE = path.join(process.cwd(), "data", "tasks.json");
let writeChain: Promise<unknown> = Promise.resolve();

async function fileTasks(): Promise<Task[]> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as Task[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return []; // no file yet = no tasks yet
    throw err;
  }
}

/** Serialise file writes so two people submitting at once don't overwrite each other. */
function fileWrite(change: (all: Task[]) => void): Promise<void> {
  const run = writeChain.then(async () => {
    const all = await fileTasks();
    change(all);
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(all, null, 2), "utf8");
  });
  writeChain = run.catch(() => undefined);
  return run;
}

/* ---------- public API ---------- */

const readAll = (): Promise<Task[]> => (mode() === "sheet" ? sheetTasks() : fileTasks());

export async function listTasks(filter: { dateKey?: string; from?: string; to?: string; memberId?: string; teamId?: string } = {}) {
  if (mode() === "mongo") {
    const q: Filter<Task> = { ...LIVE };
    if (filter.dateKey) q.dateKey = filter.dateKey;
    else if (filter.from || filter.to) q.dateKey = { ...(filter.from && { $gte: filter.from }), ...(filter.to && { $lte: filter.to }) };
    if (filter.memberId) q.memberId = filter.memberId;
    if (filter.teamId) q.teamId = filter.teamId;
    return (await tasksCollection()).find(q, PROJECTION).sort({ createdAt: -1 }).toArray() as Promise<Task[]>;
  }
  const all = await readAll();
  return all
    .filter((t) => !filter.dateKey || t.dateKey === filter.dateKey)
    .filter((t) => !filter.from || t.dateKey >= filter.from)
    .filter((t) => !filter.to || t.dateKey <= filter.to)
    .filter((t) => !filter.memberId || t.memberId === filter.memberId)
    .filter((t) => !filter.teamId || t.teamId === filter.teamId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getTask(id: string): Promise<Task | null> {
  if (mode() === "mongo") return ((await (await tasksCollection()).findOne({ id, ...LIVE }, PROJECTION)) as Task | null) ?? null;
  return (await readAll()).find((t) => t.id === id) ?? null;
}

export type NewTask = Omit<Task, "id" | "dateKey" | "createdAt" | "status"> & { status?: Status };

export async function addTask(input: NewTask): Promise<Task> {
  const now = new Date();
  const task: Task = {
    ...input,
    status: input.status ?? "Pending",
    id: randomUUID(),
    dateKey: dateKey(now),
    createdAt: now.toISOString(),
  };

  if (mode() === "mongo") {
    await (await tasksCollection()).insertOne({ ...task, updatedAt: task.createdAt, sheet: newSheetState } as never);
    scheduleSheetSync();
    return task;
  }

  if (mode() === "sheet") {
    const member = await memberById(task.memberId);
    await appendRow(TAB, HEADERS, {
      [H.id]: task.id,
      [H.date]: formatDate(task.dateKey),
      [H.time]: formatTime(task.createdAt),
      [H.memberId]: task.memberId,
      [H.member]: member?.name ?? "",
      [H.teamId]: task.teamId,
      [H.team]: teamById(task.teamId)?.name ?? "",
      [H.clientId]: task.clientId,
      [H.client]: (await getClient(task.clientId))?.name ?? "",
      [H.title]: task.title,
      [H.details]: task.details,
      [H.workType]: task.workType,
      [H.priority]: task.priority,
      [H.status]: task.status,
      [H.createdAt]: task.createdAt,
      [H.updatedAt]: task.createdAt,
    });
  } else {
    await fileWrite((all) => all.push(task));
  }
  return task;
}

/** Change a task's status. Returns false if the task doesn't exist. */
export async function updateTaskStatus(id: string, status: Status): Promise<boolean> {
  if (mode() === "mongo") {
    const res = await (await tasksCollection()).updateOne({ id, ...LIVE }, {
      $set: { status, updatedAt: new Date().toISOString(), ...markDirty },
      $inc: bumpRev,
    } as never);
    if (res.matchedCount) scheduleSheetSync();
    return res.matchedCount > 0;
  }
  if (mode() === "sheet") {
    // The script finds the row by ID at write time, so sorting the Sheet in between is safe.
    return updateRowById(TAB, HEADERS, id, { [H.status]: status, [H.updatedAt]: new Date().toISOString() });
  }
  let found = false;
  await fileWrite((all) => {
    const task = all.find((t) => t.id === id);
    if (task) {
      task.status = status;
      found = true;
    }
  });
  return found;
}

/* ---------- admin (MongoDB only) ---------- */

export type TaskEdit = Pick<Task, "title" | "details" | "clientId" | "workType" | "priority" | "status">;

/** Admin edit of any task. Returns false if the task doesn't exist. */
export async function updateTask(id: string, edit: TaskEdit): Promise<boolean> {
  const res = await (await tasksCollection()).updateOne({ id, ...LIVE }, {
    $set: { ...edit, updatedAt: new Date().toISOString(), ...markDirty },
    $inc: bumpRev,
  } as never);
  if (res.matchedCount) scheduleSheetSync();
  return res.matchedCount > 0;
}

/** Admin delete. With a Sheet, the row is removed there first, then the record (see sheet-sync). */
export async function deleteTask(id: string): Promise<boolean> {
  const col = await tasksCollection();
  if (!sheetsEnabled()) return (await col.deleteOne({ id, ...LIVE })).deletedCount > 0;
  const res = await col.updateOne({ id, ...LIVE }, { $set: { deleted: true, ...markDirty }, $inc: bumpRev } as never);
  if (res.matchedCount) scheduleSheetSync();
  return res.matchedCount > 0;
}

/** Number of (non-deleted) tasks per member or per client, for the Admin panel. */
export async function taskCounts(field: "memberId" | "clientId"): Promise<Map<string, number>> {
  const rows = await (await tasksCollection())
    .aggregate<{ _id: string; n: number }>([{ $match: LIVE }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }])
    .toArray();
  return new Map(rows.map((r) => [r._id, r.n]));
}

/* ---------- carry-over (MongoDB only) ---------- */

/** Unfinished tasks from earlier days that haven't been continued yet, newest first. */
export async function listUnfinished(memberId: string, limit = 20): Promise<Task[]> {
  if (mode() !== "mongo") return [];
  return (await tasksCollection())
    .find({ memberId, dateKey: { $lt: dateKey() }, status: { $in: ["Pending", "In Progress"] }, continuedTo: { $exists: false }, ...LIVE }, PROJECTION)
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray() as Promise<Task[]>;
}

export type ContinueResult = { ok: true; task: Task } | { ok: false; error: string };

/**
 * "Continue today": a new task for today with the same client, title and details (status kept:
 * In Progress stays In Progress). The old one is marked continued so it leaves the list; it stays in history.
 */
export async function continueTask(memberId: string, taskId: string): Promise<ContinueResult> {
  const col = await tasksCollection();
  const placeholder = "pending";
  // Claim first, so a double click can't make two copies.
  const old = (await col.findOneAndUpdate(
    { id: taskId, memberId, dateKey: { $lt: dateKey() }, status: { $in: ["Pending", "In Progress"] }, continuedTo: { $exists: false }, ...LIVE },
    { $set: { continuedTo: placeholder } } as never,
    { projection: PROJECTION.projection },
  )) as Task | null;
  if (!old) return { ok: false, error: "This task was already continued or finished. Refresh the page." };
  try {
    const task = await addTask({
      memberId,
      teamId: old.teamId,
      clientId: old.clientId,
      title: old.title,
      details: old.details,
      workType: old.workType,
      priority: old.priority,
      status: old.status,
    });
    await col.updateOne({ id: taskId }, { $set: { continuedTo: task.id } } as never);
    return { ok: true, task };
  } catch (err) {
    await col.updateOne({ id: taskId, continuedTo: placeholder } as never, { $unset: { continuedTo: "" } } as never);
    throw err;
  }
}
