import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { totalUnread } from "@/lib/chat";
import { mongoEnabled } from "@/lib/db";
import { listNotifications, type NotificationKind } from "@/lib/notifications";
import { formatDate, formatTime } from "@/lib/time";
import { PageHeader } from "@/components/PageHeader";
import { MarkRead } from "./MarkRead";

export const metadata: Metadata = { title: "Notifications – Workspace EC4U" };
export const dynamic = "force-dynamic";

const KIND_LABEL: Record<NotificationKind, string> = {
  reminder: "Reminder",
  task_edited: "Task",
  task_deleted: "Task",
  attendance_set: "Attendance",
  holiday: "Holiday",
};

export default async function NotificationsPage() {
  const me = await getCurrentMember();
  if (!me) redirect("/login");
  if (!mongoEnabled()) {
    return (
      <>
        <PageHeader title="Notifications" status="Setup needed" />
        <section className="card">Notifications need MongoDB (MONGODB_URI) on the server.</section>
      </>
    );
  }
  const [items, chatUnread] = await Promise.all([listNotifications(me.id), totalUnread(me)]);
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <>
      <PageHeader title="Notifications" status={unread ? `${unread} new` : "You're all caught up"} />
      <MarkRead any={unread > 0} />
      <section className="card grow-card" aria-label="Notifications">
        {chatUnread ? (
          <Link href="/chat" className="notif notif-new">
            <span className="notif-kind">Chat</span>
            <span className="grow notif-body">
              <span className="notif-title">
                {chatUnread} unread {chatUnread === 1 ? "message" : "messages"}
              </span>
            </span>
            <span className="small muted notif-time">Open chat →</span>
          </Link>
        ) : null}
        {items.length === 0 && !chatUnread ? <p className="empty">No notifications yet. Reminders, holidays and changes made by an Admin show up here.</p> : null}
        <ul className="notif-list">
          {items.map((n) => {
            const inner = (
              <>
                <span className={`notif-kind kind-${n.kind}`}>{KIND_LABEL[n.kind]}</span>
                <span className="grow min0 notif-body">
                  <span className="notif-title">{n.title}</span>
                  {n.body ? <span className="small muted block">{n.body}</span> : null}
                </span>
                <span className="small muted nowrap notif-time">
                  {formatDate(n.createdAt)} · {formatTime(n.createdAt)}
                </span>
              </>
            );
            return (
              <li key={n.id}>
                {n.href ? (
                  <Link href={n.href} className={n.readAt ? "notif" : "notif notif-new"}>
                    {inner}
                  </Link>
                ) : (
                  <div className={n.readAt ? "notif" : "notif notif-new"}>{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
