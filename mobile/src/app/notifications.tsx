import { useEffect } from "react";
import { Text, View } from "react-native";
import { Card, Empty, Muted, Pill, Screen } from "../components/ui";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { C } from "../lib/theme";
import { formatDate, formatTime } from "../lib/time";
import type { Notification } from "../lib/types";
import { useLoad } from "../lib/useLoad";

const KIND: Record<string, { label: string; bg: string; fg: string }> = {
  reminder: { label: "Reminder", bg: "#fef3c7", fg: "#92400e" },
  task_edited: { label: "Task edited", bg: "#dbeafe", fg: "#1e40af" },
  task_deleted: { label: "Task deleted", bg: "#fee2e2", fg: "#991b1b" },
  attendance_set: { label: "Attendance", bg: "#ede9fe", fg: "#5b21b6" },
  holiday: { label: "Holiday", bg: "#ffedd5", fg: "#c2410c" },
};

export default function Notifications() {
  const { refreshBadges } = useSession();
  const { data, error, loading, refreshing, refresh } = useLoad<{ notifications: Notification[] }>("/notifications");
  const items = data?.notifications ?? [];

  // Opening the list marks everything read (like the website).
  useEffect(() => {
    if (data && items.some((n) => !n.readAt)) api("/notifications/read", { method: "POST" }).then(refreshBadges).catch(() => {});
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Screen loading={loading && !data} error={error} refreshing={refreshing} onRefresh={refresh}>
      {items.length === 0 && data ? <Empty icon="notifications-outline" text="No notifications yet. Reminders, holidays and changes made by an Admin show up here." /> : null}
      {items.map((n) => {
        const k = KIND[n.kind] ?? { label: n.kind, bg: "#f1f5f9", fg: C.ink2 };
        return (
          <Card key={n.id} style={[{ gap: 6 }, !n.readAt && { borderColor: "#fdd5c2", backgroundColor: "#fff8f4" }]}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Pill text={k.label} bg={k.bg} fg={k.fg} />
              </View>
              <Muted size={12.5}>
                {formatDate(n.createdAt)} · {formatTime(n.createdAt)}
              </Muted>
            </View>
            <Text style={{ fontSize: 15.5, fontWeight: "600", color: C.ink }}>{n.title}</Text>
            {n.body ? <Muted size={14}>{n.body}</Muted> : null}
          </Card>
        );
      })}
    </Screen>
  );
}
