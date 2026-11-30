import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { canUse, dmRoom, getMessages, lastMessages, markRead, teamRoom, unreadByRoom } from "@/lib/chat";
import { teamById } from "@/lib/data";
import { mongoEnabled } from "@/lib/db";
import { allMembers } from "@/lib/members";
import { PageHeader } from "@/components/PageHeader";
import { ChatUI, type Room } from "./ChatUI";

export const metadata: Metadata = { title: "Chat – Workspace EC4U" };
export const dynamic = "force-dynamic";

type SP = Promise<{ room?: string }>;

export default async function ChatPage({ searchParams }: { searchParams: SP }) {
  const me = await getCurrentMember();
  if (!me) redirect("/login");
  if (!mongoEnabled()) {
    return (
      <>
        <PageHeader title="Chat" status="Setup needed" />
        <section className="card">Chat needs MongoDB (MONGODB_URI) on the server.</section>
      </>
    );
  }

  const members = await allMembers();
  const others = members.filter((m) => m.id !== me.id && !m.blocked);
  const team = teamById(me.teamId);
  const rooms: Room[] = [
    { id: teamRoom(me.teamId), title: `${team?.name ?? "My team"}`, subtitle: "Team chat", color: team?.color ?? "#475569", kind: "team" },
    ...others.map((m) => ({ id: dmRoom(me.id, m.id), title: m.name, subtitle: teamById(m.teamId)?.name ?? "", color: teamById(m.teamId)?.color ?? "#475569", kind: "dm" as const })),
  ];

  const sp = await searchParams;
  const selected = sp.room && canUse(me, sp.room) && rooms.some((r) => r.id === sp.room) ? sp.room : null;
  const [unread, last, messages] = await Promise.all([
    unreadByRoom(me),
    lastMessages(rooms.map((r) => r.id)),
    selected ? getMessages(selected) : Promise.resolve([]),
  ]);
  if (selected) await markRead(me.id, selected);

  return (
    <>
      <PageHeader title="Chat" status="Team and one-to-one messages · they disappear after 20 hours" />
      <ChatUI
        me={{ id: me.id, name: me.name }}
        names={Object.fromEntries(members.map((m) => [m.id, m.name]))}
        rooms={rooms}
        selected={selected}
        initialMessages={messages}
        initialUnread={Object.fromEntries([...unread].filter(([room]) => room !== selected))}
        initialLast={Object.fromEntries(last)}
      />
    </>
  );
}
