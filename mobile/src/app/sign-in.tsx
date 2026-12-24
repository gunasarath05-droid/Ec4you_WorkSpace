import { useEffect, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "../components/Icon";
import { Banner, Button, Field, Gradient, Header, IconTile, Muted, RoundButton } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useSession } from "../lib/session";
import { C, SHADOW } from "../lib/theme";

type Step = "welcome" | "email" | "code" | "profile";
type TeamLite = { id: string; name: string; color?: string };
type VerifyReply = { token?: string; needsProfile?: boolean; verifyToken?: string; teams?: TeamLite[] };

/** Welcome → work email → 6-digit code by email → (first time only) name + team. */
export default function SignIn() {
  const { signIn } = useSession();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>("welcome");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [teamId, setTeamId] = useState("");
  const [teams, setTeams] = useState<TeamLite[]>([]);
  const [verifyToken, setVerifyToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0); // seconds before "Resend code"
  const codeInput = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
      const retry = (e as ApiError).data?.retryInSec;
      if (typeof retry === "number") setWait(retry);
    } finally {
      setBusy(false);
    }
  }

  const sendCode = () =>
    run(async () => {
      const r = await api<{ email: string }>("/auth/code", { body: { email } });
      setEmail(r.email);
      setCode("");
      setStep("code");
      setWait(60);
    });

  const verify = (c = code) =>
    run(async () => {
      const r = await api<VerifyReply>("/auth/verify", { body: { email, code: c } });
      if (r.token) return signIn(r.token);
      setVerifyToken(r.verifyToken ?? "");
      setTeams(r.teams ?? []);
      setStep("profile");
    });

  const register = () =>
    run(async () => {
      const r = await api<{ token: string }>("/auth/register", { body: { verifyToken, name, teamId } });
      await signIn(r.token);
    });

  if (step === "welcome") {
    return (
      <Gradient style={{ flex: 1, paddingHorizontal: 28, paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom, 24) }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 280, height: 280, borderRadius: 140, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: 190, height: 190, borderRadius: 95, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 116, height: 116, borderRadius: 32, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", transform: [{ rotate: "-6deg" }], ...SHADOW }}>
                <Image source={require("../../assets/brand-mark.png")} style={{ width: 72, height: 72 }} resizeMode="contain" accessibilityIgnoresInvertColors />
              </View>
            </View>
            <FloatChip style={{ top: 30, left: -8, transform: [{ rotate: "-6deg" }] }}>
              <Icon name="check" size={18} color={C.green} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: C.ink }}>Update posted</Text>
            </FloatChip>
            <FloatChip style={{ bottom: 36, right: -14, backgroundColor: C.ink, transform: [{ rotate: "5deg" }] }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: "#fff" }}>Morning team! 👋</Text>
            </FloatChip>
          </View>
        </View>
        <Text style={{ color: "#fff", fontSize: 34, fontWeight: "800", lineHeight: 40 }} accessibilityRole="header">
          Your workday,{"\n"}all in one place.
        </Text>
        <Text style={{ color: "#fff", fontSize: 15, opacity: 0.92, marginTop: 10, lineHeight: 22 }}>Morning meeting updates, team tasks, chat and attendance for EC4You.</Text>
        <Button title="Sign in with work email" kind="dark" onPress={() => setStep("email")} style={{ marginTop: 28 }} />
        <Text style={{ color: "#fff", fontSize: 13, textAlign: "center", marginTop: 12, opacity: 0.9 }}>Use your @ec4you.in email</Text>
      </Gradient>
    );
  }

  const back = () => {
    setError("");
    setStep(step === "code" ? "email" : step === "profile" ? "email" : "welcome");
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={step === "email" ? "Sign in" : step === "code" ? "Verify" : "Set up profile"} left={<RoundButton icon="back" label="Back" onPress={back} />} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 12, gap: 18 }} keyboardShouldPersistTaps="handled">
        {step === "email" ? (
          <>
            <IconTile icon="mail" size={64} solid />
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 26, fontWeight: "800", color: C.ink }} accessibilityRole="header">
                What’s your work email?
              </Text>
              <Muted size={15}>We’ll send a 6-digit code to sign you in. No password needed.</Muted>
            </View>
            <Field label="Work email" value={email} onChangeText={setEmail} placeholder="name@ec4you.in" autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" returnKeyType="send" onSubmitEditing={sendCode} autoFocus />
          </>
        ) : null}

        {step === "code" ? (
          <>
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 26, fontWeight: "800", color: C.ink }} accessibilityRole="header">
                Check your inbox
              </Text>
              <Muted size={15}>
                Enter the code we sent to <Text style={{ fontWeight: "700", color: C.ink }}>{email}</Text>. It works for 10 minutes.
              </Muted>
            </View>
            <Pressable onPress={() => codeInput.current?.focus()} accessibilityLabel={`Sign-in code, ${code.length} of 6 digits entered`} style={{ flexDirection: "row", gap: 8 }}>
              {Array.from({ length: 6 }, (_, i) => {
                const active = i === code.length;
                return (
                  <View key={i} style={{ flex: 1, aspectRatio: 0.86, borderRadius: 16, backgroundColor: C.surface, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: active ? C.orange : "transparent", ...SHADOW }}>
                    <Text style={{ fontSize: 24, fontWeight: "800", color: C.ink }}>{code[i] ?? ""}</Text>
                  </View>
                );
              })}
            </Pressable>
            <TextInput
              ref={codeInput}
              value={code}
              onChangeText={(v) => {
                const c = v.replace(/\D/g, "").slice(0, 6);
                setCode(c);
                if (c.length === 6) void verify(c);
              }}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              autoFocus
              accessibilityLabel="Sign-in code"
              style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
            />
            <Pressable onPress={sendCode} disabled={wait > 0 || busy} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
              <Icon name="clock" size={18} />
              <Text style={{ color: wait > 0 ? C.muted : C.orangeInk, fontWeight: "600", fontSize: 14.5 }}>
                {wait > 0 ? (
                  <>
                    Resend code in <Text style={{ color: C.orangeInk, fontWeight: "800" }}>0:{String(wait).padStart(2, "0")}</Text>
                  </>
                ) : (
                  "Send a new code"
                )}
              </Text>
            </Pressable>
          </>
        ) : null}

        {step === "profile" ? (
          <>
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 26, fontWeight: "800", color: C.ink }} accessibilityRole="header">
                Welcome aboard 🎉
              </Text>
              <Muted size={15}>First time here. Tell us your name and team — you only do this once.</Muted>
            </View>
            <Field label="Full name" value={name} onChangeText={setName} placeholder="Your name" autoComplete="name" textContentType="name" maxLength={60} />
            <Text style={{ fontSize: 15, fontWeight: "700", color: C.ink }}>Your team</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }} accessibilityRole="radiogroup" accessibilityLabel="Your team">
              {teams.map((t) => {
                const on = t.id === teamId;
                return (
                  <Pressable key={t.id} onPress={() => setTeamId(t.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[{ flexBasis: "47%", flexGrow: 1, minHeight: 48, borderRadius: 16, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14 }, on ? { backgroundColor: C.ink } : { backgroundColor: C.surface, ...SHADOW }]}>
                    <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: t.color ?? C.muted }} />
                    <Text style={{ flex: 1, fontSize: 14, fontWeight: "600", color: on ? "#fff" : C.ink }} numberOfLines={1}>
                      {t.name}
                    </Text>
                    {on ? <Icon name="check" size={18} color="#fff" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
        {error ? <Banner text={error} /> : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 20) }}>
        {step === "email" ? <Button title="Send code" onPress={sendCode} busy={busy} disabled={!email.trim()} /> : null}
        {step === "code" ? <Button title="Sign in" onPress={() => verify()} busy={busy} disabled={code.length !== 6} /> : null}
        {step === "profile" ? <Button title="Continue" onPress={register} busy={busy} disabled={name.trim().length < 2 || !teamId} /> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

function FloatChip({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[{ position: "absolute", flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#fff", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, ...SHADOW }, style]}>{children}</View>;
}
