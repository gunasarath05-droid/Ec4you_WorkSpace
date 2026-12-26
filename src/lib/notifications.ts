import { randomUUID } from "crypto";
import { getDb } from "./db";
import { pushLater } from "./push";

/**
 * In-app notifications (the sidebar bell). Server-only, MongoDB.
 * Only the last 2 days are shown and counted (SHOW_MS). MongoDB still removes
 * them after 30 days (TTL index on createdAt), which is just storage cleanup.
 * Chat messages are not stored here: their unread count is worked out from the chat itself.
 */

export type NotificationKind = "reminder" | "task_edited" | "task_deleted" | "attendance_set" | "holiday";

export type Notification = {
  id: string;
  memberId: string;
  kind: NotificationKind;
  title: string;
  body?: string;
  href?: string;
  createdAt: Date;
  readAt?: Date;
};

const SHOW_MS = 2 * 24 * 60 * 60 * 1000;
const recent = () => ({ createdAt: { $gte: new Date(Date.now() - SHOW_MS) } });

async function col() {
  return (await getDb()).collection<Notification>("notifications");
}

export async function notify(memberIds: string[], n: { kind: NotificationKind; title: string; body?: string; href?: string }) {
  if (!memberIds.length) return;
  const now = new Date();
  await (await col()).insertMany(memberIds.map((memberId) => ({ id: randomUUID(), memberId, ...n, createdAt: now })));
  pushLater(memberIds, { title: n.title, body: n.body, href: n.href });
}

export async function listNotifications(memberId: string, limit = 50): Promise<Notification[]> {
  return (await col()).find({ memberId, ...recent() }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(limit).toArray();
}

export async function unreadCount(memberId: string): Promise<number> {
  return (await col()).countDocuments({ memberId, readAt: { $exists: false }, ...recent() });
}

export async function markAllRead(memberId: string) {
  await (await col()).updateMany({ memberId, readAt: { $exists: false } }, { $set: { readAt: new Date() } });
}
