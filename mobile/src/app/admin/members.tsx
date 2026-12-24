import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { AdminGate, useAdminExpired } from "../../components/AdminGate";
import { Icon } from "../../components/Icon";
import { Avatar, Banner, Button, Card, Empty, Field, Header, Muted, Picker, Screen, SearchBox, Sheet } from "../../components/ui";
import { api } from "../../lib/api";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";
import { useLoad } from "../../lib/useLoad";

type Member = { id: string; name: string; email: string; teamId: string; teamName: string; color: string; blocked: boolean; tasks: number; isMe: boolean };

export default function AdminMembers() {
  return (
    <AdminGate title="Members">
      <AdminMembersScreen />
    </AdminGate>
  );
}

function AdminMembersScreen() {
  const { data, setData, error, status, loading, reload } = useLoad<{ members: Member[] }>("/admin/members");
  useAdminExpired(status);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Member | null>(null);
  const needle = q.trim().toLowerCase();
  const list = (data?.members ?? []).filter((m) => !needle || `${m.name} ${m.email}`.toLowerCase().includes(needle));

  return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <Header title="Members" subtitle={data ? `${data.members.length} people` : undefined} back={() => router.back()} />
        <Screen loading={loading && !data} error={status === 403 ? undefined : error}>
          <SearchBox label="Search members" value={q} onChangeText={setQ} placeholder="Search name or email" />
          {list.map((m) => (
            <Pressable key={m.id} onPress={() => setOpen(m)} accessibilityRole="button" accessibilityLabel={`Edit ${m.name}`}>
              {({ pressed }) => (
                <Card style={[{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 }, pressed && { opacity: 0.8 }, m.blocked && { opacity: 0.7 }]}>
                  <Avatar name={m.name} color={m.blocked ? C.muted : m.color} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15.5, fontWeight: "700", color: C.ink }} numberOfLines={1}>
                      {m.name}
                      {m.isMe ? " (you)" : ""}
                    </Text>
                    {m.blocked ? (
                      <Text style={{ fontSize: 12.5, color: C.danger, fontWeight: "600" }}>Blocked · can’t sign in</Text>
                    ) : (
                      <Muted size={12.5} lines={1}>
                        {m.teamName} · {m.email}
                      </Muted>
                    )}
                  </View>
                  <Icon name="edit" size={20} />
                </Card>
              )}
            </Pressable>
          ))}
          {data && list.length === 0 ? <Empty icon="team" text="No member matches." /> : null}
        </Screen>
        <EditMember
          member={open}
          onClose={() => setOpen(null)}
          onSaved={(m) => {
            setData((d) => (d ? { members: d.members.map((x) => (x.id === m.id ? m : x)) } : d));
            setOpen(null);
            reload();
          }}
        />
      </View>
  );
}

function EditMember({ member, onClose, onSaved }: { member: Member | null; onClose: () => void; onSaved: (m: Member) => void }) {
  const { teams } = useSession();
  const [name, setName] = useState("");
  const [teamId, setTeamId] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState<Member | null>(null);
  if (member !== shown) {
    setShown(member);
    if (member) {
      setName(member.name);
      setTeamId(member.teamId);
      setBlocked(member.blocked);
      setError("");
    }
  }

  async function save() {
    if (!member) return;
    setBusy(true);
    setError("");
    try {
      if (name.trim() !== member.name || teamId !== member.teamId) await api(`/admin/members/${member.id}`, { method: "PATCH", body: { name, teamId } });
      if (blocked !== member.blocked) await api(`/admin/members/${member.id}/block`, { body: { blocked } });
      const team = teams.find((t) => t.id === teamId);
      onSaved({ ...member, name: name.trim(), teamId, teamName: team?.name ?? member.teamName, color: team?.color ?? member.color, blocked });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={Boolean(member)} onClose={onClose} title={member ? `Edit ${member.name}` : ""} kicker={member?.email} footer={<Button title="Save changes" kind="dark" onPress={save} busy={busy} style={{ flex: 1 }} />}>
      <Field label="Name" value={name} onChangeText={setName} maxLength={60} />
      <Picker label="Team" value={teamId} options={teams.map((t) => ({ value: t.id, label: t.name }))} onChange={setTeamId} searchable={false} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, backgroundColor: C.soft, borderRadius: 16, paddingHorizontal: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: "600", color: C.ink }}>Block sign-in</Text>
          <Muted size={12.5}>{member?.isMe ? "You can’t block your own account." : "They can’t sign in until unblocked."}</Muted>
        </View>
        <Switch value={blocked} onValueChange={setBlocked} disabled={member?.isMe} accessibilityLabel="Block sign-in" trackColor={{ true: C.danger, false: C.line }} thumbColor="#fff" />
      </View>
      {member ? <Muted size={12.5}>{member.tasks} tasks logged. Members with tasks can’t be deleted; block them instead.</Muted> : null}
      {error ? <Banner text={error} /> : null}
    </Sheet>
  );
}
