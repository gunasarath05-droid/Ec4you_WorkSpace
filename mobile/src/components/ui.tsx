import { LinearGradient } from "expo-linear-gradient";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, GRADIENT, SHADOW, STATUS_TONE, TYPE_TONE } from "../lib/theme";
import { initials } from "../lib/time";
import { Icon, type IconName } from "./Icon";

export type { IconName };

/* ---------- layout ---------- */

/** Orange gradient box (hero cards, primary buttons, FAB). */
export function Gradient({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={style}>
      {children}
    </LinearGradient>
  );
}

/**
 * Top bar from the design: centered title (+ optional subtitle) with round buttons left/right.
 * Draws its own safe-area padding, so screens use it with the native header hidden.
 */
export function Header({ title, subtitle, left, right, back }: { title: string; subtitle?: string; left?: ReactNode; right?: ReactNode; back?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.header, { paddingTop: insets.top + 8 }]}>
      <View style={s.headerSide}>{back ? <RoundButton icon="back" label="Back" onPress={back} /> : left}</View>
      <View style={{ flex: 1, alignItems: "center" }}>
        <Text style={s.headerTitle} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontSize: 12.5, color: C.muted, marginTop: 1 }} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={[s.headerSide, { alignItems: "flex-end" }]}>{right}</View>
    </View>
  );
}

/** Scrolling screen body with a first-load spinner and an error banner. Data reloads when the screen gains focus. */
export function Screen({
  children,
  loading,
  error,
  pad = true,
  bottomSpace = 24,
}: {
  children?: ReactNode;
  loading?: boolean;
  error?: string;
  pad?: boolean;
  bottomSpace?: number;
}) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={[pad && { paddingHorizontal: 20, paddingTop: 6, gap: 14 }, { paddingBottom: bottomSpace }]} keyboardShouldPersistTaps="handled">
      {error ? <Banner text={error} /> : null}
      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={C.orange} size="large" /> : children}
    </ScrollView>
  );
}

export function Card({ children, style, dark }: { children: ReactNode; style?: StyleProp<ViewStyle>; dark?: boolean }) {
  return <View style={[s.card, dark && { backgroundColor: C.ink }, style]}>{children}</View>;
}

export function H({ children, size = 20, style }: { children: ReactNode; size?: number; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ fontSize: size, color: C.ink, fontWeight: "700" }, style]}>{children}</Text>;
}

/** Small bold heading above a group ("Team submission status", "Your team"). */
export function Section({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
      <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: C.ink }} accessibilityRole="header">
        {children}
      </Text>
      {right}
    </View>
  );
}

export function Muted({ children, size = 13, style, lines }: { children: ReactNode; size?: number; style?: StyleProp<TextStyle>; lines?: number }) {
  return (
    <Text numberOfLines={lines} style={[{ fontSize: size, color: C.muted }, style]}>
      {children}
    </Text>
  );
}

export function Banner({ text, tone = "error" }: { text: string; tone?: "error" | "info" }) {
  const err = tone === "error";
  return (
    <View style={[s.banner, !err && { backgroundColor: C.orangeSoft }]} accessibilityRole="alert">
      <Text style={{ flex: 1, color: err ? C.danger : C.orangeInk, fontSize: 14, fontWeight: "500" }}>{text}</Text>
    </View>
  );
}

export function Empty({ icon = "content", text }: { icon?: IconName; text: string }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 32, gap: 12 }}>
      <View style={{ width: 56, height: 56, borderRadius: 20, backgroundColor: C.orangeSoft, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={26} />
      </View>
      <Muted size={14} style={{ textAlign: "center", maxWidth: 280 }}>
        {text}
      </Muted>
    </View>
  );
}

/* ---------- controls ---------- */

type Kind = "primary" | "dark" | "soft" | "danger" | "ghost";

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
  kind?: Kind | "secondary";
  busy?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const k: Kind = kind === "secondary" ? "soft" : kind;
  const fg = k === "primary" || k === "dark" || k === "danger" ? "#fff" : k === "ghost" ? C.orangeInk : C.ink;
  const off = disabled || busy;
  const inner = (
    <>
      {busy ? <ActivityIndicator color={fg} size="small" /> : icon ? <Icon name={icon} size={20} color={fg} accent={k === "primary" || k === "dark" ? "#fff" : undefined} /> : null}
      <Text style={{ color: fg, fontSize: small ? 14 : 16, fontWeight: "700" }}>{title}</Text>
    </>
  );
  const height = small ? 42 : 54;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [{ borderRadius: 999, opacity: off ? 0.5 : pressed ? 0.85 : 1 }, k === "primary" && !off && s.glow, style]}
    >
      {k === "primary" ? (
        <Gradient style={[s.btn, { minHeight: height }, small && { paddingHorizontal: 16 }]}>{inner}</Gradient>
      ) : (
        <View
          style={[
            s.btn,
            { minHeight: height },
            small && { paddingHorizontal: 16 },
            k === "dark" && { backgroundColor: C.ink },
            k === "soft" && { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
            k === "danger" && { backgroundColor: C.danger },
          ]}
        >
          {inner}
        </View>
      )}
    </Pressable>
  );
}

/** Round 44px button: white (default), orange gradient (add) or dark. */
export function RoundButton({ icon, onPress, label, tone = "white", badge, plainIcon }: { icon: IconName; onPress: () => void; label: string; tone?: "white" | "orange" | "dark" | "plain"; badge?: boolean; plainIcon?: boolean }) {
  const light = tone === "white" || tone === "plain";
  const body = <Icon name={icon} size={22} tone={light ? "dark" : "white"} accent={!light ? "#fff" : plainIcon ? C.ink : undefined} />;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1, borderRadius: 22 }, tone === "orange" && s.glow]}>
      {tone === "orange" ? (
        <Gradient style={s.round}>{body}</Gradient>
      ) : (
        <View style={[s.round, tone === "white" && { backgroundColor: C.surface, ...SHADOW }, tone === "dark" && { backgroundColor: C.ink }]}>{body}</View>
      )}
      {badge ? <View style={s.dotBadge} /> : null}
    </Pressable>
  );
}

/** Round icon button without a background (used inside cards). */
export function IconButton({ icon, onPress, label, color }: { icon: IconName; onPress: () => void; label: string; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [s.round, pressed && { backgroundColor: C.hair }]}>
      <Icon name={icon} size={22} color={color} />
    </Pressable>
  );
}

/** Text field in a white rounded box, label inside (design: "Work email", "Full name"). */
export function Field({ label, optional, error, style, ...input }: TextInputProps & { label: string; optional?: boolean; error?: string }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <View style={[s.field, focus && { borderColor: C.orange }, error ? { borderColor: C.danger } : null]}>
        <Text style={{ fontSize: 12, fontWeight: "600", color: focus ? C.orangeInk : C.muted }}>
          {label}
          {optional ? " (optional)" : ""}
        </Text>
        <TextInput
          placeholderTextColor={C.faint}
          accessibilityLabel={label}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          style={[{ fontSize: 16, color: C.ink, paddingVertical: 2, paddingHorizontal: 0 }, input.multiline && { minHeight: 64, textAlignVertical: "top" }, style]}
          {...input}
        />
      </View>
      {error ? <Text style={{ color: C.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

/** Pill segmented control: white track, active option orange (or dark). */
export function Segmented<T extends string>({ options, value, onChange, label, dark }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string; dark?: boolean }) {
  return (
    <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        const text = (
          <Text numberOfLines={1} style={{ color: on ? "#fff" : C.muted, fontSize: 14, fontWeight: on ? "700" : "500" }}>
            {o.label}
          </Text>
        );
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flex: 1 }}>
            {on && !dark ? <Gradient style={s.segItem}>{text}</Gradient> : <View style={[s.segItem, on && { backgroundColor: C.ink }]}>{text}</View>}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Chips. Active chip is dark (or orange with `orange`). Swipes sideways unless `wrap`. */
export function Chips<T extends string>({ options, value, onChange, orange, wrap }: { options: { value: T; label: string; color?: string }[]; value: T; onChange: (v: T) => void; orange?: boolean; wrap?: boolean }) {
  const items = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.chip, on && { backgroundColor: orange ? C.orange : C.ink, borderColor: "transparent" }]}>
        {o.color ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: o.color }} /> : null}
        <Text style={{ color: on ? "#fff" : C.ink, fontSize: 14, fontWeight: on ? "700" : "500" }}>{o.label}</Text>
      </Pressable>
    );
  });
  if (wrap) return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{items}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingVertical: 2, paddingHorizontal: 20 }}>
      {items}
    </ScrollView>
  );
}

/* ---------- bits ---------- */

/** Initials avatar. Default: soft tint of `color`. `solid`: orange gradient (profile). */
export function Avatar({ name, color = C.orange, size = 40, square, solid }: { name: string; color?: string; size?: number; square?: boolean; solid?: boolean }) {
  const radius = square ? size * 0.32 : size / 2;
  const text = <Text style={{ color: solid ? "#fff" : color, fontWeight: "800", fontSize: size * 0.36 }}>{initials(name)}</Text>;
  if (solid) return <Gradient style={{ width: size, height: size, borderRadius: radius, alignItems: "center", justifyContent: "center" }}>{text}</Gradient>;
  return <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: color + "1c", alignItems: "center", justifyContent: "center" }}>{text}</View>;
}

export function Pill({ text, bg, fg, style }: { text: string; bg: string; fg: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" }, style]}>
      <Text style={{ color: fg, fontSize: 12.5, fontWeight: "700" }}>{text}</Text>
    </View>
  );
}

export function StatusPill({ status }: { status: keyof typeof STATUS_TONE }) {
  const t = STATUS_TONE[status];
  return <Pill text={t.label} bg={t.bg} fg={t.fg} />;
}

export function TypeBadge({ type, size = 30 }: { type: string; size?: number }) {
  const t = TYPE_TONE[type] ?? TYPE_TONE.Poster!;
  return (
    <View accessibilityLabel={type} style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: t.bg, alignItems: "center", justifyContent: "center" }}>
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

/** Round orange "+" floating above the tab bar. */
export function Fab({ onPress, label, icon = "plus" }: { onPress: () => void; label: string; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.fab, s.glow, pressed && { opacity: 0.85 }]}>
      <Gradient style={{ width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={28} color="#fff" />
      </Gradient>
    </Pressable>
  );
}

/** Day switcher card: ‹  Today / Thu, 24 Dec  › */
export function DayBar({ title, subtitle, onPrev, onNext, nextDisabled, onTitlePress }: { title: string; subtitle?: string; onPrev: () => void; onNext: () => void; nextDisabled?: boolean; onTitlePress?: () => void }) {
  return (
    <View style={[s.card, { flexDirection: "row", alignItems: "center", padding: 6, gap: 0, borderRadius: 999 }]}>
      <IconButton icon="back" label="Previous day" onPress={onPrev} />
      <Pressable onPress={onTitlePress} disabled={!onTitlePress} style={{ flex: 1, alignItems: "center" }} accessibilityRole={onTitlePress ? "button" : undefined}>
        <Text style={{ fontSize: 16, fontWeight: "700", color: C.ink }}>{title}</Text>
        {subtitle ? <Text style={{ fontSize: 12.5, color: onTitlePress ? C.orangeInk : C.muted, fontWeight: onTitlePress ? "600" : "400" }}>{subtitle}</Text> : null}
      </Pressable>
      <IconButton icon="chevronRight" label="Next day" onPress={() => !nextDisabled && onNext()} color={nextDisabled ? C.line : undefined} />
    </View>
  );
}

/** Rounded icon tile: soft orange (default), translucent on dark cards, or solid gradient. */
export function IconTile({ icon, size = 44, dark, solid }: { icon: IconName; size?: number; dark?: boolean; solid?: boolean }) {
  if (solid)
    return (
      <Gradient style={{ width: size, height: size, borderRadius: size * 0.32, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={size * 0.5} color="#fff" />
      </Gradient>
    );
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: dark ? "rgba(255,255,255,0.12)" : C.orangeSoft, alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={size * 0.52} tone={dark ? "white" : "dark"} />
    </View>
  );
}

/* ---------- overlays ---------- */

/** Bottom sheet (modal) with a grip, bold title and close button. */
export function Sheet({ visible, onClose, title, kicker, children, footer }: { visible: boolean; onClose: () => void; title: string; kicker?: string; children: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <View style={s.grip} />
          <View style={s.sheetHead}>
            <View style={{ flex: 1 }}>
              {kicker ? <Text style={{ fontSize: 12.5, fontWeight: "700", color: C.orangeInk, marginBottom: 2 }}>{kicker}</Text> : null}
              <Text style={{ fontSize: 20, fontWeight: "800", color: C.ink }} numberOfLines={2} accessibilityRole="header">
                {title}
              </Text>
            </View>
            <IconButton icon="close" label="Close" onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 8, gap: 14 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 10, flexDirection: "row", gap: 10 }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export type Option = { value: string; label: string; hint?: string };

/** Dropdown: a field-like button that opens a searchable list in a sheet. */
export function Picker({
  label,
  value,
  options,
  onChange,
  placeholder = "Select",
  searchable,
  disabled,
  icon,
  showLabel = true,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  placeholder?: string;
  searchable?: boolean;
  disabled?: boolean;
  icon?: IconName;
  showLabel?: boolean;
}) {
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
        style={[s.field, { flexDirection: "row", alignItems: "center", gap: 12 }, disabled && { opacity: 0.6 }]}
      >
        {icon ? <IconTile icon={icon} size={36} /> : null}
        <View style={{ flex: 1 }}>
          {showLabel ? <Text style={{ fontSize: 12, fontWeight: "600", color: C.muted }}>{label}</Text> : null}
          <Text numberOfLines={1} style={{ fontSize: 16, color: current ? C.ink : C.faint, fontWeight: current ? "600" : "400" }}>
            {current?.label ?? placeholder}
          </Text>
        </View>
        <Icon name="chevronDown" size={20} tone="muted" />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={[s.sheet, { maxHeight: "75%" }]}>
          <View style={s.grip} />
          <View style={s.sheetHead}>
            <Text style={{ flex: 1, fontSize: 20, fontWeight: "800", color: C.ink }}>{label}</Text>
            <IconButton icon="close" label="Close" onPress={() => setOpen(false)} />
          </View>
          {search ? (
            <View style={[s.searchBox, { marginHorizontal: 20, marginBottom: 8 }]}>
              <Icon name="search" size={20} />
              <TextInput value={q} onChangeText={setQ} placeholder={`Search ${label.toLowerCase()}`} placeholderTextColor={C.faint} style={{ flex: 1, fontSize: 16, color: C.ink, paddingVertical: 0 }} autoFocus accessibilityLabel={`Search ${label.toLowerCase()}`} />
            </View>
          ) : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 28 }}>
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
                  style={({ pressed }) => [s.option, on && { backgroundColor: C.orangeSoft }, pressed && { backgroundColor: C.hair }]}
                >
                  <Text style={{ flex: 1, fontSize: 16, color: on ? C.orangeInk : C.ink, fontWeight: on ? "700" : "500" }}>{o.label}</Text>
                  {o.hint ? <Muted>{o.hint}</Muted> : null}
                  {on ? <Icon name="check" size={20} color={C.orange} /> : null}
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

/** Search box used on lists (Team tasks, Members). */
export function SearchBox(props: TextInputProps & { label: string }) {
  return (
    <View style={s.searchBox}>
      <Icon name="search" size={20} />
      <TextInput placeholderTextColor={C.faint} accessibilityLabel={props.label} returnKeyType="search" style={{ flex: 1, fontSize: 16, color: C.ink, paddingVertical: 0 }} {...props} />
    </View>
  );
}

export const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingBottom: 12, backgroundColor: C.bg, gap: 8 },
  headerSide: { width: 52, minHeight: 44, justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "700", color: C.ink },
  card: { backgroundColor: C.surface, borderRadius: 22, padding: 16, gap: 12, ...SHADOW },
  banner: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: C.dangerSoft, borderRadius: 16, padding: 14 },
  btn: { borderRadius: 999, paddingHorizontal: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  glow: { shadowColor: C.orange, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  dotBadge: { position: "absolute", top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: C.orange, borderWidth: 1.5, borderColor: "#fff" },
  field: { minHeight: 60, borderWidth: 1.5, borderColor: "transparent", borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: C.surface, justifyContent: "center", ...SHADOW },
  searchBox: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 999, paddingHorizontal: 18, backgroundColor: C.surface, ...SHADOW },
  seg: { flexDirection: "row", backgroundColor: C.surface, borderRadius: 999, padding: 5, gap: 4, ...SHADOW },
  segItem: { minHeight: 42, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, flexDirection: "row", alignItems: "center", gap: 7 },
  fab: { position: "absolute", right: 20, bottom: 20, borderRadius: 30 },
  backdrop: { flex: 1, backgroundColor: "rgba(31,35,48,0.45)" },
  sheet: { backgroundColor: C.surface, borderTopLeftRadius: 30, borderTopRightRadius: 30, maxHeight: "90%" },
  grip: { width: 44, height: 5, borderRadius: 3, backgroundColor: C.line, alignSelf: "center", marginTop: 10 },
  sheetHead: { flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 10, paddingTop: 10, paddingBottom: 6 },
  option: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderRadius: 14 },
});
