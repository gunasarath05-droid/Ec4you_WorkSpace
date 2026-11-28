import { cache } from "react";
import { cookies } from "next/headers";
import { memberById } from "./members";

export const SESSION_COOKIE = "ec4u_member";

/**
 * Demo session: the signed-in member's id in an httpOnly cookie.
 * Replace with real auth (Auth.js, Clerk, Supabase Auth…) for production.
 */
export const getCurrentMember = cache(async () => {
  const id = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!id) return null;
  const member = await memberById(id);
  return member && !member.blocked ? member : null; // blocked by an admin: treated as signed out
}); // cache(): layout and page share one lookup per request
