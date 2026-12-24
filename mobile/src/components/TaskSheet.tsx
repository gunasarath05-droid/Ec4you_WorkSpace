import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { api } from "../lib/api";
import { C } from "../lib/theme";
import { formatDate, formatTime } from "../lib/time";
import type { Status, Task } from "../lib/types";
import { Banner, Button, Muted, Segmented, Sheet } from "./ui";

const STATUSES: Status[] = ["Pending", "In Progress", "Completed"];

/** Task details + status change (own tasks only). */
export function TaskSheet({ task, client, onClose, onSaved }: { task: Task | null; client: string; onClose: () => void; onSaved: (id: string, status: Status) => void }) {
  const [status, setStatus] = useState<Status>("Pending");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (task) {
      setStatus(task.status);
      setError("");
    }
  }, [task]);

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
    <Sheet
      visible={Boolean(task)}
      onClose={onClose}
      title={task?.title ?? ""}
      footer={
        <>
          <Button title="Cancel" kind="secondary" onPress={onClose} style={{ flex: 1 }} />
          <Button title="Save status" onPress={save} busy={busy} disabled={status === task?.status} style={{ flex: 1 }} />
        </>
      }
    >
      {task ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
            <Meta label="Client" value={client} />
            <Meta label="Logged" value={`${formatDate(task.dateKey)} · ${formatTime(task.createdAt)}`} />
            <Meta label="Work type" value={task.workType} />
            <Meta label="Priority" value={task.priority} />
          </View>
          <View style={{ gap: 4 }}>
            <Text style={{ fontWeight: "600", color: C.ink2 }}>Work details</Text>
            {task.details ? <Text style={{ color: C.ink, fontSize: 15, lineHeight: 21 }}>{task.details}</Text> : <Muted>No work details added.</Muted>}
          </View>
          <View style={{ gap: 8 }}>
            <Text style={{ fontWeight: "600", color: C.ink2 }}>Status</Text>
            <Segmented label="Status" value={status} onChange={setStatus} options={STATUSES.map((x) => ({ value: x, label: x }))} />
          </View>
          {error ? <Banner text={error} /> : null}
        </>
      ) : null}
    </Sheet>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ minWidth: "42%", gap: 2 }}>
      <Muted size={12}>{label}</Muted>
      <Text style={{ color: C.ink, fontSize: 15 }}>{value}</Text>
    </View>
  );
}
