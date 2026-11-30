"use server";

import { revalidatePath } from "next/cache";
import { applyLeave, cancelLeave, type Result } from "@/lib/attendance";
import { getCurrentMember } from "@/lib/auth";

const SIGNED_OUT: Result = { ok: false, error: "Your session ended. Sign in again." };
const STORAGE_ERROR: Result = { ok: false, error: "Couldn’t save. Check your connection and try again." };

async function asMember(run: (memberId: string) => Promise<Result>): Promise<Result> {
  const me = await getCurrentMember();
  if (!me) return SIGNED_OUT;
  try {
    const res = await run(me.id);
    if (res.ok) {
      revalidatePath("/attendance");
      revalidatePath("/admin");
    }
    return res;
  } catch (err) {
    console.error("[attendance]", err);
    return STORAGE_ERROR;
  }
}

/** The signed-in member applies leave for themselves (no approval needed). */
export async function applyLeaveAction(input: { date: string; kind: "full" | "half"; reason: string }): Promise<Result> {
  return asMember((id) => applyLeave(id, input));
}

export async function cancelLeaveAction(date: string): Promise<Result> {
  return asMember((id) => cancelLeave(id, date));
}
