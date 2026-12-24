import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "../../components/ui";
import { api } from "../../lib/api";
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
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: C.waBg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 6, backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back to chats" hitSlop={8} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="chevron-back" size={26} color={C.ink} />
        </Pressable>
        <Avatar name={title ?? ""} color={color} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: "600", color: C.ink }} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          <Text style={{ fontSize: 13, color: C.muted }} numberOfLines={1}>
            {kind === "team" ? "Everyone in your team" : subtitle}
          </Text>
        </View>
      </View>

      <FlatList
        ref={list}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 10, gap: 4, flexGrow: 1 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<Text style={{ textAlign: "center", color: C.muted, marginTop: 40 }}>No messages in the last 20 hours. Say hi!</Text>}
        renderItem={({ item: m, index }) => {
          const mine = m.from === me?.id;
          const showName = !mine && kind === "team" && messages[index - 1]?.from !== m.from;
          return (
            <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "85%", marginTop: showName ? 6 : 0 }}>
              {showName ? <Text style={{ color: C.wa, fontSize: 12.5, fontWeight: "600", marginLeft: 4, marginBottom: 2 }}>{names[m.from] ?? "Someone"}</Text> : null}
              <View
                style={{
                  backgroundColor: mine ? C.waBubble : C.surface,
                  borderRadius: 10,
                  borderBottomRightRadius: mine ? 2 : 10,
                  borderBottomLeftRadius: mine ? 10 : 2,
                  paddingHorizontal: 10,
                  paddingTop: 6,
                  paddingBottom: 5,
                  elevation: 1,
                  shadowColor: "#0b141a",
                  shadowOpacity: 0.12,
                  shadowRadius: 1,
                  shadowOffset: { width: 0, height: 1 },
                }}
              >
                <Text style={{ fontSize: 15.5, color: "#111b21", lineHeight: 21 }}>{m.text}</Text>
                <Text style={{ alignSelf: "flex-end", fontSize: 11, color: "#667781", marginTop: 1 }}>{formatTime(m.at)}</Text>
              </View>
            </View>
          );
        }}
      />

      {error ? <Text style={{ color: C.danger, paddingHorizontal: 14, paddingBottom: 4 }}>{error}</Text> : null}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 8, paddingBottom: Math.max(insets.bottom, 8) }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={`Message ${kind === "team" ? title : (title ?? "").split(" ")[0]}`}
          placeholderTextColor="#94a3b8"
          multiline
          maxLength={1000}
          accessibilityLabel="Message"
          style={{ flex: 1, minHeight: 48, maxHeight: 130, backgroundColor: C.surface, borderRadius: 24, paddingHorizontal: 18, paddingTop: 13, paddingBottom: 13, fontSize: 16, color: C.ink }}
        />
        <Pressable onPress={send} disabled={!text.trim() || sending} accessibilityRole="button" accessibilityLabel="Send" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.wa, alignItems: "center", justifyContent: "center", opacity: !text.trim() || sending ? 0.5 : 1 }}>
          <Ionicons name="send" size={20} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
