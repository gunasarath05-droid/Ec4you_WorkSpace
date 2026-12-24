import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { Bell } from "../../components/Bell";
import { TaskSheet } from "../../components/TaskSheet";
import { Card, Chips, Empty, Fab, Header, Muted, Pill, Screen, Segmented, StatusPill } from "../../components/ui";
import { C } from "../../lib/theme";
import { dayParts, formatDate, shiftDateKey } from "../../lib/time";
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
  const { data, setData, error, loading } = useLoad<{ tasks: Row[]; from: string; to: string }>(`/self-report?days=${days}`);
  const all = data?.tasks ?? [];
  const rows = filter === "All" ? all : all.filter((t) => t.status === filter);
  const completed = all.filter((t) => t.status === "Completed").length;
  const inProgress = all.filter((t) => t.status === "In Progress").length;
  const pending = all.filter((t) => t.status === "Pending").length;
  const activeDays = new Set(all.map((t) => t.dateKey)).size;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="My report" left={<Bell />} />
      <Screen loading={loading && !data} error={error} bottomSpace={110}>
        <Segmented label="Period" value={days} onChange={setDays} options={[...PERIODS]} />
        <Card style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 24, fontWeight: "800", color: C.ink }}>
                {all.length} {all.length === 1 ? "update" : "updates"}
              </Text>
              <Muted>
                last {days} days · {all.length ? Math.round((completed / all.length) * 100) : 0}% done
              </Muted>
            </View>
            <Pill text={`${activeDays} active ${activeDays === 1 ? "day" : "days"}`} bg={C.greenSoft} fg={C.green} />
          </View>
          {data ? <Chart tasks={all} from={data.from} to={data.to} /> : null}
        </Card>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Stat value={completed} label="Done" dark />
          <Stat value={inProgress} label="In progress" orange />
          <Stat value={pending} label="Pending" />
        </View>
        <Chips<Filter> value={filter} onChange={setFilter} options={(["All", "Completed", "In Progress", "Pending"] as Filter[]).map((x) => ({ value: x, label: x === "Completed" ? "Done" : x === "In Progress" ? "In progress" : x }))} />
        {rows.map((t) => (
          <Pressable key={t.id} onPress={() => setOpen(t)} accessibilityRole="button" accessibilityHint="Opens the task to change its status">
            {({ pressed }) => (
              <Card style={[{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }, pressed && { opacity: 0.8 }]}>
                <View style={{ backgroundColor: C.hair, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 6, alignItems: "center", minWidth: 52 }}>
                  <Text style={{ fontSize: 11, color: C.muted, fontWeight: "600" }}>{dayParts(t.dateKey).wd}</Text>
                  <Text style={{ fontSize: 16, color: C.ink, fontWeight: "800" }}>{dayParts(t.dateKey).d}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: C.ink }} numberOfLines={2}>
                    {t.title}
                  </Text>
                  <Muted lines={1}>
                    {t.clientName} · {t.workType}
                  </Muted>
                </View>
                <StatusPill status={t.status} />
              </Card>
            )}
          </Pressable>
        ))}
        {data && rows.length === 0 ? <Empty icon="report" text={`No ${filter === "All" ? "" : filter.toLowerCase() + " "}tasks in this period.`} /> : null}
      </Screen>
      <Fab label="New task update" onPress={() => router.push("/new-task")} />
      <TaskSheet task={open} client={open?.clientName ?? ""} onClose={() => setOpen(null)} onSaved={(id, status) => setData((d) => (d ? { ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, status } : t)) } : d))} />
    </View>
  );
}

function Stat({ value, label, dark, orange }: { value: number; label: string; dark?: boolean; orange?: boolean }) {
  return (
    <Card dark={dark} style={{ flex: 1, gap: 2, padding: 14 }}>
      <Text style={{ fontSize: 26, fontWeight: "800", color: dark ? "#fff" : orange ? C.orange : C.ink }}>{value}</Text>
      <Text style={{ fontSize: 12.5, color: dark ? "#C9CBD3" : C.muted }}>{label}</Text>
    </Card>
  );
}

/** Updates per day (7/30 days) or per week (90 days) as an orange line. */
function Chart({ tasks, from, to }: { tasks: Row[]; from: string; to: string }) {
  const { width } = useWindowDimensions();
  const W = width - 40 - 32;
  const H = 130;
  const keys: string[] = [];
  for (let d = from; d <= to; d = shiftDateKey(d, 1)) keys.push(d);
  const step = keys.length > 31 ? 7 : 1;
  const buckets: { label: string; n: number }[] = [];
  for (let i = 0; i < keys.length; i += step) {
    const span = keys.slice(i, i + step);
    buckets.push({ label: step === 1 ? dayParts(span[0]!).wd : formatDate(span[0]!).replace(/,? \d{4}$/, ""), n: tasks.filter((t) => span.includes(t.dateKey)).length });
  }
  const max = Math.max(1, ...buckets.map((b) => b.n));
  const x = (i: number) => 8 + (i * (W - 16)) / Math.max(1, buckets.length - 1);
  const y = (n: number) => 10 + (H - 20) * (1 - n / max);
  const pts = buckets.map((b, i) => `${x(i)},${y(b.n)}`).join(" ");
  const showLabel = (i: number) => buckets.length <= 7 || i === 0 || i === buckets.length - 1 || i === Math.floor(buckets.length / 2);
  return (
    <View accessible accessibilityLabel={`Chart: ${buckets.map((b) => `${b.label} ${b.n}`).join(", ")}`}>
      <Svg width={W} height={H}>
        {[0.25, 0.5, 0.75].map((f) => (
          <Line key={f} x1={0} x2={W} y1={10 + (H - 20) * f} y2={10 + (H - 20) * f} stroke={C.hair} strokeWidth={1} />
        ))}
        <Polyline points={pts} fill="none" stroke={C.orange} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {buckets.length <= 14
          ? buckets.map((b, i) => <Circle key={i} cx={x(i)} cy={y(b.n)} r={i === buckets.length - 1 ? 5 : 4} fill={i === buckets.length - 1 ? C.orange : "#fff"} stroke={i === buckets.length - 1 ? "#fff" : C.orange} strokeWidth={2} />)
          : null}
      </Svg>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
        {buckets.map((b, i) => (showLabel(i) ? <Text key={i} style={{ fontSize: 11, color: i === buckets.length - 1 ? C.ink : C.muted, fontWeight: i === buckets.length - 1 ? "700" : "400" }}>{b.label}</Text> : null))}
      </View>
    </View>
  );
}
