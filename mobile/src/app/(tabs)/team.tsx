import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Avatar, Card, Empty, Fab, IconButton, Muted, Picker, Screen, StatusPill, s as ui } from "../../components/ui";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";
import { dateKey, formatDate, formatTime, shiftDateKey } from "../../lib/time";
import type { TeamTask } from "../../lib/types";
import { useLoad } from "../../lib/useLoad";

export default function TeamTasks() {
  const { teams } = useSession();
  const today = dateKey();
  const [day, setDay] = useState(today);
  const [team, setTeam] = useState("");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  // Search after a short pause in typing.
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 350);
    return () => clearTimeout(t);
  }, [typed]);

  const path = `/team-tasks?date=${day}${team ? `&team=${team}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const { data, error, loading, refreshing, refresh } = useLoad<{ tasks: TeamTask[] }>(path);
  const tasks = data?.tasks ?? [];
  const color = (id: string) => teams.find((t) => t.id === id)?.color;

  return (
    <View style={{ flex: 1 }}>
      <Screen error={error} refreshing={refreshing} onRefresh={refresh} bottomSpace={96}>
        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: "#eef2f7" }}>
          <IconButton icon="chevron-back" label="Previous day" onPress={() => setDay((d) => shiftDateKey(d, -1))} />
          <View style={{ flex: 1, alignItems: "center" }}>
            <Text style={{ fontSize: 16, fontWeight: "600", color: C.ink }}>{day === today ? "Today" : formatDate(day, true)}</Text>
            {day !== today ? (
              <Text onPress={() => setDay(today)} style={{ color: C.blueInk, fontSize: 13, fontWeight: "600" }} accessibilityRole="button">
                Back to today
              </Text>
            ) : (
              <Muted size={12.5}>{formatDate(day, true)}</Muted>
            )}
          </View>
          <IconButton icon="chevron-forward" label="Next day" onPress={() => day < today && setDay((d) => shiftDateKey(d, 1))} color={day >= today ? "#cbd5e1" : C.ink} />
        </View>

        <View style={[ui.input, { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999 }]}>
          <Ionicons name="search" size={18} color={C.muted} />
          <TextInput value={typed} onChangeText={setTyped} placeholder="Search member, client or task" placeholderTextColor="#94a3b8" style={{ flex: 1, fontSize: 16, color: C.ink, paddingVertical: 0 }} accessibilityLabel="Search tasks" returnKeyType="search" />
        </View>
        <Picker label="Team" value={team} options={[{ value: "", label: "All Teams" }, ...teams.map((t) => ({ value: t.id, label: t.name }))]} onChange={setTeam} searchable={false} />

        <Muted>{loading && !data ? "Loading…" : `${tasks.length} ${tasks.length === 1 ? "update" : "updates"}`}</Muted>
        {tasks.map((t) => (
          <Card key={t.id} style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Avatar name={t.memberName} color={color(t.teamId)} size={34} />
              <Text style={{ flex: 1, fontSize: 15.5, fontWeight: "600", color: C.ink }} numberOfLines={1}>
                {t.memberName}
              </Text>
              <Muted>{formatTime(t.createdAt)}</Muted>
            </View>
            <Text style={{ fontSize: 16, color: C.ink, fontWeight: "500" }}>{t.title}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Muted style={{ flex: 1 }} lines={1}>
                {t.clientName} · {t.teamName}
              </Muted>
              <StatusPill status={t.status} />
            </View>
          </Card>
        ))}
        {!loading && tasks.length === 0 ? <Empty icon="people-outline" text={q || team ? "No updates match." : "Nothing logged here yet."} /> : null}
      </Screen>
      <Fab label="New task update" onPress={() => router.push("/new-task")} />
    </View>
  );
}
