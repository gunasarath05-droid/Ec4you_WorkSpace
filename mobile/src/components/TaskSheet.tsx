import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { api } from "../lib/api";
import { C, SHADOW } from "../lib/theme";
import { formatDate, formatTime } from "../lib/time";
import type { Status, Task } from "../lib/types";
import { Icon, type IconName } from "./Icon";
import { Avatar, Banner, Button, Gradient, Muted, Sheet } from "./ui";

const STATUSES: { value: Status; label: string; icon: IconName }[] = [
  { value: "Pending", label: "Pending", icon: "clock" },
  { value: "In Progress", label: "In progress", icon: "progress" },
  { value: "Completed", label: "Done", icon: "check" },
];

/** Task details + status change (own tasks only). */
export function TaskSheet({ task, client, onClose, onSaved }: { task: Task | null; client: string; onClose: () => void; onSaved: (id: string, status: Status) => void }) {
  const [status, setStatus] = useState<Status>("Pending");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Reset the form when a different task is opened.
  const [shown, setShown] = useState<Task | null>(null);
  if (task !== shown) {
    setShown(task);
    if (task) {
      setStatus(task.status);
      setError("");
    }
  }

  async function save() {
    if (!task) return;
    if (status === task.status) return onClose();
    setBusy(true);
    setError("");
    try {
      await api(`/tasks/${task.id}`, { method: "PATCH", body: { status } });
      onSaved(task.id, status);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={Boolean(task)} onClose={onClose} title={task?.title ?? ""} kicker={task ? `${client} · ${task.workType} · ${task.priority}` : undefined} footer={<Button title="Save status" kind="dark" onPress={save} busy={busy} disabled={status === task?.status} style={{ flex: 1 }} />}>
      {task ? (
        <>
          <View style={{ backgroundColor: C.soft, borderRadius: 20, padding: 16, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Avatar name={client} color={C.ink} size={36} square />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: C.ink }}>{client}</Text>
            </View>
            {task.details ? <Text style={{ color: C.ink, fontSize: 15, lineHeight: 21 }}>{task.details}</Text> : <Muted>No work details added.</Muted>}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Icon name="clock" size={16} tone="muted" />
              <Muted size={12.5}>
                Posted {formatDate(task.dateKey)} at {formatTime(task.createdAt)}
              </Muted>
            </View>
          </View>
          <Text style={{ fontWeight: "700", color: C.ink, fontSize: 15 }}>Update status</Text>
          <View style={{ flexDirection: "row", gap: 10 }} accessibilityRole="radiogroup" accessibilityLabel="Status">
            {STATUSES.map((x) => {
              const on = status === x.value;
              const body = (
                <>
                  <Icon name={x.icon} size={22} tone={on ? "white" : "dark"} accent={on ? "#fff" : undefined} />
                  <Text style={{ fontSize: 13.5, fontWeight: "700", color: on ? "#fff" : C.ink }}>{x.label}</Text>
                </>
              );
              return (
                <Pressable key={x.value} onPress={() => setStatus(x.value)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flex: 1 }}>
                  {on ? <Gradient style={tile}>{body}</Gradient> : <View style={[tile, { backgroundColor: C.surface, ...SHADOW }]}>{body}</View>}
                </Pressable>
              );
            })}
          </View>
          {error ? <Banner text={error} /> : null}
        </>
      ) : null}
    </Sheet>
  );
}

const tile = { minHeight: 76, borderRadius: 20, alignItems: "center", justifyContent: "center", gap: 6 } as const;
