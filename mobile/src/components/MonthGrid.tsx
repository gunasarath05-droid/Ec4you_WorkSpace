import { Pressable, Text, View } from "react-native";
import { C } from "../lib/theme";
import { dateKey, formatDate, weekday } from "../lib/time";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];

export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

/**
 * Monday-first month grid of round day cells. `tone(date)` colours a day (a white
 * background gets a red ring, used for missed days); today is orange, the selected day dark.
 * `onPress` makes days tappable (`enabled` can switch single days off).
 */
export function MonthGrid({
  month,
  tone,
  onPress,
  enabled,
  selected,
  dot,
}: {
  month: string;
  tone?: (d: string) => { bg: string; fg: string } | undefined;
  onPress?: (d: string) => void;
  enabled?: (d: string) => boolean;
  selected?: string;
  dot?: (d: string) => boolean;
}) {
  const days = monthDays(month);
  const blanks = (weekday(days[0]!) + 6) % 7;
  const today = dateKey();
  const cells: (string | null)[] = [...Array<null>(blanks).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {WEEK.map((w, i) => (
          <Text key={i} style={{ flex: 1, textAlign: "center", fontSize: 12, fontWeight: "600", color: C.muted }}>
            {w}
          </Text>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row", gap: 6 }}>
          {row.map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1, aspectRatio: 1 }} />;
            const t = tone?.(d);
            const on = enabled ? enabled(d) : Boolean(onPress);
            const isSel = selected === d;
            const isToday = d === today;
            const ring = t?.bg === "#FFFFFF";
            const bg = isSel ? C.ink : isToday ? C.orange : (t?.bg ?? (onPress ? C.soft : "transparent"));
            const fg = isSel || isToday ? "#fff" : (t?.fg ?? C.ink);
            return (
              <Pressable
                key={d}
                disabled={!onPress || !on}
                onPress={() => onPress?.(d)}
                accessibilityRole={onPress ? "button" : undefined}
                accessibilityLabel={formatDate(d, true)}
                accessibilityState={{ selected: isSel, disabled: !on }}
                style={{
                  flex: 1,
                  aspectRatio: 1,
                  borderRadius: 999,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: bg,
                  borderWidth: ring && !isSel && !isToday ? 1.5 : 0,
                  borderColor: C.danger,
                  opacity: onPress && !on ? 0.35 : 1,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: "700", color: fg }}>{Number(d.slice(8))}</Text>
                {dot?.(d) ? <View style={{ position: "absolute", bottom: 4, width: 5, height: 5, borderRadius: 3, backgroundColor: isSel || isToday ? "#fff" : C.orange }} /> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
