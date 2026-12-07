"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
import { getClients } from "@/lib/clients";
import { addEntry, canEditContent, deleteEntry, updatePlan, updateStatus, type PlanInput, type Result, type StatusInput } from "@/lib/content";

const STORAGE_ERROR: Result = { ok: false, error: "Couldn’t save. Check your connection and try again." };

async function run(needsEditor: boolean, fn: (memberId: string, validClient: (id: string) => boolean) => Promise<Result>): Promise<Result> {
  const me = await getCurrentMember();
  if (!me) return { ok: false, error: "Your session ended. Sign in again." };
  if (needsEditor && !canEditContent(me)) return { ok: false, error: "Only the Content and Admin teams can change the plan." };
  try {
    const ids = new Set((await getClients()).map((c) => c.id));
    const res = await fn(me.id, (id) => ids.has(id));
    if (res.ok) revalidatePath("/content");
    return res;
  } catch (err) {
    console.error("[content]", err);
    return STORAGE_ERROR;
  }
}

/* Plan: Content Writer + Admin teams */
export async function addContentEntry(plan: PlanInput, status: StatusInput): Promise<Result> {
  return run(true, (by, valid) => addEntry(by, plan, status, valid));
}
export async function updateContentEntry(id: string, plan: PlanInput, status: StatusInput): Promise<Result> {
  return run(true, (by, valid) => updatePlan(by, id, plan, status, valid));
}
export async function deleteContentEntry(id: string): Promise<Result> {
  return run(true, () => deleteEntry(id));
}

/* Statuses: anyone signed in (designer, videographer, writer update their own part) */
export async function updateContentStatus(id: string, status: StatusInput): Promise<Result> {
  return run(false, (by) => updateStatus(by, id, status));
}
