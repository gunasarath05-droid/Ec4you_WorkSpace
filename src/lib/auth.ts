import { cache } from "react";
import { cookies } from "next/headers";
import { memberById } from "./members";
import { sign, signingEnabled, verify } from "./session";

export const SESSION_COOKIE = "ec4u_member";
const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_MS = 12 * 60 * 60 * 1000; // "Keep me signed in" off: a working day, and the cookie ends with the browser

/**
 * The signed-in member, or null. With AUTH_SECRET the cookie is signed, so it can't be
 * edited to someone else's id. cache(): layout and page share one lookup per request.
 */
export const getCurrentMember = cache(async () => {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  const id = signingEnabled() ? verify("session", raw) : (raw ?? null);
  if (!id) return null;
  const member = await memberById(id);
  return member && !member.blocked ? member : null; // blocked by an admin: treated as signed out
});

export async function startSession(memberId: string, remember: boolean) {
  const ttl = remember ? REMEMBER_MS : SESSION_MS;
  (await cookies()).set(SESSION_COOKIE, signingEnabled() ? sign("session", memberId, ttl) : memberId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: remember ? ttl / 1000 : undefined,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
