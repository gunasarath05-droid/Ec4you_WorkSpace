"use server";

import { revalidatePath } from "next/cache";
import { lockAdmin, requireAdmin, unlockAdmin } from "@/lib/admin";
import { addHoliday, deleteHoliday, setOverride, type OverrideStatus } from "@/lib/attendance";
import { addClient, deleteClient, getClient, setClientHidden, updateClient } from "@/lib/clients";
import { teamById } from "@/lib/data";
import { deleteMember, memberById, setMemberBlocked, updateMember } from "@/lib/members";
import { deleteTask, getTask, updateTask } from "@/lib/store";
import type { Priority, Status } from "@/lib/types";

export type Result = { ok: true } | { ok: false; error: string };

const NOT_ADMIN: Result = { ok: false, error: "Your admin session ended. Unlock the Admin panel again." };
const STORAGE_ERROR: Result = { ok: false, error: "Couldn’t save. Check your connection and try again." };

/** Run an admin change: check access, catch storage errors, refresh every page. */
async function admin(run: (meId: string) => Promise<Result>): Promise<Result> {
  const me = await requireAdmin();
  if (!me) return NOT_ADMIN;
  try {
    const res = await run(me.id);
    if (res.ok) revalidatePath("/", "layout");
    return res;
  } catch (err) {
    console.error("[admin]", err);
    return STORAGE_ERROR;
  }
}

/* ---------- unlock ---------- */

export type UnlockState = { error?: string };

export async function unlockAction(_prev: UnlockState, formData: FormData): Promise<UnlockState> {
  const res = await unlockAdmin(String(formData.get("password") ?? ""));
  if (!res.ok) return { error: res.error };
  revalidatePath("/admin");
  return {};
}

export async function lockAction() {
  await lockAdmin();
  revalidatePath("/admin");
}

/* ---------- tasks ---------- */

export type TaskEditInput = { title: string; details: string; clientId: string; workType: string; priority: Priority; status: Status };

export async function adminUpdateTask(id: string, input: TaskEditInput): Promise<Result> {
  return admin(async () => {
    const task = await getTask(id);
    if (!task) return { ok: false, error: "This task no longer exists. Refresh the page." };
    const title = input.title.trim();
    const details = input.details.trim();
    if (!title) return { ok: false, error: "Add a task title." };
    if (title.length > 120) return { ok: false, error: "Keep the task title under 120 characters." };
    if (details.length > 500) return { ok: false, error: "Keep the work details under 500 characters." };
    if (!(await getClient(input.clientId))) return { ok: false, error: "Pick a client from the list." };
    const workTypes = teamById(task.teamId)?.workTypes ?? [];
    const workType = workTypes.includes(input.workType) ? input.workType : task.workType;
    const priority: Priority = (["High", "Medium", "Low"] as const).includes(input.priority) ? input.priority : task.priority;
    const status: Status = (["Pending", "In Progress", "Completed"] as const).includes(input.status) ? input.status : task.status;
    const ok = await updateTask(id, { title, details, clientId: input.clientId, workType, priority, status });
    return ok ? { ok: true } : { ok: false, error: "This task no longer exists. Refresh the page." };
  });
}

export async function adminDeleteTask(id: string): Promise<Result> {
  return admin(async () => ((await deleteTask(id)) ? { ok: true } : { ok: false, error: "This task was already deleted. Refresh the page." }));
}

/* ---------- members ---------- */

export async function adminUpdateMember(id: string, input: { name: string; teamId: string }): Promise<Result> {
  return admin(() => updateMember(id, input));
}

export async function adminSetMemberBlocked(id: string, blocked: boolean): Promise<Result> {
  return admin(async (meId) => {
    if (blocked && id === meId) return { ok: false, error: "You can't block your own account." };
    if (!(await memberById(id))) return { ok: false, error: "This member no longer exists. Refresh the page." };
    return setMemberBlocked(id, blocked);
  });
}

export async function adminDeleteMember(id: string): Promise<Result> {
  return admin(async (meId) => (id === meId ? { ok: false, error: "You can't delete your own account." } : deleteMember(id)));
}

/* ---------- clients ---------- */

export async function adminAddClient(input: { name: string; link: string }): Promise<Result> {
  return admin(() => addClient(input));
}

export async function adminUpdateClient(id: string, input: { name: string; link: string }): Promise<Result> {
  return admin(() => updateClient(id, input));
}

export async function adminSetClientHidden(id: string, hidden: boolean): Promise<Result> {
  return admin(() => setClientHidden(id, hidden));
}

export async function adminDeleteClient(id: string): Promise<Result> {
  return admin(() => deleteClient(id));
}

/* ---------- attendance ---------- */

export async function adminAddHoliday(input: { date: string; name: string }): Promise<Result> {
  return admin((meId) => addHoliday(input, meId));
}

export async function adminDeleteHoliday(date: string): Promise<Result> {
  return admin(() => deleteHoliday(date));
}

/** Set a member's day by hand; status null puts it back to automatic. */
export async function adminSetAttendance(memberId: string, date: string, status: OverrideStatus | null, note: string): Promise<Result> {
  return admin(async (meId) => {
    if (!(await memberById(memberId))) return { ok: false, error: "This member no longer exists. Refresh the page." };
    return setOverride(memberId, date, status, note, meId);
  });
}
