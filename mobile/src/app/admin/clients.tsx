import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { AdminGate, useAdminExpired } from "../../components/AdminGate";
import { Avatar, Banner, Button, Card, Empty, Field, Header, Muted, RoundButton, Screen, Segmented, Sheet } from "../../components/ui";
import { api } from "../../lib/api";
import { C } from "../../lib/theme";
import { useLoad } from "../../lib/useLoad";

type Client = { id: string; name: string; link: string; hidden: boolean; tasks: number };

export default function AdminClients() {
  return (
    <AdminGate title="Clients">
      <AdminClientsScreen />
    </AdminGate>
  );
}

function AdminClientsScreen() {
  const { data, error, status, loading, reload } = useLoad<{ clients: Client[] }>("/admin/clients");
  useAdminExpired(status);
  const [tab, setTab] = useState<"active" | "hidden">("active");
  const [open, setOpen] = useState<Client | "new" | null>(null);
  const all = data?.clients ?? [];
  const active = all.filter((c) => !c.hidden);
  const hidden = all.filter((c) => c.hidden);
  const list = (tab === "active" ? active : hidden).slice().sort((a, b) => a.name.localeCompare(b.name));

  return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <Header title="Clients" back={() => router.back()} right={<RoundButton icon="plus" tone="orange" label="Add client" onPress={() => setOpen("new")} />} />
        <Screen loading={loading && !data} error={status === 403 ? undefined : error}>
          <Segmented label="Show" value={tab} onChange={setTab} options={[{ value: "active", label: `Active · ${active.length}` }, { value: "hidden", label: `Hidden · ${hidden.length}` }]} />
          {tab === "hidden" ? <Muted>Hidden clients aren’t offered in new updates but still show on old tasks.</Muted> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {list.map((c, i) => (
              <Pressable key={c.id} onPress={() => setOpen(c)} accessibilityRole="button" accessibilityLabel={`Edit ${c.name}`} style={{ flexBasis: "47%", flexGrow: 1 }}>
                {({ pressed }) => (
                  <Card style={[{ gap: 12, padding: 16, minHeight: 120 }, pressed && { opacity: 0.8 }]}>
                    <Avatar name={c.name} color={i % 3 === 1 ? C.ink : C.orange} size={40} square />
                    <View>
                      <Text style={{ fontSize: 15.5, fontWeight: "700", color: C.ink }} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Muted size={12.5}>
                        {c.tasks} {c.tasks === 1 ? "task" : "tasks"}
                      </Muted>
                    </View>
                  </Card>
                )}
              </Pressable>
            ))}
          </View>
          {data && list.length === 0 ? <Empty icon="client" text={tab === "active" ? "No clients yet. Tap + to add one." : "No hidden clients."} /> : null}
        </Screen>
        <EditClient
          client={open}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            reload();
          }}
        />
      </View>
  );
}

function EditClient({ client, onClose, onSaved }: { client: Client | "new" | null; onClose: () => void; onSaved: () => void }) {
  const c = client && client !== "new" ? client : undefined;
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState<Client | "new" | null>(null);
  if (client !== shown) {
    setShown(client);
    if (client) {
      setName(c?.name ?? "");
      setLink(c?.link ?? "");
      setHidden(c?.hidden ?? false);
      setError("");
    }
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      if (!c) await api("/admin/clients", { body: { name, link } });
      else {
        if (name.trim() !== c.name || link.trim() !== c.link) await api(`/admin/clients/${c.id}`, { method: "PUT", body: { name, link } });
        if (hidden !== c.hidden) await api(`/admin/clients/${c.id}/hidden`, { body: { hidden } });
      }
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={Boolean(client)} onClose={onClose} title={c ? `Edit ${c.name}` : "Add client"} footer={<Button title={c ? "Save changes" : "Add client"} kind="dark" onPress={save} busy={busy} disabled={!name.trim()} style={{ flex: 1 }} />}>
      <Field label="Client name" value={name} onChangeText={setName} placeholder="e.g. Relux" maxLength={80} />
      <Field label="Link" optional value={link} onChangeText={setLink} placeholder="https://…" autoCapitalize="none" keyboardType="url" maxLength={300} />
      {c ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, backgroundColor: C.soft, borderRadius: 16, paddingHorizontal: 16 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: "600", color: C.ink }}>Hide from new updates</Text>
            <Muted size={12.5}>Old tasks keep the client.</Muted>
          </View>
          <Switch value={hidden} onValueChange={setHidden} accessibilityLabel="Hide from new updates" trackColor={{ true: C.orange, false: C.line }} thumbColor="#fff" />
        </View>
      ) : null}
      {error ? <Banner text={error} /> : null}
    </Sheet>
  );
}
