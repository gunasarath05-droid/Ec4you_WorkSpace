import type { Metadata } from "next";
import Link from "next/link";
import { TEAMS } from "@/lib/data";
import { getClients } from "@/lib/clients";
import { allMembers } from "@/lib/members";
import { listTasks } from "@/lib/store";
import { dateKey, shiftDateKey } from "@/lib/time";
import { PageHeader } from "@/components/PageHeader";
import { Timeline } from "@/components/Timeline";
import { TeamBadge } from "@/components/Avatar";

export const metadata: Metadata = { title: "Dashboard – Workspace EC4U" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const today = dateKey();
  const [todays, yesterdays] = await Promise.all([listTasks({ dateKey: today }), listTasks({ dateKey: shiftDateKey(today, -1) })]);

  const MEMBERS = await allMembers();
  const activeClients = (await getClients({ includeHidden: false })).length;
  const submittedMembers = new Set(todays.map((t) => t.memberId));
  const teamRows = TEAMS.map((t) => {
    const total = MEMBERS.filter((m) => m.teamId === t.id).length;
    const done = MEMBERS.filter((m) => m.teamId === t.id && submittedMembers.has(m.id)).length;
    return { ...t, total, done };
  });
  const teamsSubmitted = teamRows.filter((t) => t.done > 0);
  const pendingTeams = teamRows.filter((t) => t.done === 0).map((t) => t.name);
  const diff = todays.length - yesterdays.length;
  const clientsCovered = new Set(todays.map((t) => t.clientId)).size;

  return (
    <>
      <PageHeader title="Dashboard" status="Today’s overview across all teams">
        <Link href="/meeting" className="btn">
          New task update
        </Link>
      </PageHeader>
      <div className="stats">
        <div className="stat card">
          <span className="stat-label">Updates today</span>
          <span className="stat-value">{todays.length}</span>
          <span className={diff >= 0 ? "stat-note good" : "stat-note warn"}>
            {diff >= 0 ? "+" : ""}
            {diff} vs yesterday
          </span>
        </div>
        <div className="stat card">
          <span className="stat-label">Teams submitted</span>
          <span className="stat-value">
            {teamsSubmitted.length} / {TEAMS.length}
          </span>
          <span className="stat-note warn">{pendingTeams.length ? `Pending: ${pendingTeams.join(", ")}` : "Every team has updated"}</span>
        </div>
        <div className="stat card">
          <span className="stat-label">Members pending</span>
          <span className="stat-value">{MEMBERS.length - submittedMembers.size}</span>
          <span className="stat-note bad">of {MEMBERS.length} members</span>
        </div>
        <div className="stat card">
          <span className="stat-label">Clients covered</span>
          <span className="stat-value">{clientsCovered}</span>
          <span className="stat-note info">of {activeClients} clients</span>
        </div>
      </div>
      <div className="split">
        <section className="card grow-card">
          <div className="row-between wrap">
            <div>
              <h2 className="h-light h-sm">Team submission status</h2>
              <p className="muted small">Members who logged their tasks today</p>
            </div>
            <Link href="/team-tasks" className="small">
              View all tasks
            </Link>
          </div>
          <ul className="progress-list">
            {teamRows.map((t) => (
              <li key={t.id} className="progress-row">
                <TeamBadge code={t.code} color={t.color} size={36} />
                <Link href={`/team-tasks?team=${t.id}`} className="progress-name">
                  {t.name}
                </Link>
                <span
                  className="bar"
                  role="progressbar"
                  aria-label={`${t.name} submissions`}
                  aria-valuemin={0}
                  aria-valuemax={t.total}
                  aria-valuenow={t.done}
                >
                  <span style={{ width: `${t.total ? (t.done / t.total) * 100 : 0}%`, background: t.color }} />
                </span>
                <span className={t.total === 0 ? "progress-count" : t.done === t.total ? "progress-count good" : t.done === 0 ? "progress-count bad" : "progress-count"}>
                  {t.done} / {t.total}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <Timeline tasks={todays} />
      </div>
    </>
  );
}
