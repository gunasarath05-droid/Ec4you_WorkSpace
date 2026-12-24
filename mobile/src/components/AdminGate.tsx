import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useSession } from "../lib/session";
import { C } from "../lib/theme";
import { Banner, Button, Field, Header, IconTile, Muted } from "./ui";

/** Inside an admin screen: if the server says the unlock expired (403), ask for the password again. */
export function useAdminExpired(status: number) {
  const { lockAdmin } = useSession();
  useEffect(() => {
    if (status === 403) void lockAdmin();
  }, [status, lockAdmin]);
}

/**
 * Admin screens: shows the password unlock first (same ADMIN_PASSWORD as the website).
 * The screen itself only mounts once unlocked, so its data loads with the admin token.
 */
export function AdminGate({ title, children }: { title: string; children: ReactNode }) {
  const { adminUnlocked, unlockAdmin } = useSession();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (adminUnlocked) return <>{children}</>;

  async function unlock() {
    setBusy(true);
    setError("");
    try {
      await unlockAdmin(password);
      setPassword("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={title} back={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", gap: 10, marginTop: 20 }}>
          <IconTile icon="admin" size={64} solid />
          <Text style={{ fontSize: 22, fontWeight: "800", color: C.ink }} accessibilityRole="header">
            Unlock Admin
          </Text>
          <Muted size={14} style={{ textAlign: "center", maxWidth: 300 }}>
            Enter the admin password, same as the website. It stays unlocked on this phone for 12 hours.
          </Muted>
        </View>
        <Field label="Admin password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="off" returnKeyType="go" onSubmitEditing={unlock} />
        {error ? <Banner text={error} /> : null}
        <Button title="Unlock" kind="dark" onPress={unlock} busy={busy} disabled={password.length < 1} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
