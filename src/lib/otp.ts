import { randomInt } from "crypto";
import { getDb } from "./db";
import { codeHash } from "./session";
import { sendMail } from "./sheets";

/**
 * Email one-time codes for sign-in. Server-only, MongoDB.
 * - 6 digits, valid 10 minutes, stored only as a keyed hash; MongoDB deletes expired ones (TTL index).
 * - 5 wrong tries and the code is dead; a new one has to be sent.
 * - Sending: at most once a minute and 5 times an hour per email address.
 */

const CODE_MS = 10 * 60 * 1000;
const MAX_TRIES = 5;
const RESEND_GAP_MS = 60 * 1000;
const SENDS_PER_HOUR = 5;

type Otp = { email: string; hash: string; expiresAt: Date; tries: number };
type Send = { email: string; at: Date; expiresAt: Date };

async function cols() {
  const db = await getDb();
  return { otps: db.collection<Otp>("otps"), sends: db.collection<Send>("otp_sends") };
}

export type SendResult = { ok: true } | { ok: false; error: string; retryInSec?: number };

export async function sendCode(email: string): Promise<SendResult> {
  const c = await cols();
  const now = Date.now();
  const recent = await c.sends.find({ email, at: { $gt: new Date(now - 60 * 60 * 1000) } }).sort({ at: -1 }).toArray();
  const last = recent[0]?.at.getTime();
  if (last && now - last < RESEND_GAP_MS) {
    const wait = Math.ceil((RESEND_GAP_MS - (now - last)) / 1000);
    return { ok: false, error: `A code was just sent. You can ask for a new one in ${wait} seconds.`, retryInSec: wait };
  }
  if (recent.length >= SENDS_PER_HOUR) return { ok: false, error: "Too many codes requested. Try again in an hour, or ask your Admin." };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  // Record the send first, so a slow or failing mail can't be retried in a tight loop.
  await c.sends.insertOne({ email, at: new Date(now), expiresAt: new Date(now + 60 * 60 * 1000) });
  await c.otps.updateOne({ email }, { $set: { hash: codeHash(email, code), expiresAt: new Date(now + CODE_MS), tries: 0 } }, { upsert: true });

  await sendMail({
    to: email,
    subject: `${code} is your Workspace EC4U sign-in code`,
    text: `Your sign-in code is ${code}\n\nIt works for 10 minutes. If you didn't try to sign in to Workspace EC4U, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#0f172a">
<p>Your Workspace EC4U sign-in code is</p>
<p style="font-size:30px;font-weight:700;letter-spacing:6px;margin:12px 0">${code}</p>
<p style="color:#64748b">It works for 10 minutes. If you didn't try to sign in, you can ignore this email.</p>
</div>`,
  });
  return { ok: true };
}

export type CheckResult = { ok: true } | { ok: false; error: string };

export async function checkCode(email: string, raw: string): Promise<CheckResult> {
  const code = raw.replace(/\D/g, "");
  if (code.length !== 6) return { ok: false, error: "Enter the 6-digit code from the email." };
  const { otps } = await cols();
  const otp = await otps.findOne({ email });
  if (!otp || otp.expiresAt.getTime() < Date.now()) return { ok: false, error: "That code has expired. Send a new one." };
  if (otp.tries >= MAX_TRIES) return { ok: false, error: "Too many wrong tries. Send a new code." };
  if (otp.hash !== codeHash(email, code)) {
    await otps.updateOne({ email }, { $inc: { tries: 1 } });
    const left = MAX_TRIES - otp.tries - 1;
    return { ok: false, error: left > 0 ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong tries. Send a new code." };
  }
  await otps.deleteOne({ email }); // one use only
  return { ok: true };
}
