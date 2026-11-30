import { NextResponse } from "next/server";
import { getCurrentMember } from "@/lib/auth";
import { canUse, dmRoom, getMessages, lastMessages, markRead, sendMessage, teamRoom, unreadByRoom } from "@/lib/chat";
import { mongoEnabled } from "@/lib/db";
import { allMembers } from "@/lib/members";

/**
 * Chat API for the /chat page (polled every few seconds while the page is visible).
 *   GET  ?room=<id>&after=<iso>[&read=1]  → new messages in that room (marks it read with read=1)
 *   GET  ?summary=1                        → unread counts + last message per room
 *   POST { room, text }                    → send a message
 * Every call checks the signed-in member and that they belong to the room.
 */
export const dynamic = "force-dynamic";

const deny = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });

export async function GET(req: Request) {
  const me = await getCurrentMember();
  if (!me) return deny("signed out", 401);
  if (!mongoEnabled()) return deny("chat needs MongoDB", 500);
  const url = new URL(req.url);

  if (url.searchParams.get("summary")) {
    const others = (await allMembers()).filter((m) => m.id !== me.id && !m.blocked);
    const rooms = [teamRoom(me.teamId), ...others.map((m) => dmRoom(me.id, m.id))];
    const [unread, last] = await Promise.all([unreadByRoom(me), lastMessages(rooms)]);
    return NextResponse.json({ ok: true, unread: Object.fromEntries(unread), last: Object.fromEntries(last) });
  }

  const room = url.searchParams.get("room") ?? "";
  if (!canUse(me, room)) return deny("not your chat", 403);
  const messages = await getMessages(room, url.searchParams.get("after") ?? undefined);
  if (url.searchParams.get("read")) await markRead(me.id, room);
  return NextResponse.json({ ok: true, messages });
}

export async function POST(req: Request) {
  const me = await getCurrentMember();
  if (!me) return deny("signed out", 401);
  if (!mongoEnabled()) return deny("chat needs MongoDB", 500);
  // JSON only: a cross-site <form> can't send that without a CORS preflight (on top of SameSite cookies).
  if (!req.headers.get("content-type")?.includes("application/json")) return deny("bad request", 415);
  let body: { room?: unknown; text?: unknown };
  try {
    body = await req.json();
  } catch {
    return deny("bad request", 400);
  }
  const res = await sendMessage(me, String(body.room ?? ""), String(body.text ?? ""));
  return NextResponse.json(res, { status: res.ok ? 200 : 400 });
}
