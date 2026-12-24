import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Icon } from "../components/Icon";
import { MonthGrid } from "../components/MonthGrid";
import { Banner, Button, Card, Field, Header, IconButton, IconTile, Muted, RoundButton, Screen, Section, Segmented, Sheet } from "../components/ui";
import { api } from "../lib/api";
import { ATT_TONE, C, SHADOW } from "../lib/theme";
import { dateKey, dayParts, formatDate, monthLabel, shiftDateKey, shiftMonth, weekday, shortDate } from "../lib/time";
import type { Day, Holiday, Leave } from "../lib/types";
import { useLoad } from "../lib/useLoad";

type Reply = { month: string; today: string; days: Day[]; summary: Record<string, number>; leaves: Leave[]; holidays: Holiday[]; leaveRange: { min: string; max: string } };
const LEGEND = [
  { label: "Present", bg: C.hair },
  { label: "Leave / half", bg: C.orangeLine },
  { label: "Missed", bg: C.danger },
  { label: "Holiday", bg: C.ink },
];

export default function Attendance() {
  const params = useLocalSearchParams<{ leave?: string; focus?: string }>();
  const [month, setMonth] = useState(dateKey().slice(0, 7));
  const { data, error, loading, reload } = useLoad<Reply>(`/attendance?month=${month}`);
  const [leaveOpen, setLeaveOpen] = useState(params.leave === "1");
  const byDay = new Map((data?.days ?? []).map((d) => [d.date, d]));
  const sum = data?.summary;
  const today = data?.today ?? dateKey();
  const upcomingLeaves = (data?.leaves ?? []).filter((l) => l.date >= today);

  async function cancel(l: Leave) {
    const go = async () => {
      try {
        await api(`/leaves/${l.date}`, { method: "DELETE" });
        reload();
      } catch (e) {
        Alert.alert("Couldn't cancel", (e as Error).message);
      }
    };
    if (Platform.OS === "web") return void go();
    Alert.alert("Cancel leave?", formatDate(l.date, true), [{ text: "Keep it", style: "cancel" }, { text: "Cancel leave", style: "destructive", onPress: go }]);
  }

  const holidaysCard = (
    <Card key="holidays">
      <Section>Upcoming holidays</Section>
      {(data?.holidays ?? []).length === 0 ? <Muted>None in the next 3 months.</Muted> : null}
      {(data?.holidays ?? []).map((h) => (
        <View key={h.date} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <DateChip date={h.date} dark />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, color: C.ink, fontWeight: "700" }}>{h.name}</Text>
            <Muted>{formatDate(h.date, true)}</Muted>
          </View>
        </View>
      ))}
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Attendance" back={() => router.back()} right={<RoundButton icon="plus" tone="orange" label="Apply leave" onPress={() => setLeaveOpen(true)} />} />
      <Screen loading={loading && !data} error={error}>
        {params.focus === "holidays" ? holidaysCard : null}
        {sum ? (
          <Card dark style={{ flexDirection: "row", paddingVertical: 18 }}>
            <Stat value={sum.Present ?? 0} label="Present" />
            <Stat value={sum.Leave ?? 0} label="Leave" color={C.orange2} />
            <Stat value={(sum["Half day"] ?? 0) / 2} label="Half day" />
            <Stat value={(sum["Not updated"] ?? 0) + (sum.Absent ?? 0)} label="Missed" color="#FF8A80" />
          </Card>
        ) : null}

        <Card>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <IconButton icon="back" label="Previous month" onPress={() => setMonth((m) => shiftMonth(m, -1))} />
            <Text style={{ flex: 1, textAlign: "center", fontSize: 16, fontWeight: "700", color: C.ink }}>{monthLabel(month)}</Text>
            <IconButton icon="chevronRight" label="Next month" onPress={() => setMonth((m) => shiftMonth(m, 1))} />
          </View>
          <MonthGrid
            month={month}
            tone={(d) => {
              const st = byDay.get(d)?.status;
              return st ? ATT_TONE[st] : undefined;
            }}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, justifyContent: "center" }}>
            {LEGEND.map((k) => (
              <View key={k.label} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: k.bg }} />
                <Muted size={12}>{k.label}</Muted>
              </View>
            ))}
          </View>
        </Card>

        <Card>
          <Section>My leaves</Section>
          {upcomingLeaves.length === 0 ? <Muted>No upcoming leave. Tap + to apply.</Muted> : null}
          {upcomingLeaves.map((l) => (
            <View key={l.date} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <DateChip date={l.date} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, color: C.ink, fontWeight: "700" }}>{l.kind === "half" ? "Half day" : "Full day"}</Text>
                <Muted lines={1}>{l.reason || formatDate(l.date, true)}</Muted>
              </View>
              <Pressable onPress={() => cancel(l)} accessibilityRole="button" accessibilityLabel={`Cancel leave on ${formatDate(l.date, true)}`} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
                <Text style={{ color: C.danger, fontWeight: "700" }}>Cancel</Text>
              </Pressable>
            </View>
          ))}
        </Card>
        {params.focus === "holidays" ? null : holidaysCard}
      </Screen>
      {data ? <LeaveSheet open={leaveOpen} onClose={() => setLeaveOpen(false)} range={data.leaveRange} holidays={data.holidays} onSaved={reload} /> : null}
    </View>
  );
}

function Stat({ value, label, color = "#fff" }: { value: number; label: string; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: "flex-start", paddingHorizontal: 4 }}>
      <Text style={{ fontSize: 24, fontWeight: "800", color }}>{value}</Text>
      <Text style={{ fontSize: 12, color: "#C9CBD3" }}>{label}</Text>
    </View>
  );
}

function DateChip({ date, dark }: { date: string; dark?: boolean }) {
  const p = dayParts(date);
  return (
    <View style={{ width: 50, paddingVertical: 6, borderRadius: 14, alignItems: "center", backgroundColor: dark ? C.ink : C.orangeSoft }}>
      <Text style={{ fontSize: 10.5, fontWeight: "700", color: dark ? C.orange2 : C.orangeInk }}>{p.mon}</Text>
      <Text style={{ fontSize: 18, fontWeight: "800", color: dark ? "#fff" : C.ink }}>{p.d}</Text>
    </View>
  );
}

function LeaveSheet({ open, onClose, range, holidays, onSaved }: { open: boolean; onClose: () => void; range: { min: string; max: string }; holidays: Holiday[]; onSaved: () => void }) {
  const today = dateKey();
  const [date, setDate] = useState(() => nextWorkday(today, holidays));
  const [month, setMonth] = useState(today.slice(0, 7));
  const [showMonth, setShowMonth] = useState(false);
  const [kind, setKind] = useState<"full" | "half">("full");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const off = new Set(holidays.map((h) => h.date));
  const strip: string[] = [];
  for (let d = today; strip.length < 14 && d <= range.max; d = shiftDateKey(d, 1)) if (weekday(d) !== 0 && !off.has(d)) strip.push(d);

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api("/leaves", { body: { date, kind, reason } });
      onSaved();
      onClose();
      setReason("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={open} onClose={onClose} title="Apply leave" kicker="Up to 7 days back" footer={<Button title={`Apply for ${shortDate(date)}`} onPress={save} busy={busy} style={{ flex: 1 }} />}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <IconTile icon="leave" solid />
        <Muted size={13.5} style={{ flex: 1 }}>
          Sundays and holidays are already off.
        </Muted>
      </View>
      {showMonth ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <IconButton icon="back" label="Previous month" onPress={() => setMonth((m) => shiftMonth(m, -1))} />
            <Text style={{ flex: 1, textAlign: "center", fontWeight: "700", fontSize: 16, color: C.ink }}>{monthLabel(month)}</Text>
            <IconButton icon="chevronRight" label="Next month" onPress={() => setMonth((m) => shiftMonth(m, 1))} />
          </View>
          <MonthGrid month={month} selected={date} onPress={setDate} enabled={(d) => d >= range.min && d <= range.max} />
        </>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 4 }}>
          {strip.map((d) => {
            const on = d === date;
            const p = dayParts(d);
            return (
              <Pressable key={d} onPress={() => setDate(d)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={formatDate(d, true)} style={[dayCell, on ? { backgroundColor: C.ink } : { backgroundColor: C.surface, ...SHADOW }]}>
                <Text style={{ fontSize: 11.5, color: on ? "#C9CBD3" : C.muted }}>{p.wd}</Text>
                <Text style={{ fontSize: 19, fontWeight: "800", color: on ? "#fff" : C.ink }}>{p.d}</Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => setShowMonth(true)} accessibilityRole="button" accessibilityLabel="Pick another date" style={[dayCell, { backgroundColor: C.surface, ...SHADOW }]}>
            <Icon name="attendance" size={22} />
            <Text style={{ fontSize: 11.5, color: C.muted }}>More</Text>
          </Pressable>
        </ScrollView>
      )}
      <Segmented label="Leave type" value={kind} onChange={setKind} options={[{ value: "full", label: "Full day" }, { value: "half", label: "Half day" }]} />
      <Field label="Reason" optional value={reason} onChangeText={setReason} placeholder="e.g. Family function" maxLength={200} />
      {error ? <Banner text={error} /> : null}
    </Sheet>
  );
}

const dayCell = { width: 60, minHeight: 68, borderRadius: 18, alignItems: "center", justifyContent: "center", gap: 2 } as const;

function nextWorkday(from: string, holidays: Holiday[]) {
  const off = new Set(holidays.map((h) => h.date));
  let d = from;
  while (weekday(d) === 0 || off.has(d)) d = shiftDateKey(d, 1);
  return d;
}
