import Ionicons from "@expo/vector-icons/Ionicons";
import { router, Tabs } from "expo-router";
import { Pressable, View } from "react-native";
import { CountBadge } from "../../components/ui";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";

type Icon = keyof typeof Ionicons.glyphMap;
const icon =
  (on: Icon, off: Icon) =>
  ({ color, focused }: { color: import("react-native").ColorValue; focused: boolean }) => <Ionicons name={focused ? on : off} size={24} color={color as string} />;

/** Bell in the top bar of every tab, with the unread count. */
function Bell() {
  const { badges } = useSession();
  return (
    <Pressable onPress={() => router.push("/notifications")} accessibilityRole="button" accessibilityLabel={badges.notifications ? `Notifications, ${badges.notifications} unread` : "Notifications"} hitSlop={8} style={{ marginRight: 12, padding: 6 }}>
      <Ionicons name="notifications-outline" size={24} color={C.ink} />
      {badges.notifications ? (
        <View style={{ position: "absolute", top: 0, right: 0 }}>
          <CountBadge n={badges.notifications} />
        </View>
      ) : null}
    </Pressable>
  );
}

export default function TabLayout() {
  const { badges } = useSession();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: C.blueInk,
        tabBarInactiveTintColor: C.muted,
        tabBarLabelStyle: { fontSize: 11.5, fontWeight: "600" },
        tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.line, height: 64, paddingTop: 6 },
        headerStyle: { backgroundColor: C.surface },
        headerTitleStyle: { color: C.ink, fontWeight: "600", fontSize: 20 },
        headerShadowVisible: false,
        headerRight: () => <Bell />,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", headerTitle: "Morning Meeting", tabBarIcon: icon("sunny", "sunny-outline") }} />
      <Tabs.Screen name="team" options={{ title: "Team Tasks", tabBarIcon: icon("people", "people-outline") }} />
      <Tabs.Screen name="self" options={{ title: "Self Report", headerTitle: "Self Task Report", tabBarIcon: icon("document-text", "document-text-outline") }} />
      <Tabs.Screen name="chat" options={{ title: "Chat", tabBarIcon: icon("chatbubble-ellipses", "chatbubble-ellipses-outline"), tabBarBadge: badges.chat || undefined, tabBarBadgeStyle: { backgroundColor: C.wa, fontSize: 11 } }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon("grid", "grid-outline") }} />
    </Tabs>
  );
}
