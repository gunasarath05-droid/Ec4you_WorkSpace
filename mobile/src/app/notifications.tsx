import { router } from "expo-router";
import { useEffect } from "react";
import { Text, View } from "react-native";
import type { IconName } from "../components/Icon";
import { Card, Empty, Header, IconTile, Muted, Screen, Section } from "../components/ui";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { C } from "../lib/theme";
import { dateKey, listTime } from "../lib/time";
import type { Notification } from "../lib/types";
import { useLoad } from "../lib/useLoad";

const KIND: Record<string, IconName> = {
  reminder: "bell",
  task_edited: "edit",
  task_deleted: "close",
  attendance_set: "attendance",
  holiday: "holiday",
};

export default function Notifications() {
  const { refreshBadges } = useSession();
  const { data, error, loading } = useLoad<{ notifications: Notification[] }>("/notifications");
  const items = data?.notifications ?? [];
  const today = dateKey();
  const groups = [
    { label: "Today", list: items.filter((n) => dateKey(new Date(n.createdAt)) === today) },
    { label: "Earlier", list: items.filter((n) => dateKey(new Date(n.createdAt)) !== today) },
  ].filter((g) => g.list.length);

  // Opening the list marks everything read (like the website).
  useEffect(() => {
    if (data && items.some((n) => !n.readAt)) api("/notifications/read", { method: "POST" }).then(refreshBadges).catch(() => {});
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Notifications" back={() => router.back()} />
      <Screen loading={loading && !data} error={error}>
        {items.length === 0 && data ? <Empty icon="bell" text="No notifications yet. Reminders, holidays and changes made by an Admin show up here." /> : null}
        {groups.map((g) => (
          <View key={g.label} style={{ gap: 12 }}>
            <Section>{g.label}</Section>
            {g.list.map((n) => (
              <Card key={n.id} style={[{ flexDirection: "row", gap: 14, alignItems: "flex-start" }, !n.readAt && { borderWidth: 1.5, borderColor: C.orangeLine }]}>
                <IconTile icon={KIND[n.kind] ?? "bell"} solid={n.kind === "reminder"} />
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: C.ink }}>{n.title}</Text>
                    <Muted size={12}>{listTime(n.createdAt)}</Muted>
                  </View>
                  {n.body ? <Muted size={13.5}>{n.body}</Muted> : null}
                </View>
              </Card>
            ))}
          </View>
        ))}
      </Screen>
    </View>
  );
}
