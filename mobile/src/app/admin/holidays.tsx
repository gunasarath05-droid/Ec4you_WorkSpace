import { router } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Text, View } from "react-native";
import { AdminGate, useAdminExpired } from "../../components/AdminGate";
import { MonthGrid } from "../../components/MonthGrid";
import { Banner, Button, Card, Empty, Field, Header, IconButton, Muted, RoundButton, Screen, Section, Sheet } from "../../components/ui";
import { api } from "../../lib/api";
import { C } from "../../lib/theme";
import { dateKey, dayParts, formatDate, monthLabel, shiftDateKey, shiftMonth, shortDate, weekday } from "../../lib/time";
import type { Holiday } from "../../lib/types";
import { useLoad } from "../../lib/useLoad";

export default function AdminHolidays() {
  return (
    <AdminGate title="Holidays">
      <AdminHolidaysScreen />
    </AdminGate>
  );
}

function AdminHolidaysScreen() {
  const { data, error, status, loading, reload } = useLoad<{ today: string; holidays: Holiday[] }>("/admin/holidays");
  useAdminExpired(status);
  const [adding, setAdding] = useState(false);
  const today = data?.today ?? dateKey();
  const upcoming = (data?.holidays ?? []).filter((h) => h.date >= today);
  const next = upcoming[0];
  const byYear = new Map<string, Holiday[]>();
  for (const h of upcoming) byYear.set(h.date.slice(0, 4), [...(byYear.get(h.date.slice(0, 4)) ?? []), h]);

  function remove(h: Holiday) {
    const go = async () => {
      try {
        await api(`/admin/holidays/${h.date}`, { method: "DELETE" });
        reload();
      } catch (e) {
        Alert.alert("Couldn't delete", (e as Error).message);
      }
    };
    if (Platform.OS === "web") return void go();
    Alert.alert(`Delete ${h.name}?`, formatDate(h.date, true), [{ text: "Keep it", style: "cancel" }, { text: "Delete", style: "destructive", onPress: go }]);
  }

  const when = (d: string) => (d === today ? "Today" : d === shiftDateKey(today, 1) ? "Tomorrow" : formatDate(d, true));

  return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <Header title="Holidays" back={() => router.back()} right={<RoundButton icon="plus" tone="orange" label="Add holiday" onPress={() => setAdding(true)} />} />
        <Screen loading={loading && !data} error={status === 403 ? undefined : error}>
          {next ? (
            <Card dark style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 18 }}>
              <DateChip date={next.date} solid />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12.5, color: "#C9CBD3" }}>Next holiday</Text>
                <Text style={{ fontSize: 19, fontWeight: "800", color: "#fff" }}>{next.name}</Text>
                <Text style={{ fontSize: 13, fontWeight: "700", color: C.orange2 }}>{when(next.date)}</Text>
              </View>
            </Card>
          ) : null}
          {[...byYear.entries()].map(([year, list]) => (
            <View key={year} style={{ gap: 10 }}>
              <Section>{year}</Section>
              {list.map((h) => (
                <Card key={h.date} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 }}>
                  <DateChip date={h.date} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15.5, fontWeight: "700", color: C.ink }}>{h.name}</Text>
                    <Muted size={12.5}>{formatDate(h.date, true)}</Muted>
                  </View>
                  <IconButton icon="close" label={`Delete ${h.name}`} onPress={() => remove(h)} />
                </Card>
              ))}
            </View>
          ))}
          {data && upcoming.length === 0 ? <Empty icon="holiday" text="No upcoming holidays. Tap + to add one. Everyone gets a notification." /> : null}
        </Screen>
        <AddHoliday open={adding} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />
      </View>
  );
}

function DateChip({ date, solid }: { date: string; solid?: boolean }) {
  const p = dayParts(date);
  return (
    <View style={{ width: 52, paddingVertical: 7, borderRadius: 16, alignItems: "center", backgroundColor: solid ? C.orange : C.soft }}>
      <Text style={{ fontSize: 10.5, fontWeight: "700", color: solid ? "#fff" : C.muted }}>{p.mon}</Text>
      <Text style={{ fontSize: 19, fontWeight: "800", color: solid ? "#fff" : C.ink }}>{p.d}</Text>
    </View>
  );
}

function AddHoliday({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const today = dateKey();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [date, setDate] = useState(() => (weekday(today) === 0 ? shiftDateKey(today, 1) : today));
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api("/admin/holidays", { body: { date, name } });
      setName("");
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={open} onClose={onClose} title="Add holiday" kicker="Everyone gets a notification" footer={<Button title={`Add for ${shortDate(date)}`} onPress={save} busy={busy} disabled={!name.trim()} style={{ flex: 1 }} />}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <IconButton icon="back" label="Previous month" onPress={() => setMonth((m) => shiftMonth(m, -1))} />
        <Text style={{ flex: 1, textAlign: "center", fontWeight: "700", fontSize: 16, color: C.ink }}>{monthLabel(month)}</Text>
        <IconButton icon="chevronRight" label="Next month" onPress={() => setMonth((m) => shiftMonth(m, 1))} />
      </View>
      <MonthGrid month={month} selected={date} onPress={setDate} enabled={(d) => d >= today && weekday(d) !== 0} />
      <Field label="Holiday name" value={name} onChangeText={setName} placeholder="e.g. Pongal" maxLength={60} />
      {error ? <Banner text={error} /> : null}
    </Sheet>
  );
}
