import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Bell } from "../../components/Bell";
import { Icon } from "../../components/Icon";
import { Avatar, Card, CountBadge, Gradient, Header, Muted, RoundButton, Screen, SearchBox } from "../../components/ui";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";
import { listTime } from "../../lib/time";
import type { Message, Room } from "../../lib/types";
import { useLoad } from "../../lib/useLoad";

export type RoomsReply = { rooms: Room[]; unread: Record<string, number>; last: Record<string, Message>; names: Record<string, string> };

/** Chat list: team chat first (dark card), then recent conversations, then everyone A–Z. */
export default function ChatList() {
  const { me, refreshBadges } = useSession();
  const { data, error, loading, reload } = useLoad<RoomsReply>("/chat/rooms");
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");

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
    const needle = q.trim().toLowerCase();
    return [...data.rooms]
      .filter((r) => !needle || r.title.toLowerCase().includes(needle))
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "team" ? -1 : 1;
        const la = data.last[a.id]?.at ?? "";
        const lb = data.last[b.id]?.at ?? "";
        return la === lb ? a.title.localeCompare(b.title) : lb.localeCompare(la);
      });
  }, [data, q]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header
        title="Chat"
        left={<Bell />}
        right={
          <RoundButton
            icon={searching ? "close" : "search"}
            label={searching ? "Close search" : "Search people"}
            onPress={() => {
              if (searching) setQ("");
              setSearching(!searching);
            }}
          />
        }
      />
      <Screen loading={loading && !data} error={error}>
        {searching ? <SearchBox label="Search people" value={q} onChangeText={setQ} placeholder="Search a name" autoFocus /> : null}
        {rooms.map((r) => {
          const lm = data!.last[r.id];
          const n = data!.unread[r.id] ?? 0;
          const team = r.kind === "team";
          const preview = lm ? `${lm.from === me?.id ? "You: " : team ? `${(data!.names[lm.from] ?? "").split(" ")[0]}: ` : ""}${lm.text}` : team ? "Everyone in your team" : r.subtitle;
          return (
            <Pressable
              key={r.id}
              onPress={() => router.push({ pathname: "/chat/[room]", params: { room: r.id, title: r.title, color: r.color, kind: r.kind, subtitle: r.subtitle } })}
              accessibilityRole="button"
              accessibilityLabel={`${r.title}${n ? `, ${n} unread` : ""}`}
            >
              {({ pressed }) => (
                <Card dark={team} style={[{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 }, pressed && { opacity: 0.85 }]}>
                  {team ? (
                    <Gradient style={{ width: 50, height: 50, borderRadius: 16, alignItems: "center", justifyContent: "center" }}>
                      <Icon name="reminder" size={26} color="#fff" />
                    </Gradient>
                  ) : (
                    <Avatar name={r.title} color={r.color} size={50} square />
                  )}
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ flex: 1, fontSize: 16, fontWeight: "700", color: team ? "#fff" : C.ink }} numberOfLines={1}>
                        {r.title}
                      </Text>
                      {lm ? <Text style={{ fontSize: 12, color: n ? C.orange : team ? "#C9CBD3" : C.muted, fontWeight: n ? "700" : "400" }}>{listTime(lm.at)}</Text> : null}
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ flex: 1, fontSize: 13.5, color: team ? "#C9CBD3" : n ? C.ink2 : C.muted }} numberOfLines={1}>
                        {preview}
                      </Text>
                      <CountBadge n={n} />
                    </View>
                  </View>
                </Card>
              )}
            </Pressable>
          );
        })}
        {data && rooms.length === 0 ? <Muted style={{ textAlign: "center", marginTop: 20 }}>No one matches “{q}”.</Muted> : null}
        <Muted size={12.5} style={{ textAlign: "center", paddingVertical: 8 }}>
          Messages disappear after 20 hours
        </Muted>
      </Screen>
    </View>
  );
}
