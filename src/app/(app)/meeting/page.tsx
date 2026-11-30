import type { Metadata } from "next";
import { getCurrentMember } from "@/lib/auth";
import { teamById } from "@/lib/data";
import { getClients } from "@/lib/clients";
import { redirect } from "next/navigation";
import { listTasks } from "@/lib/store";
import { dateKey } from "@/lib/time";
import { PageHeader } from "@/components/PageHeader";
import { Timeline } from "@/components/Timeline";
import { MeetingFlow } from "./MeetingFlow";
import { CarryOver } from "./CarryOver";
import { listUnfinished } from "@/lib/store";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Morning Meeting – Workspace EC4U" };
export const dynamic = "force-dynamic";

export default async function MeetingPage() {
  const [me, today] = await Promise.all([getCurrentMember(), listTasks({ dateKey: dateKey() })]);

  if (!me) redirect("/login");
  const team = teamById(me.teamId)!;
  const [clients, unfinished, allClients] = await Promise.all([getClients({ includeHidden: false }), listUnfinished(me.id), getClients()]);
  const clientName = new Map(allClients.map((c) => [c.id, c.name]));

  return (
    <>
      <PageHeader title="Morning Meeting" status={`Morning meeting is live · ${today.length} updates so far`} />
      <CarryOver tasks={unfinished.map((t) => ({ id: t.id, title: t.title, client: clientName.get(t.clientId) ?? "—", date: formatDate(t.dateKey, true), status: t.status }))} />
      <div className="split">
        <MeetingFlow member={me} team={team} clients={clients} />
        <Timeline tasks={today} />
      </div>
    </>
  );
}
