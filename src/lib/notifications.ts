import { randomUUID } from "crypto";
import { getDb } from "./db";

/**
 * In-app notifications (the sidebar bell). Server-only, MongoDB.
 * Kept 30 days, then MongoDB removes them (TTL index on createdAt).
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

async function col() {
  return (await getDb()).collection<Notification>("notifications");
}

export async function notify(memberIds: string[], n: { kind: NotificationKind; title: string; body?: string; href?: string }) {
  if (!memberIds.length) return;
  const now = new Date();
  await (await col()).insertMany(memberIds.map((memberId) => ({ id: randomUUID(), memberId, ...n, createdAt: now })));
}

export async function listNotifications(memberId: string, limit = 50): Promise<Notification[]> {
  return (await col()).find({ memberId }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(limit).toArray();
}

export async function unreadCount(memberId: string): Promise<number> {
  return (await col()).countDocuments({ memberId, readAt: { $exists: false } });
}

export async function markAllRead(memberId: string) {
  await (await col()).updateMany({ memberId, readAt: { $exists: false } }, { $set: { readAt: new Date() } });
}
