import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Bell } from "../../components/Bell";
import { Avatar, Card, Chips, DayBar, Empty, Fab, Header, Muted, Pill, RoundButton, Screen, SearchBox, StatusPill } from "../../components/ui";
import { useSession } from "../../lib/session";
import { C } from "../../lib/theme";
import { dateKey, formatDate, formatTime, shiftDateKey } from "../../lib/time";
import type { TeamTask } from "../../lib/types";
import { useLoad } from "../../lib/useLoad";

export default function TeamTasks() {
  const { teams } = useSession();
  const today = dateKey();
  const [day, setDay] = useState(today);
  const [team, setTeam] = useState("");
  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  // Search after a short pause in typing.
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 350);
    return () => clearTimeout(t);
  }, [typed]);

  const path = `/team-tasks?date=${day}${team ? `&team=${team}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const { data, error, loading } = useLoad<{ tasks: TeamTask[] }>(path);
  const tasks = data?.tasks ?? [];
  const color = (id: string) => teams.find((t) => t.id === id)?.color;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header
        title="Team tasks"
        left={<Bell />}
        right={
          <RoundButton
            icon={searching ? "close" : "search"}
            label={searching ? "Close search" : "Search tasks"}
            onPress={() => {
              if (searching) setTyped("");
              setSearching(!searching);
            }}
          />
        }
      />
      <Screen error={error} bottomSpace={110}>
        {searching ? <SearchBox label="Search tasks" value={typed} onChangeText={setTyped} placeholder="Search member, client or task" autoFocus /> : null}
        <DayBar
          title={day === today ? "Today" : formatDate(day, true)}
          subtitle={day === today ? `${formatDate(day, true)} · ${tasks.length} ${tasks.length === 1 ? "update" : "updates"}` : "Back to today"}
          onTitlePress={day === today ? undefined : () => setDay(today)}
          onPrev={() => setDay((d) => shiftDateKey(d, -1))}
          onNext={() => setDay((d) => shiftDateKey(d, 1))}
          nextDisabled={day >= today}
        />
        <Chips value={team} onChange={setTeam} options={[{ value: "", label: "All" }, ...teams.map((t) => ({ value: t.id, label: t.name, color: t.color }))]} />

        {loading && !data ? <Muted>Loading…</Muted> : null}
        {tasks.map((t) => (
          <Card key={t.id} style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Avatar name={t.memberName} color={color(t.teamId)} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15.5, fontWeight: "700", color: C.ink }} numberOfLines={1}>
                  {t.memberName}
                </Text>
                <Muted size={12.5} lines={1}>
                  {t.teamName} · {formatTime(t.createdAt)}
                </Muted>
              </View>
              <StatusPill status={t.status} />
            </View>
            <Text style={{ fontSize: 16, color: C.ink, fontWeight: "700" }}>{t.title}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              <Pill text={t.clientName} bg={C.hair} fg={C.ink2} />
              {t.workType ? <Pill text={t.workType} bg={C.hair} fg={C.ink2} /> : null}
              {t.priority === "High" ? <Pill text="High" bg={C.orangeSoft} fg={C.orangeInk} /> : null}
            </View>
          </Card>
        ))}
        {!loading && tasks.length === 0 ? <Empty icon="team" text={q || team ? "No updates match." : "Nothing logged here yet."} /> : null}
      </Screen>
      <Fab label="New task update" onPress={() => router.push("/new-task")} />
    </View>
  );
}
