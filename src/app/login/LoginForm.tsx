"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { login, type LoginState } from "../actions";
import type { Team } from "@/lib/types";
import { ButtonLoader } from "@/components/Anim";

export function LoginForm({ teams, domain, otp }: { teams: Pick<Team, "id" | "name">[]; domain: string; otp: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { step: "email" });
  // Lets "Use a different email" go back without a server round trip.
  const [editingEmail, setEditingEmail] = useState(false);
  const step = editingEmail ? "email" : state.step;
  const nameRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  // Countdown before "Send a new code" is allowed again.
  const [wait, setWait] = useState(0);
  useEffect(() => {
    setEditingEmail(false);
    if (state.resendIn) setWait(state.resendIn);
    if (state.step === "profile") nameRef.current?.focus();
    if (state.step === "code") codeRef.current?.focus();
  }, [state]);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const error = state.error ? (
    <p className="form-error" role="alert">
      {state.error}
    </p>
  ) : null;

  const emailChip = (
    <div className="field">
      <span className="field-label">Email</span>
      <div className="email-chip">
        <span className="min0 ellipsis">{state.email}</span>
        <button type="button" className="link-btn" onClick={() => setEditingEmail(true)}>
          Change
        </button>
      </div>
    </div>
  );

  if (step === "code") {
    return (
      <form action={action} className="stack">
        <input type="hidden" name="step" value="code" />
        <input type="hidden" name="email" value={state.email} />
        {state.remember ? <input type="hidden" name="remember" value="on" /> : null}
        {state.notice && !state.error ? (
          <p className="first-time small" role="status">
            {state.notice}
          </p>
        ) : null}
        {emailChip}
        <div className="field">
          <label htmlFor="code">Sign-in code</label>
          <input
            ref={codeRef}
            id="code"
            name="code"
            className="input code-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            placeholder="123456"
            required
          />
          <span className="small muted">Check your inbox (and Spam) for an email from Workspace EC4U.</span>
        </div>
        {error}
        <button type="submit" className="btn btn-block" disabled={pending}>
          {pending ? (
            <>
              <ButtonLoader /> Checking…
            </>
          ) : (
            "Verify and sign in"
          )}
        </button>
        <button type="submit" name="intent" value="resend" formNoValidate className="link-btn center-btn" disabled={pending || wait > 0}>
          {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
        </button>
      </form>
    );
  }

  if (step === "profile") {
    return (
      <form action={action} className="stack">
        <input type="hidden" name="step" value="profile" />
        <input type="hidden" name="email" value={state.email} />
        {state.remember ? <input type="hidden" name="remember" value="on" /> : null}
        <div className="first-time">
          <p className="first-time-title">First time here? Set up your profile</p>
          <p className="small muted">You only do this once. Next time, {otp ? "your email and a code" : "your email"} is enough.</p>
        </div>
        {emailChip}
        <div className="field">
          <label htmlFor="name">Full name</label>
          <input ref={nameRef} id="name" name="name" className="input" type="text" autoComplete="name" defaultValue={state.name} maxLength={60} placeholder="Sarath G" required />
        </div>
        <div className="field">
          <label htmlFor="teamId">Team</label>
          <select id="teamId" name="teamId" className="input" defaultValue={state.teamId ?? ""} required>
            <option value="" disabled>
              Select your team
            </option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        {error}
        <button type="submit" className="btn btn-block" disabled={pending}>
          {pending ? (
            <>
              <ButtonLoader /> Saving…
            </>
          ) : (
            "Save and continue"
          )}
        </button>
      </form>
    );
  }

  return (
    <form action={action} className="stack">
      <input type="hidden" name="step" value="email" />
      <div className="field">
        <label htmlFor="email">Work email</label>
        <input
          id="email"
          name="email"
          className="input"
          type="email"
          autoComplete="email"
          inputMode="email"
          defaultValue={state.email}
          placeholder={`name@${domain}`}
          required
          autoFocus
        />
      </div>
      <label className="check">
        <input type="checkbox" name="remember" defaultChecked={state.remember ?? true} />
        Keep me signed in
      </label>
      {state.step === "email" && !editingEmail ? error : null}
      <button type="submit" className="btn btn-block" disabled={pending}>
        {pending ? (
          <>
            <ButtonLoader /> {otp ? "Sending code…" : "Checking…"}
          </>
        ) : otp ? (
          "Send sign-in code"
        ) : (
          "Continue"
        )}
      </button>
    </form>
  );
}
