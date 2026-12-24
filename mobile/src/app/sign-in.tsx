import { useEffect, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Banner, Button, Field, Muted, Picker } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useSession } from "../lib/session";
import { C } from "../lib/theme";

type Step = "email" | "code" | "profile";
type VerifyReply = { token?: string; needsProfile?: boolean; verifyToken?: string; teams?: { id: string; name: string }[] };

/** Email → 6-digit code by email → (first time only) name + team. */
export default function SignIn() {
  const { signIn } = useSession();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [teamId, setTeamId] = useState("");
  const [teams, setTeams] = useState<{ id: string; name: string }[]>([]);
  const [verifyToken, setVerifyToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0); // seconds before "Send a new code"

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

  const verify = () =>
    run(async () => {
      const r = await api<VerifyReply>("/auth/verify", { body: { email, code } });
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

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 22, paddingTop: insets.top + 24, gap: 22 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", gap: 10 }}>
          <Image source={require("../../assets/brand-mark.png")} style={{ width: 64, height: 64 }} resizeMode="contain" accessibilityIgnoresInvertColors />
          <Text style={{ fontSize: 26, fontWeight: "600", color: C.ink }} accessibilityRole="header">
            Workspace EC4U
          </Text>
          <Muted size={14} style={{ textAlign: "center" }}>
            {step === "email" ? "Sign in with your company email" : step === "code" ? `We sent a 6-digit code to ${email}. It works for 10 minutes.` : "First time here? Tell us who you are."}
          </Muted>
        </View>

        <View style={{ backgroundColor: C.surface, borderRadius: 22, padding: 20, gap: 16, borderWidth: 1, borderColor: "#eef2f7" }}>
          {error ? <Banner text={error} /> : null}

          {step === "email" ? (
            <>
              <Field label="Work email" value={email} onChangeText={setEmail} placeholder="name@ec4you.in" autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" returnKeyType="send" onSubmitEditing={sendCode} />
              <Button title="Send sign-in code" onPress={sendCode} busy={busy} disabled={!email.trim()} />
            </>
          ) : null}

          {step === "code" ? (
            <>
              <Field
                label="Sign-in code"
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
                placeholder="6-digit code"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={6}
                style={{ fontSize: 22, letterSpacing: 6, textAlign: "center" }}
                returnKeyType="done"
                onSubmitEditing={verify}
              />
              <Button title="Sign in" onPress={verify} busy={busy} disabled={code.length !== 6} />
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Pressable onPress={() => setStep("email")} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
                  <Text style={{ color: C.blueInk, fontWeight: "600" }}>Change email</Text>
                </Pressable>
                <Pressable onPress={sendCode} disabled={wait > 0 || busy} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
                  <Text style={{ color: wait > 0 ? C.muted : C.blueInk, fontWeight: "600" }}>{wait > 0 ? `New code in ${wait}s` : "Send a new code"}</Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {step === "profile" ? (
            <>
              <Field label="Full name" value={name} onChangeText={setName} placeholder="Your name" autoComplete="name" textContentType="name" maxLength={60} />
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 14, fontWeight: "600", color: C.ink2 }}>Team</Text>
                <Picker label="Team" value={teamId} placeholder="Pick your team" options={teams.map((t) => ({ value: t.id, label: t.name }))} onChange={setTeamId} searchable={false} />
              </View>
              <Button title="Continue" onPress={register} busy={busy} disabled={name.trim().length < 2 || !teamId} />
            </>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
