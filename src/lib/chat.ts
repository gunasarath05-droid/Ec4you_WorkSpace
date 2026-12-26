import { randomUUID } from "crypto";
import { teamById } from "./data";
import { getDb } from "./db";
import { allMembers } from "./members";
import { pushEnabled, pushLater } from "./push";
import type { Member } from "./types";

/**
 * Chat: one room per team plus one-to-one messages. Server-only, MongoDB.
 * Messages are deleted by MongoDB 20 hours after they're sent (TTL index on expiresAt).
 * Room ids: "team:<teamId>" or "dm:<memberIdA>|<memberIdB>" (ids sorted).
 */

export const MESSAGE_TTL_MS = 20 * 60 * 60 * 1000;
const MAX_LEN = 1000;
const BURST = { count: 8, perMs: 10_000 }; // at most 8 messages per 10 s per person

export type Message = { id: string; room: string; from: string; text: string; createdAt: Date; expiresAt: Date };
type Read = { memberId: string; room: string; lastReadAt: Date };

async function cols() {
  const db = await getDb();
  return { messages: db.collection<Message>("chat_messages"), reads: db.collection<Read>("chat_reads") };
}

export const teamRoom = (teamId: string) => `team:${teamId}`;
export const dmRoom = (a: string, b: string) => `dm:${[a, b].sort().join("|")}`;

/** Can this member read and write in this room? */
export function canUse(me: Member, room: string): boolean {
  if (room.startsWith("team:")) return room === teamRoom(me.teamId);
  if (room.startsWith("dm:")) {
    const ids = room.slice(3).split("|");
    return ids.length === 2 && ids[0] !== ids[1] && ids.includes(me.id);
  }
  return false;
}

export function roomTitle(room: string, me: Member, names: Map<string, string>): string {
  if (room.startsWith("team:")) return `${teamById(room.slice(5))?.name ?? "Team"} (team)`;
  const other = room.slice(3).split("|").find((id) => id !== me.id) ?? "";
  return names.get(other) ?? "Unknown";
}

export type WireMessage = { id: string; from: string; text: string; at: string };
const toWire = (m: Message): WireMessage => ({ id: m.id, from: m.from, text: m.text, at: m.createdAt.toISOString() });

/** Messages in a room, oldest first; with `after` only newer ones (for polling). */
export async function getMessages(room: string, after?: string): Promise<WireMessage[]> {
  const { messages } = await cols();
  const since = after ? new Date(after) : undefined;
  const q = since && !Number.isNaN(since.getTime()) ? { room, createdAt: { $gt: since } } : { room };
  const list = await messages.find(q).sort({ createdAt: -1 }).limit(200).toArray();
  return list.reverse().map(toWire);
}

export type SendResult = { ok: true; message: WireMessage } | { ok: false; error: string };

export async function sendMessage(me: Member, room: string, raw: string): Promise<SendResult> {
  if (!canUse(me, room)) return { ok: false, error: "You can't post in this chat." };
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (!text) return { ok: false, error: "Type a message first." };
  if (text.length > MAX_LEN) return { ok: false, error: `Keep messages under ${MAX_LEN} characters.` };
  const { messages, reads } = await cols();
  const recent = await messages.countDocuments({ from: me.id, createdAt: { $gt: new Date(Date.now() - BURST.perMs) } });
  if (recent >= BURST.count) return { ok: false, error: "You're sending messages very fast. Wait a few seconds." };
  const now = new Date();
  const m: Message = { id: randomUUID(), room, from: me.id, text, createdAt: now, expiresAt: new Date(now.getTime() + MESSAGE_TTL_MS) };
  await messages.insertOne(m);
  await reads.updateOne({ memberId: me.id, room }, { $set: { lastReadAt: now } }, { upsert: true });
  await pushChat(me, room, text);
  return { ok: true, message: toWire(m) };
}

/** Phone notification to everyone else in the room (one per room on the phone, newest wins). */
async function pushChat(me: Member, room: string, text: string) {
  if (!pushEnabled()) return;
  const myTeam = teamById(me.teamId);
  let to: string[];
  let title = me.name;
  // What the chat screen's header shows for the person who gets it.
  let open: Record<string, string> = { title: me.name, kind: "dm", subtitle: myTeam?.name ?? "", color: myTeam?.color ?? "#475569" };
  if (room.startsWith("team:")) {
    const team = teamById(room.slice(5));
    to = (await allMembers()).filter((x) => x.teamId === team?.id && x.id !== me.id && !x.blocked).map((x) => x.id);
    title = `${me.name} · ${team?.name ?? "Team"}`;
    open = { title: team?.name ?? "Team", kind: "team", subtitle: "Team chat", color: team?.color ?? "#475569" };
  } else {
    to = room.slice(3).split("|").filter((id) => id !== me.id);
  }
  pushLater(to, { title, body: text, href: `/chat/${encodeURIComponent(room)}?${new URLSearchParams(open)}`, tag: room });
}

export async function markRead(memberId: string, room: string) {
  await (await cols()).reads.updateOne({ memberId, room }, { $max: { lastReadAt: new Date() } }, { upsert: true });
}

/** Unread messages per room for this member (team room + every DM they're in). */
export async function unreadByRoom(me: Member): Promise<Map<string, number>> {
  const { messages, reads } = await cols();
  const myRooms = { $or: [{ room: teamRoom(me.teamId) }, { room: { $regex: `^dm:(.+\\|)?${escapeRe(me.id)}(\\|.+)?$` } }] };
  const [lastRead, latest] = await Promise.all([
    reads.find({ memberId: me.id }).toArray(),
    messages
      .aggregate<{ _id: string; times: Date[] }>([
        { $match: { ...myRooms, from: { $ne: me.id } } },
        { $group: { _id: "$room", times: { $push: "$createdAt" } } },
      ])
      .toArray(),
  ]);
  const readAt = new Map(lastRead.map((r) => [r.room, r.lastReadAt.getTime()]));
  const out = new Map<string, number>();
  for (const r of latest) {
    if (!canUse(me, r._id)) continue;
    const since = readAt.get(r._id) ?? 0;
    const n = r.times.filter((t) => t.getTime() > since).length;
    if (n) out.set(r._id, n);
  }
  return out;
}

export async function totalUnread(me: Member): Promise<number> {
  let n = 0;
  for (const v of (await unreadByRoom(me)).values()) n += v;
  return n;
}

/** Latest message per room, for the room list previews. */
export async function lastMessages(rooms: string[]): Promise<Map<string, WireMessage>> {
  const { messages } = await cols();
  const rows = await messages
    .aggregate<{ _id: string; m: Message }>([
      { $match: { room: { $in: rooms } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$room", m: { $first: "$$ROOT" } } },
    ])
    .toArray();
  return new Map(rows.map((r) => [r._id, toWire(r.m)]));
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
