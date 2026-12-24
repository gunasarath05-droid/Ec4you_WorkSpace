import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "../components/Icon";
import { Banner, Button, Chips, Field, Gradient, Header, Muted, Picker, RoundButton, Section, Segmented } from "../components/ui";
import { api } from "../lib/api";
import { useClients } from "../lib/clients";
import { useSession } from "../lib/session";
import { C } from "../lib/theme";
import type { Priority } from "../lib/types";

/** Morning Meeting update: client, task, work type, priority. Date and time are set by the server. */
export default function NewTask() {
  const { me, teams } = useSession();
  const insets = useSafeAreaInsets();
  const clients = useClients().filter((c) => !c.hidden);
  const team = teams.find((t) => t.id === me?.teamId);
  const [clientId, setClientId] = useState("");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [workType, setWorkType] = useState("");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [posted, setPosted] = useState("");
  const type = workType || team?.workTypes[0] || "";

  async function submit() {
    if (!clientId) return setError("Pick a client before posting.");
    if (!title.trim()) return setError("Add what you’re working on.");
    setBusy(true);
    setError("");
    try {
      await api("/tasks", { body: { clientId, title, details, workType: type, priority } });
      setPosted(title.trim());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (posted) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, padding: 24, paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom, 20) }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 14 }}>
          <View style={{ width: 210, height: 210, borderRadius: 105, backgroundColor: "#FFE9DD", alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: 150, height: 150, borderRadius: 75, backgroundColor: "#FFD9C6", alignItems: "center", justifyContent: "center" }}>
              <Gradient style={{ width: 100, height: 100, borderRadius: 50, alignItems: "center", justifyContent: "center" }}>
                <Icon name="check" size={48} color="#fff" />
              </Gradient>
            </View>
          </View>
          <Text style={{ fontSize: 28, fontWeight: "800", color: C.ink, marginTop: 12 }} accessibilityRole="header">
            Update posted!
          </Text>
          <Muted size={15} style={{ textAlign: "center", maxWidth: 300, lineHeight: 21 }}>
            Your team can see “{posted}” in today’s meeting.
          </Muted>
        </View>
        <View style={{ gap: 12 }}>
          <Button
            title="Add another"
            onPress={() => {
              setPosted("");
              setTitle("");
              setDetails("");
              setClientId("");
              setPriority("Medium");
            }}
          />
          <Button title="Back to Today" kind="soft" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="New update" left={<RoundButton icon="close" label="Close" onPress={() => router.back()} />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Picker label="Client" icon="client" value={clientId} placeholder="Select client" options={clients.map((c) => ({ value: c.id, label: c.name }))} onChange={(v) => { setClientId(v); setError(""); }} searchable />
        <Field label="What are you working on?" value={title} onChangeText={setTitle} placeholder="Homepage banner copy" maxLength={120} />
        <Field label="Details" optional value={details} onChangeText={setDetails} placeholder="Any extra notes for your team lead" multiline maxLength={500} />
        {team?.workTypes.length ? (
          <>
            <Section>Work type</Section>
            <Chips wrap orange value={type} onChange={setWorkType} options={team.workTypes.map((w) => ({ value: w, label: w }))} />
          </>
        ) : null}
        <Section>Priority</Section>
        <Segmented dark label="Priority" value={priority} onChange={setPriority} options={(["Low", "Medium", "High"] as Priority[]).map((p) => ({ value: p, label: p }))} />
        {error ? <Banner text={error} /> : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 16) }}>
        <Button title="Post update" onPress={submit} busy={busy} />
      </View>
    </KeyboardAvoidingView>
  );
}
