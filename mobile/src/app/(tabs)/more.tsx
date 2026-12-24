import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { router, type Href } from "expo-router";
import { Alert, Platform, Pressable, Text, View } from "react-native";
import { Avatar, Card, CountBadge, Muted, Screen, type IconName } from "../../components/ui";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";

export default function More() {
  const { me, badges, signOut } = useSession();
  const items: { href: Href; label: string; icon: IconName; count?: number }[] = [
    { href: "/notifications", label: "Notifications", icon: "notifications-outline", count: badges.notifications },
    { href: "/content", label: "Content Calendar", icon: "calendar-outline" },
    { href: "/attendance", label: "Attendance", icon: "checkmark-done-outline" },
  ];

  function confirmLogout() {
    if (Platform.OS === "web") return void signOut();
    Alert.alert("Log out?", "You'll need a new sign-in code to come back.", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: () => void signOut() },
    ]);
  }

  return (
    <Screen>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Avatar name={me?.name ?? ""} color={me?.teamColor} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: "600", color: C.ink }}>{me?.name}</Text>
          <Muted>{me?.teamName}</Muted>
          <Muted size={12.5}>{me?.email}</Muted>
        </View>
      </Card>
      <Card style={{ padding: 6, gap: 0 }}>
        {items.map((it) => (
          <Row key={it.label} icon={it.icon} label={it.label} onPress={() => router.push(it.href)} right={<CountBadge n={it.count ?? 0} />} />
        ))}
      </Card>
      <Card style={{ padding: 6, gap: 0 }}>
        <Row icon="log-out-outline" label="Log out" danger onPress={confirmLogout} />
      </Card>
      <Muted size={12} style={{ textAlign: "center" }}>
        Workspace EC4U · v{Constants.expoConfig?.version}
      </Muted>
    </Screen>
  );
}

function Row({ icon, label, onPress, right, danger }: { icon: IconName; label: string; onPress: () => void; right?: React.ReactNode; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 54, paddingHorizontal: 12, borderRadius: 14 }, pressed && { backgroundColor: "#f1f5f9" }]}>
      <Ionicons name={icon} size={22} color={danger ? C.danger : C.ink2} />
      <Text style={{ flex: 1, fontSize: 16, color: danger ? C.danger : C.ink }}>{label}</Text>
      {right}
      {danger ? null : <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />}
    </Pressable>
  );
}
