import { timingSafeEqual, createHash } from "crypto";
import { NextResponse } from "next/server";
import { mongoEnabled } from "@/lib/db";
import { sendDailyReminders } from "@/lib/reminders";

/**
 * Daily reminder, called by Vercel Cron (vercel.json) on working days around 11 AM IST.
 * Vercel sends "Authorization: Bearer <CRON_SECRET>"; anything else is refused.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !same(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  if (!mongoEnabled()) return NextResponse.json({ ok: false, error: "MONGODB_URI not set" }, { status: 500 });
  const run = await sendDailyReminders();
  console.log("[reminder]", JSON.stringify({ ...run, reminded: run.reminded.length }));
  return NextResponse.json({ ok: true, ...run, reminded: run.reminded.length });
}
