import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { TaskSheet } from "../../components/TaskSheet";
import { Avatar, Banner, Button, Card, Empty, Fab, H, Muted, Pill, Screen, StatusPill } from "../../components/ui";
import { api } from "../../lib/api";
import { useClients } from "../../lib/clients";
import { useSession } from "../../lib/session";
import { C, STATUS_TONE } from "../../lib/theme";
import { formatDate, formatTime } from "../../lib/time";
import type { Task } from "../../lib/types";
import { useLoad } from "../../lib/useLoad";

type MeetingReply = { unfinished: Task[]; mine: Task[]; timeline: (Task & { memberName: string })[] };

export default function Today() {
  const { me, teams } = useSession();
  const { data, setData, error, loading, refreshing, refresh, reload } = useLoad<MeetingReply>("/meeting");
  const clients = useClients();
  const cName = (id: string) => clients.find((c) => c.id === id)?.name ?? "—";
  const [open, setOpen] = useState<Task | null>(null);
  const [carry, setCarry] = useState<Record<string, "busy" | "done" | string>>({});

  async function continueToday(t: Task) {
    setCarry((c) => ({ ...c, [t.id]: "busy" }));
    try {
      await api(`/tasks/${t.id}/continue`, { method: "POST" });
      setCarry((c) => ({ ...c, [t.id]: "done" }));
      reload();
    } catch (e) {
      setCarry((c) => ({ ...c, [t.id]: (e as Error).message }));
    }
  }

  async function markDone(t: Task) {
    setCarry((c) => ({ ...c, [t.id]: "busy" }));
    try {
      await api(`/tasks/${t.id}`, { method: "PATCH", body: { status: "Completed" } });
      setCarry((c) => ({ ...c, [t.id]: "done" }));
    } catch (e) {
      setCarry((c) => ({ ...c, [t.id]: (e as Error).message }));
    }
  }

  const unfinished = data?.unfinished ?? [];
  const mine = data?.mine ?? [];
  const timeline = data?.timeline ?? [];

  return (
    <View style={{ flex: 1 }}>
      <Screen loading={loading && !data} error={error} refreshing={refreshing} onRefresh={refresh} bottomSpace={96}>
        <View style={{ gap: 2 }}>
          <Muted size={14}>
            {me?.name} · {me?.teamName}
          </Muted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.green }} />
            <Muted size={13}>Morning meeting is live · {timeline.length} updates so far</Muted>
          </View>
        </View>

        {unfinished.length ? (
          <Card>
            <View>
              <H size={18}>Your unfinished tasks</H>
              <Muted>
                {unfinished.length} from earlier {unfinished.length === 1 ? "day is" : "days are"} still open. Continue today, or mark done.
              </Muted>
            </View>
            {unfinished.map((t) => {
              const st = carry[t.id];
              return (
                <View key={t.id} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12, gap: 10 }}>
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 15.5, fontWeight: "600", color: C.ink }}>{t.title}</Text>
                      <Muted>
                        {cName(t.clientId)} · {formatDate(t.dateKey, true)}
                      </Muted>
                    </View>
                    <StatusPill status={t.status} />
                  </View>
                  {st === "done" ? (
                    <Pill text="Done ✓" {...STATUS_TONE.Completed} />
                  ) : (
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <Button small title="Continue today" onPress={() => continueToday(t)} busy={st === "busy"} style={{ flex: 1 }} />
                      <Button small title="Mark completed" kind="secondary" onPress={() => markDone(t)} disabled={st === "busy"} style={{ flex: 1 }} />
                    </View>
                  )}
                  {st && st !== "busy" && st !== "done" ? <Banner text={st} /> : null}
                </View>
              );
            })}
          </Card>
        ) : null}

        <Card>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <H size={18} style={{ flex: 1 }}>
              My tasks today
            </H>
            <Muted>{mine.length}</Muted>
          </View>
          {mine.length === 0 ? (
            <>
              <Muted size={14}>You haven’t posted today’s update yet.</Muted>
              <Button title="Add today’s update" icon="add" onPress={() => router.push("/new-task")} />
            </>
          ) : (
            mine.map((t) => (
              <Pressable key={t.id} onPress={() => setOpen(t)} accessibilityRole="button" accessibilityHint="Opens the task to change its status" style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 }, pressed && { opacity: 0.7 }]}>
                <Avatar name={cName(t.clientId)} color={teams.find((x) => x.id === me?.teamId)?.color} size={40} square />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15.5, fontWeight: "600", color: C.ink }} numberOfLines={2}>
                    {t.title}
                  </Text>
                  <Muted>
                    {cName(t.clientId)} · {formatTime(t.createdAt)} · {t.priority}
                  </Muted>
                </View>
                <StatusPill status={t.status} />
              </Pressable>
            ))
          )}
        </Card>

        <Card>
          <H size={18}>Today’s timeline</H>
          {timeline.length === 0 ? (
            <Empty icon="time-outline" text="No updates yet today." />
          ) : (
            timeline.map((t) => (
              <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Avatar name={t.memberName} color={teams.find((x) => x.id === t.teamId)?.color} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, color: C.ink, fontWeight: "500" }} numberOfLines={1}>
                    {t.memberName} submitted
                  </Text>
                  <Muted lines={1}>
                    {cName(t.clientId)} · {formatTime(t.createdAt)}
                  </Muted>
                </View>
              </View>
            ))
          )}
        </Card>
      </Screen>
      <Fab label="New task update" onPress={() => router.push("/new-task")} />
      <TaskSheet
        task={open}
        client={open ? cName(open.clientId) : ""}
        onClose={() => setOpen(null)}
        onSaved={(id, status) => setData((d) => (d ? { ...d, mine: d.mine.map((t) => (t.id === id ? { ...t, status } : t)) } : d))}
      />
    </View>
  );
}
