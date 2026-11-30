import { createHash, createHmac, timingSafeEqual } from "crypto";
import { mongoEnabled } from "./db";
import { sheetsEnabled } from "./sheets";

/**
 * Signed cookies for sign-in. Server-only.
 *
 * AUTH_SECRET (32+ random characters) turns on:
 *   - signed session cookies (a member id alone is no longer enough to be signed in), and
 *   - email one-time codes at sign-in (sent through the Apps Script, so GOOGLE_SCRIPT_URL and
 *     MONGODB_URI are needed too).
 * Without AUTH_SECRET the app keeps the old email-only sign-in, so deploying this code changes
 * nothing until the secret is added.
 */

const secret = () => process.env.AUTH_SECRET ?? "";
export const signingEnabled = () => secret().length >= 32;
export const otpEnabled = () => signingEnabled() && mongoEnabled() && sheetsEnabled();

const mac = (purpose: string, value: string) => createHmac("sha256", `${purpose}:${secret()}`).update(value).digest("base64url");

function same(a: string, b: string) {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

/** "<payload>.<expiry ms>.<signature>" for a purpose ("session", "verified", …). */
export function sign(purpose: string, payload: string, ttlMs: number): string {
  const p = Buffer.from(payload).toString("base64url");
  const exp = String(Date.now() + ttlMs);
  return `${p}.${exp}.${mac(purpose, `${p}.${exp}`)}`;
}

/** The payload if the token is genuine, for this purpose, and not expired; otherwise null. */
export function verify(purpose: string, token: string | undefined): string | null {
  if (!token) return null;
  const [p, exp, sig] = token.split(".");
  if (!p || !exp || !sig || !(Number(exp) > Date.now())) return null;
  if (!same(sig, mac(purpose, `${p}.${exp}`))) return null;
  return Buffer.from(p, "base64url").toString();
}

/** Hash of a one-time code, keyed to the email so a stored hash is useless on its own. */
export const codeHash = (email: string, code: string) => mac("otp", `${email}|${code}`);
