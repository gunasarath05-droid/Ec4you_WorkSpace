import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { clientById, teamById } from "@/lib/data";
import { getCurrentMember } from "@/lib/auth";
import { listTasks } from "@/lib/store";
import { dateKey, formatDate, formatTime, shiftDateKey } from "@/lib/time";
import type { Status } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { TaskDialog } from "./TaskDialog";

export const metadata: Metadata = { title: "Self Task Report – Workspace EC4U" };
export const dynamic = "force-dynamic";

const PERIODS = { week: { label: "Last 7 days", days: 7 }, month: { label: "Last 30 days", days: 30 }, quarter: { label: "Last 90 days", days: 90 } } as const;
type PeriodKey = keyof typeof PERIODS;
const STATUSES: (Status | "All")[] = ["All", "Completed", "In Progress", "Pending"];

type SP = Promise<{ period?: string; status?: string }>;

export default async function SelfReportPage({ searchParams }: { searchParams: SP }) {
  const me = await getCurrentMember();
  if (!me) redirect("/login");
  const sp = await searchParams;
  const period: PeriodKey = sp.period && sp.period in PERIODS ? (sp.period as PeriodKey) : "week";
  const status = STATUSES.find((s) => s === sp.status) ?? "All";
  const team = teamById(me.teamId)!;

  const to = dateKey();
  const from = shiftDateKey(to, -(PERIODS[period].days - 1));
  const all = await listTasks({ memberId: me.id, from, to });
  const rows = status === "All" ? all : all.filter((t) => t.status === status);

  const completed = all.filter((t) => t.status === "Completed").length;
  const inProgress = all.filter((t) => t.status === "In Progress").length;
  const pendingCount = all.filter((t) => t.status === "Pending").length;
  const activeDays = new Set(all.map((t) => t.dateKey)).size;
  const clients = new Set(all.map((t) => t.clientId)).size;

  const href = (p: PeriodKey, s: string) => `/self-report?period=${p}${s !== "All" ? `&status=${encodeURIComponent(s)}` : ""}`;

  return (
    <>
      <PageHeader title="Self Task Report" status={`${me.name} · ${team.name}`}>
        <nav className="tabs" aria-label="Period">
          {(Object.keys(PERIODS) as PeriodKey[]).map((p) => (
            <Link key={p} href={href(p, status)} className={p === period ? "tab active" : "tab"} aria-current={p === period ? "page" : undefined}>
              {PERIODS[p].label}
            </Link>
          ))}
        </nav>
      </PageHeader>
      <div className="stats">
        <div className="stat card">
          <span className="stat-label">Tasks</span>
          <span className="stat-value">{all.length}</span>
          <span className="stat-note info">across {clients} {clients === 1 ? "client" : "clients"}</span>
        </div>
        <div className="stat card">
          <span className="stat-label">Completed</span>
          <span className="stat-value">{completed}</span>
          <span className="stat-note good">{all.length ? Math.round((completed / all.length) * 100) : 0}% completion</span>
        </div>
        <div className="stat card">
          <span className="stat-label">Open</span>
          <span className="stat-value">{inProgress + pendingCount}</span>
          <span className="stat-note warn">
            {inProgress} in progress · {pendingCount} pending
          </span>
        </div>
        <div className="stat card">
          <span className="stat-label">Active days</span>
          <span className="stat-value">{activeDays}</span>
          <span className="stat-note info">{activeDays ? `avg ${(all.length / activeDays).toFixed(1)} tasks per day` : "no days logged"}</span>
        </div>
      </div>
      <section className="card grow-card">
        <div className="row-between wrap">
          <div>
            <h2 className="h-light h-sm">My task history</h2>
            <p className="muted small">
              {formatDate(from)} – {formatDate(to)} · Click a task to view it or change its status
            </p>
          </div>
          <nav className="tabs" aria-label="Filter by status">
            {STATUSES.map((s) => (
              <Link key={s} href={href(period, s)} className={s === status ? "tab active" : "tab"} aria-current={s === status ? "page" : undefined}>
                {s}
              </Link>
            ))}
          </nav>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Client</th>
                <th scope="col">Task</th>
                <th scope="col">Work type</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className="nowrap">
                    {formatDate(t.dateKey)}
                    <div className="small muted">{formatTime(t.createdAt)}</div>
                  </td>
                  <td>{clientById(t.clientId)?.name}</td>
                  <td>
                    <TaskDialog
                      task={{
                        id: t.id,
                        title: t.title,
                        details: t.details,
                        client: clientById(t.clientId)?.name ?? "—",
                        date: formatDate(t.dateKey),
                        time: formatTime(t.createdAt),
                        workType: t.workType,
                        priority: t.priority,
                        status: t.status,
                      }}
                    />
                  </td>
                  <td>{t.workType}</td>
                  <td>
                    <StatusPill status={t.status} />
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty">
                    No {status === "All" ? "" : `${status.toLowerCase()} `}tasks in this period. <Link href="/meeting">Log today’s update</Link>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
