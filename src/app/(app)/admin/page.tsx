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
import { AddClientButton, AdminClientRow, AdminMemberRow, AdminTaskRow, LockButton, UnlockForm } from "./AdminUI";

export const metadata: Metadata = { title: "Admin – Workspace EC4U" };
export const dynamic = "force-dynamic";

const TABS = { tasks: "Tasks", members: "Members", clients: "Clients" } as const;
type TabKey = keyof typeof TABS;
const isDay = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));

type SP = Promise<{ tab?: string; from?: string; to?: string; team?: string; member?: string; q?: string }>;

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
        {tab === "tasks" ? <TasksTab sp={sp} /> : tab === "members" ? <MembersTab meId={admin.me.id} /> : <ClientsTab />}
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

  const [members, clients, tasks] = await Promise.all([allMembers(), getClients(), listTasks({ from, to, teamId: team?.id, memberId: sp.member || undefined })]);
  const memberName = new Map(members.map((m) => [m.id, m.name]));
  const clientName = new Map(clients.map((c) => [c.id, c.name]));
  const rows = tasks.filter((t) => !q || [t.title, t.details, memberName.get(t.memberId), clientName.get(t.clientId)].join(" ").toLowerCase().includes(q));

  return (
    <>
      <form className="admin-filters" action="/admin" role="search" aria-label="Filter tasks">
        <input type="hidden" name="tab" value="tasks" />
        <label className="pill-field">
          From
          <input type="date" name="from" defaultValue={from} max={today} />
        </label>
        <label className="pill-field">
          To
          <input type="date" name="to" defaultValue={to} max={today} />
        </label>
        <select name="team" defaultValue={team?.id ?? ""} className="input input-sm" aria-label="Team">
          <option value="">All teams</option>
          {TEAMS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select name="member" defaultValue={sp.member ?? ""} className="input input-sm" aria-label="Member">
          <option value="">All members</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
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
