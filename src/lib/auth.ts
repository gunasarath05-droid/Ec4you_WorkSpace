import { cookies } from "next/headers";
import { memberById } from "./members";

export const SESSION_COOKIE = "ec4u_member";

/**
 * Demo session: the signed-in member's id in an httpOnly cookie.
 * Replace with real auth (Auth.js, Clerk, Supabase Auth…) for production.
 */
export async function getCurrentMember() {
  const id = (await cookies()).get(SESSION_COOKIE)?.value;
  return id ? ((await memberById(id)) ?? null) : null;
}
