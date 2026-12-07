"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
import { getClients } from "@/lib/clients";
import { addEntry, canEditContent, deleteEntry, updateEntry, type EntryInput, type Result } from "@/lib/content";

const NOT_ALLOWED: Result = { ok: false, error: "Only the Content and Admin teams can change the calendar." };
const STORAGE_ERROR: Result = { ok: false, error: "Couldn’t save. Check your connection and try again." };

/** Check the signed-in member may edit, then run the change and refresh the calendar pages. */
async function asEditor(run: (memberId: string, validClient: (id: string) => boolean) => Promise<Result>): Promise<Result> {
  const me = await getCurrentMember();
  if (!me) return { ok: false, error: "Your session ended. Sign in again." };
  if (!canEditContent(me)) return NOT_ALLOWED;
  try {
    const ids = new Set((await getClients()).map((c) => c.id));
    const res = await run(me.id, (id) => ids.has(id));
    if (res.ok) revalidatePath("/content");
    return res;
  } catch (err) {
    console.error("[content]", err);
    return STORAGE_ERROR;
  }
}

export async function addContentEntry(input: EntryInput): Promise<Result> {
  return asEditor((by, valid) => addEntry(by, input, valid));
}

export async function updateContentEntry(id: string, input: EntryInput): Promise<Result> {
  return asEditor((by, valid) => updateEntry(by, id, input, valid));
}

export async function deleteContentEntry(id: string): Promise<Result> {
  return asEditor(() => deleteEntry(id));
}
