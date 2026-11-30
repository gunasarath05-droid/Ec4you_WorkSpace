import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { TEAMS } from "@/lib/data";
import { EMAIL_DOMAIN } from "@/lib/members";
import { otpEnabled } from "@/lib/session";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in – Workspace EC4U" };

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getCurrentMember()) redirect("/meeting");
  return (
    <main className="login-bg">
      <div className="login-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="login-logo" src="/brand/ec4you-logo.png" alt="EC4You Digital Marketing" width={1200} height={239} />
        <span className="login-product">Workspace</span>
      </div>
      <section className="login-card" aria-labelledby="login-title">
        <div className="center">
          <h1 id="login-title" className="h-light h-lg">Good morning</h1>
          <p className="muted">Sign in with your work email to log today’s update</p>
        </div>
        <LoginForm teams={TEAMS.map(({ id, name }) => ({ id, name }))} domain={EMAIL_DOMAIN} otp={otpEnabled()} />
        <p className="muted small center">Need access? Contact your Admin team.</p>
      </section>
      <p className="muted small">© 2026 EC4You · Internal use only</p>
    </main>
  );
}
