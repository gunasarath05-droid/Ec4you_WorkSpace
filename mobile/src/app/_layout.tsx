import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";
import { SessionProvider, useSession } from "../lib/session";
import { C } from "../lib/theme";

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <RootStack />
    </SessionProvider>
  );
}

function RootStack() {
  const { ready, me } = useSession();
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg }}>
        <ActivityIndicator size="large" color={C.orange} />
      </View>
    );
  }
  // Every screen draws its own header (components/ui Header), so the native one is off.
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Protected guard={!me}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(me)}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="new-task" options={{ presentation: "modal" }} />
        <Stack.Screen name="chat/[room]" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="content" />
        <Stack.Screen name="attendance" />
        <Stack.Protected guard={Boolean(me?.isAdmin)}>
          <Stack.Screen name="admin/dashboard" />
          <Stack.Screen name="admin/members" />
          <Stack.Screen name="admin/clients" />
          <Stack.Screen name="admin/holidays" />
        </Stack.Protected>
      </Stack.Protected>
    </Stack>
  );
}
