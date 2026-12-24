import type { BottomTabBarProps } from "expo-router/tabs";
import { Tabs } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "../../components/Icon";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: "Today", icon: "today" },
  team: { label: "Team", icon: "team" },
  self: { label: "My report", icon: "report" },
  chat: { label: "Chat", icon: "chat" },
  more: { label: "More", icon: "more" },
};

/** Tab bar from the design: white, rounded top, active tab = orange icon in a soft orange pill. */
function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { badges } = useSession();
  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor: C.surface,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingTop: 10,
        paddingBottom: Math.max(insets.bottom, 10),
        paddingHorizontal: 8,
        shadowColor: "#1F2330",
        shadowOpacity: 0.08,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: -4 },
        elevation: 12,
      }}
    >
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const on = state.index === i;
        const count = route.name === "chat" ? badges.chat : 0;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={count ? `${tab.label}, ${count} unread` : tab.label}
            onPress={() => {
              const e = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!on && !e.defaultPrevented) navigateToTab(route.key);
            }}
            style={{ flex: 1, alignItems: "center", gap: 4, minHeight: 48 }}
          >
            <View style={{ width: 48, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: on ? C.orangeSoft : "transparent" }}>
              <Icon name={tab.icon} size={24} tone={on ? "active" : "muted"} />
              {count ? (
                <View style={{ position: "absolute", top: -2, right: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.orange, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: C.surface }}>
                  <Text style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}>{count > 99 ? "99+" : count}</Text>
                </View>
              ) : null}
            </View>
            <Text style={{ fontSize: 11.5, fontWeight: on ? "700" : "500", color: on ? C.orangeInk : C.muted }}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="team" />
      <Tabs.Screen name="self" />
      <Tabs.Screen name="chat" />
      <Tabs.Screen name="more" />
    </Tabs>
  );
}
