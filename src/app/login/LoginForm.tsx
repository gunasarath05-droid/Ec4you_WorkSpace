"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { login, type LoginState } from "../actions";
import type { Team } from "@/lib/types";
import { ButtonLoader } from "@/components/Anim";

export function LoginForm({ teams, domain }: { teams: Pick<Team, "id" | "name">[]; domain: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { step: "email" });
  // Lets "Use a different email" go back without a server round trip.
  const [editingEmail, setEditingEmail] = useState(false);
  const step = editingEmail ? "email" : state.step;
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditingEmail(false);
    if (state.step === "profile") nameRef.current?.focus();
  }, [state]);

  if (step === "profile") {
    return (
      <form action={action} className="stack">
        <input type="hidden" name="step" value="profile" />
        <input type="hidden" name="email" value={state.email} />
        {state.remember ? <input type="hidden" name="remember" value="on" /> : null}
        <div className="first-time">
          <p className="first-time-title">First time here? Set up your profile</p>
          <p className="small muted">You only do this once. Next time, your email is enough.</p>
        </div>
        <div className="field">
          <span className="field-label">Email</span>
          <div className="email-chip">
            <span className="min0 ellipsis">{state.email}</span>
            <button type="button" className="link-btn" onClick={() => setEditingEmail(true)}>
              Change
            </button>
          </div>
        </div>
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
        {state.error ? (
          <p className="form-error" role="alert">
            {state.error}
          </p>
        ) : null}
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
        <input type="checkbox" name="remember" defaultChecked />
        Keep me signed in
      </label>
      {state.error && state.step === "email" && !editingEmail ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-block" disabled={pending}>
        {pending ? (
          <>
            <ButtonLoader /> Checking…
          </>
        ) : (
          "Continue"
        )}
      </button>
    </form>
  );
}
