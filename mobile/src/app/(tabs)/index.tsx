import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Bell } from "../../components/Bell";
import { Icon } from "../../components/Icon";
import { TaskSheet } from "../../components/TaskSheet";
import { Avatar, Banner, Button, Card, Empty, Fab, Gradient, Header, Muted, Screen, Segmented, StatusPill } from "../../components/ui";
import { api } from "../../lib/api";
import { useClients } from "../../lib/clients";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";
import { dateKey, formatDate, formatTime, greeting } from "../../lib/time";
import type { Task } from "../../lib/types";
import { useLoad } from "../../lib/useLoad";

type MeetingReply = { unfinished: Task[]; mine: Task[]; timeline: (Task & { memberName: string })[] };

export default function Today() {
  const { me, teams } = useSession();
  const { data, setData, error, loading, reload } = useLoad<MeetingReply>("/meeting");
  const clients = useClients();
  const cName = (id: string) => clients.find((c) => c.id === id)?.name ?? "—";
  const [open, setOpen] = useState<Task | null>(null);
  const [view, setView] = useState<"mine" | "team">("mine");
  const [carry, setCarry] = useState<Record<string, "busy" | "done" | string>>({});

  async function act(t: Task, run: () => Promise<unknown>) {
    setCarry((c) => ({ ...c, [t.id]: "busy" }));
    try {
      await run();
      setCarry((c) => ({ ...c, [t.id]: "done" }));
      reload();
    } catch (e) {
      setCarry((c) => ({ ...c, [t.id]: (e as Error).message }));
    }
  }
  const continueToday = (t: Task) => act(t, () => api(`/tasks/${t.id}/continue`, { method: "POST" }));
  const markDone = (t: Task) => act(t, () => api(`/tasks/${t.id}`, { method: "PATCH", body: { status: "Completed" } }));

  const unfinished = (data?.unfinished ?? []).filter((t) => carry[t.id] !== "done");
  const mine = data?.mine ?? [];
  const timeline = data?.timeline ?? [];
  const first = (me?.name ?? "").split(" ")[0];
  const teamColor = (id: string) => teams.find((x) => x.id === id)?.color;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Today" subtitle={formatDate(dateKey(), true)} left={<Avatar name={me?.name ?? ""} color={C.ink} size={44} />} right={<Bell />} />
      <Screen loading={loading && !data} error={error} bottomSpace={110}>
        <Gradient style={{ borderRadius: 28, padding: 20, gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,255,255,0.22)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: "#fff" }} />
              <Text style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}>Meeting is live</Text>
            </View>
            <Text style={{ flex: 1, textAlign: "right", color: "#fff", fontSize: 13, fontWeight: "600", opacity: 0.9 }}>
              {timeline.length} {timeline.length === 1 ? "update" : "updates"}
            </Text>
          </View>
          <Text style={{ color: "#fff", fontSize: 26, fontWeight: "800", marginTop: 4 }} accessibilityRole="header">
            {greeting()}, {first}
          </Text>
          <Text style={{ color: "#fff", fontSize: 14, opacity: 0.92, lineHeight: 20 }}>
            {mine.length === 0 ? "You haven’t posted today’s update yet. Add what you’re working on." : `You’ve posted ${mine.length} ${mine.length === 1 ? "update" : "updates"} today. Keep the team in the loop.`}
          </Text>
          <Button title="Add update" icon="plus" kind="dark" small onPress={() => router.push("/new-task")} style={{ alignSelf: "flex-start", marginTop: 8 }} />
        </Gradient>

        <Segmented label="Show" value={view} onChange={setView} options={[{ value: "mine", label: "My tasks" }, { value: "team", label: "Team timeline" }]} />

        {view === "mine" ? (
          <>
            {unfinished.map((t) => {
              const st = carry[t.id];
              return (
                <Card key={t.id} dark style={{ gap: 12 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" }}>
                      <Icon name="clock" size={22} tone="white" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: "#fff", fontSize: 15, fontWeight: "700" }} numberOfLines={1}>
                        {t.title}
                      </Text>
                      <Text style={{ color: "#C9CBD3", fontSize: 13 }} numberOfLines={1}>
                        Still open from {formatDate(t.dateKey)} · {cName(t.clientId)}
                      </Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button small title="Continue today" onPress={() => continueToday(t)} busy={st === "busy"} style={{ flex: 1 }} />
                    <Pressable onPress={() => markDone(t)} disabled={st === "busy"} accessibilityRole="button" style={{ flex: 1, minHeight: 42, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ color: "#fff", fontWeight: "700", fontSize: 14 }}>Mark done</Text>
                    </Pressable>
                  </View>
                  {st && st !== "busy" && st !== "done" ? <Banner text={st} /> : null}
                </Card>
              );
            })}
            {mine.length === 0 ? (
              <Empty icon="today" text="No update yet today. Tap + to tell your team what you’re working on." />
            ) : (
              mine.map((t) => (
                <Pressable key={t.id} onPress={() => setOpen(t)} accessibilityRole="button" accessibilityHint="Opens the task to change its status">
                  {({ pressed }) => (
                    <Card style={[{ flexDirection: "row", alignItems: "center", gap: 12 }, pressed && { opacity: 0.8 }]}>
                      <Avatar name={cName(t.clientId)} color={C.orange} size={46} square />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ fontSize: 15.5, fontWeight: "700", color: C.ink }} numberOfLines={2}>
                          {t.title}
                        </Text>
                        <Muted lines={1}>
                          {cName(t.clientId)} · {t.workType} · {formatTime(t.createdAt)}
                        </Muted>
                      </View>
                      <StatusPill status={t.status} />
                    </Card>
                  )}
                </Pressable>
              ))
            )}
          </>
        ) : timeline.length === 0 ? (
          <Empty icon="clock" text="No updates yet today." />
        ) : (
          <Card style={{ gap: 14 }}>
            {timeline.map((t) => (
              <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Avatar name={t.memberName} color={teamColor(t.teamId)} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, color: C.ink, fontWeight: "600" }} numberOfLines={1}>
                    {t.memberName}
                  </Text>
                  <Muted lines={1}>
                    {t.title} · {cName(t.clientId)}
                  </Muted>
                </View>
                <Muted size={12.5}>{formatTime(t.createdAt)}</Muted>
              </View>
            ))}
          </Card>
        )}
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
