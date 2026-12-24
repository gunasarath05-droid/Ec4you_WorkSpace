import { createHmac, createHash, timingSafeEqual } from "crypto";
import { cookies, headers } from "next/headers";
import { getCurrentMember } from "./auth";
import type { Member } from "./types";

/**
 * Admin access = the signed-in member's email is in ADMIN_EMAILS (comma-separated)
 * AND they unlocked the panel with ADMIN_PASSWORD in this browser.
 * Sign-in is email-only, so the password is what actually protects the panel:
 * the unlock cookie is signed with it and can't be made up without knowing it.
 * The mobile app gets the same signed value from POST /api/mobile/admin/unlock and
 * sends it back as the "X-EC4U-Admin" header (it has no cookies).
 */

const COOKIE = "ec4u_admin";
const HEADER = "x-ec4u-admin";
const SESSION_MS = 12 * 60 * 60 * 1000; // unlock lasts 12 hours

const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

export const isAdminEmail = (email: string) => adminEmails().includes(email.toLowerCase());
const password = () => process.env.ADMIN_PASSWORD ?? "";

const sign = (value: string) => createHmac("sha256", `ec4u-admin:${password()}`).update(value).digest("base64url");

function safeEqual(a: string, b: string) {
  // Compare fixed-length digests so neither length nor content leaks through timing.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export type AdminState =
  | { state: "not-admin" }
  | { state: "not-configured"; me: Member }
  | { state: "locked"; me: Member }
  | { state: "unlocked"; me: Member };

export async function getAdminState(): Promise<AdminState> {
  const me = await getCurrentMember();
  if (!me || !isAdminEmail(me.email)) return { state: "not-admin" };
  if (password().length < 8) return { state: "not-configured", me };
  const valid = (raw: string) => {
    const [memberId, exp, sig] = raw.split(".");
    return memberId === me.id && Number(exp) > Date.now() && sig !== undefined && safeEqual(sig, sign(`${memberId}.${exp}`));
  };
  const cookie = (await cookies()).get(COOKIE)?.value ?? "";
  const header = (await headers()).get(HEADER) ?? "";
  return { state: valid(cookie) || valid(header) ? "unlocked" : "locked", me };
}

/* ---------- unlocking ---------- */

const attempts: Map<string, { count: number; since: number }> = ((globalThis as { __adminAttempts?: Map<string, { count: number; since: number }> }).__adminAttempts ??= new Map());
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 10 * 60 * 1000;

/** Checks the admin password. Website: sets the unlock cookie. Mobile (`asToken`): returns the value for the X-EC4U-Admin header instead. */
export async function unlockAdmin(given: string, asToken = false): Promise<{ ok: true; token: string; expiresAt: number } | { ok: false; error: string }> {
  const s = await getAdminState();
  if (s.state === "not-admin") return { ok: false, error: "This account isn't an admin." };
  if (s.state === "not-configured") return { ok: false, error: "ADMIN_PASSWORD isn't set on the server yet." };

  const a = attempts.get(s.me.id);
  if (a && Date.now() - a.since < WINDOW_MS && a.count >= MAX_ATTEMPTS) {
    return { ok: false, error: "Too many wrong passwords. Try again in 10 minutes." };
  }
  if (!safeEqual(given, password())) {
    const fresh = !a || Date.now() - a.since >= WINDOW_MS;
    attempts.set(s.me.id, { count: fresh ? 1 : a.count + 1, since: fresh ? Date.now() : a.since });
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return { ok: false, error: "That password isn't right." };
  }
  attempts.delete(s.me.id);
  const exp = String(Date.now() + SESSION_MS);
  const token = `${s.me.id}.${exp}.${sign(`${s.me.id}.${exp}`)}`;
  if (asToken) return { ok: true, token, expiresAt: Number(exp) };
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MS / 1000,
  });
  return { ok: true, token: "", expiresAt: Number(exp) };
}

export async function lockAdmin() {
  (await cookies()).delete(COOKIE);
}

/** For admin server actions: the unlocked admin, or null. */
export async function requireAdmin(): Promise<Member | null> {
  const s = await getAdminState();
  return s.state === "unlocked" ? s.me : null;
}
