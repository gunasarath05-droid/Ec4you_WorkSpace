import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { clientById, teamById } from "./data";
import { memberById } from "./members";
import { appendRow, readTable, sheetsEnabled, updateRowById } from "./sheets";
import { dateKey, formatDate, formatTime } from "./time";
import type { Priority, Status, Task } from "./types";

/**
 * Task storage. Server-only.
 * Uses the Google Sheet's "Tasks" tab when GOOGLE_SHEET_ID is set,
 * otherwise data/tasks.json (handy for local development).
 * In the Sheet, people can edit Status (and the text columns); the app picks it up within ~10 seconds.
 */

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

const readAll = (): Promise<Task[]> => (sheetsEnabled() ? sheetTasks() : fileTasks());

export async function listTasks(filter: { dateKey?: string; from?: string; to?: string; memberId?: string; teamId?: string } = {}) {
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

  if (sheetsEnabled()) {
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
      [H.client]: clientById(task.clientId)?.name ?? "",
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
  if (sheetsEnabled()) {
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
