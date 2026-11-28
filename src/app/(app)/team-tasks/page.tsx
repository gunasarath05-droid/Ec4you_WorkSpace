import type { Metadata } from "next";
import Link from "next/link";
import { TEAMS, teamById } from "@/lib/data";
import { clientMap } from "@/lib/clients";
import { allMembers } from "@/lib/members";
import { listTasks } from "@/lib/store";
import { dateKey, formatDate, formatTime } from "@/lib/time";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/Avatar";
import { StatusPill } from "@/components/StatusPill";
import { IconSearch } from "@/components/icons";

export const metadata: Metadata = { title: "Team Tasks – Workspace EC4U" };
export const dynamic = "force-dynamic";

type SP = Promise<{ team?: string; date?: string; q?: string }>;

export default async function TeamTasksPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const day = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : dateKey();
  const team = sp.team ? teamById(sp.team) : undefined;
  const q = (sp.q ?? "").trim().toLowerCase();

  const memberById = new Map((await allMembers()).map((m) => [m.id, m]));
  const clients = await clientMap();
  const tasks = (await listTasks({ dateKey: day, teamId: team?.id })).filter((t) => {
    if (!q) return true;
    const hay = [t.title, t.details, memberById.get(t.memberId)?.name, clients.get(t.clientId)?.name].join(" ").toLowerCase();
    return hay.includes(q);
  });

  const qs = (teamId?: string) => {
    const p = new URLSearchParams();
    if (teamId) p.set("team", teamId);
    if (sp.date) p.set("date", day);
    if (q) p.set("q", sp.q!);
    const s = p.toString();
    return s ? `/team-tasks?${s}` : "/team-tasks";
  };

  return (
    <>
      <PageHeader title="Team Tasks" status={`Every team’s updates for ${formatDate(day, true)}`}>
        <form className="date-form" action="/team-tasks">
          {team ? <input type="hidden" name="team" value={team.id} /> : null}
          <label className="pill-field">
            Date
            <input type="date" name="date" defaultValue={day} max={dateKey()} />
          </label>
          <button type="submit" className="btn btn-secondary">
            Show
          </button>
        </form>
      </PageHeader>
      <section className="card grow-card">
        <div className="row-between wrap">
          <div>
            <h2 className="h-light h-sm">{team ? team.name : "All team updates"}</h2>
            <p className="muted small">{tasks.length === 0 ? "No updates match yet." : `${tasks.length} ${tasks.length === 1 ? "update" : "updates"}`}</p>
          </div>
          <form className="search-pill bordered search-wide" action="/team-tasks" role="search">
            {team ? <input type="hidden" name="team" value={team.id} /> : null}
            {sp.date ? <input type="hidden" name="date" value={day} /> : null}
            <IconSearch size={16} />
            <input type="search" name="q" defaultValue={sp.q} placeholder="Search member, client or task" aria-label="Search tasks" />
          </form>
        </div>
        <nav className="tabs" aria-label="Filter by team">
          <Link href={qs()} className={!team ? "tab active" : "tab"} aria-current={!team ? "page" : undefined}>
            All Teams
          </Link>
          {TEAMS.map((t) => (
            <Link key={t.id} href={qs(t.id)} className={team?.id === t.id ? "tab active" : "tab"} aria-current={team?.id === t.id ? "page" : undefined}>
              {t.name}
            </Link>
          ))}
        </nav>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Member</th>
                <th scope="col">Team</th>
                <th scope="col">Client</th>
                <th scope="col">Task</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => {
                const m = memberById.get(t.memberId);
                const tm = teamById(t.teamId);
                return (
                  <tr key={t.id}>
                    <td className="muted nowrap">{formatTime(t.createdAt)}</td>
                    <td>
                      <span className="who">
                        <Avatar name={m?.name ?? "?"} color={tm?.color ?? "#475569"} size={28} />
                        {m?.name}
                      </span>
                    </td>
                    <td>{tm?.name}</td>
                    <td>{clients.get(t.clientId)?.name}</td>
                    <td>
                      <div className="cell-title">{t.title}</div>
                    </td>
                    <td>
                      <StatusPill status={t.status} />
                    </td>
                  </tr>
                );
              })}
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty">
                    Nothing logged here yet. <Link href="/meeting">Add today’s update</Link>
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
