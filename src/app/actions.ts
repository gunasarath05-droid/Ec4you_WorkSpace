"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { teamById } from "@/lib/data";
import { getClient } from "@/lib/clients";
import { memberByEmail, normaliseEmail, registerMember } from "@/lib/members";
import { addTask, getTask, listTasks, updateTaskStatus } from "@/lib/store";
import { SESSION_COOKIE, getCurrentMember } from "@/lib/auth";
import { dateKey } from "@/lib/time";
import type { Priority, Status, Task } from "@/lib/types";

/** Shown when Google Sheets (or the local data file) can't be read or written. The real error goes to the server log. */
const STORAGE_ERROR = "Couldn’t reach the team sheet. Check your connection and try again in a moment.";
function storageFailed(err: unknown) {
  console.error("[storage]", err);
  return STORAGE_ERROR;
}

export type LoginState = {
  /** "email" = ask for email; "profile" = first sign-in, ask for name & team. */
  step: "email" | "profile";
  email?: string;
  error?: string;
  /** Echo typed values back so a validation error doesn't wipe them. */
  name?: string;
  teamId?: string;
  remember?: boolean;
};

/**
 * Email-only sign-in. Known email → straight in. New @ec4you.in email → one-time
 * profile step (name + team), saved so next time the email alone is enough.
 */
export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const rawEmail = String(formData.get("email") ?? "");
  const parsed = normaliseEmail(rawEmail);
  const remember = formData.get("remember") === "on";
  const isProfile = formData.get("step") === "profile";

  if ("error" in parsed) return { step: "email", error: parsed.error, email: rawEmail.trim() };
  const { email } = parsed;

  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const teamId = String(formData.get("teamId") ?? "");
  const back = isProfile ? { step: "profile" as const, email, name, teamId, remember } : { step: "email" as const, email };

  let member;
  try {
    member = await memberByEmail(email);
    if (!member && !isProfile) return { step: "profile", email, remember };
    if (!member) {
      if (name.length < 2) return { ...back, error: "Enter your full name." };
      if (name.length > 60) return { ...back, error: "Keep your name under 60 characters." };
      if (!teamById(teamId)) return { ...back, error: "Pick your team." };
      member = await registerMember({ email, name, teamId });
    }
    if (member.blocked) return { step: "email", email, error: "This account has been blocked. Contact your Admin team." };
  } catch (err) {
    return { ...back, error: storageFailed(err) };
  }

  (await cookies()).set(SESSION_COOKIE, member.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: remember ? 60 * 60 * 24 * 30 : undefined,
  });
  redirect("/meeting");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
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
