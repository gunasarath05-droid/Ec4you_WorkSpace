import { attendance } from "./attendance";
import { getDb } from "./db";
import { allMembers } from "./members";
import { notify } from "./notifications";
import { sendMail, sheetsEnabled } from "./sheets";
import { dateKey } from "./time";

/**
 * 11 AM reminder for members whose day is still "Not updated" (no task, no leave, no holiday,
 * not set by an admin; Sundays are skipped by the attendance rules). Each member gets at most one
 * reminder a day, even if the job runs twice. Server-only, MongoDB.
 */

export const appUrl = () =>
  process.env.APP_URL?.replace(/\/$/, "") ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");

export type ReminderRun = { date: string; reminded: string[]; emailed: number; emailErrors: number; skipped?: string };

export async function sendDailyReminders(today = dateKey()): Promise<ReminderRun> {
  const members = (await allMembers()).filter((m) => !m.blocked);
  const run: ReminderRun = { date: today, reminded: [], emailed: 0, emailErrors: 0 };
  if (!members.length) return { ...run, skipped: "no members" };

  const days = await attendance(
    members.map((m) => m.id),
    today,
    today,
  );
  const due = members.filter((m) => days.get(m.id)?.[0]?.status === "Not updated");
  if (!due.length) {
    const first = days.get(members[0]!.id)?.[0]?.status;
    return { ...run, skipped: first === "Week off" || first === "Holiday" ? first : "everyone has updated or is on leave" };
  }

  const log = (await getDb()).collection<{ date: string; memberId: string; at: Date }>("reminders");
  const link = appUrl() ? `${appUrl()}/meeting` : "";
  for (const m of due) {
    try {
      await log.insertOne({ date: today, memberId: m.id, at: new Date() });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) continue; // already reminded today
      throw err;
    }
    run.reminded.push(m.id);
    await notify([m.id], { kind: "reminder", title: "You haven't posted today's update yet", body: "Add what you're working on today in Morning Meeting.", href: "/meeting" });
    if (!sheetsEnabled()) continue;
    try {
      await sendMail({
        to: m.email,
        subject: "Reminder: post today's morning update",
        text: `Hi ${m.name.split(" ")[0]},\n\nYou haven't posted today's update in Workspace EC4U yet.${link ? `\n\nAdd it here: ${link}` : ""}\n\nOn leave today? Mark it on the Attendance page and you won't get this reminder.`,
        html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#0f172a">
<p>Hi ${escapeHtml(m.name.split(" ")[0] ?? "")},</p>
<p>You haven't posted today's update in Workspace EC4U yet.</p>
${link ? `<p><a href="${link}" style="display:inline-block;background:#1f2937;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none">Add today's update</a></p>` : ""}
<p style="color:#64748b">On leave today? Mark it on the Attendance page and you won't get this reminder.</p>
</div>`,
      });
      run.emailed++;
    } catch (err) {
      run.emailErrors++;
      console.error("[reminder] email to", m.id, (err as Error).message);
    }
  }
  return run;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
