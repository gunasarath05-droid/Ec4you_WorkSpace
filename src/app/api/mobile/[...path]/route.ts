import { NextResponse } from "next/server";
import { continueTaskAction, getBadges, markNotificationsRead, setTaskStatus, submitTask, type SubmitInput } from "@/app/actions";
import { addContentEntry, deleteContentEntry, updateContentEntry, updateContentStatus } from "@/app/(app)/content/actions";
import { applyLeaveAction, cancelLeaveAction } from "@/app/(app)/attendance/actions";
import { adminAddClient, adminAddHoliday, adminDeleteHoliday, adminSendReminders, adminSetClientHidden, adminSetMemberBlocked, adminUpdateClient, adminUpdateMember } from "@/app/(app)/admin/actions";
import { getAdminState, isAdminEmail, unlockAdmin } from "@/lib/admin";
import { attendance, getHolidays, getLeaves, isMonth, monthDays, summarize, thisMonth } from "@/lib/attendance";
import { getCurrentMember, mobileToken } from "@/lib/auth";
import { dmRoom, lastMessages, teamRoom, unreadByRoom } from "@/lib/chat";
import { getClients } from "@/lib/clients";
import { canEditContent, entriesForDay, entriesForMonth, DELIVERABLE_STATUSES, NICHES, SCRIPT_STATUSES, SHOOT_STATUSES, TYPES, type PlanInput, type StatusInput } from "@/lib/content";
import { TEAMS, teamById } from "@/lib/data";
import { mongoEnabled } from "@/lib/db";
import { allMembers, memberByEmail, normaliseEmail, registerMember } from "@/lib/members";
import { listNotifications } from "@/lib/notifications";
import { checkCode, sendCode } from "@/lib/otp";
import { removePushToken, savePushToken } from "@/lib/push";
import { otpEnabled, sign, verify } from "@/lib/session";
import { listTasks, listUnfinished, taskCounts } from "@/lib/store";
import { dateKey, shiftDateKey } from "@/lib/time";
import type { Member, Status } from "@/lib/types";

/**
 * REST API for the React Native app. Every call except /auth/* needs
 * "Authorization: Bearer <token>" (from /auth/verify or /auth/register).
 * The handlers reuse the same server functions as the website, so rules
 * (who may edit what, validation, Sheet sync) stay in one place.
 *
 *   POST /auth/code      { email }                     → email a 6-digit code
 *   POST /auth/verify    { email, code }               → { token, me } or { needsProfile, verifyToken }
 *   POST /auth/register  { verifyToken, name, teamId } → { token, me }  (first sign-in)
 *   GET  /me                                           → member, team, permissions, teams, badges
 *   GET  /clients                                      → clients for the task picker
 *   GET  /meeting                                      → unfinished tasks, my tasks today, today's timeline
 *   POST /tasks          { clientId, title, details, workType, priority }
 *   PATCH /tasks/:id     { status }                    (own tasks only)
 *   POST /tasks/:id/continue                           (carry an unfinished task to today)
 *   GET  /team-tasks?date=&team=&q=
 *   GET  /self-report?days=7|30|90
 *   GET  /attendance?month=YYYY-MM
 *   POST /leaves         { date, kind, reason }   ·   DELETE /leaves/:date
 *   GET  /content?date=YYYY-MM-DD  |  ?month=YYYY-MM[&client=&type=]
 *   POST /content  ·  PUT /content/:id  ·  DELETE /content/:id  ·  PATCH /content/:id/status
 *   GET  /chat/rooms                                   (messages: the existing /api/chat with the same Bearer header)
 *   GET  /notifications  ·  POST /notifications/read
 *   GET  /badges
 *   POST /push/register { token }  ·  POST /push/unregister { token }   (FCM device token for phone notifications)
 *
 * Admin (ADMIN_EMAILS only; unlock with ADMIN_PASSWORD, then send "X-EC4U-Admin: <token>"):
 *   GET  /admin/status  ·  POST /admin/unlock { password } → { token, expiresAt }
 *   GET  /admin/dashboard  ·  POST /admin/reminders
 *   GET  /admin/members  ·  PATCH /admin/members/:id { name, teamId }  ·  POST /admin/members/:id/block { blocked }
 *   GET  /admin/clients  ·  POST /admin/clients { name, link }  ·  PUT /admin/clients/:id  ·  POST /admin/clients/:id/hidden { hidden }
 *   GET  /admin/holidays ·  POST /admin/holidays { date, name }  ·  DELETE /admin/holidays/:date
 */
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };
const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
const fail = (error: string, status = 400) => json({ ok: false, error }, status);
const VERIFY_MS = 15 * 60 * 1000;
const BLOCKED = "This account has been blocked. Contact your Admin team.";

async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
const str = (v: unknown) => (typeof v === "string" ? v : "");
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

function meView(m: Member) {
  const team = teamById(m.teamId);
  return { id: m.id, name: m.name, email: m.email, teamId: m.teamId, teamName: team?.name ?? "", teamColor: team?.color ?? "#475569", isAdmin: isAdminEmail(m.email), canEditContent: canEditContent(m) };
}

/* ---------- sign-in (no token yet) ---------- */

async function auth(action: string, req: Request) {
  if (!otpEnabled()) return fail("Sign-in codes aren't set up on the server.", 503);
  const b = await body(req);

  if (action === "code") {
    const parsed = normaliseEmail(str(b.email));
    if ("error" in parsed) return fail(parsed.error);
    const existing = await memberByEmail(parsed.email);
    if (existing?.blocked) return fail(BLOCKED, 403);
    const sent = await sendCode(parsed.email);
    return sent.ok ? json({ ok: true, email: parsed.email }) : json({ ok: false, error: sent.error, retryInSec: sent.retryInSec }, 429);
  }

  if (action === "verify") {
    const parsed = normaliseEmail(str(b.email));
    if ("error" in parsed) return fail(parsed.error);
    const checked = await checkCode(parsed.email, str(b.code));
    if (!checked.ok) return fail(checked.error);
    const m = await memberByEmail(parsed.email);
    if (m?.blocked) return fail(BLOCKED, 403);
    if (m) return json({ ok: true, token: mobileToken(m.id), me: meView(m) });
    return json({ ok: true, needsProfile: true, verifyToken: sign("verified-mobile", parsed.email, VERIFY_MS), teams: TEAMS.map(({ id, name, color }) => ({ id, name, color })) });
  }

  if (action === "register") {
    const email = verify("verified-mobile", str(b.verifyToken));
    if (!email) return fail("Your code expired. Start again with your email.", 401);
    let m = await memberByEmail(email);
    if (!m) {
      const name = str(b.name).trim().replace(/\s+/g, " ");
      if (name.length < 2) return fail("Enter your full name.");
      if (name.length > 60) return fail("Keep your name under 60 characters.");
      if (!teamById(str(b.teamId))) return fail("Pick your team.");
      m = await registerMember({ email, name, teamId: str(b.teamId) });
    }
    if (m.blocked) return fail(BLOCKED, 403);
    return json({ ok: true, token: mobileToken(m.id), me: meView(m) });
  }
  return fail("Not found", 404);
}

/* ---------- signed-in routes ---------- */

async function handle(method: string, path: string[], req: Request, me: Member) {
  const url = new URL(req.url);
  const q = (k: string) => url.searchParams.get(k) ?? "";
  const [a, b, c] = path;
  const route = `${method} ${a}${b ? "/:id" : ""}${c ? `/${c}` : ""}`;

  switch (route) {
    case "GET me":
      return json({ ok: true, me: meView(me), teams: TEAMS, badges: await getBadges(), content: { types: TYPES, niches: NICHES, shoot: SHOOT_STATUSES, script: SCRIPT_STATUSES, deliverable: DELIVERABLE_STATUSES } });

    case "GET badges":
      return json({ ok: true, ...(await getBadges()) });

    case "GET clients":
      return json({ ok: true, clients: (await getClients()).map((cl) => ({ id: cl.id, name: cl.name, link: cl.link ?? "", hidden: Boolean(cl.hidden) })) });

    case "GET meeting": {
      const [today, unfinished, members] = await Promise.all([listTasks({ dateKey: dateKey() }), listUnfinished(me.id), allMembers()]);
      const name = new Map(members.map((m) => [m.id, m.name]));
      return json({
        ok: true,
        unfinished,
        mine: today.filter((t) => t.memberId === me.id),
        timeline: today.map((t) => ({ ...t, memberName: name.get(t.memberId) ?? "Someone" })),
      });
    }

    case "POST tasks": {
      const x = await body(req);
      const res = await submitTask({ clientId: str(x.clientId), title: str(x.title), details: str(x.details), workType: str(x.workType), priority: str(x.priority) as SubmitInput["priority"] });
      return json(res, res.ok ? 200 : 400);
    }
    case "PATCH tasks/:id": {
      const res = await setTaskStatus(b!, str((await body(req)).status) as Status);
      return json(res, res.ok ? 200 : 400);
    }
    case "POST tasks/:id/continue": {
      const res = await continueTaskAction(b!);
      return json(res, res.ok ? 200 : 400);
    }

    case "GET team-tasks": {
      const day = isDay(q("date")) ? q("date") : dateKey();
      const team = teamById(q("team"));
      const needle = q("q").trim().toLowerCase();
      const [tasks, members, clients] = await Promise.all([listTasks({ dateKey: day, teamId: team?.id }), allMembers(), getClients()]);
      const mName = new Map(members.map((m) => [m.id, m.name]));
      const cName = new Map(clients.map((cl) => [cl.id, cl.name]));
      const rows = tasks
        .map((t) => ({ ...t, memberName: mName.get(t.memberId) ?? "Someone", clientName: cName.get(t.clientId) ?? "—", teamName: teamById(t.teamId)?.name ?? "" }))
        .filter((t) => !needle || [t.title, t.details, t.memberName, t.clientName].join(" ").toLowerCase().includes(needle));
      return json({ ok: true, date: day, tasks: rows });
    }

    case "GET self-report": {
      const days = [7, 30, 90].includes(Number(q("days"))) ? Number(q("days")) : 7;
      const to = dateKey();
      const from = shiftDateKey(to, -(days - 1));
      const [tasks, clients] = await Promise.all([listTasks({ memberId: me.id, from, to }), getClients()]);
      const cName = new Map(clients.map((cl) => [cl.id, cl.name]));
      return json({ ok: true, from, to, tasks: tasks.map((t) => ({ ...t, clientName: cName.get(t.clientId) ?? "—" })) });
    }

    case "GET attendance": {
      if (!mongoEnabled()) return fail("Attendance needs MongoDB on the server.", 503);
      const month = isMonth(q("month")) ? q("month") : thisMonth();
      const days = monthDays(month);
      const today = dateKey();
      const [map, leaves, holidays] = await Promise.all([
        attendance([me.id], days[0]!, days[days.length - 1]!),
        getLeaves(me.id, shiftDateKey(today, -7), shiftDateKey(today, 120)),
        getHolidays(today, shiftDateKey(today, 90)),
      ]);
      const mine = map.get(me.id) ?? [];
      return json({ ok: true, month, today, days: mine, summary: summarize(mine), leaves, holidays, leaveRange: { min: shiftDateKey(today, -7), max: shiftDateKey(today, 120) } });
    }
    case "POST leaves": {
      const x = await body(req);
      const res = await applyLeaveAction({ date: str(x.date), kind: x.kind === "half" ? "half" : "full", reason: str(x.reason) });
      return json(res, res.ok ? 200 : 400);
    }
    case "DELETE leaves/:id": {
      const res = await cancelLeaveAction(b!);
      return json(res, res.ok ? 200 : 400);
    }

    case "GET content": {
      if (!mongoEnabled()) return fail("The content calendar needs MongoDB on the server.", 503);
      const [clients, members] = await Promise.all([getClients(), allMembers()]);
      const cName = new Map(clients.map((cl) => [cl.id, cl.name]));
      const mName = new Map(members.map((m) => [m.id, m.name]));
      const entries = isDay(q("date"))
        ? await entriesForDay(q("date"))
        : await entriesForMonth(isMonth(q("month")) ? q("month") : thisMonth(), { clientId: q("client") || undefined, type: TYPES.find((t) => t === q("type")) });
      return json({
        ok: true,
        entries: entries
          .map((e) => ({ ...e, clientName: cName.get(e.clientId) ?? "—", createdByName: mName.get(e.createdBy) ?? "", updatedByName: e.updatedBy ? (mName.get(e.updatedBy) ?? "") : "" }))
          .sort((x, y) => x.date.localeCompare(y.date) || x.clientName.localeCompare(y.clientName)),
      });
    }
    case "POST content": {
      const x = await body(req);
      const res = await addContentEntry(x.plan as PlanInput, (x.status ?? {}) as StatusInput);
      return json(res, res.ok ? 200 : 400);
    }
    case "PUT content/:id": {
      const x = await body(req);
      const res = await updateContentEntry(b!, x.plan as PlanInput, (x.status ?? {}) as StatusInput);
      return json(res, res.ok ? 200 : 400);
    }
    case "DELETE content/:id": {
      const res = await deleteContentEntry(b!);
      return json(res, res.ok ? 200 : 400);
    }
    case "PATCH content/:id/status": {
      const res = await updateContentStatus(b!, (await body(req)) as StatusInput);
      return json(res, res.ok ? 200 : 400);
    }

    case "GET chat/:id": {
      // GET /chat/rooms
      if (b !== "rooms") break;
      if (!mongoEnabled()) return fail("Chat needs MongoDB on the server.", 503);
      const members = await allMembers();
      const team = teamById(me.teamId);
      const rooms = [
        { id: teamRoom(me.teamId), title: team?.name ?? "My team", subtitle: "Team chat", color: team?.color ?? "#475569", kind: "team" as const },
        ...members
          .filter((m) => m.id !== me.id && !m.blocked)
          .map((m) => ({ id: dmRoom(me.id, m.id), title: m.name, subtitle: teamById(m.teamId)?.name ?? "", color: teamById(m.teamId)?.color ?? "#475569", kind: "dm" as const })),
      ];
      const [unread, last] = await Promise.all([unreadByRoom(me), lastMessages(rooms.map((r) => r.id))]);
      return json({ ok: true, rooms, unread: Object.fromEntries(unread), last: Object.fromEntries(last), names: Object.fromEntries(members.map((m) => [m.id, m.name])) });
    }
    case "GET notifications": {
      if (!mongoEnabled()) return json({ ok: true, notifications: [] });
      return json({ ok: true, notifications: await listNotifications(me.id) });
    }
    case "POST notifications/:id":
      if (b !== "read") break;
      await markNotificationsRead();
      return json({ ok: true });
    case "POST push/:id": {
      const token = str((await body(req)).token);
      if (!token) return fail("Missing token.");
      if (b === "register") await savePushToken(me.id, token);
      else if (b === "unregister") await removePushToken(me.id, token);
      else break;
      return json({ ok: true });
    }
  }
  return fail("Not found", 404);
}

/* ---------- admin ---------- */

async function adminRoutes(method: string, path: string[], req: Request) {
  const [, a, b, c] = path;
  const route = `${method} ${a ?? ""}${b ? "/:id" : ""}${c ? `/${c}` : ""}`;
  const state = await getAdminState();
  if (state.state === "not-admin") return fail("Not found", 404); // don't reveal admin routes
  if (route === "GET status") return json({ ok: true, state: mongoEnabled() ? state.state : "not-configured" });
  if (route === "POST unlock") {
    const res = await unlockAdmin(str((await body(req)).password), true);
    return json(res, res.ok ? 200 : 400);
  }
  if (!mongoEnabled() || state.state === "not-configured") return fail("The Admin panel needs MONGODB_URI and ADMIN_PASSWORD on the server.", 503);
  if (state.state !== "unlocked") return json({ ok: false, error: "Unlock the Admin panel with the admin password.", locked: true }, 403);
  const done = (res: { ok: boolean }) => json(res, res.ok ? 200 : 400);

  switch (route) {
    case "GET dashboard": {
      const today = dateKey();
      const [todays, yesterdays, members, clients] = await Promise.all([listTasks({ dateKey: today }), listTasks({ dateKey: shiftDateKey(today, -1) }), allMembers(), getClients({ includeHidden: false })]);
      const active = members.filter((m) => !m.blocked);
      const submitted = new Set(todays.map((t) => t.memberId));
      const teams = TEAMS.map((t) => {
        const inTeam = active.filter((m) => m.teamId === t.id);
        return { id: t.id, name: t.name, code: t.code, color: t.color, total: inTeam.length, done: inTeam.filter((m) => submitted.has(m.id)).length, pending: inTeam.filter((m) => !submitted.has(m.id)).map((m) => m.name) };
      });
      return json({
        ok: true,
        date: today,
        updates: todays.length,
        vsYesterday: todays.length - yesterdays.length,
        members: active.length,
        updated: active.filter((m) => submitted.has(m.id)).length,
        clientsCovered: new Set(todays.map((t) => t.clientId)).size,
        clients: clients.length,
        teams,
      });
    }
    case "POST reminders":
      return done(await adminSendReminders());

    case "GET members": {
      const [members, counts] = await Promise.all([allMembers(), taskCounts("memberId")]);
      return json({
        ok: true,
        members: members
          .map((m) => ({ id: m.id, name: m.name, email: m.email, teamId: m.teamId, teamName: teamById(m.teamId)?.name ?? "", color: teamById(m.teamId)?.color ?? "#475569", blocked: Boolean(m.blocked), tasks: counts.get(m.id) ?? 0, isMe: m.id === state.me.id }))
          .sort((x, y) => x.name.localeCompare(y.name)),
      });
    }
    case "PATCH members/:id": {
      const x = await body(req);
      return done(await adminUpdateMember(b!, { name: str(x.name), teamId: str(x.teamId) }));
    }
    case "POST members/:id/block":
      return done(await adminSetMemberBlocked(b!, (await body(req)).blocked === true));

    case "GET clients": {
      const [clients, counts] = await Promise.all([getClients(), taskCounts("clientId")]);
      return json({ ok: true, clients: clients.map((cl) => ({ id: cl.id, name: cl.name, link: cl.link ?? "", hidden: Boolean(cl.hidden), tasks: counts.get(cl.id) ?? 0 })) });
    }
    case "POST clients": {
      const x = await body(req);
      return done(await adminAddClient({ name: str(x.name), link: str(x.link) }));
    }
    case "PUT clients/:id": {
      const x = await body(req);
      return done(await adminUpdateClient(b!, { name: str(x.name), link: str(x.link) }));
    }
    case "POST clients/:id/hidden":
      return done(await adminSetClientHidden(b!, (await body(req)).hidden === true));

    case "GET holidays": {
      const today = dateKey();
      const year = Number(today.slice(0, 4));
      return json({ ok: true, today, holidays: await getHolidays(`${year - 1}-01-01`, `${year + 1}-12-31`) });
    }
    case "POST holidays": {
      const x = await body(req);
      return done(await adminAddHoliday({ date: str(x.date), name: str(x.name) }));
    }
    case "DELETE holidays/:id":
      return done(await adminDeleteHoliday(b!));
  }
  return fail("Not found", 404);
}

async function entry(method: string, req: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  try {
    if (path[0] === "auth" && method === "POST") return await auth(path[1] ?? "", req);
    const me = await getCurrentMember();
    if (!me) return fail("signed out", 401);
    if (path[0] === "admin") return await adminRoutes(method, path, req);
    return await handle(method, path, req, me);
  } catch (err) {
    console.error("[mobile api]", path.join("/"), err);
    return fail("Something went wrong on the server. Try again in a moment.", 500);
  }
}

export const GET = (req: Request, ctx: Ctx) => entry("GET", req, ctx);
export const POST = (req: Request, ctx: Ctx) => entry("POST", req, ctx);
export const PUT = (req: Request, ctx: Ctx) => entry("PUT", req, ctx);
export const PATCH = (req: Request, ctx: Ctx) => entry("PATCH", req, ctx);
export const DELETE = (req: Request, ctx: Ctx) => entry("DELETE", req, ctx);
