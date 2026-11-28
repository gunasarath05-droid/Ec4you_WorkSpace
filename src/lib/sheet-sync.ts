import { after } from "next/server";
import type { Collection, Document } from "mongodb";
import { clientMap } from "./clients";
import { teamById } from "./data";
import { getDb } from "./db";
import { appendRow, deleteRowById, OutdatedScriptError, sheetsEnabled, updateRowById } from "./sheets";
import { formatDate, formatTime } from "./time";
import type { Client, Member, Task } from "./types";

/**
 * One-way copy MongoDB → Google Sheet (MongoDB is the source of truth).
 *
 * Every member/task document carries   sheet: { dirty, rev, appended, layout, lockedAt?, lastError? }
 *  - a write sets dirty = true and bumps rev;
 *  - after the response is sent, syncPending() copies dirty records to the Sheet:
 *    first time → append a row, afterwards → update the row with the same ID,
 *    deleted records → delete the row, then the record;
 *  - on success dirty goes back to false (only if no newer write happened meanwhile);
 *  - on failure the record stays dirty and is retried after the next write or server start.
 * lockedAt stops two server instances from sending the same record at once.
 * Edits made by hand in the Sheet are NOT read back into the app.
 *
 * Changing the columns: edit the list below, give it a new tab name and bump `layout`.
 * Every record is then written once into the new tab (the old tab is left alone).
 */

type TaskDoc = Task & { updatedAt?: string };
type MemberDoc = Member & { registeredAt?: string };
type Ctx = { members: Map<string, string>; clients: Map<string, Client> };

const when = (iso?: string) => (iso ? `${formatDate(iso)}, ${formatTime(iso)}` : "");

type Layout<D> = { tab: string; layout: string; columns: Record<string, (doc: D, ctx: Ctx) => string> };

/** "Task Updates" tab. ID is required (it finds the row on updates); hide that column in the Sheet if you like. */
const TASKS: Layout<TaskDoc> = {
  tab: "Task Updates",
  layout: "v2",
  columns: {
    Date: (t) => formatDate(t.dateKey),
    Member: (t, c) => c.members.get(t.memberId) ?? "",
    Team: (t) => teamById(t.teamId)?.name ?? t.teamId,
    Client: (t, c) => c.clients.get(t.clientId)?.name ?? t.clientId,
    "Task title": (t) => t.title,
    "Work type": (t) => t.workType,
    Priority: (t) => t.priority,
    Status: (t) => t.status,
    "Updated at": (t) => when(t.updatedAt ?? t.createdAt),
    ID: (t) => t.id,
  },
};

/** "Members" tab. Set to null to stop copying members to the Sheet. */
const MEMBERS: Layout<MemberDoc> | null = {
  tab: "Members",
  layout: "v1",
  columns: {
    ID: (m) => m.id,
    Name: (m) => m.name,
    Email: (m) => m.email,
    Team: (m) => teamById(m.teamId)?.name ?? m.teamId,
    "Registered at": (m) => m.registeredAt ?? "",
  },
};

/* ---------- marking records for sync ---------- */

/** Merge into a Mongo update so the record gets (re)sent to the Sheet. */
export const markDirty = { "sheet.dirty": true } as const;
export const bumpRev = { "sheet.rev": 1 } as const;
export const newSheetState = { dirty: true, rev: 1, appended: false };

/** Send pending records to the Sheet after the response, so nobody waits for Google. */
export function scheduleSheetSync() {
  if (!sheetsEnabled()) return;
  try {
    after(syncPending);
  } catch {
    void syncPending(); // outside a request (e.g. server start): just run it
  }
}

/* ---------- the sync loop ---------- */

const LOCK_MS = 60_000;
const state: { running?: Promise<void>; again?: boolean } = ((globalThis as { __sheetSync?: object }).__sheetSync ??= {}) as never;

export function syncPending(): Promise<void> {
  if (!sheetsEnabled()) return Promise.resolve();
  if (state.running) {
    state.again = true; // a write arrived mid-sync: run once more afterwards
    return state.running;
  }
  state.running = (async () => {
    do {
      state.again = false;
      const db = await getDb();
      const members = db.collection<MemberDoc & { sheet?: Document; deleted?: boolean }>("members");
      const tasks = db.collection<TaskDoc & { sheet?: Document; deleted?: boolean }>("tasks");
      const ctx: Ctx = {
        members: new Map((await members.find({}, { projection: { id: 1, name: 1 } }).toArray()).map((m) => [m.id, m.name])),
        clients: await clientMap(),
      };
      if (MEMBERS) await drain(members, MEMBERS, ctx, "registeredAt");
      await drain(tasks, TASKS, ctx, "createdAt");
    } while (state.again);
  })()
    .catch((err) => console.error("[sheet-sync]", (err as Error).message))
    .finally(() => {
      state.running = undefined;
    });
  return state.running;
}

async function drain<D extends { id: string; sheet?: Document; deleted?: boolean }>(col: Collection<D>, L: Layout<D>, ctx: Ctx, orderBy: string) {
  const headers = Object.keys(L.columns);
  // Records to send: changed ones, plus anything not yet written in the current layout.
  const pending = L.layout === "v1" ? { "sheet.dirty": true } : { $or: [{ "sheet.dirty": true }, { "sheet.layout": { $ne: L.layout } }] };
  for (let i = 0; i < 200; i++) {
    const now = new Date();
    // Claim one record nobody else is sending right now, oldest first so rows keep their order.
    const doc = (await col.findOneAndUpdate(
      { $and: [pending, { $or: [{ "sheet.lockedAt": { $exists: false } }, { "sheet.lockedAt": null }, { "sheet.lockedAt": { $lt: new Date(now.getTime() - LOCK_MS) } }] }] } as never,
      { $set: { "sheet.lockedAt": now } } as never,
      { returnDocument: "after", sort: { [orderBy]: 1 } },
    )) as (D & { _id: unknown }) | null;
    if (!doc) return;

    const rev = doc.sheet?.rev;
    try {
      if (doc.deleted) {
        // By ID, whatever our flags say (a timed-out append may still have landed). No row: no-op.
        try {
          await deleteRowById(L.tab, headers, doc.id);
        } catch (err) {
          if (!(err instanceof OutdatedScriptError)) throw err;
          // Old Code.gs without deleteById: mark the row instead of leaving it looking live.
          if ("Status" in L.columns) await updateRowById(L.tab, headers, doc.id, { Status: "Deleted" });
        }
        await col.deleteOne({ _id: doc._id } as never);
        continue;
      }
      const record = Object.fromEntries(Object.entries(L.columns).map(([h, f]) => [h, f(doc, ctx)]));
      // Always try "update the row with this ID" first, even for records we think are new:
      // an earlier append may have reached the Sheet even though its reply timed out
      // (Apps Script cold starts can take 25 s+). Appending only when no such row exists
      // keeps retries from creating duplicate rows.
      const updated = await updateRowById(L.tab, headers, doc.id, record);
      if (!updated) await appendRow(L.tab, headers, record);
      // Clear dirty only if nothing changed while we were sending.
      const done = await col.updateOne({ _id: doc._id, "sheet.rev": rev } as never, {
        $set: { "sheet.dirty": false, "sheet.appended": true, "sheet.layout": L.layout },
        $unset: { "sheet.lockedAt": "", "sheet.lastError": "" },
      } as never);
      if (!done.matchedCount) {
        await col.updateOne({ _id: doc._id } as never, { $set: { "sheet.appended": true, "sheet.layout": L.layout }, $unset: { "sheet.lockedAt": "" } } as never);
      }
    } catch (err) {
      await col.updateOne({ _id: doc._id } as never, { $set: { "sheet.lastError": (err as Error).message }, $unset: { "sheet.lockedAt": "" } } as never);
      throw err; // Sheet unreachable: stop; the next write or server start retries
    }
  }
}
