import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Banner, Button, Field, Muted, Picker } from "../components/ui";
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
  const [done, setDone] = useState(false);

  async function submit() {
    if (!clientId) return setError("Pick a client before submitting.");
    if (!title.trim()) return setError("Add a task title.");
    setBusy(true);
    setError("");
    try {
      await api("/tasks", { body: { clientId, title, details, workType: workType || team?.workTypes[0] || "", priority } });
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14, backgroundColor: C.bg }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: "#dcfce7", alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="checkmark" size={40} color={C.green} />
        </View>
        <Text style={{ fontSize: 22, fontWeight: "600", color: C.ink }} accessibilityRole="header">
          Update submitted
        </Text>
        <Muted size={14} style={{ textAlign: "center" }}>
          Your team lead can see it in Team Tasks.
        </Muted>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
          <Button
            title="Add another"
            kind="secondary"
            onPress={() => {
              setDone(false);
              setTitle("");
              setDetails("");
              setClientId("");
              setPriority("Medium");
            }}
          />
          <Button title="Done" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Muted size={14}>
          {me?.name} · {me?.teamName}
        </Muted>
        <Group label="Client">
          <Picker label="Client" value={clientId} placeholder="Select client" options={clients.map((c) => ({ value: c.id, label: c.name }))} onChange={setClientId} searchable />
        </Group>
        <Field label="Task title" value={title} onChangeText={setTitle} placeholder="Diwali offer campaign – Instagram creatives" maxLength={120} />
        <Field label="Work details" optional value={details} onChangeText={setDetails} placeholder="Any extra notes for your team lead" multiline maxLength={500} />
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Group label="Work type">
              <Picker label="Work type" value={workType || team?.workTypes[0] || ""} options={(team?.workTypes ?? []).map((w) => ({ value: w, label: w }))} onChange={setWorkType} searchable={false} />
            </Group>
          </View>
          <View style={{ flex: 1 }}>
            <Group label="Priority">
              <Picker label="Priority" value={priority} options={["High", "Medium", "Low"].map((p) => ({ value: p, label: p }))} onChange={(v) => setPriority(v as Priority)} searchable={false} />
            </Group>
          </View>
        </View>
        {error ? <Banner text={error} /> : null}
      </ScrollView>
      <View style={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16), backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line }}>
        <Button title="Submit update" onPress={submit} busy={busy} />
      </View>
    </KeyboardAvoidingView>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, fontWeight: "600", color: C.ink2 }}>{label}</Text>
      {children}
    </View>
  );
}
