import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { Alert, Platform, Pressable, Text, View } from "react-native";
import { Icon, type IconName } from "../../components/Icon";
import { Avatar, Card, Header, IconTile, Muted, Pill, Screen } from "../../components/ui";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";
import { listTime } from "../../lib/time";

/** "v1.1.0", plus when the running over-the-air update was published. */
const VERSION = `v${Constants.expoConfig?.version ?? ""}${!Updates.isEmbeddedLaunch && Updates.createdAt ? ` · ${listTime(Updates.createdAt.toISOString())}` : ""}`;

/** More: profile, shortcuts, the Admin section (admins only) and log out. Notifications live on the bell. */
export default function More() {
  const { me, signOut, adminUnlocked, lockAdmin } = useSession();
  const admin = Boolean(me?.isAdmin);

  function confirmLogout() {
    if (Platform.OS === "web") return void signOut();
    Alert.alert("Log out?", "You'll need a new sign-in code to come back.", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: () => void signOut() },
    ]);
  }

  const tiles: { href: Href; label: string; hint: string; icon: IconName }[] = [
    { href: "/content", label: "Content calendar", hint: "Plan & deliverables", icon: "content" },
    { href: "/attendance", label: "Attendance", hint: "Your month", icon: "attendance" },
    { href: { pathname: "/attendance", params: { leave: "1" } }, label: "Apply leave", hint: "Full or half day", icon: "leave" },
    { href: { pathname: "/attendance", params: { focus: "holidays" } }, label: "Holidays", hint: "Upcoming days off", icon: "holiday" },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="More" />
      <Screen>
        <Card dark style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 18, borderRadius: 26 }}>
          <Avatar name={me?.name ?? ""} size={56} square solid />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 18, fontWeight: "800", color: "#fff" }} numberOfLines={1}>
              {me?.name}
            </Text>
            <Text style={{ fontSize: 13, color: "#C9CBD3" }} numberOfLines={1}>
              {me?.email}
            </Text>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
              <Pill text={me?.teamName ?? ""} bg="rgba(255,255,255,0.14)" fg="#fff" />
              {admin ? <Pill text="Admin access" bg={C.orange} fg="#fff" /> : null}
            </View>
          </View>
        </Card>

        {admin ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            {tiles.slice(0, 3).map((t) => (
              <Pressable key={t.label} onPress={() => router.push(t.href)} accessibilityRole="button" accessibilityLabel={t.label} style={{ flex: 1 }}>
                {({ pressed }) => (
                  <Card style={[{ alignItems: "center", gap: 8, paddingVertical: 16, paddingHorizontal: 8 }, pressed && { opacity: 0.8 }]}>
                    <Icon name={t.icon} size={26} />
                    <Text style={{ fontSize: 13, fontWeight: "600", color: C.ink }} numberOfLines={1}>
                      {t.label.replace("Content calendar", "Content").replace("Apply leave", "Leave")}
                    </Text>
                  </Card>
                )}
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {tiles.map((t) => (
              <Pressable key={t.label} onPress={() => router.push(t.href)} accessibilityRole="button" accessibilityLabel={t.label} style={{ flexBasis: "47%", flexGrow: 1 }}>
                {({ pressed }) => (
                  <Card style={[{ gap: 14, padding: 16, minHeight: 128 }, pressed && { opacity: 0.8 }]}>
                    <IconTile icon={t.icon} />
                    <View>
                      <Text style={{ fontSize: 15, fontWeight: "700", color: C.ink }}>{t.label}</Text>
                      <Muted size={12.5}>{t.hint}</Muted>
                    </View>
                  </Card>
                )}
              </Pressable>
            ))}
          </View>
        )}

        {admin ? (
          <Card style={{ padding: 8, gap: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 6 }}>
              <Icon name="admin" size={22} />
              <Text style={{ flex: 1, fontSize: 16, fontWeight: "800", color: C.ink }}>Admin</Text>
              <Pill text={adminUnlocked ? "Unlocked" : "Only admins see this"} bg={C.orangeSoft} fg={C.orangeInk} />
            </View>
            <Row icon="dashboard" label="Dashboard" hint="Who has updated today" onPress={() => router.push("/admin/dashboard")} />
            <Row icon="team" label="Members" hint="Edit team, block sign-in" onPress={() => router.push("/admin/members")} />
            <Row icon="client" label="Clients" hint="Add, rename, hide" onPress={() => router.push("/admin/clients")} />
            <Row icon="holiday" label="Holidays" hint="Office holidays for everyone" onPress={() => router.push("/admin/holidays")} />
            {adminUnlocked ? <Row icon="close" label="Lock admin" hint="Ask for the password again" onPress={() => void lockAdmin()} /> : null}
          </Card>
        ) : null}

        <Card style={{ padding: 6, gap: 0 }}>
          <Row icon="logout" label="Log out" onPress={confirmLogout} right={<Muted size={12.5}>{VERSION}</Muted>} />
        </Card>
      </Screen>
    </View>
  );
}

function Row({ icon, label, hint, onPress, right }: { icon: IconName; label: string; hint?: string; onPress: () => void; right?: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60, paddingHorizontal: 10, borderRadius: 16 }, pressed && { backgroundColor: C.hair }]}>
      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: C.soft, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={22} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15.5, fontWeight: "600", color: C.ink }}>{label}</Text>
        {hint ? <Muted size={12.5}>{hint}</Muted> : null}
      </View>
      {right ?? (hint ? <Icon name="chevronRight" size={20} tone="muted" /> : null)}
    </Pressable>
  );
}
