import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { TaskSheet } from "../../components/TaskSheet";
import { Card, Chips, Empty, Fab, Muted, Screen, Segmented, StatusPill } from "../../components/ui";
import { C } from "../../lib/theme";
import { formatDate } from "../../lib/time";
import type { Status, Task } from "../../lib/types";
import { useLoad } from "../../lib/useLoad";

type Row = Task & { clientName: string };
const PERIODS = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
] as const;
type Filter = "All" | Status;

export default function SelfReport() {
  const [days, setDays] = useState<"7" | "30" | "90">("7");
  const [filter, setFilter] = useState<Filter>("All");
  const [open, setOpen] = useState<Row | null>(null);
  const { data, setData, error, loading, refreshing, refresh } = useLoad<{ tasks: Row[]; from: string; to: string }>(`/self-report?days=${days}`);
  const all = data?.tasks ?? [];
  const rows = filter === "All" ? all : all.filter((t) => t.status === filter);
  const completed = all.filter((t) => t.status === "Completed").length;
  const inProgress = all.filter((t) => t.status === "In Progress").length;
  const pending = all.filter((t) => t.status === "Pending").length;
  const activeDays = new Set(all.map((t) => t.dateKey)).size;

  return (
    <View style={{ flex: 1 }}>
      <Screen loading={loading && !data} error={error} refreshing={refreshing} onRefresh={refresh} bottomSpace={96}>
        <Segmented label="Period" value={days} onChange={setDays} options={[...PERIODS]} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <Stat label="Tasks" value={all.length} note={`across ${new Set(all.map((t) => t.clientId)).size} clients`} color={C.blueInk} />
          <Stat label="Completed" value={completed} note={`${all.length ? Math.round((completed / all.length) * 100) : 0}% completion`} color={C.green} />
          <Stat label="Open" value={inProgress + pending} note={`${inProgress} in progress · ${pending} pending`} color="#b45309" />
          <Stat label="Active days" value={activeDays} note={activeDays ? `avg ${(all.length / activeDays).toFixed(1)} per day` : "no days logged"} color={C.blueInk} />
        </View>
        <Chips<Filter>
          value={filter}
          onChange={setFilter}
          options={(["All", "Completed", "In Progress", "Pending"] as Filter[]).map((x) => ({ value: x, label: x }))}
        />
        {data ? (
          <Muted>
            {formatDate(data.from)} – {formatDate(data.to)} · tap a task to change its status
          </Muted>
        ) : null}
        {rows.map((t) => (
          <Pressable key={t.id} onPress={() => setOpen(t)} accessibilityRole="button" accessibilityHint="Opens the task to change its status">
            {({ pressed }) => (
              <Card style={[{ gap: 8 }, pressed && { opacity: 0.75 }]}>
                <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                  <Text style={{ flex: 1, fontSize: 16, fontWeight: "500", color: C.ink }}>{t.title}</Text>
                  <StatusPill status={t.status} />
                </View>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Muted style={{ flex: 1 }} lines={1}>
                    {t.clientName} · {t.workType}
                  </Muted>
                  <Muted>{formatDate(t.dateKey)}</Muted>
                </View>
              </Card>
            )}
          </Pressable>
        ))}
        {data && rows.length === 0 ? <Empty icon="document-text-outline" text={`No ${filter === "All" ? "" : filter.toLowerCase() + " "}tasks in this period.`} /> : null}
      </Screen>
      <Fab label="New task update" onPress={() => router.push("/new-task")} />
      <TaskSheet task={open} client={open?.clientName ?? ""} onClose={() => setOpen(null)} onSaved={(id, status) => setData((d) => (d ? { ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, status } : t)) } : d))} />
    </View>
  );
}

function Stat({ label, value, note, color }: { label: string; value: number; note: string; color: string }) {
  return (
    <Card style={{ flexBasis: "47%", flexGrow: 1, gap: 2, padding: 14 }}>
      <Muted>{label}</Muted>
      <Text style={{ fontSize: 30, fontWeight: "300", color: C.ink }}>{value}</Text>
      <Text style={{ fontSize: 12.5, color }} numberOfLines={2}>
        {note}
      </Text>
    </Card>
  );
}
