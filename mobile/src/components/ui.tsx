import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, STATUS_TONE, TYPE_TONE } from "../lib/theme";
import { initials } from "../lib/time";

export type IconName = keyof typeof Ionicons.glyphMap;

/* ---------- layout ---------- */

/** Scrolling screen body with pull-to-refresh, a first-load spinner and an error banner. */
export function Screen({
  children,
  loading,
  error,
  refreshing,
  onRefresh,
  pad = true,
  bottomSpace = 24,
}: {
  children?: ReactNode;
  loading?: boolean;
  error?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  pad?: boolean;
  bottomSpace?: number;
}) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={[pad && { padding: 16, gap: 14 }, { paddingBottom: bottomSpace }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={C.blue} colors={[C.blue]} /> : undefined}
    >
      {error ? <Banner text={error} /> : null}
      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={C.blue} size="large" /> : children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function H({ children, size = 20, style }: { children: ReactNode; size?: number; style?: object }) {
  return <Text style={[{ fontSize: size, color: C.ink, fontWeight: "600" }, style]}>{children}</Text>;
}

export function Muted({ children, size = 13, style, lines }: { children: ReactNode; size?: number; style?: object; lines?: number }) {
  return (
    <Text numberOfLines={lines} style={[{ fontSize: size, color: C.muted }, style]}>
      {children}
    </Text>
  );
}

export function Banner({ text, tone = "error" }: { text: string; tone?: "error" | "info" }) {
  return (
    <View style={[s.banner, tone === "info" && { backgroundColor: C.blueSoft }]} accessibilityRole="alert">
      <Ionicons name={tone === "error" ? "alert-circle" : "information-circle"} size={18} color={tone === "error" ? C.danger : C.blueInk} />
      <Text style={{ flex: 1, color: tone === "error" ? C.danger : C.blueInk, fontSize: 14 }}>{text}</Text>
    </View>
  );
}

export function Empty({ icon = "file-tray-outline", text }: { icon?: IconName; text: string }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 32, gap: 10 }}>
      <Ionicons name={icon} size={34} color="#cbd5e1" />
      <Muted size={14} style={{ textAlign: "center" }}>
        {text}
      </Muted>
    </View>
  );
}

/* ---------- controls ---------- */

export function Button({
  title,
  onPress,
  kind = "primary",
  busy,
  disabled,
  icon,
  style,
  small,
}: {
  title: string;
  onPress?: () => void;
  kind?: "primary" | "secondary" | "danger" | "ghost";
  busy?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const fg = kind === "primary" || kind === "danger" ? "#fff" : kind === "ghost" ? C.blueInk : C.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        s.btn,
        small && { minHeight: 40, paddingHorizontal: 14 },
        kind === "primary" && { backgroundColor: C.dark },
        kind === "secondary" && { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
        kind === "danger" && { backgroundColor: C.danger },
        kind === "ghost" && { backgroundColor: "transparent" },
        (disabled || busy) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} size="small" /> : icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: small ? 14 : 15.5, fontWeight: "600" }}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color = C.ink, size = 22 }: { icon: IconName; onPress: () => void; label: string; color?: string; size?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={({ pressed }) => [s.iconBtn, pressed && { backgroundColor: "#f1f5f9" }]}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Field({ label, optional, error, style, ...input }: TextInputProps & { label: string; optional?: boolean; error?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>
        {label}
        {optional ? <Text style={{ color: C.muted, fontWeight: "400" }}> (optional)</Text> : null}
      </Text>
      <TextInput placeholderTextColor="#94a3b8" accessibilityLabel={label} style={[s.input, input.multiline && { minHeight: 96, paddingTop: 12, textAlignVertical: "top" }, error ? { borderColor: C.danger } : null, style]} {...input} />
      {error ? <Text style={{ color: C.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

/** Row of mutually exclusive options. */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[s.segItem, on && s.segOn]}>
            <Text numberOfLines={1} style={{ color: on ? "#fff" : C.ink2, fontSize: 13.5, fontWeight: on ? "600" : "500" }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Horizontal, swipeable filter chips. */
export function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.chip, on && { backgroundColor: C.blue, borderColor: C.blue }]}>
            <Text style={{ color: on ? "#fff" : C.ink2, fontSize: 14, fontWeight: on ? "600" : "500" }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/* ---------- bits ---------- */

export function Avatar({ name, color = C.dark, size = 40, square }: { name: string; color?: string; size?: number; square?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: square ? size * 0.28 : size / 2, backgroundColor: color + "1f", alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color, fontWeight: "700", fontSize: size * 0.36 }}>{initials(name)}</Text>
    </View>
  );
}

export function Pill({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" }}>
      <Text style={{ color: fg, fontSize: 12.5, fontWeight: "600" }}>{text}</Text>
    </View>
  );
}

export const StatusPill = ({ status }: { status: keyof typeof STATUS_TONE }) => <Pill text={status} {...STATUS_TONE[status]} />;

export function TypeBadge({ type, size = 30 }: { type: string; size?: number }) {
  const t = TYPE_TONE[type] ?? TYPE_TONE.Poster!;
  return (
    <View accessibilityLabel={type} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.bg, borderWidth: 1.5, borderColor: t.fg, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: t.fg, fontWeight: "800", fontSize: size * 0.42 }}>{t.letter}</Text>
    </View>
  );
}

export function CountBadge({ n, color = C.orange }: { n: number; color?: string }) {
  if (!n) return null;
  return (
    <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#fff", fontSize: 11.5, fontWeight: "700" }}>{n > 99 ? "99+" : n}</Text>
    </View>
  );
}

/** Round "+" floating above the tab bar. */
export function Fab({ onPress, label, icon = "add" }: { onPress: () => void; label: string; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.fab, pressed && { opacity: 0.85 }]}>
      <Ionicons name={icon} size={30} color="#fff" />
    </Pressable>
  );
}

/* ---------- overlays ---------- */

/** Bottom sheet (modal) with a title and close button. */
export function Sheet({ visible, onClose, title, children, footer }: { visible: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={s.grip} />
          <View style={s.sheetHead}>
            <Text style={{ flex: 1, fontSize: 18, fontWeight: "600", color: C.ink }} numberOfLines={2} accessibilityRole="header">
              {title}
            </Text>
            <IconButton icon="close" label="Close" onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: 16, paddingTop: 8, flexDirection: "row", gap: 10 }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export type Option = { value: string; label: string; hint?: string };

/** Dropdown: a field-like button that opens a searchable list in a sheet. */
export function Picker({ label, value, options, onChange, placeholder = "Select", searchable, disabled }: { label: string; value: string; options: Option[]; onChange: (v: string) => void; placeholder?: string; searchable?: boolean; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const current = options.find((o) => o.value === value);
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase())) : options;
  const search = searchable ?? options.length > 8;
  return (
    <>
      <Pressable
        onPress={() => {
          setQ("");
          setOpen(true);
        }}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? placeholder}`}
        style={[s.input, s.pickerBtn, disabled && { opacity: 0.6 }]}
      >
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, color: current ? C.ink : "#94a3b8" }}>
          {current?.label ?? placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color={C.muted} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={[s.sheet, { maxHeight: "75%" }]}>
          <View style={s.grip} />
          <View style={s.sheetHead}>
            <Text style={{ flex: 1, fontSize: 18, fontWeight: "600", color: C.ink }}>{label}</Text>
            <IconButton icon="close" label="Close" onPress={() => setOpen(false)} />
          </View>
          {search ? (
            <View style={[s.input, s.search]}>
              <Ionicons name="search" size={18} color={C.muted} />
              <TextInput value={q} onChangeText={setQ} placeholder={`Search ${label.toLowerCase()}`} placeholderTextColor="#94a3b8" style={{ flex: 1, fontSize: 16, color: C.ink, paddingVertical: 0 }} autoFocus accessibilityLabel={`Search ${label.toLowerCase()}`} />
            </View>
          ) : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
            {shown.map((o) => {
              const on = o.value === value;
              return (
                <Pressable
                  key={o.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [s.option, pressed && { backgroundColor: "#f8fafc" }]}
                >
                  <Text style={{ flex: 1, fontSize: 16, color: on ? C.blueInk : C.ink, fontWeight: on ? "600" : "400" }}>{o.label}</Text>
                  {o.hint ? <Muted>{o.hint}</Muted> : null}
                  {on ? <Ionicons name="checkmark" size={20} color={C.blueInk} /> : null}
                </Pressable>
              );
            })}
            {shown.length === 0 ? <Empty icon="search" text="No match" /> : null}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

export const s = StyleSheet.create({
  card: { backgroundColor: C.surface, borderRadius: 18, padding: 16, gap: 12, borderWidth: 1, borderColor: "#eef2f7" },
  banner: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: C.dangerSoft, borderRadius: 12, padding: 12 },
  btn: { minHeight: 48, borderRadius: 999, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 14, fontWeight: "600", color: C.ink2 },
  input: { minHeight: 50, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, fontSize: 16, color: C.ink, backgroundColor: C.surface },
  pickerBtn: { flexDirection: "row", alignItems: "center", gap: 8 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 16, marginBottom: 6 },
  seg: { flexDirection: "row", backgroundColor: "#f1f5f9", borderRadius: 999, padding: 4, gap: 4 },
  segItem: { flex: 1, minHeight: 40, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  segOn: { backgroundColor: C.dark },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, justifyContent: "center" },
  fab: { position: "absolute", right: 18, bottom: 18, width: 58, height: 58, borderRadius: 20, backgroundColor: C.dark, alignItems: "center", justifyContent: "center", elevation: 6, shadowColor: "#0f172a", shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.35)" },
  sheet: { backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "90%" },
  grip: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1", alignSelf: "center", marginTop: 8 },
  sheetHead: { flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 6, paddingTop: 4, borderBottomWidth: 1, borderBottomColor: C.line },
  option: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: "#f1f5f9" },
});
