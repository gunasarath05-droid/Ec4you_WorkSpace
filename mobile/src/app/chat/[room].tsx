import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "../../components/Icon";
import { Avatar, Gradient, RoundButton } from "../../components/ui";
import { api } from "../../lib/api";
import { setOpenRoom } from "../../lib/push";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";
import { formatTime } from "../../lib/time";
import type { Message } from "../../lib/types";

const POLL_MS = 3_000;

/** One conversation: WhatsApp-style bubbles, polled every 3 s while open. */
export default function ChatRoom() {
  const { room, title, color, kind, subtitle } = useLocalSearchParams<{ room: string; title: string; color: string; kind: string; subtitle: string }>();
  const { me, refreshBadges } = useSession();
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<Message[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<FlatList<Message>>(null);
  const newest = useRef<string | undefined>(undefined);

  const poll = useCallback(async () => {
    try {
      const q = new URLSearchParams({ room, read: "1", ...(newest.current ? { after: newest.current } : {}) });
      const r = await api<{ messages: Message[] }>(`/api/chat?${q}`, { base: "root" });
      if (r.messages.length) {
        newest.current = r.messages[r.messages.length - 1]!.at;
        setMessages((m) => {
          const seen = new Set(m.map((x) => x.id));
          return [...m, ...r.messages.filter((x) => !seen.has(x.id))];
        });
      }
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [room]);

  useEffect(() => {
    void poll().then(refreshBadges);
    api<{ names: Record<string, string> }>("/chat/rooms").then((r) => setNames(r.names)).catch(() => {});
    const t = setInterval(poll, POLL_MS);
    return () => clearInterval(t);
  }, [poll, refreshBadges]);

  // No phone pop-ups for this room while it's open.
  useEffect(() => {
    setOpenRoom(room);
    return () => setOpenRoom(null);
  }, [room]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const r = await api<{ message: Message }>("/api/chat", { base: "root", body: { room, text: body } });
      setMessages((m) => (m.some((x) => x.id === r.message.id) ? m : [...m, r.message]));
      newest.current = r.message.at;
      setText("");
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 20, backgroundColor: C.bg }}>
        <RoundButton icon="back" label="Back to chats" onPress={() => router.back()} />
        <Avatar name={title ?? ""} color={color} size={44} square />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: "700", color: C.ink }} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          <Text style={{ fontSize: 12.5, color: C.muted }} numberOfLines={1}>
            {kind === "team" ? "Everyone in your team" : subtitle}
          </Text>
        </View>
      </View>

      <FlatList
        ref={list}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 10, gap: 6, flexGrow: 1 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<Text style={{ textAlign: "center", color: C.muted, marginTop: 40 }}>No messages in the last 20 hours. Say hi!</Text>}
        renderItem={({ item: m, index }) => {
          const mine = m.from === me?.id;
          const showName = !mine && kind === "team" && messages[index - 1]?.from !== m.from;
          return (
            <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "82%", marginTop: showName ? 8 : 0 }}>
              <View
                style={{
                  backgroundColor: mine ? undefined : C.surface,
                  borderRadius: 22,
                  borderBottomRightRadius: mine ? 6 : 22,
                  borderBottomLeftRadius: mine ? 22 : 6,
                  overflow: "hidden",
                  shadowColor: "#1F2330",
                  shadowOpacity: 0.06,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 3 },
                  elevation: 1,
                }}
              >
                {mine ? (
                  <Gradient style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8 }}>
                    <Text style={{ fontSize: 15.5, color: "#fff", lineHeight: 21 }}>{m.text}</Text>
                    <Text style={{ alignSelf: "flex-end", fontSize: 11, color: "rgba(255,255,255,0.85)", marginTop: 2 }}>{formatTime(m.at)}</Text>
                  </Gradient>
                ) : (
                  <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8 }}>
                    {showName ? <Text style={{ color: C.orangeInk, fontSize: 12.5, fontWeight: "700", marginBottom: 2 }}>{names[m.from] ?? "Someone"}</Text> : null}
                    <Text style={{ fontSize: 15.5, color: C.ink, lineHeight: 21 }}>{m.text}</Text>
                    <Text style={{ alignSelf: "flex-end", fontSize: 11, color: C.muted, marginTop: 2 }}>{formatTime(m.at)}</Text>
                  </View>
                )}
              </View>
            </View>
          );
        }}
      />

      {error ? <Text style={{ color: C.danger, paddingHorizontal: 14, paddingBottom: 4 }}>{error}</Text> : null}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 10) }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={`Message ${kind === "team" ? title : (title ?? "").split(" ")[0]}`}
          placeholderTextColor={C.faint}
          multiline
          maxLength={1000}
          accessibilityLabel="Message"
          style={{ flex: 1, minHeight: 52, maxHeight: 130, backgroundColor: C.surface, borderRadius: 26, paddingHorizontal: 20, paddingTop: 15, paddingBottom: 15, fontSize: 16, color: C.ink, shadowColor: "#1F2330", shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 }}
        />
        <Pressable onPress={send} disabled={!text.trim() || sending} accessibilityRole="button" accessibilityLabel="Send" style={{ opacity: !text.trim() || sending ? 0.5 : 1 }}>
          <Gradient style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" }}>
            <Icon name="send" size={22} color="#fff" />
          </Gradient>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
