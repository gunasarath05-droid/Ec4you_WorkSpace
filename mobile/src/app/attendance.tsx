import { useState } from "react";
import { Alert, Platform, Pressable, Text, View } from "react-native";
import { MonthGrid } from "../components/MonthGrid";
import { Banner, Button, Card, Field, H, IconButton, Muted, Screen, Segmented, Sheet } from "../components/ui";
import { api } from "../lib/api";
import { ATT_TONE, C } from "../lib/theme";
import { dateKey, formatDate, monthLabel, shiftMonth } from "../lib/time";
import type { Day, Holiday, Leave } from "../lib/types";
import { useLoad } from "../lib/useLoad";

type Reply = { month: string; today: string; days: Day[]; summary: Record<string, number>; leaves: Leave[]; holidays: Holiday[]; leaveRange: { min: string; max: string } };
const KEY = ["Present", "Half day", "Leave", "Not updated", "Holiday"] as const;

export default function Attendance() {
  const [month, setMonth] = useState(dateKey().slice(0, 7));
  const { data, error, loading, refreshing, refresh, reload } = useLoad<Reply>(`/attendance?month=${month}`);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const byDay = new Map((data?.days ?? []).map((d) => [d.date, d]));
  const sum = data?.summary;
  const today = data?.today ?? dateKey();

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

  return (
    <View style={{ flex: 1 }}>
      <Screen loading={loading && !data} error={error} refreshing={refreshing} onRefresh={refresh}>
        <Button title="Apply leave" icon="airplane-outline" onPress={() => setLeaveOpen(true)} />
        {sum ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Stat label="Present" value={sum.Present ?? 0} note={`of ${sum["Working days"] ?? 0} working days`} color={C.green} />
            <Stat label="Leave" value={(sum.Leave ?? 0) + (sum["Half day"] ?? 0) / 2} note={`${sum.Leave ?? 0} full · ${sum["Half day"] ?? 0} half`} color={C.blueInk} />
            <Stat label="Not updated" value={(sum["Not updated"] ?? 0) + (sum.Absent ?? 0)} note={sum.Absent ? `${sum.Absent} marked absent` : "no update or leave"} color="#b45309" />
            <Stat label="Holidays" value={sum.Holiday ?? 0} note="this month" color={C.blueInk} />
          </View>
        ) : null}

        <Card>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <IconButton icon="chevron-back" label="Previous month" onPress={() => setMonth((m) => shiftMonth(m, -1))} />
            <H size={17} style={{ flex: 1, textAlign: "center" }}>
              {monthLabel(month)}
            </H>
            <IconButton icon="chevron-forward" label="Next month" onPress={() => setMonth((m) => shiftMonth(m, 1))} />
          </View>
          <MonthGrid month={month} tone={(d) => { const st = byDay.get(d)?.status; return st ? ATT_TONE[st] : undefined; }} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {KEY.map((k) => (
              <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: ATT_TONE[k]!.bg }} />
                <Muted>{k}</Muted>
              </View>
            ))}
          </View>
        </Card>

        <Card>
          <H size={17}>My leaves</H>
          {(data?.leaves ?? []).filter((l) => l.date >= today).length === 0 ? <Muted>No upcoming leave.</Muted> : null}
          {(data?.leaves ?? []).map((l) => (
            <View key={l.date} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, color: C.ink, fontWeight: "500" }}>
                  {formatDate(l.date, true)} · {l.kind === "half" ? "Half day" : "Full day"}
                </Text>
                {l.reason ? <Muted>{l.reason}</Muted> : null}
              </View>
              {l.date >= today ? (
                <Pressable onPress={() => cancel(l)} accessibilityRole="button" accessibilityLabel={`Cancel leave on ${formatDate(l.date, true)}`} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
                  <Text style={{ color: C.danger, fontWeight: "600" }}>Cancel</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          <H size={17} style={{ marginTop: 6 }}>
            Upcoming holidays
          </H>
          {(data?.holidays ?? []).length === 0 ? <Muted>None in the next 3 months.</Muted> : null}
          {(data?.holidays ?? []).map((h) => (
            <View key={h.date}>
              <Text style={{ fontSize: 15, color: C.ink, fontWeight: "500" }}>{h.name}</Text>
              <Muted>{formatDate(h.date, true)}</Muted>
            </View>
          ))}
        </Card>
      </Screen>
      {data ? <LeaveSheet open={leaveOpen} onClose={() => setLeaveOpen(false)} range={data.leaveRange} onSaved={reload} /> : null}
    </View>
  );
}

function LeaveSheet({ open, onClose, range, onSaved }: { open: boolean; onClose: () => void; range: { min: string; max: string }; onSaved: () => void }) {
  const today = dateKey();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [date, setDate] = useState(today);
  const [kind, setKind] = useState<"full" | "half">("full");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
    <Sheet
      visible={open}
      onClose={onClose}
      title="Apply leave"
      footer={
        <>
          <Button title="Cancel" kind="secondary" onPress={onClose} style={{ flex: 1 }} />
          <Button title="Save leave" onPress={save} busy={busy} style={{ flex: 1 }} />
        </>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <IconButton icon="chevron-back" label="Previous month" onPress={() => setMonth((m) => shiftMonth(m, -1))} />
        <Text style={{ flex: 1, textAlign: "center", fontWeight: "600", fontSize: 16, color: C.ink }}>{monthLabel(month)}</Text>
        <IconButton icon="chevron-forward" label="Next month" onPress={() => setMonth((m) => shiftMonth(m, 1))} />
      </View>
      <MonthGrid month={month} selected={date} onPress={setDate} enabled={(d) => d >= range.min && d <= range.max} />
      <Muted>Selected: {formatDate(date, true)} · Sundays and holidays are already off. You can add a leave up to 7 days back.</Muted>
      <Segmented label="Leave type" value={kind} onChange={setKind} options={[{ value: "full", label: "Full day" }, { value: "half", label: "Half day" }]} />
      <Field label="Reason" optional value={reason} onChangeText={setReason} placeholder="e.g. Doctor appointment" maxLength={200} />
      {error ? <Banner text={error} /> : null}
    </Sheet>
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
