import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { Avatar, Screen } from "../../components/ui";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";
import { listTime } from "../../lib/time";
import type { Message, Room } from "../../lib/types";
import { useLoad } from "../../lib/useLoad";

export type RoomsReply = { rooms: Room[]; unread: Record<string, number>; last: Record<string, Message>; names: Record<string, string> };

/** Chat list, WhatsApp style: team chat first, then recent conversations, then everyone A–Z. */
export default function ChatList() {
  const { me, refreshBadges } = useSession();
  const { data, error, loading, refreshing, refresh, reload } = useLoad<RoomsReply>("/chat/rooms");

  // Refresh the list every 10 s while it's on screen.
  useFocusEffect(
    useCallback(() => {
      void refreshBadges();
      const t = setInterval(() => reload(), 10_000);
      return () => clearInterval(t);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const rooms = useMemo(() => {
    if (!data) return [];
    return [...data.rooms].sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "team" ? -1 : 1;
      const la = data.last[a.id]?.at ?? "";
      const lb = data.last[b.id]?.at ?? "";
      return la === lb ? a.title.localeCompare(b.title) : lb.localeCompare(la);
    });
  }, [data]);

  return (
    <Screen loading={loading && !data} error={error} refreshing={refreshing} onRefresh={refresh} pad={false}>
      <View style={{ backgroundColor: C.surface }}>
        {rooms.map((r) => {
          const lm = data!.last[r.id];
          const n = data!.unread[r.id] ?? 0;
          const preview = lm ? `${lm.from === me?.id ? "You: " : r.kind === "team" ? `${(data!.names[lm.from] ?? "").split(" ")[0]}: ` : ""}${lm.text}` : r.subtitle;
          return (
            <Pressable
              key={r.id}
              onPress={() => router.push({ pathname: "/chat/[room]", params: { room: r.id, title: r.title, color: r.color, kind: r.kind, subtitle: r.subtitle } })}
              accessibilityRole="button"
              accessibilityLabel={`${r.title}${n ? `, ${n} unread` : ""}`}
              style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, paddingLeft: 16 }, pressed && { backgroundColor: "#f1f5f9" }]}
            >
              <Avatar name={r.title} color={r.color} size={50} />
              <View style={{ flex: 1, minHeight: 74, justifyContent: "center", gap: 3, paddingRight: 16, borderBottomWidth: 1, borderBottomColor: C.hair }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ flex: 1, fontSize: 16.5, fontWeight: "600", color: C.ink }} numberOfLines={1}>
                    {r.title}
                  </Text>
                  {lm ? <Text style={{ fontSize: 12.5, color: n ? C.wa : C.muted, fontWeight: n ? "600" : "400" }}>{listTime(lm.at)}</Text> : null}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ flex: 1, fontSize: 14, color: n ? C.ink2 : C.muted }} numberOfLines={1}>
                    {preview}
                  </Text>
                  {n ? (
                    <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: "#25d366", alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}>{n > 99 ? "99+" : n}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ textAlign: "center", color: C.muted, fontSize: 12.5, padding: 16 }}>Messages disappear after 20 hours</Text>
    </Screen>
  );
}
