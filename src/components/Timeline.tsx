import Link from "next/link";
import { teamById } from "@/lib/data";
import { clientMap } from "@/lib/clients";
import { allMembers } from "@/lib/members";
import { formatTime } from "@/lib/time";
import type { Task } from "@/lib/types";
import { Avatar } from "./Avatar";

export async function Timeline({ tasks, limit = 50 }: { tasks: Task[]; limit?: number }) {
  const items = tasks.slice(0, limit);
  const members = new Map((await allMembers()).map((m) => [m.id, m]));
  const clients = await clientMap();
  return (
    <aside className="timeline" aria-label="Today’s timeline">
      <h2 className="h-light h-sm">Today’s Timeline</h2>
      {items.length === 0 ? (
        <p className="muted small">No updates yet today. The first one will show up here.</p>
      ) : (
        <ul className="timeline-list">
          {items.map((t) => {
            const m = members.get(t.memberId);
            const team = teamById(t.teamId);
            return (
              <li key={t.id} className="timeline-item">
                <Avatar name={m?.name ?? "?"} color={team?.color ?? "#475569"} size={34} />
                <div className="grow min0">
                  <div className="ti-title">{m?.name ?? "Unknown"} submitted</div>
                  <div className="ti-meta">
                    {clients.get(t.clientId)?.name} · {formatTime(t.createdAt)}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="grow" />
      {tasks.length > 0 ? (
        <Link href="/team-tasks" className="small link-end">
          See all {tasks.length} {tasks.length === 1 ? "update" : "updates"}
        </Link>
      ) : null}
    </aside>
  );
}
