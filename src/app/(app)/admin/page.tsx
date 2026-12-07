import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminState } from "@/lib/admin";
import { getClients } from "@/lib/clients";
import { TEAMS, teamById } from "@/lib/data";
import { mongoEnabled } from "@/lib/db";
import { allMembers } from "@/lib/members";
import { listTasks, taskCounts } from "@/lib/store";
import { dateKey, formatDate, formatTime, shiftDateKey } from "@/lib/time";
import { PageHeader } from "@/components/PageHeader";
import { IconSearch } from "@/components/icons";
import { NavSelect } from "@/components/NavSelect";
import { AddClientButton, AdminClientRow, AdminMemberRow, AdminTaskRow, LockButton, UnlockForm } from "./AdminUI";
import { AddHolidayButton, AttendanceCell, DeleteHolidayButton, SendRemindersButton } from "./AdminAttendance";
import { attendance, getHolidays, isMonth, monthDays, shiftMonth, summarize, thisMonth, weekday } from "@/lib/attendance";

export const metadata: Metadata = { title: "Admin – Workspace EC4U" };
export const dynamic = "force-dynamic";

const TABS = { tasks: "Tasks", members: "Members", clients: "Clients", attendance: "Attendance", holidays: "Holidays" } as const;
type TabKey = keyof typeof TABS;
const isDay = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));

type SP = Promise<{ tab?: string; from?: string; to?: string; team?: string; member?: string; q?: string; month?: string }>;

export default async function AdminPage({ searchParams }: { searchParams: SP }) {
  const admin = await getAdminState();
  if (admin.state === "not-admin") notFound(); // don't reveal the panel to non-admins

  if (!mongoEnabled() || admin.state === "not-configured") {
    return (
      <>
        <PageHeader title="Admin" status="Setup needed" />
        <section className="card">
          <p>
            The Admin panel needs {!mongoEnabled() ? <code>MONGODB_URI</code> : null}
            {!mongoEnabled() && admin.state === "not-configured" ? " and " : null}
            {admin.state === "not-configured" ? <code>ADMIN_PASSWORD</code> : null} set on the server (at least 8 characters for the password).
          </p>
        </section>
      </>
    );
  }
  if (admin.state === "locked") {
    return (
      <>
        <PageHeader title="Admin" status="Locked" />
        <UnlockForm name={admin.me.name} />
      </>
    );
  }

  const sp = await searchParams;
  const tab: TabKey = sp.tab && sp.tab in TABS ? (sp.tab as TabKey) : "tasks";

  return (
    <>
      <PageHeader title="Admin" status={`Unlocked · ${admin.me.name}`}>
        <LockButton />
      </PageHeader>
      <section className="card grow-card">
        <nav className="tabs" aria-label="Admin sections">
          {(Object.keys(TABS) as TabKey[]).map((k) => (
            <Link key={k} href={`/admin?tab=${k}`} className={k === tab ? "tab active" : "tab"} aria-current={k === tab ? "page" : undefined}>
              {TABS[k]}
            </Link>
          ))}
        </nav>
        {tab === "tasks" ? (
          <TasksTab sp={sp} />
        ) : tab === "members" ? (
          <MembersTab meId={admin.me.id} />
        ) : tab === "clients" ? (
          <ClientsTab />
        ) : tab === "attendance" ? (
          <AttendanceTab sp={sp} />
        ) : (
          <HolidaysTab />
        )}
      </section>
    </>
  );
}

/* ---------- Tasks ---------- */

async function TasksTab({ sp }: { sp: Awaited<SP> }) {
  const today = dateKey();
  const to = isDay(sp.to) ? sp.to! : today;
  const from = isDay(sp.from) ? sp.from! : shiftDateKey(to, -6);
  const team = sp.team ? teamById(sp.team) : undefined;
  const q = (sp.q ?? "").trim().toLowerCase();
  /** Current filters with some changed, as an /admin?tab=tasks URL. */
  const tasksHref = (change: { team?: string; member?: string }) => {
    const p = new URLSearchParams({ tab: "tasks", from, to });
    const t = change.team ?? team?.id ?? "";
    const m = change.member ?? sp.member ?? "";
    if (t) p.set("team", t);
    if (m) p.set("member", m);
    if (sp.q) p.set("q", sp.q);
    return `/admin?${p}`;
  };

  const [members, clients, tasks] = await Promise.all([allMembers(), getClients(), listTasks({ from, to, teamId: team?.id, memberId: sp.member || undefined })]);
  const memberName = new Map(members.map((m) => [m.id, m.name]));
  const clientName = new Map(clients.map((c) => [c.id, c.name]));
  const rows = tasks.filter((t) => !q || [t.title, t.details, memberName.get(t.memberId), clientName.get(t.clientId)].join(" ").toLowerCase().includes(q));

  return (
    <>
      <div className="admin-filters">
        <NavSelect
          label="Team"
          value={team?.id ?? ""}
          options={[{ value: "", label: "All teams", href: tasksHref({ team: "" }) }, ...TEAMS.map((t) => ({ value: t.id, label: t.name, href: tasksHref({ team: t.id }) }))]}
        />
        <NavSelect
          label="Member"
          value={sp.member ?? ""}
          options={[{ value: "", label: "All members", href: tasksHref({ member: "" }) }, ...members.map((m) => ({ value: m.id, label: m.name, href: tasksHref({ member: m.id }) }))]}
        />
      </div>
      <form className="admin-filters" action="/admin" role="search" aria-label="Filter tasks">
        <input type="hidden" name="tab" value="tasks" />
        {team ? <input type="hidden" name="team" value={team.id} /> : null}
        {sp.member ? <input type="hidden" name="member" value={sp.member} /> : null}
        <label className="pill-field">
          From
          <input type="date" name="from" defaultValue={from} max={today} />
        </label>
        <label className="pill-field">
          To
          <input type="date" name="to" defaultValue={to} max={today} />
        </label>
        <label className="search-pill bordered">
          <IconSearch size={16} />
          <input type="search" name="q" defaultValue={sp.q} placeholder="Search task, member or client" aria-label="Search" />
        </label>
        <button type="submit" className="btn btn-secondary">
          Show
        </button>
      </form>
      <p className="muted small">
        {rows.length} {rows.length === 1 ? "task" : "tasks"} · {formatDate(from)} – {formatDate(to)}
      </p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Member</th>
              <th scope="col">Client</th>
              <th scope="col">Task</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const tm = teamById(t.teamId);
              return (
                <AdminTaskRow
                  key={t.id}
                  clients={clients}
                  task={{
                    id: t.id,
                    title: t.title,
                    details: t.details,
                    clientId: t.clientId,
                    clientName: clientName.get(t.clientId) ?? "—",
                    memberName: memberName.get(t.memberId) ?? "Unknown",
                    teamName: tm?.name ?? t.teamId,
                    workTypes: tm?.workTypes ?? [],
                    workType: t.workType,
                    priority: t.priority,
                    status: t.status,
                    date: formatDate(t.dateKey),
                    time: formatTime(t.createdAt),
                  }}
                />
              );
            })}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty">
                  No tasks match these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------- Members ---------- */

async function MembersTab({ meId }: { meId: string }) {
  const [members, counts] = await Promise.all([allMembers(), taskCounts("memberId")]);
  const teams = TEAMS.map(({ id, name }) => ({ id, name }));
  return (
    <>
      <p className="muted small">
        {members.length} {members.length === 1 ? "member" : "members"}. Blocked members can’t sign in. Members with tasks can’t be deleted; block them instead.
      </p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Team</th>
              <th scope="col">Tasks</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <AdminMemberRow
                key={m.id}
                teams={teams}
                member={{
                  id: m.id,
                  name: m.name,
                  email: m.email,
                  teamId: m.teamId,
                  teamName: teamById(m.teamId)?.name ?? m.teamId,
                  tasks: counts.get(m.id) ?? 0,
                  blocked: Boolean(m.blocked),
                  isMe: m.id === meId,
                }}
              />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------- Clients ---------- */

async function ClientsTab() {
  const [clients, counts] = await Promise.all([getClients(), taskCounts("clientId")]);
  return (
    <>
      <div className="row-between wrap">
        <p className="muted small">
          {clients.length} clients. Hidden clients aren’t offered in Morning Meeting but still show on old tasks. Clients used by tasks can’t be deleted.
        </p>
        <AddClientButton />
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Client</th>
              <th scope="col">Link</th>
              <th scope="col">Tasks</th>
              <th scope="col">Picker</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => (
              <AdminClientRow key={c.id} client={{ id: c.id, name: c.name, link: c.link ?? "", hidden: Boolean(c.hidden), tasks: counts.get(c.id) ?? 0 }} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------- Attendance ---------- */

const monthLabel = (m: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));
const DOW = ["S", "M", "T", "W", "T", "F", "S"];

async function AttendanceTab({ sp }: { sp: Awaited<SP> }) {
  const month = isMonth(sp.month) ? sp.month : thisMonth();
  const days = monthDays(month);
  const today = dateKey();
  const team = sp.team ? teamById(sp.team) : undefined;
  const members = (await allMembers()).filter((m) => !team || m.teamId === team.id);
  const grid = await attendance(
    members.map((m) => m.id),
    days[0]!,
    days[days.length - 1]!,
  );
  const link = (m: string, t = team?.id) => `/admin?tab=attendance&month=${m}${t ? `&team=${t}` : ""}`;

  return (
    <>
      <div className="row-between wrap">
        <div className="admin-filters">
          <nav className="tabs" aria-label="Month">
            <Link className="tab" href={link(shiftMonth(month, -1))} aria-label="Previous month">
              ←
            </Link>
            <span className="tab active" aria-current="page">
              {monthLabel(month)}
            </span>
            <Link className="tab" href={link(shiftMonth(month, 1))} aria-label="Next month">
              →
            </Link>
          </nav>
          <NavSelect
            label="Team"
            value={team?.id ?? ""}
            options={[{ value: "", label: "All teams", href: link(month, "") }, ...TEAMS.map((t) => ({ value: t.id, label: t.name, href: link(month, t.id) }))]}
          />
        </div>
        <SendRemindersButton />
      </div>
      <p className="muted small att-legend">
        <span className="att-cell att-present">P</span> Present <span className="att-cell att-half">½</span> Half day <span className="att-cell att-leave">L</span> Leave{" "}
        <span className="att-cell att-absent">A</span> Absent <span className="att-cell att-missing">–</span> Not updated <span className="att-cell att-holiday">H</span> Holiday ·
        underlined = set by Admin · click a day to change it
      </p>
      <div className="table-wrap">
        <table className="table att-table">
          <thead>
            <tr>
              <th scope="col" className="att-name">
                Member
              </th>
              <th scope="col" className="att-sum att-sum-head" title="Present">
                P
              </th>
              <th scope="col" className="att-sum att-sum-head" title="Leave (half days count as ½)">
                L
              </th>
              <th scope="col" className="att-sum att-sum-head" title="Not updated + Absent">
                –
              </th>
              {days.map((d) => (
                <th key={d} scope="col" className={`att-th ${d === today ? "att-th-today" : ""} ${weekday(d) === 0 ? "att-th-off" : ""}`}>
                  <span className="att-dow">{DOW[weekday(d)]}</span>
                  {Number(d.slice(8))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const row = grid.get(m.id) ?? [];
              const sum = summarize(row);
              return (
                <tr key={m.id}>
                  <th scope="row" className="att-name">
                    {m.name}
                    <div className="small muted">{teamById(m.teamId)?.name}</div>
                  </th>
                  <td className="att-sum">{sum.Present}</td>
                  <td className="att-sum">{sum.Leave + sum["Half day"] / 2}</td>
                  <td className="att-sum">{sum["Not updated"] + sum.Absent}</td>
                  {row.map((d) => (
                    <AttendanceCell
                      key={d.date}
                      memberId={m.id}
                      memberName={m.name}
                      cell={{
                        date: d.date,
                        label: formatDate(d.date, true),
                        status: d.status,
                        detail: d.status === "Present" && d.source === "auto" && d.detail ? `first update ${formatTime(d.detail)}` : d.detail,
                        source: d.source,
                        future: d.date > today,
                      }}
                    />
                  ))}
                </tr>
              );
            })}
            {members.length === 0 ? (
              <tr>
                <td colSpan={days.length + 4} className="empty">
                  No members{team ? ` in ${team.name}` : ""} yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------- Holidays ---------- */

async function HolidaysTab() {
  const today = dateKey();
  const year = Number(today.slice(0, 4));
  const holidays = await getHolidays(`${year - 1}-01-01`, `${year + 1}-12-31`);
  const upcoming = holidays.filter((h) => h.date >= today);
  const past = holidays.filter((h) => h.date < today).reverse();
  const rows = (list: typeof holidays) =>
    list.map((h) => (
      <tr key={h.date}>
        <td className="nowrap">{formatDate(h.date, true)}</td>
        <td className="cell-title">{h.name}</td>
        <td>
          <div className="row-actions">
            <DeleteHolidayButton date={h.date} label={`${h.name} (${formatDate(h.date)})`} />
          </div>
        </td>
      </tr>
    ));
  return (
    <>
      <div className="row-between wrap">
        <p className="muted small">Holidays are off for everyone. Sundays are always a week off; Saturdays are working days.</p>
        <AddHolidayButton min={`${year - 1}-01-01`} />
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Holiday</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {upcoming.length ? (
              rows(upcoming)
            ) : (
              <tr>
                <td colSpan={3} className="empty">
                  No upcoming holidays. Add the office holiday list with “Add holiday”.
                </td>
              </tr>
            )}
            {past.length ? (
              <tr>
                <th colSpan={3} scope="rowgroup" className="att-group">
                  Past holidays
                </th>
              </tr>
            ) : null}
            {rows(past)}
          </tbody>
        </table>
      </div>
    </>
  );
}
