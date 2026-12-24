import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { AdminGate, useAdminExpired } from "../../components/AdminGate";
import { Banner, Button, Card, Gradient, Header, Muted, Pill, Screen, Section } from "../../components/ui";
import { api } from "../../lib/api";
import { C } from "../../lib/theme";
import { useLoad } from "../../lib/useLoad";

type TeamRow = { id: string; name: string; color: string; total: number; done: number; pending: string[] };
type Reply = { updates: number; vsYesterday: number; members: number; updated: number; clientsCovered: number; clients: number; teams: TeamRow[] };

export default function AdminDashboard() {
  return (
    <AdminGate title="Dashboard">
      <AdminDashboardScreen />
    </AdminGate>
  );
}

function AdminDashboardScreen() {
  const { data, error, status, loading, reload } = useLoad<Reply>("/admin/dashboard");
  useAdminExpired(status);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  const pct = data && data.members ? Math.round((data.updated / data.members) * 100) : 0;

  async function remind() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ message?: string }>("/admin/reminders", { method: "POST" });
      setMsg({ text: r.message ?? "Reminders sent.", tone: "info" });
      reload();
    } catch (e) {
      setMsg({ text: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <Header title="Dashboard" back={() => router.back()} />
        <Screen loading={loading && !data} error={status === 403 ? undefined : error}>
          {data ? (
            <>
              <Gradient style={{ borderRadius: 28, padding: 20, gap: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: "#fff", fontSize: 24, fontWeight: "800" }}>
                      {data.updated} of {data.members} updated
                    </Text>
                    <Text style={{ color: "#fff", opacity: 0.9, fontSize: 13.5 }}>
                      {data.updates} updates today · {data.vsYesterday >= 0 ? "+" : ""}
                      {data.vsYesterday} vs yesterday
                    </Text>
                  </View>
                  <Text style={{ color: "#fff", fontSize: 30, fontWeight: "800" }}>{pct}%</Text>
                </View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.3)" }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
                  <View style={{ width: `${pct}%`, height: 8, borderRadius: 4, backgroundColor: "#fff" }} />
                </View>
                <Button title="Send today’s reminder" icon="reminder" kind="dark" small busy={busy} onPress={remind} style={{ alignSelf: "flex-start", marginTop: 4 }} />
              </Gradient>
              {msg ? <Banner text={msg.text} tone={msg.tone} /> : null}
              <Muted>
                Clients covered today: {data.clientsCovered} of {data.clients}. Reminders go only to members who haven’t updated, once a day.
              </Muted>
              <Section>Team submission status</Section>
              {data.teams.map((t) => {
                const complete = t.total > 0 && t.done === t.total;
                return (
                  <Card key={t.id} style={[{ gap: 10, paddingVertical: 14 }, !complete && t.total > 0 && { borderWidth: 1.5, borderColor: C.orangeLine }]}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: t.color }} />
                      <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: C.ink }}>{t.name}</Text>
                      <Text style={{ fontSize: 14, fontWeight: "800", color: t.total === 0 ? C.muted : complete ? C.green : C.orangeInk }}>
                        {t.done}/{t.total}
                      </Text>
                    </View>
                    {t.pending.length ? (
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                        {t.pending.map((n) => (
                          <Pill key={n} text={`${n} · not updated`} bg={C.orangeSoft} fg={C.orangeInk} />
                        ))}
                      </View>
                    ) : null}
                  </Card>
                );
              })}
            </>
          ) : null}
        </Screen>
      </View>
  );
}
