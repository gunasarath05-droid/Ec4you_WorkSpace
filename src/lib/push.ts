import { createSign } from "crypto";
import { after } from "next/server";
import { getDb, mongoEnabled } from "./db";

/**
 * Phone push notifications for the Android app, sent straight to Firebase
 * Cloud Messaging (HTTP v1). Server-only.
 *
 * Setup: FCM_SERVICE_ACCOUNT = the Firebase service account JSON (raw or base64).
 * Without it every function here is a no-op, so the website works as before.
 * Devices register their FCM token through POST /api/mobile/push/register.
 */

type PushToken = { token: string; memberId: string; updatedAt: Date };
type ServiceAccount = { project_id: string; client_email: string; private_key: string };
export type PushMessage = { title: string; body?: string; href?: string; tag?: string };

const MAX_TOKENS_PER_MEMBER = 5;

function account(): ServiceAccount | null {
  const raw = process.env.FCM_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")) as ServiceAccount;
    return parsed.project_id && parsed.client_email && parsed.private_key ? parsed : null;
  } catch {
    console.error("FCM_SERVICE_ACCOUNT is not valid JSON");
    return null;
  }
}

export const pushEnabled = () => mongoEnabled() && account() !== null;

async function col() {
  return (await getDb()).collection<PushToken>("push_tokens");
}

/** What happened to each push, kept 3 days (TTL), so delivery problems can be seen without server logs. */
async function log(entry: Record<string, unknown>) {
  try {
    await (await getDb()).collection("push_log").insertOne({ at: new Date(), ...entry });
  } catch {
    /* logging must never break sending */
  }
}

export async function savePushToken(memberId: string, token: string) {
  if (!mongoEnabled() || !/^[\w:.-]{20,4096}$/.test(token)) return;
  const c = await col();
  await c.updateOne({ token }, { $set: { token, memberId, updatedAt: new Date() } }, { upsert: true });
  // Keep only the newest few devices per person.
  const old = await c.find({ memberId }).sort({ updatedAt: -1 }).skip(MAX_TOKENS_PER_MEMBER).toArray();
  if (old.length) await c.deleteMany({ token: { $in: old.map((t) => t.token) } });
}

export async function removePushToken(memberId: string, token: string) {
  if (!mongoEnabled()) return;
  await (await col()).deleteOne({ token, memberId });
}

/* ---------- Google OAuth access token (cached ~55 min) ---------- */

let cached: { token: string; exp: number } | null = null;

const b64url = (v: string | Buffer) => Buffer.from(v).toString("base64url");

async function accessToken(sa: ServiceAccount): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const signature = createSign("RSA-SHA256").update(`${head}.${claims}`).sign(sa.private_key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claims}.${b64url(signature)}` }),
  });
  const data = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !data.access_token) throw new Error(`FCM auth failed: ${data.error ?? res.status}`);
  cached = { token: data.access_token, exp: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return cached.token;
}

/* ---------- sending ---------- */

/** Push to every registered phone of these members. Never throws. */
export async function sendPush(memberIds: string[], msg: PushMessage) {
  if (!memberIds.length || !mongoEnabled()) return;
  const sa = account();
  if (!sa) return log({ skipped: process.env.FCM_SERVICE_ACCOUNT ? "FCM_SERVICE_ACCOUNT is not a valid service account JSON" : "FCM_SERVICE_ACCOUNT is not set" });
  try {
    const c = await col();
    const tokens = await c.find({ memberId: { $in: memberIds } }).toArray();
    if (!tokens.length) return log({ to: memberIds.length, devices: 0 });
    const auth = await accessToken(sa);
    const dead: string[] = [];
    const errors: string[] = [];
    await Promise.allSettled(
      tokens.map(async ({ token }) => {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: "POST",
          headers: { Authorization: `Bearer ${auth}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            message: {
              token,
              notification: { title: msg.title.slice(0, 120), body: msg.body?.slice(0, 300) },
              data: { href: msg.href ?? "" },
              android: { priority: "HIGH", notification: { channel_id: "default", color: "#F26B3A", ...(msg.tag ? { tag: msg.tag } : {}) } },
            },
          }),
        });
        if (res.ok) return;
        const text = await res.text();
        // The app was uninstalled or the token rotated: forget it.
        if (res.status === 404 || text.includes("UNREGISTERED") || text.includes("registration token is not a valid")) dead.push(token);
        else errors.push(`${res.status} ${text.replace(/\s+/g, " ").slice(0, 200)}`);
      }),
    );
    if (dead.length) await c.deleteMany({ token: { $in: dead } });
    if (errors.length) console.error("FCM send failed", errors[0]);
    await log({ to: memberIds.length, devices: tokens.length, sent: tokens.length - dead.length - errors.length, removed: dead.length, errors: errors.slice(0, 3) });
  } catch (err) {
    console.error("Push failed", err);
    await log({ to: memberIds.length, error: String(err).slice(0, 300) });
  }
}

/** Send after the response has gone out, so pushes never slow a request down. */
export function pushLater(memberIds: string[], msg: PushMessage) {
  if (!mongoEnabled() || !memberIds.length) return;
  try {
    after(() => sendPush(memberIds, msg));
  } catch {
    void sendPush(memberIds, msg); // outside a request (scripts)
  }
}
