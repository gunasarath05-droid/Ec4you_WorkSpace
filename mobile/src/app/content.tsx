import { useEffect, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { MonthGrid } from "../components/MonthGrid";
import { Banner, Button, Card, Chips, Empty, Fab, Field, H, IconButton, Muted, Picker, Pill, Screen, Segmented, Sheet, TypeBadge } from "../components/ui";
import { api } from "../lib/api";
import { useClients } from "../lib/clients";
import { useSession } from "../lib/session";
import { C, toneOf } from "../lib/theme";
import { dateKey, formatDate, monthLabel, shiftDateKey, shiftMonth } from "../lib/time";
import type { ContentEntry } from "../lib/types";
import { useLoad } from "../lib/useLoad";

type View_ = "day" | "month";
type Plan = { clientId: string; date: string; type: string; title: string; niche: string; shootRequired: boolean };
type Status = Pick<ContentEntry, "shootStatus" | "scriptStatus" | "deliverableStatus" | "shared" | "confirmed" | "posted">;

export default function Content() {
  const { me, lists } = useSession();
  const clients = useClients();
  const today = dateKey();
  const [view, setView] = useState<View_>("day");
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [client, setClient] = useState("");
  const [type, setType] = useState("");
  const [picked, setPicked] = useState<string | null>(null); // day tapped in the month grid
  const [open, setOpen] = useState<ContentEntry | "new" | null>(null);

  const path = view === "day" ? `/content?date=${day}` : `/content?month=${month}${client ? `&client=${client}` : ""}${type ? `&type=${type}` : ""}`;
  const { data, error, loading, refreshing, refresh, reload } = useLoad<{ entries: ContentEntry[] }>(path);
  const entries = data?.entries ?? [];
  const shown = view === "month" && picked ? entries.filter((e) => e.date === picked) : entries;
  const days = [...new Set(shown.map((e) => e.date))].sort();
  const canEdit = Boolean(me?.canEditContent);

  return (
    <View style={{ flex: 1 }}>
      <Screen error={error} refreshing={refreshing} onRefresh={refresh} bottomSpace={canEdit ? 96 : 24}>
        <Segmented label="View" value={view} onChange={(v) => { setView(v); setPicked(null); }} options={[{ value: "day", label: "Daily deliverables" }, { value: "month", label: "Month plan" }]} />

        {view === "day" ? (
          <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: "#eef2f7" }}>
            <IconButton icon="chevron-back" label="Previous day" onPress={() => setDay((d) => shiftDateKey(d, -1))} />
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ fontSize: 16, fontWeight: "600", color: C.ink }}>{day === today ? "Today" : formatDate(day, true)}</Text>
              {day !== today ? (
                <Text onPress={() => setDay(today)} style={{ color: C.blueInk, fontSize: 13, fontWeight: "600" }} accessibilityRole="button">
                  Back to today
                </Text>
              ) : (
                <Muted size={12.5}>{formatDate(day, true)}</Muted>
              )}
            </View>
            <IconButton icon="chevron-forward" label="Next day" onPress={() => setDay((d) => shiftDateKey(d, 1))} />
          </View>
        ) : (
          <>
            <Picker label="Client" value={client} options={[{ value: "", label: "All clients" }, ...clients.map((c) => ({ value: c.id, label: c.name }))]} onChange={(v) => { setClient(v); setPicked(null); }} searchable />
            <Chips value={type} onChange={(v) => { setType(v); setPicked(null); }} options={[{ value: "", label: "All" }, ...(lists?.types ?? []).map((t) => ({ value: t, label: t }))]} />
            <Card>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <IconButton icon="chevron-back" label="Previous month" onPress={() => { setMonth((m) => shiftMonth(m, -1)); setPicked(null); }} />
                <H size={17} style={{ flex: 1, textAlign: "center" }}>
                  {monthLabel(month)}
                </H>
                <IconButton icon="chevron-forward" label="Next month" onPress={() => { setMonth((m) => shiftMonth(m, 1)); setPicked(null); }} />
              </View>
              <MonthGrid month={month} onPress={(d) => setPicked((p) => (p === d ? null : d))} selected={picked ?? undefined} dot={(d) => entries.some((e) => e.date === d)} />
              <Muted>{picked ? `Showing ${formatDate(picked, true)} · tap again to see the whole month` : "Dots mark days with deliverables · tap a day to filter"}</Muted>
            </Card>
          </>
        )}

        {loading && !data ? <Muted>Loading…</Muted> : null}
        {days.map((d) => (
          <View key={d} style={{ gap: 8 }}>
            {view === "month" ? <Text style={{ fontSize: 13.5, fontWeight: "700", color: d === today ? C.blueInk : C.muted }}>{(d === today ? "Today · " : "") + formatDate(d, true)}</Text> : null}
            {shown
              .filter((e) => e.date === d)
              .map((e) => (
                <EntryCard key={e.id} e={e} onPress={() => setOpen(e)} />
              ))}
          </View>
        ))}
        {data && shown.length === 0 ? <Empty icon="calendar-outline" text={view === "day" ? `No deliverables planned for ${formatDate(day)}.` : "Nothing planned for this selection."} /> : null}
      </Screen>
      {canEdit ? <Fab label="Add deliverable" onPress={() => setOpen("new")} /> : null}
      <EntrySheet
        entry={open}
        defaultDate={view === "day" ? day : picked ?? (month === today.slice(0, 7) ? today : `${month}-01`)}
        defaultClient={view === "month" ? client : ""}
        canEdit={canEdit}
        onClose={() => setOpen(null)}
        onSaved={() => {
          setOpen(null);
          reload();
        }}
      />
    </View>
  );
}

function EntryCard({ e, onPress }: { e: ContentEntry; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${e.clientName} · ${e.type}: ${e.title}`}>
      {({ pressed }) => (
        <Card style={[{ flexDirection: "row", gap: 12, alignItems: "flex-start" }, pressed && { opacity: 0.75 }, e.posted && { opacity: 0.7 }]}>
          <TypeBadge type={e.type} size={32} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontSize: 15.5, fontWeight: "600", color: C.ink }}>{e.clientName}</Text>
            <Text style={{ fontSize: 14.5, color: C.ink2 }}>
              {e.title}
              {e.niche ? <Text style={{ color: C.muted }}> · {e.niche}</Text> : null}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 2 }}>
              {e.shootRequired ? <Pill text={`Shoot: ${e.shootStatus}`} {...toneOf(e.shootStatus)} /> : null}
              <Pill text={`Script: ${e.scriptStatus}`} {...toneOf(e.scriptStatus)} />
              <Pill text={e.deliverableStatus} {...toneOf(e.deliverableStatus)} />
              {e.posted ? <Pill text="Posted" {...toneOf("Done")} /> : e.confirmed ? <Pill text="Confirmed" {...toneOf("Done")} /> : e.shared ? <Pill text="Shared" {...toneOf("Writing")} /> : null}
            </View>
          </View>
        </Card>
      )}
    </Pressable>
  );
}

const blankStatus = (e?: ContentEntry): Status => ({
  shootStatus: e?.shootStatus ?? "Not needed",
  scriptStatus: e?.scriptStatus ?? "Not started",
  deliverableStatus: e?.deliverableStatus ?? "Not started",
  shared: e?.shared ?? false,
  confirmed: e?.confirmed ?? false,
  posted: e?.posted ?? false,
});

/** Content + Admin teams: full plan form. Everyone else: statuses only. */
function EntrySheet({ entry, defaultDate, defaultClient, canEdit, onClose, onSaved }: { entry: ContentEntry | "new" | null; defaultDate: string; defaultClient: string; canEdit: boolean; onClose: () => void; onSaved: () => void }) {
  const { lists } = useSession();
  const clients = useClients().filter((c) => !c.hidden);
  const e = entry && entry !== "new" ? entry : undefined;
  const [plan, setPlan] = useState<Plan>({ clientId: "", date: defaultDate, type: "Poster", title: "", niche: "", shootRequired: false });
  const [st, setSt] = useState<Status>(blankStatus());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!entry) return;
    setPlan(e ? { clientId: e.clientId, date: e.date, type: e.type, title: e.title, niche: e.niche, shootRequired: e.shootRequired } : { clientId: defaultClient, date: defaultDate, type: "Poster", title: "", niche: "", shootRequired: false });
    setSt(blankStatus(e));
    setError("");
    setConfirmDelete(false);
  }, [entry]); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const save = () =>
    run(() => {
      if (!canEdit && e) return api(`/content/${e.id}/status`, { method: "PATCH", body: st });
      return e ? api(`/content/${e.id}`, { method: "PUT", body: { plan, status: st } }) : api("/content", { body: { plan, status: st } });
    });

  const sel = (label: string, key: "shootStatus" | "scriptStatus" | "deliverableStatus", options: string[]) => (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, fontWeight: "600", color: C.ink2 }}>{label}</Text>
      <Picker label={label} value={st[key]} options={options.map((o) => ({ value: o, label: o }))} onChange={(v) => setSt({ ...st, [key]: v })} searchable={false} />
    </View>
  );
  const yn = (label: string, key: "shared" | "confirmed" | "posted") => (
    <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44 }}>
      <Text style={{ flex: 1, fontSize: 15.5, color: C.ink }}>{label}</Text>
      <Switch value={st[key]} onValueChange={(v) => setSt({ ...st, [key]: v })} accessibilityLabel={label} trackColor={{ true: C.blue }} />
    </View>
  );

  return (
    <Sheet
      visible={Boolean(entry)}
      onClose={onClose}
      title={e ? `${e.clientName} · ${e.title}` : "Add deliverable"}
      footer={
        <>
          <Button title="Cancel" kind="secondary" onPress={onClose} style={{ flex: 1 }} />
          <Button title={e ? "Save" : "Add"} onPress={save} busy={busy} style={{ flex: 1 }} />
        </>
      }
    >
      {canEdit ? (
        <>
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: C.ink2 }}>Client</Text>
            <Picker label="Client" value={plan.clientId} placeholder="Select client" options={clients.map((c) => ({ value: c.id, label: c.name }))} onChange={(v) => setPlan({ ...plan, clientId: v })} searchable />
          </View>
          <Field label="Date (YYYY-MM-DD)" value={plan.date} onChangeText={(v) => setPlan({ ...plan, date: v.trim() })} placeholder="2026-12-24" maxLength={10} keyboardType="numbers-and-punctuation" />
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: C.ink2 }}>Deliverable type</Text>
            <Segmented label="Deliverable type" value={plan.type} onChange={(v) => setPlan({ ...plan, type: v })} options={(lists?.types ?? []).map((t) => ({ value: t, label: t }))} />
          </View>
          <Field label="Title" value={plan.title} onChangeText={(v) => setPlan({ ...plan, title: v })} placeholder="World Soil Day" maxLength={200} />
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: C.ink2 }}>Niche (optional)</Text>
            <Picker label="Niche" value={plan.niche} options={[{ value: "", label: "—" }, ...(lists?.niches ?? []).map((n) => ({ value: n, label: n }))]} onChange={(v) => setPlan({ ...plan, niche: v })} searchable={false} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 44 }}>
            <Text style={{ flex: 1, fontSize: 15.5, color: C.ink }}>Shoot required</Text>
            <Switch
              value={plan.shootRequired}
              onValueChange={(v) => {
                setPlan({ ...plan, shootRequired: v });
                setSt({ ...st, shootStatus: v ? (st.shootStatus === "Not needed" ? "Pending" : st.shootStatus) : "Not needed" });
              }}
              accessibilityLabel="Shoot required"
              trackColor={{ true: C.blue }}
            />
          </View>
        </>
      ) : e ? (
        <Muted size={14}>
          {formatDate(e.date, true)} · {e.type}
          {e.niche ? ` · ${e.niche}` : ""}
        </Muted>
      ) : null}

      <H size={16}>Status</H>
      {sel("Shoot status", "shootStatus", lists?.shoot ?? [])}
      {sel("Script status", "scriptStatus", lists?.script ?? [])}
      {sel("Deliverable status", "deliverableStatus", lists?.deliverable ?? [])}
      {yn("Shared with client", "shared")}
      {yn("Confirmed by client", "confirmed")}
      {yn("Posted", "posted")}
      {e && (e.createdByName || e.updatedByName) ? <Muted size={12.5}>Added by {e.createdByName || "someone"}{e.updatedByName ? ` · last updated by ${e.updatedByName}` : ""}</Muted> : null}
      {error ? <Banner text={error} /> : null}

      {canEdit && e ? (
        confirmDelete ? (
          <View style={{ backgroundColor: C.dangerSoft, borderRadius: 14, padding: 12, gap: 10 }}>
            <Text style={{ color: C.danger }}>
              Delete this {e.type.toLowerCase()} for {e.clientName}?
            </Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button small title="Keep it" kind="secondary" onPress={() => setConfirmDelete(false)} style={{ flex: 1 }} />
              <Button small title="Delete" kind="danger" busy={busy} onPress={() => run(() => api(`/content/${e.id}`, { method: "DELETE" }))} style={{ flex: 1 }} />
            </View>
          </View>
        ) : (
          <Button title="Delete deliverable" kind="ghost" icon="trash-outline" onPress={() => setConfirmDelete(true)} />
        )
      ) : null}
    </Sheet>
  );
}
