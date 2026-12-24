import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { Icon, type IconName } from "../components/Icon";
import { MonthGrid } from "../components/MonthGrid";
import { Banner, Button, Card, Chips, Empty, Field, H, Header, IconButton, IconTile, Muted, Picker, Pill, RoundButton, Screen, Segmented, Sheet } from "../components/ui";
import { api } from "../lib/api";
import { useClients } from "../lib/clients";
import { useSession } from "../lib/session";
import { C, SHADOW } from "../lib/theme";
import { dateKey, dayParts, formatDate, monthLabel, shiftDateKey, shiftMonth } from "../lib/time";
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
  const { data, error, loading, reload } = useLoad<{ entries: ContentEntry[] }>(path);
  const entries = data?.entries ?? [];
  const shown = view === "month" && picked ? entries.filter((e) => e.date === picked) : entries;
  const days = [...new Set(shown.map((e) => e.date))].sort();
  const canEdit = Boolean(me?.canEditContent);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Content calendar" back={() => router.back()} right={canEdit ? <RoundButton icon="plus" tone="orange" label="Add deliverable" onPress={() => setOpen("new")} /> : null} />
      <Screen error={error}>
        <Segmented label="View" value={view} onChange={(v) => { setView(v); setPicked(null); }} options={[{ value: "day", label: "Daily" }, { value: "month", label: "Month plan" }]} />

        {view === "day" ? (
          <DayStrip day={day} today={today} onPick={setDay} />
        ) : (
          <>
            <Picker label="Client" value={client} options={[{ value: "", label: "All clients" }, ...clients.map((c) => ({ value: c.id, label: c.name }))]} onChange={(v) => { setClient(v); setPicked(null); }} searchable />
            <Chips value={type} onChange={(v) => { setType(v); setPicked(null); }} options={[{ value: "", label: "All" }, ...(lists?.types ?? []).map((t) => ({ value: t, label: t }))]} />
            <Card>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <IconButton icon="back" label="Previous month" onPress={() => { setMonth((m) => shiftMonth(m, -1)); setPicked(null); }} />
                <H size={16} style={{ flex: 1, textAlign: "center" }}>
                  {monthLabel(month)}
                </H>
                <IconButton icon="chevronRight" label="Next month" onPress={() => { setMonth((m) => shiftMonth(m, 1)); setPicked(null); }} />
              </View>
              <MonthGrid month={month} onPress={(d) => setPicked((p) => (p === d ? null : d))} selected={picked ?? undefined} dot={(d) => entries.some((e) => e.date === d)} />
              <Muted>{picked ? `Showing ${formatDate(picked, true)} · tap again to see the whole month` : "Dots mark days with deliverables · tap a day to filter"}</Muted>
            </Card>
          </>
        )}

        {loading && !data ? <Muted>Loading…</Muted> : null}
        {days.map((d) => (
          <View key={d} style={{ gap: 8 }}>
            {view === "month" ? <Text style={{ fontSize: 13.5, fontWeight: "700", color: d === today ? C.orangeInk : C.muted }}>{(d === today ? "Today · " : "") + formatDate(d, true)}</Text> : null}
            {shown
              .filter((e) => e.date === d)
              .map((e) => (
                <EntryCard key={e.id} e={e} onPress={() => setOpen(e)} />
              ))}
          </View>
        ))}
        {data && shown.length === 0 ? <Empty icon="content" text={view === "day" ? `No deliverables planned for ${formatDate(day)}.` : "Nothing planned for this selection."} /> : null}
      </Screen>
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

const isDone = (v: string) => ["Done", "Approved", "Ready", "Not needed"].includes(v);
const TYPE_ICON: Record<string, IconName> = { Reel: "camera", Poster: "content", Carousel: "more", Story: "progress" };

function EntryCard({ e, onPress }: { e: ContentEntry; onPress: () => void }) {
  const steps = [
    { label: "Script", done: isDone(e.scriptStatus) },
    ...(e.shootRequired ? [{ label: "Shoot", done: isDone(e.shootStatus) }] : []),
    { label: "Edit", done: isDone(e.deliverableStatus) },
    { label: "Posted", done: e.posted },
  ];
  const current = steps.findIndex((x) => !x.done);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${e.clientName} · ${e.type}: ${e.title}${e.posted ? ", posted" : ""}`}>
      {({ pressed }) => (
        <Card style={[pressed && { opacity: 0.8 }]}>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <IconTile icon={TYPE_ICON[e.type] ?? "content"} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: C.orangeInk }} numberOfLines={1}>
                {e.clientName} · {e.type}
                {e.niche ? ` · ${e.niche}` : ""}
              </Text>
              <Text style={{ fontSize: 15.5, fontWeight: "700", color: C.ink }} numberOfLines={2}>
                {e.title}
              </Text>
            </View>
            {e.posted ? <Pill text="Posted" bg={C.greenSoft} fg={C.green} /> : null}
          </View>
          {e.posted ? null : (
            <View style={{ flexDirection: "row", gap: 6 }}>
              {steps.map((x, i) => (
                <View key={x.label} style={{ flex: 1, gap: 5 }}>
                  <View style={{ height: 5, borderRadius: 3, backgroundColor: x.done ? C.ink : i === current ? C.orange : C.line }} />
                  <Text style={{ fontSize: 11.5, fontWeight: i === current ? "700" : "500", color: x.done ? C.ink : i === current ? C.orangeInk : C.muted }}>{x.label}</Text>
                </View>
              ))}
            </View>
          )}
        </Card>
      )}
    </Pressable>
  );
}

/** Week strip for the daily view; the arrows move a week. */
function DayStrip({ day, today, onPick }: { day: string; today: string; onPick: (d: string) => void }) {
  const start = shiftDateKey(day, -3);
  const days = Array.from({ length: 7 }, (_, i) => shiftDateKey(start, i));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
      <IconButton icon="back" label="Previous week" onPress={() => onPick(shiftDateKey(day, -7))} />
      <View style={{ flex: 1, flexDirection: "row", gap: 5 }}>
        {days.map((d) => {
          const on = d === day;
          const p = dayParts(d);
          return (
            <Pressable key={d} onPress={() => onPick(d)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={formatDate(d, true)} style={[{ flex: 1, minHeight: 58, borderRadius: 16, alignItems: "center", justifyContent: "center" }, on ? { backgroundColor: C.ink } : { backgroundColor: C.surface, ...SHADOW }]}>
              <Text style={{ fontSize: 10.5, color: on ? "#C9CBD3" : d === today ? C.orangeInk : C.muted, fontWeight: d === today ? "700" : "400" }}>{p.wd}</Text>
              <Text style={{ fontSize: 16, fontWeight: "800", color: on ? "#fff" : C.ink }}>{p.d}</Text>
            </Pressable>
          );
        })}
      </View>
      <IconButton icon="chevronRight" label="Next week" onPress={() => onPick(shiftDateKey(day, 7))} />
    </View>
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

  // Reset the form when a different entry (or "new") is opened.
  const [shown, setShown] = useState<ContentEntry | "new" | null>(null);
  if (entry !== shown) {
    setShown(entry);
    if (entry) {
      setPlan(e ? { clientId: e.clientId, date: e.date, type: e.type, title: e.title, niche: e.niche, shootRequired: e.shootRequired } : { clientId: defaultClient, date: defaultDate, type: "Poster", title: "", niche: "", shootRequired: false });
      setSt(blankStatus(e));
      setError("");
      setConfirmDelete(false);
    }
  }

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

  const sel = (label: string, key: "shootStatus" | "scriptStatus" | "deliverableStatus", options: string[], icon: IconName) => (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name={icon} size={18} />
        <Text style={{ fontSize: 14, fontWeight: "700", color: C.ink }}>{label}</Text>
      </View>
      <Picker label={label} showLabel={false} value={st[key]} options={options.map((o) => ({ value: o, label: o }))} onChange={(v) => setSt({ ...st, [key]: v })} searchable={false} />
    </View>
  );
  const yn = (label: string, key: "shared" | "confirmed" | "posted", icon: IconName) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, backgroundColor: C.soft, borderRadius: 16, paddingHorizontal: 14 }}>
      <Icon name={icon} size={20} />
      <Text style={{ flex: 1, fontSize: 15, fontWeight: "600", color: C.ink }}>{label}</Text>
      <Switch value={st[key]} onValueChange={(v) => setSt({ ...st, [key]: v })} accessibilityLabel={label} trackColor={{ true: C.orange, false: C.line }} thumbColor="#fff" />
    </View>
  );

  return (
    <Sheet
      visible={Boolean(entry)}
      onClose={onClose}
      title={e ? e.title : "Add deliverable"}
      kicker={e ? `${e.clientName} · ${e.type} · ${formatDate(e.date)}` : undefined}
      footer={
        <>
          {canEdit && e && !confirmDelete ? <Button title="Delete" kind="soft" onPress={() => setConfirmDelete(true)} /> : <Button title="Cancel" kind="soft" onPress={onClose} />}
          <Button title={e ? "Save" : "Add"} onPress={save} busy={busy} style={{ flex: 1 }} />
        </>
      }
    >
      {canEdit ? (
        <>
          <Picker label="Client" icon="client" value={plan.clientId} placeholder="Select client" options={clients.map((c) => ({ value: c.id, label: c.name }))} onChange={(v) => setPlan({ ...plan, clientId: v })} searchable />
          <Field label="Date (YYYY-MM-DD)" value={plan.date} onChangeText={(v) => setPlan({ ...plan, date: v.trim() })} placeholder="2026-12-24" maxLength={10} keyboardType="numbers-and-punctuation" />
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: C.ink }}>Deliverable type</Text>
            <Segmented label="Deliverable type" value={plan.type} onChange={(v) => setPlan({ ...plan, type: v })} options={(lists?.types ?? []).map((t) => ({ value: t, label: t }))} />
          </View>
          <Field label="Title" value={plan.title} onChangeText={(v) => setPlan({ ...plan, title: v })} placeholder="World Soil Day" maxLength={200} />
          <View>
            <Picker label="Niche (optional)" value={plan.niche} options={[{ value: "", label: "—" }, ...(lists?.niches ?? []).map((n) => ({ value: n, label: n }))]} onChange={(v) => setPlan({ ...plan, niche: v })} searchable={false} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, backgroundColor: C.soft, borderRadius: 16, paddingHorizontal: 14 }}>
            <Icon name="camera" size={20} />
            <Text style={{ flex: 1, fontSize: 15, fontWeight: "600", color: C.ink }}>Shoot required</Text>
            <Switch
              value={plan.shootRequired}
              onValueChange={(v) => {
                setPlan({ ...plan, shootRequired: v });
                setSt({ ...st, shootStatus: v ? (st.shootStatus === "Not needed" ? "Pending" : st.shootStatus) : "Not needed" });
              }}
              accessibilityLabel="Shoot required"
              trackColor={{ true: C.orange, false: C.line }}
              thumbColor="#fff"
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
      {sel("Script", "scriptStatus", lists?.script ?? [], "edit")}
      {sel("Shoot", "shootStatus", lists?.shoot ?? [], "camera")}
      {sel("Deliverable", "deliverableStatus", lists?.deliverable ?? [], "progress")}
      {yn("Shared with client", "shared", "mail")}
      {yn("Confirmed by client", "confirmed", "check")}
      {yn("Posted", "posted", "send")}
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
        ) : null
      ) : null}
    </Sheet>
  );
}
