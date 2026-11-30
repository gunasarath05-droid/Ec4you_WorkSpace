"use server";

import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { teamById } from "@/lib/data";
import { getClient } from "@/lib/clients";
import { memberByEmail, normaliseEmail, registerMember } from "@/lib/members";
import { addTask, continueTask, getTask, listTasks, updateTaskStatus } from "@/lib/store";
import { endSession, getCurrentMember, startSession } from "@/lib/auth";
import { checkCode, sendCode } from "@/lib/otp";
import { otpEnabled, sign, verify } from "@/lib/session";
import { dateKey } from "@/lib/time";
import { mongoEnabled } from "@/lib/db";
import { markAllRead, unreadCount } from "@/lib/notifications";
import { totalUnread } from "@/lib/chat";
import type { Priority, Status, Task } from "@/lib/types";

/** Shown when Google Sheets (or the local data file) can't be read or written. The real error goes to the server log. */
const STORAGE_ERROR = "Couldn’t reach the team sheet. Check your connection and try again in a moment.";
function storageFailed(err: unknown) {
  console.error("[storage]", err);
  return STORAGE_ERROR;
}

export type LoginState = {
  /** "email" → "code" (one-time code, when enabled) → "profile" (first sign-in only). */
  step: "email" | "code" | "profile";
  email?: string;
  error?: string;
  /** Shown on the code step, e.g. "We sent a code to …". */
  notice?: string;
  /** Seconds before "Send a new code" may be used again. */
  resendIn?: number;
  /** Echo typed values back so a validation error doesn't wipe them. */
  name?: string;
  teamId?: string;
  remember?: boolean;
};

const VERIFIED_COOKIE = "ec4u_verified";
const VERIFIED_MS = 15 * 60 * 1000; // time to fill in the profile after entering the code

/**
 * Sign-in.
 * With one-time codes on (AUTH_SECRET + MongoDB + Apps Script): email → 6-digit code by email →
 * known member is in; new @ec4you.in email fills in name + team once.
 * Without them: the original email-only flow.
 */
export async function login(prev: LoginState, formData: FormData): Promise<LoginState> {
  const step = String(formData.get("step") ?? "email");
  const remember = formData.get("remember") === "on";
  const rawEmail = String(formData.get("email") ?? "");
  const parsed = normaliseEmail(rawEmail);
  if ("error" in parsed) return { step: "email", error: parsed.error, email: rawEmail.trim(), remember };
  const { email } = parsed;
  const otp = otpEnabled();

  try {
    /* ---- 1. email entered ---- */
    if (step === "email" || (step === "code" && formData.get("intent") === "resend")) {
      const existing = await memberByEmail(email);
      if (existing?.blocked) return { step: "email", email, error: BLOCKED };
      if (!otp) return existing ? signIn(existing.id, remember) : { step: "profile", email, remember };
      const sent = await sendCode(email);
      if (!sent.ok) {
        const back = step === "code" ? "code" : prev.step === "code" && prev.email === email ? "code" : "email";
        return { step: back, email, remember, error: sent.error, resendIn: sent.retryInSec };
      }
      return { step: "code", email, remember, notice: `We sent a 6-digit code to ${email}. It works for 10 minutes.`, resendIn: 60 };
    }

    /* ---- 2. code entered ---- */
    if (step === "code") {
      if (!otp) return { step: "email", email, remember };
      const checked = await checkCode(email, String(formData.get("code") ?? ""));
      if (!checked.ok) return { step: "code", email, remember, error: checked.error };
      const existing = await memberByEmail(email);
      if (existing?.blocked) return { step: "email", email, error: BLOCKED };
      if (existing) return signIn(existing.id, remember);
      (await cookies()).set(VERIFIED_COOKIE, sign("verified", email, VERIFIED_MS), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/login",
        maxAge: VERIFIED_MS / 1000,
      });
      return { step: "profile", email, remember };
    }

    /* ---- 3. first sign-in: name + team ---- */
    const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
    const teamId = String(formData.get("teamId") ?? "");
    const back = { step: "profile" as const, email, name, teamId, remember };
    // With codes on, only an email that just passed its code may register.
    if (otp && verify("verified", (await cookies()).get(VERIFIED_COOKIE)?.value) !== email) {
      return { step: "email", email, remember, error: "Please confirm your email with a sign-in code first." };
    }
    let member = await memberByEmail(email);
    if (!member) {
      if (name.length < 2) return { ...back, error: "Enter your full name." };
      if (name.length > 60) return { ...back, error: "Keep your name under 60 characters." };
      if (!teamById(teamId)) return { ...back, error: "Pick your team." };
      member = await registerMember({ email, name, teamId });
    }
    if (member.blocked) return { step: "email", email, error: BLOCKED };
    (await cookies()).delete({ name: VERIFIED_COOKIE, path: "/login" });
    return signIn(member.id, remember);
  } catch (err) {
    unstable_rethrow(err); // signIn() redirects by throwing; let that through
    return { step: step === "profile" ? "profile" : step === "code" ? "code" : "email", email, remember, error: storageFailed(err) };
  }
}

const BLOCKED = "This account has been blocked. Contact your Admin team.";

async function signIn(memberId: string, remember: boolean): Promise<never> {
  await startSession(memberId, remember);
  redirect("/meeting");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

export type SubmitInput = {
  clientId: string;
  title: string;
  details: string;
  workType: string;
  priority: Priority;
};

export type SubmitResult = { ok: true; task: Task; todays: Task[] } | { ok: false; error: string };

export async function submitTask(input: SubmitInput): Promise<SubmitResult> {
  try {
    return await submitTaskUnsafe(input);
  } catch (err) {
    return { ok: false, error: storageFailed(err) };
  }
}

async function submitTaskUnsafe(input: SubmitInput): Promise<SubmitResult> {
  // Always the signed-in member: the browser can't submit on someone else's behalf.
  const member = await getCurrentMember();
  if (!member) return { ok: false, error: "Your session ended. Sign in again to submit." };

  const client = await getClient(input.clientId);
  if (!client || client.hidden) return { ok: false, error: "Pick a client before submitting." };

  const title = input.title.trim();
  const details = input.details.trim();
  if (!title) return { ok: false, error: "Add a task title." };
  if (title.length > 120) return { ok: false, error: "Keep the task title under 120 characters." };
  if (details.length > 500) return { ok: false, error: "Keep the work details under 500 characters." };

  const team = teamById(member.teamId)!;
  const workType = team.workTypes.includes(input.workType) ? input.workType : team.workTypes[0]!;
  const priority: Priority = ["High", "Medium", "Low"].includes(input.priority) ? input.priority : "Medium";

  const task = await addTask({
    memberId: member.id,
    teamId: member.teamId,
    clientId: client.id,
    title,
    details,
    workType,
    priority,
  });

  revalidatePath("/dashboard");
  revalidatePath("/team-tasks");
  revalidatePath("/self-report");
  revalidatePath("/meeting");

  const todays = await listTasks({ dateKey: dateKey(), memberId: member.id });
  return { ok: true, task, todays };
}

const STATUSES: Status[] = ["Pending", "In Progress", "Completed"];

export type StatusResult = { ok: true; status: Status } | { ok: false; error: string };

/** Members can change the status of their own tasks only. */
export async function setTaskStatus(taskId: string, status: Status): Promise<StatusResult> {
  try {
    return await setTaskStatusUnsafe(taskId, status);
  } catch (err) {
    return { ok: false, error: storageFailed(err) };
  }
}

async function setTaskStatusUnsafe(taskId: string, status: Status): Promise<StatusResult> {
  const me = await getCurrentMember();
  if (!me) return { ok: false, error: "Your session ended. Sign in again to update the status." };
  if (!STATUSES.includes(status)) return { ok: false, error: "Pick Pending, In Progress or Completed." };

  const task = await getTask(taskId);
  if (!task || task.memberId !== me.id) return { ok: false, error: "This task isn’t in your list any more. Refresh the page." };

  if (!(await updateTaskStatus(taskId, status))) return { ok: false, error: "This task isn’t in your list any more. Refresh the page." };
  revalidatePath("/self-report");
  revalidatePath("/team-tasks");
  revalidatePath("/dashboard");
  revalidatePath("/meeting");
  return { ok: true, status };
}

/* ---------- sidebar badges ---------- */

export type Badges = { notifications: number; chat: number };

/** Unread bell notifications and chat messages for the signed-in member (polled by the sidebar). */
export async function getBadges(): Promise<Badges> {
  const me = await getCurrentMember();
  if (!me || !mongoEnabled()) return { notifications: 0, chat: 0 };
  try {
    const [notifications, chat] = await Promise.all([unreadCount(me.id), totalUnread(me)]);
    return { notifications, chat };
  } catch (err) {
    console.error("[badges]", err);
    return { notifications: 0, chat: 0 };
  }
}

export async function markNotificationsRead() {
  const me = await getCurrentMember();
  if (!me || !mongoEnabled()) return;
  await markAllRead(me.id);
}

/* ---------- carry-over ---------- */

export async function continueTaskAction(taskId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await getCurrentMember();
  if (!me) return { ok: false, error: "Your session ended. Sign in again." };
  try {
    const res = await continueTask(me.id, taskId);
    if (!res.ok) return res;
    revalidatePath("/meeting");
    revalidatePath("/dashboard");
    revalidatePath("/team-tasks");
    revalidatePath("/self-report");
    revalidatePath("/attendance");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: storageFailed(err) };
  }
}
